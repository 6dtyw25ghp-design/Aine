import assert from 'node:assert/strict';
import { newPage } from './helpers.mjs';

const USER = '71000000-0000-4000-8000-000000000001';
const OLD = '73000000-0000-4000-8000-000000000001';
const NEXT = '73000000-0000-4000-8000-000000000002';
const OTHER = '73000000-0000-4000-8000-000000000003';
const ARCHIVE = '73000000-0000-4000-8000-000000000007';
const batch = '74000000-0000-4000-8000-000000000001';
const batch2 = '74000000-0000-4000-8000-000000000002';
const batch3 = '74000000-0000-4000-8000-000000000003';
const operation = (id, createdAt) => ({
  kind: 'commit', id, userId: USER, accountEpoch: 3, createdAt,
  expectedSnapshotVersion: 8,
  snapshot: { v: 1, purpose: 'snapshot', ct: 'opaque-snapshot' },
  batches: [{ batch_id: batch, payload: { v: 1, purpose: 'batch', ct: 'opaque-batch' } }],
});

export const ledgerQueueScenarios = [
  ['cola ledger: migración IDB v2, supersesión atómica y confirmación durable',
  async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL);
    try {
      const result = await page.evaluate(async ({ USER, OLD, NEXT, OTHER, ARCHIVE, batch, batch2, batch3 }) => {
        const dbName = 'aine-ledger-queue-e2e-' + crypto.randomUUID();
        const legacy = {
          kind: 'commit', id: OLD, userId: USER, accountEpoch: 3, createdAt: 10,
          expectedSnapshotVersion: 8, snapshot: { v: 1, ct: 'legacy' },
          batches: [{ batch_id: batch, payload: { v: 1, ct: 'legacy-batch' } }],
        };
        const oldDb = await new Promise((resolve, reject) => {
          const req = indexedDB.open(dbName, 2);
          req.onupgradeneeded = () => {
            const store = req.result.createObjectStore('operations', { keyPath: 'id' });
            store.createIndex('by-user', 'userId', { unique: false });
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        await new Promise((resolve, reject) => {
          const tx = oldDb.transaction('operations', 'readwrite');
          tx.objectStore('operations').add({ id: OLD, userId: USER,
            createdAt: 10, kind: 'commit', json: JSON.stringify(legacy) });
          tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
        });
        oldDb.close();
        const { createLedgerQueue } = await import(new URL('experimental/ledger-queue.js', location.href).href);
        const queue = createLedgerQueue({ dbName });
        const before = await queue.list(USER);
        // Un commit ya confirmado conserva sus batch IDs: tampoco pueden
        // reciclarse al crear una sustitución posterior.
        const archived = { ...legacy, id: ARCHIVE, createdAt: 15,
          batches: [{ batch_id: batch2, payload: { v: 1, ct: 'archived-batch' } }] };
        await queue.enqueue(archived);
        await queue.acknowledge(ARCHIVE, USER);
        const next = { ...legacy, id: NEXT, createdAt: 20,
          snapshot: { v: 1, ct: 'replacement' },
          batches: [{ batch_id: batch3, payload: { v: 1, ct: 'replacement-batch' } }] };
        let batchReuseRejected = false;
        try {
          await queue.enqueueReplacement({ ...next, id: OTHER, batches: archived.batches }, OLD);
        } catch { batchReuseRejected = true; }
        const created = await queue.enqueueReplacement(next, OLD);
        const replayCreated = await queue.enqueueReplacement(next, OLD);
        const pending = await queue.list(USER);
        const oldStillReadable = await queue.get(OLD, USER);
        const pendingCount = await queue.count(USER);
        let invalidParentRejected = false;
        try {
          await queue.enqueueReplacement({ ...next, id: OTHER, createdAt: 30 }, OLD);
        } catch { invalidParentRejected = true; }
        const secondTabQueue = createLedgerQueue({ dbName });
        const acked = await Promise.all([
          queue.acknowledge(NEXT, USER),
          secondTabQueue.acknowledge(NEXT, USER),
        ]);
        const after = await queue.list(USER);
        const finalCount = await queue.count(USER);
        const oldAfter = await queue.get(OLD, USER);
        const childAfter = await queue.get(NEXT, USER);

        // Dos adaptadores compiten por sustituir el mismo padre: IndexedDB
        // debe serializar las transacciones y permitir un solo ganador.
        const raceDbName = dbName + '-race';
        const a = createLedgerQueue({ dbName: raceDbName });
        const b = createLedgerQueue({ dbName: raceDbName });
        const raceParent = { ...legacy, id: '73000000-0000-4000-8000-000000000004',
          createdAt: 40, batches: [{ batch_id: '74000000-0000-4000-8000-000000000004',
            payload: { v: 1, ct: 'race-parent' } }] };
        await a.enqueue(raceParent);
        const candidate = (id, batchId) => ({ ...raceParent, id, createdAt: 50,
          batches: [{ batch_id: batchId, payload: { v: 1, ct: id } }] });
        const race = await Promise.allSettled([
          a.enqueueReplacement(candidate('73000000-0000-4000-8000-000000000005',
            '74000000-0000-4000-8000-000000000005'), raceParent.id),
          b.enqueueReplacement(candidate('73000000-0000-4000-8000-000000000006',
            '74000000-0000-4000-8000-000000000006'), raceParent.id),
        ]);
        const racePending = await a.list(USER);
        const raceWinnerCount = race.filter(x => x.status === 'fulfilled').length;
        return {
          dbName, before: before.map(x => x.id), created, replayCreated,
          pending: pending.map(x => x.id), oldStillReadable,
          pendingCount, invalidParentRejected, batchReuseRejected, acked,
          after: after.map(x => x.id), finalCount,
          oldAfter, childAfter, raceWinnerCount,
          racePending: racePending.map(x => x.id),
        };
      }, { USER, OLD, NEXT, OTHER, ARCHIVE, batch, batch2, batch3 });
      // Recarga real del documento: los estados terminales y la relación
      // padre-hijo deben sobrevivir al cierre del contexto JS.
      await page.reload();
      const durableAfterReload = await page.evaluate(async ({ dbName, OLD, NEXT }) => {
        const db = await new Promise((resolve, reject) => {
          const req = indexedDB.open(dbName);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        const rows = await new Promise((resolve, reject) => {
          const tx = db.transaction('operations', 'readonly');
          const req = tx.objectStore('operations').getAll();
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        db.close();
        const byId = Object.fromEntries(rows.map(row => [row.id, row]));
        return {
          parentState: byId[OLD]?.state,
          parentSupersededBy: byId[OLD]?.supersededBy,
          childState: byId[NEXT]?.state,
          childSupersedesId: byId[NEXT]?.supersedesId,
        };
      }, { dbName: result.dbName, OLD, NEXT });
      assert.deepEqual(durableAfterReload, {
        parentState: 'confirmed', parentSupersededBy: NEXT,
        childState: 'confirmed', childSupersedesId: OLD,
      }, 'la confirmación y su relación sobreviven a una recarga');
      assert.deepEqual(result.before, [OLD], 'la fila v2 sin metadata migra como pending');
      assert.equal(result.created.stored, true);
      assert.equal(result.replayCreated.replay, true, 'reintentar tras perder la respuesta reconoce el hijo ya durable');
      assert.deepEqual(result.pending, [NEXT], 'el padre superseded no vuelve a enviarse');
      assert.equal(result.oldStillReadable.id, OLD, 'el cuerpo anterior se conserva');
      assert.equal(result.pendingCount, 1);
      assert.equal(result.invalidParentRejected, true, 'un padre ya superseded no admite otro hijo');
      assert.equal(result.batchReuseRejected, true, 'los batch IDs confirmados no se pueden reutilizar');
      assert.deepEqual(result.acked, [true, true], 'dos pestañas confirman el mismo recibo sin falso error');
      assert.deepEqual(result.after, [], 'el hijo confirmado deja de estar pendiente');
      assert.equal(result.finalCount, 0);
      assert.equal(result.oldAfter.id, OLD, 'la confirmación no borra el padre');
      assert.equal(result.childAfter.id, NEXT, 'la confirmación no borra el hijo');
      assert.equal(result.raceWinnerCount, 1, 'solo una pestaña puede sustituir el mismo padre');
      assert.equal(result.racePending.length, 1, 'la carrera deja exactamente un commit pendiente');
    } finally { await ctx.close(); }
  }],

  ['cola ledger: cadena de reemplazos A→B→C e inspect durable',
  async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL);
    try {
      const result = await page.evaluate(async ({ USER, OLD, NEXT, OTHER, batch, batch2, batch3 }) => {
        const dbName = 'aine-ledger-queue-chain-' + crypto.randomUUID();
        const { createLedgerQueue } = await import(new URL('experimental/ledger-queue.js', location.href).href);
        const queue = createLedgerQueue({ dbName });
        const op = (id, createdAt, batchId) => ({
          kind: 'commit', id, userId: USER, accountEpoch: 3, createdAt,
          expectedSnapshotVersion: 8, snapshot: { v: 1, ct: id },
          batches: [{ batch_id: batchId, payload: { v: 1, ct: batchId } }],
        });
        await queue.enqueue(op(OLD, 10, batch));
        await queue.enqueueReplacement(op(NEXT, 20, batch2), OLD);
        // El rebase B vuelve a conflictuar: C sustituye a B (cadena).
        await queue.enqueueReplacement(op(OTHER, 30, batch3), NEXT);
        const pending = (await queue.list(USER)).map(x => x.id);
        const inspected = await queue.inspect(OLD, USER);
        const acked = await queue.acknowledge(OTHER, USER);
        const states = {};
        for (const id of [OLD, NEXT, OTHER])
          states[id] = (await queue.inspect(id, USER))?.state;
        return { pending, inspected, acked, states,
          count: await queue.count(USER) };
      }, { USER, OLD, NEXT, OTHER, batch, batch2, batch3 });
      assert.deepEqual(result.pending, [OTHER], 'solo el descendiente vivo se envía');
      assert.equal(result.inspected.state, 'superseded');
      assert.equal(result.inspected.supersededBy, NEXT);
      assert.equal(result.acked, true);
      assert.deepEqual(result.states, { [OLD]: 'confirmed', [NEXT]: 'confirmed',
        [OTHER]: 'confirmed' }, 'confirmar C confirma toda la cadena');
      assert.equal(result.count, 0);
    } finally { await ctx.close(); }
  }],

  ['cola ledger: filas corruptas bloquean recuperación y nunca cuentan como cero',
  async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL);
    try {
      const result = await page.evaluate(async ({ USER, OLD, NEXT, OTHER, batch }) => {
        const { createLedgerQueue } = await import(new URL('experimental/ledger-queue.js', location.href).href);
        const validOperation = (id, createdAt = 10) => ({
          kind: 'commit', id, userId: USER, accountEpoch: 3, createdAt,
          expectedSnapshotVersion: 8, snapshot: { v: 1, ct: id },
          batches: [{ batch_id: batch, payload: { v: 1, ct: 'batch' } }],
        });
        const rowFor = (operation, patch = {}) => ({
          id: operation.id, userId: operation.userId,
          createdAt: operation.createdAt, kind: operation.kind,
          json: JSON.stringify(operation), state: 'pending',
          supersedesId: null, supersededBy: null, confirmedAt: null,
          ...patch,
        });
        const putRow = async (dbName, row) => {
          const db = await new Promise((resolve, reject) => {
            const req = indexedDB.open(dbName, 3);
            req.onupgradeneeded = () => {
              const store = req.result.createObjectStore('operations', { keyPath: 'id' });
              store.createIndex('by-user', 'userId', { unique: false });
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
          });
          await new Promise((resolve, reject) => {
            const tx = db.transaction('operations', 'readwrite');
            tx.objectStore('operations').put(row);
            tx.oncomplete = resolve;
            tx.onerror = () => reject(tx.error);
            tx.onabort = () => reject(tx.error);
          });
          db.close();
        };
        const readRow = async (dbName, id) => {
          const db = await new Promise((resolve, reject) => {
            const req = indexedDB.open(dbName);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
          });
          const row = await new Promise((resolve, reject) => {
            const req = db.transaction('operations', 'readonly')
              .objectStore('operations').get(id);
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
          });
          db.close();
          return row;
        };
        const outcome = async fn => {
          try { return { ok: true, value: await fn() }; }
          catch (error) { return { ok: false, message: String(error?.message || error) }; }
        };

        const cases = [
          ['estado desconocido', rowFor(validOperation(OLD), { state: 'mystery' })],
          ['json inválido', rowFor(validOperation(OLD), { json: '{no-json' })],
          ['metadatos distintos del cuerpo', rowFor(validOperation(OLD), { createdAt: 99 })],
          ['pending con hijo imposible', rowFor(validOperation(OLD), { supersededBy: NEXT })],
          ['superseded sin hijo', rowFor(validOperation(OLD), { state: 'superseded' })],
          ['campo futuro desconocido', rowFor(validOperation(OLD), { futureField: true })],
        ];
        const observed = [];
        for (const [name, row] of cases) {
          const dbName = 'aine-ledger-queue-corrupt-' + crypto.randomUUID();
          await putRow(dbName, row);
          const queue = createLedgerQueue({ dbName });
          const attempts = {
            list: await outcome(() => queue.list(USER)),
            count: await outcome(() => queue.count(USER)),
            get: await outcome(() => queue.get(OLD, USER)),
            inspect: await outcome(() => queue.inspect(OLD, USER)),
            acknowledge: await outcome(() => queue.acknowledge(OLD, USER)),
            enqueueSameId: await outcome(() => queue.enqueue(validOperation(OLD))),
          };
          observed.push({ name, attempts, preserved: await readRow(dbName, OLD) });
        }

        // La corrupción de otra cuenta no bloquea ni se filtra a esta: el
        // índice por usuario y la comprobación de propiedad van antes de
        // interpretar el cuerpo ajeno.
        const isolatedDb = 'aine-ledger-queue-corrupt-isolated-' + crypto.randomUUID();
        const otherUser = '71000000-0000-4000-8000-000000000002';
        await putRow(isolatedDb, {
          ...rowFor({ ...validOperation(OTHER), userId: otherUser }),
          state: 'mystery', json: '{corrupt-other-account',
        });
        const isolatedQueue = createLedgerQueue({ dbName: isolatedDb });
        await isolatedQueue.enqueue(validOperation(NEXT, 20));
        const isolated = {
          list: (await isolatedQueue.list(USER)).map(op => op.id),
          count: await isolatedQueue.count(USER),
          foreignGet: await isolatedQueue.get(OTHER, USER),
          foreignInspect: await isolatedQueue.inspect(OTHER, USER),
        };
        return { observed, isolated };
      }, { USER, OLD, NEXT, OTHER, batch });

      for (const item of result.observed) {
        for (const [method, attempt] of Object.entries(item.attempts)) {
          assert.equal(attempt.ok, false,
            `${item.name}: ${method} debe fallar cerrado`);
          assert.match(attempt.message, /^AINE_QUEUE_CORRUPT:/,
            `${item.name}: ${method} debe identificar corrupción, no fingir cero/ausencia`);
        }
        assert.equal(item.preserved.id, OLD,
          `${item.name}: la fila corrupta se conserva para recuperación`);
      }
      assert.deepEqual(result.isolated, {
        list: [NEXT], count: 1, foreignGet: null, foreignInspect: null,
      }, 'una fila corrupta ajena no bloquea ni se expone a otra cuenta');
    } finally { await ctx.close(); }
  }],

  ['cola ledger: batch_id UUID duplicado por capitalización se rechaza',
  async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL);
    try {
      const result = await page.evaluate(async ({ USER, OLD, NEXT, OTHER }) => {
        const dbName = 'aine-ledger-queue-batch-case-' + crypto.randomUUID();
        const { createLedgerQueue } = await import(new URL('experimental/ledger-queue.js', location.href).href);
        const queue = createLedgerQueue({ dbName });
        const lower = '74000000-0000-4000-8000-00000000000a';
        const upper = lower.toUpperCase();
        const op = (id, createdAt, batches) => ({
          kind: 'commit', id, userId: USER, accountEpoch: 3, createdAt,
          expectedSnapshotVersion: 8, snapshot: { v: 1, ct: id }, batches,
        });
        const outcome = async fn => {
          try { await fn(); return 'ok'; }
          catch (error) { return String(error?.message || error); }
        };
        const duplicate = await outcome(() => queue.enqueue(op(OLD, 10, [
          { batch_id: lower, payload: { v: 1, ct: 'a' } },
          { batch_id: upper, payload: { v: 1, ct: 'b' } },
        ])));
        await queue.enqueue(op(OLD, 10, [
          { batch_id: lower, payload: { v: 1, ct: 'a' } },
        ]));
        const reuse = await outcome(() => queue.enqueueReplacement(op(NEXT, 20, [
          { batch_id: upper, payload: { v: 1, ct: 'reuse' } },
        ]), OLD));
        return { duplicate, reuse,
          pending: (await queue.list(USER)).map(item => item.id),
          other: await queue.get(OTHER, USER) };
      }, { USER, OLD, NEXT, OTHER });
      assert.match(result.duplicate, /duplicado/,
        'dos batches con el mismo UUID y distinta capitalización no se persisten');
      assert.match(result.reuse, /AINE_QUEUE_BATCH_ID_REUSED/,
        'un reemplazo no recicla un batch_id cambiando solo la capitalización');
      assert.deepEqual(result.pending, [OLD],
        'el padre sigue pending y no se crea un hijo ambiguo');
      assert.equal(result.other, null);
    } finally { await ctx.close(); }
  }],

  ['cola ledger: UUID de operación y cuenta se canonicalizan',
  async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL);
    try {
      const result = await page.evaluate(async () => {
        const dbName = 'aine-ledger-queue-uuid-case-' + crypto.randomUUID();
        const { createLedgerQueue } = await import(new URL('experimental/ledger-queue.js', location.href).href);
        const queue = createLedgerQueue({ dbName });
        const user = '71000000-0000-4000-8000-00000000000a';
        const id = '73000000-0000-4000-8000-00000000000b';
        const next = '73000000-0000-4000-8000-00000000000c';
        const batchId = '74000000-0000-4000-8000-00000000000d';
        const batch2Id = '74000000-0000-4000-8000-00000000000e';
        const op = (opId, createdAt, batch) => ({
          kind: 'commit', id: opId, userId: user.toUpperCase(), accountEpoch: 3,
          createdAt, expectedSnapshotVersion: 8,
          snapshot: { v: 1, ct: 'snapshot' },
          batches: [{ batch_id: batch, payload: { v: 1, ct: 'batch' } }],
        });
        const first = await queue.enqueue(op(id.toUpperCase(), 10, batchId.toUpperCase()));
        const replay = await queue.enqueue(op(id, 10, batchId));
        const listed = await queue.list(user);
        const replacement = await queue.enqueueReplacement(
          op(next.toUpperCase(), 20, batch2Id.toUpperCase()), id.toUpperCase());
        const inspected = await queue.inspect(id, user.toUpperCase());
        const acked = await queue.acknowledge(next, user);
        return { first, replay, listed, replacement, inspected, acked,
          count: await queue.count(user.toUpperCase()) };
      });
      assert.deepEqual(result.first, {
        stored: true, replay: false,
        id: '73000000-0000-4000-8000-00000000000b',
      });
      assert.equal(result.replay.replay, true,
        'la misma operación en minúsculas es replay, no una segunda fila');
      assert.equal(result.listed.length, 1);
      assert.equal(result.listed[0].id, '73000000-0000-4000-8000-00000000000b');
      assert.equal(result.listed[0].userId, '71000000-0000-4000-8000-00000000000a');
      assert.equal(result.listed[0].batches[0].batch_id,
        '74000000-0000-4000-8000-00000000000d');
      assert.deepEqual(result.replacement, {
        stored: true, replay: false,
        id: '73000000-0000-4000-8000-00000000000c',
        supersedesId: '73000000-0000-4000-8000-00000000000b',
      });
      assert.equal(result.inspected.state, 'superseded');
      assert.equal(result.acked, true);
      assert.equal(result.count, 0);
    } finally { await ctx.close(); }
  }],

  ['cola ledger: límites RPC se miden como jsonb::text, no JSON compacto',
  async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL);
    try {
      const result = await page.evaluate(async ({ USER, OLD, batch }) => {
        const dbName = 'aine-ledger-queue-jsonb-size-' + crypto.randomUUID();
        const { createLedgerQueue } = await import(new URL('experimental/ledger-queue.js', location.href).href);
        const queue = createLedgerQueue({ dbName });
        // Compacto queda bajo 256 KiB, pero PostgreSQL jsonb::text añade
        // espacios tras ':' y ',' y la RPC lo rechazaría siempre.
        const payload = Object.fromEntries(
          Array.from({ length: 20200 }, (_, i) => ['k' + String(i).padStart(5, '0'), 0]));
        const compactBytes = new TextEncoder().encode(JSON.stringify(payload)).byteLength;
        let message = 'ok';
        try {
          await queue.enqueue({
            kind: 'commit', id: OLD, userId: USER, accountEpoch: 3, createdAt: 10,
            expectedSnapshotVersion: 8, snapshot: { v: 1, ct: 'snapshot' },
            batches: [{ batch_id: batch, payload }],
          });
        } catch (error) { message = String(error?.message || error); }
        return { compactBytes, message, count: await queue.count(USER) };
      }, { USER, OLD, batch });
      assert.ok(result.compactBytes <= 262144, 'el fixture cabe en JSON compacto');
      assert.match(result.message, /256 KiB/,
        'un batch que la RPC rechazaría por jsonb::text no se persiste');
      assert.equal(result.count, 0, 'no queda una operación imposible de enviar');
    } finally { await ctx.close(); }
  }],

  ['cola ledger: cadenas que jsonb rechaza no se persisten',
  async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL);
    try {
      const result = await page.evaluate(async ({ USER, OLD }) => {
        const dbName = 'aine-ledger-queue-jsonb-string-' + crypto.randomUUID();
        const { createLedgerQueue } = await import(new URL('experimental/ledger-queue.js', location.href).href);
        const queue = createLedgerQueue({ dbName });
        // PostgreSQL jsonb rechaza \u0000 y surrogados sueltos: persistirlos
        // dejaría una operación que la RPC rechaza en cada reintento.
        const messages = [];
        for (const note of ['a\u0000b', 'a\ud800b', 'a\udc00b']) {
          try {
            await queue.enqueue({
              kind: 'commit', id: OLD, userId: USER, accountEpoch: 3, createdAt: 10,
              expectedSnapshotVersion: 8, snapshot: { note }, batches: [],
            });
            messages.push('ok');
          } catch (error) { messages.push(String(error?.message || error)); }
        }
        return { messages, count: await queue.count(USER) };
      }, { USER, OLD });
      assert.ok(result.messages.every(m => /jsonb/.test(m)),
        'NUL y surrogados sueltos se rechazan antes de persistir');
      assert.equal(result.count, 0, 'no queda una operación imposible de enviar');
    } finally { await ctx.close(); }
  }],

  ['cola ledger: anidamiento excesivo no se persiste',
  async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL);
    try {
      const result = await page.evaluate(async ({ USER, OLD }) => {
        const dbName = 'aine-ledger-queue-depth-' + crypto.randomUUID();
        const { createLedgerQueue } = await import(new URL('experimental/ledger-queue.js', location.href).href);
        const queue = createLedgerQueue({ dbName });
        // Miles de niveles: la validación recursiva agota la pila según
        // el aparato y jsonb puede rechazarlo siempre; no debe quedar
        // una operación durable imposible de enviar ni de leer.
        let deep = [];
        let cursor = deep;
        for (let i = 0; i < 1000; i++) { const next = []; cursor.push(next); cursor = next; }
        let message = 'ok';
        try {
          await queue.enqueue({
            kind: 'commit', id: OLD, userId: USER, accountEpoch: 3, createdAt: 10,
            expectedSnapshotVersion: 8, snapshot: { a: deep }, batches: [],
          });
        } catch (error) { message = String(error?.message || error); }
        return { message, count: await queue.count(USER) };
      }, { USER, OLD });
      assert.match(result.message, /profundidad/,
        'el anidamiento excesivo se rechaza con error controlado');
      assert.equal(result.count, 0, 'no queda una operación imposible de enviar');
    } finally { await ctx.close(); }
  }],

  ['cola ledger: el orden pending es el de encolado, no createdAt ni ID',
  async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL);
    try {
      const result = await page.evaluate(async ({ USER, OLD, NEXT, OTHER }) => {
        const dbName = 'aine-ledger-queue-order-' + crypto.randomUUID();
        const { createLedgerQueue } = await import(new URL('experimental/ledger-queue.js', location.href).href);
        const queue = createLedgerQueue({ dbName });
        const commit = (id, createdAt, version) => ({
          kind: 'commit', id, userId: USER, accountEpoch: 3, createdAt,
          expectedSnapshotVersion: version, snapshot: { v: 1, ct: id }, batches: [],
        });
        // Mismo milisegundo y IDs en orden inverso al causal: el segundo
        // commit espera la versión que publica el primero. Ordenar por
        // createdAt/ID enviaría el segundo antes, conflictuaría siempre
        // y el drenado quedaría bloqueado para siempre.
        await queue.enqueue(commit(OTHER, 100, 8));
        await queue.enqueue(commit(NEXT, 100, 9));
        await queue.enqueue({ kind: 'reset', id: OLD, userId: USER,
          accountEpoch: 3, createdAt: 100 });
        const order = (await queue.list(USER)).map(op => op.id);
        // Una fila legacy sin secuencia es anterior a cualquiera nueva,
        // aunque su createdAt sea posterior (reloj o dato heredado).
        const legacyDbName = 'aine-ledger-queue-order-legacy-' + crypto.randomUUID();
        const legacyQueue = createLedgerQueue({ dbName: legacyDbName });
        await legacyQueue.enqueue(commit(NEXT, 1, 8));
        const db = await new Promise((resolve, reject) => {
          const req = indexedDB.open(legacyDbName, 3);
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        const legacy = commit(OLD, 999, 7);
        await new Promise((resolve, reject) => {
          const tx = db.transaction('operations', 'readwrite');
          tx.objectStore('operations').add({ id: OLD, userId: USER,
            createdAt: 999, kind: 'commit', json: JSON.stringify(legacy) });
          tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
        });
        db.close();
        const legacyOrder = (await legacyQueue.list(USER)).map(op => op.id);
        return { order, legacyOrder };
      }, { USER, OLD, NEXT, OTHER });
      assert.deepEqual(result.order, [OTHER, NEXT, OLD],
        'pending se drena en orden de encolado aunque coincida createdAt');
      assert.deepEqual(result.legacyOrder, [OLD, NEXT],
        'la fila legacy sin secuencia precede a las nuevas');
    } finally { await ctx.close(); }
  }],

  ['cola ledger: enqueue plano no recicla batch_id de otra operación',
  async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL);
    try {
      const result = await page.evaluate(async ({ USER, OLD, NEXT, OTHER, batch, batch2 }) => {
        const dbName = 'aine-ledger-queue-batch-reuse-' + crypto.randomUUID();
        const { createLedgerQueue } = await import(new URL('experimental/ledger-queue.js', location.href).href);
        const queue = createLedgerQueue({ dbName });
        const op = (id, createdAt, batchId, userId = USER) => ({
          kind: 'commit', id, userId, accountEpoch: 3, createdAt,
          expectedSnapshotVersion: 8, snapshot: { v: 1, ct: id },
          batches: [{ batch_id: batchId, payload: { v: 1, ct: batchId } }],
        });
        const outcome = async fn => {
          try { await fn(); return 'ok'; }
          catch (error) { return String(error?.message || error); }
        };
        await queue.enqueue(op(OLD, 10, batch));
        // La RPC rechaza siempre un batch_id ya comprometido o en uso
        // (PK user_id+batch_id): persistir el segundo commit dejaría
        // una operación imposible bloqueando el drenado tras ella.
        const reusePending = await outcome(() => queue.enqueue(op(NEXT, 20, batch.toUpperCase())));
        const replay = await queue.enqueue(op(OLD, 10, batch));
        await queue.acknowledge(OLD, USER);
        const reuseConfirmed = await outcome(() => queue.enqueue(op(NEXT, 20, batch)));
        // Otra cuenta sí puede usar el mismo batch_id: la PK es por cuenta.
        const foreign = await outcome(() => queue.enqueue(
          op(OTHER, 30, batch, '71000000-0000-4000-8000-000000000099')));
        const fresh = await outcome(() => queue.enqueue(op(NEXT, 20, batch2)));
        return { reusePending, replay, reuseConfirmed, foreign, fresh,
          pending: (await queue.list(USER)).map(item => item.id) };
      }, { USER, OLD, NEXT, OTHER, batch, batch2 });
      assert.match(result.reusePending, /AINE_QUEUE_BATCH_ID_REUSED/,
        'enqueue plano no recicla el batch_id de un pending');
      assert.equal(result.replay.replay, true,
        'reencolar la misma operación sigue siendo replay idempotente');
      assert.match(result.reuseConfirmed, /AINE_QUEUE_BATCH_ID_REUSED/,
        'enqueue plano no recicla el batch_id de un confirmado');
      assert.equal(result.foreign, 'ok',
        'otra cuenta puede usar el mismo batch_id');
      assert.equal(result.fresh, 'ok');
      assert.deepEqual(result.pending, [NEXT],
        'solo queda pending el commit con batch nuevo');
    } finally { await ctx.close(); }
  }],

  ['cola ledger: contadores sin incremento posible no se persisten',
  async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL);
    try {
      const result = await page.evaluate(async ({ USER, OLD, NEXT }) => {
        const dbName = 'aine-ledger-queue-counter-max-' + crypto.randomUUID();
        const { createLedgerQueue } = await import(new URL('experimental/ledger-queue.js', location.href).href);
        const queue = createLedgerQueue({ dbName });
        const outcome = async fn => {
          try { await fn(); return 'ok'; }
          catch (error) { return String(error?.message || error); }
        };
        // snapshot_version y account_epoch están limitados en el head
        // a MAX_SAFE_INTEGER y commit/reset los incrementan: persistir
        // el máximo dejaría operaciones imposibles en la cola.
        const commit = await outcome(() => queue.enqueue({
          kind: 'commit', id: OLD, userId: USER, accountEpoch: 3, createdAt: 1,
          expectedSnapshotVersion: Number.MAX_SAFE_INTEGER,
          snapshot: { v: 1, ct: OLD }, batches: [],
        }));
        const reset = await outcome(() => queue.enqueue({
          kind: 'reset', id: NEXT, userId: USER,
          accountEpoch: Number.MAX_SAFE_INTEGER, createdAt: 2,
        }));
        return { commit, reset, count: await queue.count(USER) };
      }, { USER, OLD, NEXT });
      assert.match(result.commit, /Commit ledger incompleto/);
      assert.match(result.reset, /Epoch de cuenta inválido/);
      assert.equal(result.count, 0, 'no quedan operaciones imposibles');
    } finally { await ctx.close(); }
  }],
];
