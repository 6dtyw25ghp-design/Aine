import test from 'node:test';
import assert from 'node:assert/strict';
import { createE2ESession, decryptLedgerBatch, encryptLedgerBatch } from '../crypto.js';
import { emptyState } from '../model.js';
import { reconcileLedgerCommit } from '../experimental/ledger-coordinator.js';

const USER = 'a1000000-0000-4000-8000-000000000001';
const OTHER = 'a2000000-0000-4000-8000-000000000002';
const OP = 'a3000000-0000-4000-8000-000000000001';
const uuid = n => 'a4000000-0000-4000-8000-' + String(n).padStart(12, '0');
const movement = (id, amountCents, updatedAt) => ({
  id, kind: 'gasto', amountCents, date: '2026-12-17', accountId: 'banco',
  category: 'Otros', note: id, updatedAt,
});
function stateWith(rows = [], tombstones = []) {
  const st = emptyState();
  st.onboarded = true;
  st.movements = rows;
  if (tombstones.length) st.tombstones = tombstones;
  return st;
}
const conflict = () => Object.assign(new Error('AINE_SNAPSHOT_CONFLICT'), { code: 'P0001' });
const epochChanged = () => Object.assign(new Error('AINE_EPOCH_CHANGED'), { code: 'P0001' });

async function harness({ remoteState = stateWith([movement('remote', -200, 20)]),
  remoteVersion = 9, remoteEpoch = 3, remoteBatches = [], snapshotExists = true, remoteLedgerVersion = null,
  localState = stateWith([movement('local', -100, 10)]), commitImpl = null } = {}) {
  const session = await createE2ESession('coordinator test passphrase');
  if (typeof remoteBatches === 'function') remoteBatches = await remoteBatches(session);
  const operation = {
    kind: 'commit', id: OP, userId: USER, accountEpoch: 3, createdAt: 1000,
    expectedSnapshotVersion: 8,
    snapshot: { state: localState },
    batches: [{ batch_id: uuid(900), payload: { v: 1, ct: 'old' } }],
  };
  const rows = new Map([[OP, { operation: structuredClone(operation), state: 'pending',
    supersedesId: null, supersededBy: null, confirmedAt: null }]]);
  const calls = { commit: [], read: [], backups: [] };
  let revision = 1;
  const queue = {
    async inspect(id, userId) {
      const row = rows.get(id);
      return row && row.operation.userId === userId
        ? { operation: structuredClone(row.operation), state: row.state,
            supersedesId: row.supersedesId, supersededBy: row.supersededBy,
            confirmedAt: row.confirmedAt }
        : null;
    },
    async get(id, userId) {
      const row = rows.get(id);
      return row?.operation.userId === userId ? structuredClone(row.operation) : null;
    },
    async list(userId) {
      return [...rows.values()].filter(r => r.operation.userId === userId && r.state === 'pending')
        .sort((a, b) => a.operation.createdAt - b.operation.createdAt)
        .map(r => structuredClone(r.operation));
    },
    async enqueue(op) {
      rows.set(op.id, { operation: structuredClone(op), state: 'pending',
        supersedesId: null, supersededBy: null, confirmedAt: null });
      return { stored: true, replay: false, id: op.id };
    },
    async enqueueReplacement(op, oldId) {
      const parent = rows.get(oldId);
      if (!parent || parent.state !== 'pending') throw new Error('parent invalid');
      if (rows.has(op.id)) throw new Error('id reused');
      const used = new Set([...rows.values()].flatMap(r => r.operation.batches.map(b => b.batch_id)));
      if (op.batches.some(b => used.has(b.batch_id))) throw new Error('batch reused');
      rows.set(op.id, { operation: structuredClone(op), state: 'pending',
        supersedesId: oldId, supersededBy: null, confirmedAt: null });
      parent.state = 'superseded'; parent.supersededBy = op.id;
      return { stored: true, replay: false, id: op.id, supersedesId: oldId };
    },
    async acknowledge(id, userId) {
      let row = rows.get(id);
      if (!row || row.operation.userId !== userId) return false;
      if (row.state === 'confirmed') return true;
      if (row.state !== 'pending') return false;
      const chain = [row];
      while (row.supersedesId) {
        row = rows.get(row.supersedesId);
        if (!row) return false;
        chain.push(row);
      }
      for (const item of chain) { item.state = 'confirmed'; item.confirmedAt = 2000; }
      return true;
    },
  };
  const syncClient = { session: { user: { id: USER } }, ledger: {
    async commit(args) {
      calls.commit.push(structuredClone(args));
      if (commitImpl) return commitImpl(args, calls.commit.length);
      if (args.commitId === OP) throw conflict();
      return { ok: true, commit_id: args.commitId,
        account_epoch: args.expectedAccountEpoch, snapshot_version: remoteVersion + 1,
        ledger_version: remoteBatches.length + args.batches.length, inserted_batch_ids: args.batches.map(b => b.batch_id), snapshot_updated_at: '2026-12-18T09:00:00.000Z', replayed: false };
    },
    async read(args) {
      calls.read.push({ ...args });
      if (args.expectedAccountEpoch !== null && args.expectedAccountEpoch !== remoteEpoch)
        throw epochChanged();
      const ledgerVersion = remoteLedgerVersion ?? remoteBatches.length;
      return {
        ok: true, account_epoch: remoteEpoch, ledger_version: ledgerVersion,
        snapshot_version: remoteVersion, snapshot_exists: snapshotExists,
        snapshot: { exists: snapshotExists,
          updated_at: snapshotExists ? '2026-12-18T08:00:00.000Z' : null,
          data: snapshotExists ? { state: structuredClone(remoteState) } : null },
        through_seq: ledgerVersion, epoch_base_seq: remoteLedgerVersion === null ? 0 : ledgerVersion, next_after_seq: ledgerVersion,
        has_more: false, batches: structuredClone(remoteBatches),
      };
    },
    async reset() { throw new Error('reset no debe llamarse'); },
  } };
  let nextId = 1;
  const options = {
    queue, syncClient, userId: USER, operationId: OP, session,
    captureLocal: () => ({ state: structuredClone(localState), revision }),
    decodeSnapshot: envelope => structuredClone(envelope.state),
    encodeSnapshot: state => ({ state: structuredClone(state) }),
    persistBackups: async backup => { calls.backups.push(structuredClone(backup)); },
    createId: () => uuid(nextId++),
    createdAt: 3000,
  };
  return { session, rows, calls, queue, syncClient, options,
    bumpRevision: () => { revision++; }, operation };
}

test('receipt desconocido: replay exacto recupera recibo y no crea rebase', async () => {
  const h = await harness({ commitImpl: async args => ({
    ok: true, commit_id: args.commitId, account_epoch: 3,
    snapshot_version: 9, ledger_version: 1, inserted_batch_ids: [uuid(900)], snapshot_updated_at: '2026-12-18T09:00:00.000Z', replayed: true }) });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'completed');
  assert.equal(result.replayed, true);
  assert.equal(h.calls.commit.length, 1);
  assert.equal(h.calls.read.length, 0);
  assert.equal(h.rows.size, 1);
  assert.equal(h.rows.get(OP).state, 'confirmed');
});

test('conflicto confirmado: lee, fusiona, persiste reemplazo y envía con CAS remoto', async () => {
  const h = await harness();
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'rebased-completed');
  assert.notEqual(result.replacementId, OP);
  assert.equal(h.calls.commit.length, 2);
  assert.equal(h.calls.commit[0].commitId, OP, 'primero replay exacto');
  assert.equal(h.calls.commit[1].expectedSnapshotVersion, 9);
  assert.equal(h.calls.commit[1].expectedAccountEpoch, 3);
  assert.deepEqual(result.mergedState.movements.map(m => m.id).sort(), ['local', 'remote']);
  assert.equal(h.calls.backups.length, 1, 'copias local/remota antes de publicar');
  assert.equal(h.rows.get(OP).state, 'confirmed');
  assert.equal(h.rows.get(result.replacementId).state, 'confirmed');
  assert.equal(h.rows.get(result.replacementId).supersedesId, OP);
});

test('conflicto de fila: needs-decision y nunca publica el provisional', async () => {
  const local = stateWith([movement('same', -100, 10)]);
  const remote = stateWith([movement('same', -999, 10)]);
  const h = await harness({ localState: local, remoteState: remote });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'merge-conflicts');
  assert.equal(result.conflicts.length, 1);
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h.rows.size, 1);
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('epoch cambiado: needs-decision sin leer como conflicto ni rebasar', async () => {
  const h = await harness({ commitImpl: async () => { throw epochChanged(); } });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'epoch-changed');
  assert.equal(h.calls.read.length, 0);
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('snapshot borrado tras versión previa: decisión explícita, no resucita local', async () => {
  const h = await harness({ snapshotExists: false, remoteVersion: 10 });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'snapshot-deleted');
  assert.equal(h.calls.commit.length, 1);
  assert.equal(h.rows.size, 1);
});

test('snapshot remoto sin incremento posible: decisión con copias, sin rebase imposible', async () => {
  const h = await harness({ remoteVersion: Number.MAX_SAFE_INTEGER });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'snapshot-version-overflow');
  assert.equal(result.remote.snapshotVersion, Number.MAX_SAFE_INTEGER);
  assert.equal(h.calls.backups.length, 1, 'copias local/remota antes de pedir decisión');
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h.rows.size, 1, 'sin reemplazo durable imposible');
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('ledger remoto sin seq para tombstones nuevos: decisión sin rebase imposible', async () => {
  const local = stateWith([movement('local', -100, 10)],
    [{ c: 'movements', id: 'new-delete', at: 60 }]);
  const h = await harness({ localState: local,
    remoteLedgerVersion: Number.MAX_SAFE_INTEGER });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'ledger-version-overflow');
  assert.equal(result.remote.ledgerVersion, Number.MAX_SAFE_INTEGER);
  assert.equal(h.calls.backups.length, 1, 'copias local/remota antes de pedir decisión');
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h.rows.size, 1, 'sin reemplazo durable imposible');
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('tombstones de batches remotos impiden resucitar y no se republican', async () => {
  const batchId = uuid(901);
  const tombstone = { c: 'movements', id: 'deleted', at: 50 };
  const local = stateWith([movement('deleted', -100, 10), movement('local', -100, 10)],
    [{ c: 'movements', id: 'new-delete', at: 60 }]);
  const h = await harness({ localState: local,
    remoteState: stateWith([movement('deleted', -100, 10)]),
    remoteBatches: async session => [{ batch_id: batchId, seq: 1,
      payload: await encryptLedgerBatch(session, [tombstone],
        { userId: USER, accountEpoch: 3, batchId }) }] });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'rebased-completed');
  assert.deepEqual(result.mergedState.movements.map(m => m.id), ['local']);
  const replacement = h.rows.get(result.replacementId).operation;
  assert.equal(replacement.batches.length, 1, 'solo el tombstone nuevo viaja');
  assert.deepEqual(await decryptLedgerBatch(h.session, replacement.batches[0].payload,
    { userId: USER, accountEpoch: 3, batchId: replacement.batches[0].batch_id }),
    [{ c: 'movements', id: 'new-delete', at: 60 }]);
});

test('edición local durante lectura: captura obsoleta no encola ni envía', async () => {
  const h = await harness();
  const read = h.syncClient.ledger.read;
  h.syncClient.ledger.read = async args => { const page = await read(args); h.bumpRevision(); return page; };
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'stale-local');
  assert.equal(h.calls.commit.length, 1);
  assert.equal(h.rows.size, 1);
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('edición local durante enqueue: no persiste ni publica el merge obsoleto', async () => {
  const h = await harness();
  const createId = h.options.createId;
  let bumped = false;
  h.options.createId = () => {
    if (!bumped) { bumped = true; h.bumpRevision(); }
    return createId();
  };
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'stale-local');
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h.rows.size, 1, 'sin reemplazo durable');
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('cambio de sesión durante enqueue: no persiste el reemplazo', async () => {
  const h = await harness();
  const createId = h.options.createId;
  let changed = false;
  h.options.createId = () => {
    if (!changed) { changed = true; h.syncClient.session.user.id = OTHER; }
    return createId();
  };
  await assert.rejects(reconcileLedgerCommit(h.options), /AINE_QUEUE_SESSION_CHANGED/);
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h.rows.size, 1, 'sin reemplazo durable');
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('fallo de red tras persistir reemplazo: queda pending y reintento lo drena', async () => {
  let failReplacement = true;
  const h = await harness({ commitImpl: async args => {
    if (args.commitId === OP) throw conflict();
    if (failReplacement) { failReplacement = false; throw new Error('timeout'); }
    return { ok: true, commit_id: args.commitId, account_epoch: 3,
      snapshot_version: 10, ledger_version: args.batches.length, inserted_batch_ids: args.batches.map(b => b.batch_id), snapshot_updated_at: '2026-12-18T09:00:00.000Z', replayed: true };
  } });
  await assert.rejects(reconcileLedgerCommit(h.options),
    e => e.message === 'timeout' && typeof e.replacementId === 'string');
  const replacementId = [...h.rows.values()].find(r => r.supersedesId === OP).operation.id;
  assert.equal(h.rows.get(OP).state, 'superseded');
  assert.equal(h.rows.get(replacementId).state, 'pending');
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'rebased-completed');
  assert.equal(result.replacementId, replacementId);
  assert.equal(h.rows.get(OP).state, 'confirmed');
  assert.equal(h.rows.get(replacementId).state, 'confirmed');
});

test('rebase que vuelve a conflictuar: cadena A→B→C y confirmación de ancestros', async () => {
  const h = await harness();
  let replacementCommits = 0;
  h.syncClient.ledger.commit = async args => {
    h.calls.commit.push(structuredClone(args));
    if (args.commitId === OP) throw conflict();
    replacementCommits++;
    // B conflicta al enviarse y también en su replay exacto de la
    // segunda pasada; solo C (tercer envío de reemplazo) entra.
    if (replacementCommits <= 2) throw conflict();
    return { ok: true, commit_id: args.commitId, account_epoch: 3,
      snapshot_version: 10, ledger_version: args.batches.length, inserted_batch_ids: args.batches.map(b => b.batch_id), snapshot_updated_at: '2026-12-18T09:00:00.000Z', replayed: false };
  };
  const first = await reconcileLedgerCommit(h.options);
  assert.equal(first.status, 'rebased-conflict');
  const second = await reconcileLedgerCommit({ ...h.options, operationId: first.replacementId });
  assert.equal(second.status, 'rebased-completed');
  assert.equal(h.rows.size, 3);
  assert.equal(h.rows.get(second.replacementId).supersedesId, first.replacementId);
  for (const row of h.rows.values()) assert.equal(row.state, 'confirmed');
});

test('cambio de sesión durante lectura detiene sin encolar', async () => {
  const h = await harness();
  const read = h.syncClient.ledger.read;
  h.syncClient.ledger.read = async args => {
    const page = await read(args);
    h.syncClient.session = { user: { id: OTHER } };
    return page;
  };
  await assert.rejects(reconcileLedgerCommit(h.options), /SESSION_CHANGED/);
  assert.equal(h.rows.size, 1);
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('backup fallido bloquea antes de crear reemplazo', async () => {
  const h = await harness();
  h.options.persistBackups = async () => { throw new Error('sin sitio'); };
  await assert.rejects(reconcileLedgerCommit(h.options), /sin sitio/);
  assert.equal(h.calls.commit.length, 1);
  assert.equal(h.rows.size, 1);
});

test('sufijo pending ajeno bloquea sin enviar ni saltar operaciones', async () => {
  const h = await harness();
  h.rows.set(uuid(800), { operation: { kind: 'reset', id: uuid(800), userId: USER,
      accountEpoch: 3, createdAt: 2000 }, state: 'pending',
    supersedesId: null, supersededBy: null, confirmedAt: null });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'queue-suffix');
  assert.equal(h.calls.commit.length, 0);
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('recibo con versión absurda no confirma la operación', async () => {
  const h = await harness({ commitImpl: async args => ({
    ok: true, commit_id: args.commitId, account_epoch: 3,
    snapshot_version: 999, ledger_version: 0, replayed: true }) });
  await assert.rejects(reconcileLedgerCommit(h.options), /BAD_RECEIPT/);
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('recibo sin los batches insertados no confirma la operación', async () => {
  for (const inserted_batch_ids of [undefined, [], [uuid(999)]]) {
    const h = await harness({ commitImpl: async args => ({
      ok: true, commit_id: args.commitId, account_epoch: 3,
      snapshot_version: 9, ledger_version: 1, inserted_batch_ids, replayed: true }) });
    await assert.rejects(reconcileLedgerCommit(h.options), /BAD_RECEIPT/);
    assert.equal(h.rows.get(OP).state, 'pending');
  }
});

test('recibo con ledger_version imposible o sin snapshot_updated_at no confirma', async () => {
  for (const receipt of [
    { ledger_version: 0, snapshot_updated_at: '2026-12-18T09:00:00.000Z' },
    { ledger_version: 1 },
    { ledger_version: 1, snapshot_updated_at: 'no-es-una-fecha' },
    { ledger_version: 1, snapshot_updated_at: '2026-02-30T09:00:00.000Z' },
    { ledger_version: 1, snapshot_updated_at: '2026-12-18T24:00:00.000Z' },
    { ledger_version: 1, snapshot_updated_at: '2026-12-18T09:00:00+16:00' },
    { ledger_version: 1, snapshot_updated_at: '2026-12-18T09:00:00.1234567Z' },
    { ledger_version: 1, snapshot_updated_at: '2026-12-18T09:00:00+01:99' },
    { ledger_version: 1, snapshot_updated_at: '0000-12-18T09:00:00Z' },
  ]) {
    const h = await harness({ commitImpl: async args => ({
      ok: true, commit_id: args.commitId, account_epoch: 3,
      snapshot_version: 9, inserted_batch_ids: args.batches.map(b => b.batch_id),
      replayed: true, ...receipt }) });
    await assert.rejects(reconcileLedgerCommit(h.options), /BAD_RECEIPT/);
    assert.equal(h.rows.get(OP).state, 'pending');
  }
});

test('merged igual a remoto termina con reemplazo CAS, sin padre zombi', async () => {
  const remote = stateWith([movement('same', -100, 20)]);
  const h = await harness({ localState: structuredClone(remote), remoteState: remote });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'rebased-completed');
  assert.equal(h.rows.get(OP).state, 'confirmed');
  assert.equal(h.rows.get(result.replacementId).state, 'confirmed');
});

test('dos coordinadores rebasing el mismo padre: el perdedor sigue al hijo ganador', async () => {
  const h = await harness();
  const winnerId = uuid(700);
  const enqueueReplacement = h.queue.enqueueReplacement;
  h.queue.enqueueReplacement = async (op, oldId) => {
    // Otra pestaña ganó entre nuestro merge y la supersesión atómica:
    // su hijo ya es el único pending y el padre quedó superseded.
    const parent = h.rows.get(oldId);
    h.rows.set(winnerId, { operation: { ...structuredClone(op), id: winnerId,
        batches: [{ batch_id: uuid(701), payload: { v: 1, ct: 'winner' } }] },
      state: 'pending', supersedesId: oldId, supersededBy: null, confirmedAt: null });
    parent.state = 'superseded'; parent.supersededBy = winnerId;
    throw new Error('AINE_QUEUE_SUPERSESSION_PARENT_INVALID: el commit anterior no puede sustituirse.');
  };
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'rebased-completed');
  assert.equal(result.replacementId, winnerId);
  assert.equal(result.recovered, true);
  assert.equal(h.rows.get(OP).state, 'confirmed');
  assert.equal(h.rows.get(winnerId).state, 'confirmed');
  assert.equal(h.rows.size, 2, 'el perdedor no crea un segundo hijo');
});

test('descendiente superseded que conflicta al drenar devuelve rebased-conflict', async () => {
  const h = await harness();
  const childId = uuid(710);
  const parent = h.rows.get(OP);
  parent.state = 'superseded'; parent.supersededBy = childId;
  h.rows.set(childId, { operation: { ...structuredClone(parent.operation), id: childId,
      createdAt: 2000, expectedSnapshotVersion: 9,
      batches: [{ batch_id: uuid(711), payload: { v: 1, ct: 'child' } }] },
    state: 'pending', supersedesId: OP, supersededBy: null, confirmedAt: null });
  h.syncClient.ledger.commit = async args => {
    h.calls.commit.push(structuredClone(args));
    throw conflict();
  };
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'rebased-conflict');
  assert.equal(result.operationId, OP);
  assert.equal(result.replacementId, childId);
  assert.equal(h.rows.get(childId).state, 'pending', 'el hijo queda para rebasar de nuevo');
});

test('E2E desactivado explícito reconcilia batches en claro sin fallback', async () => {
  const batchId = uuid(902);
  const tombstone = { c: 'movements', id: 'deleted', at: 50 };
  const local = stateWith([movement('deleted', -100, 10), movement('local', -100, 10)],
    [{ c: 'movements', id: 'new-delete', at: 60 }]);
  const h = await harness({ localState: local,
    remoteState: stateWith([movement('deleted', -100, 10)]),
    remoteBatches: [{ batch_id: batchId, seq: 1, payload: [tombstone] }] });
  const result = await reconcileLedgerCommit({ ...h.options, session: null, e2eMode: 'off' });
  assert.equal(result.status, 'rebased-completed');
  assert.deepEqual(result.mergedState.movements.map(m => m.id), ['local']);
  const replacement = h.rows.get(result.replacementId).operation;
  assert.deepEqual(replacement.batches.map(b => b.payload),
    [[{ c: 'movements', id: 'new-delete', at: 60 }]]);
});

test('E2E desactivado rechaza un sobre cifrado remoto en vez de reinterpretarlo', async () => {
  const batchId = uuid(903);
  const h = await harness({
    remoteBatches: async session => [{ batch_id: batchId, seq: 1,
      payload: await encryptLedgerBatch(session,
        [{ c: 'movements', id: 'deleted', at: 50 }],
        { userId: USER, accountEpoch: 3, batchId }) }] });
  const result = await reconcileLedgerCommit({ ...h.options, session: null, e2eMode: 'off' });
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'remote-batch-mode-mismatch');
  assert.equal(result.batchId, batchId);
  assert.equal(h.calls.backups.length, 1, 'copias persistidas antes de pedir decisión');
  assert.equal(h.rows.get(OP).state, 'pending');
  assert.equal(h.rows.size, 1, 'sin reemplazo durable');
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto; no publica rebase');
});

test('edición local durante lectura con conflicto de fila: stale-local, no decisión obsoleta', async () => {
  const local = stateWith([movement('same', -100, 10)]);
  const remote = stateWith([movement('same', -999, 10)]);
  const h = await harness({ localState: local, remoteState: remote });
  const read = h.syncClient.ledger.read;
  h.syncClient.ledger.read = async args => { const page = await read(args); h.bumpRevision(); return page; };
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'stale-local');
  assert.equal(h.calls.backups.length, 0, 'sin copias ni decisión sobre captura obsoleta');
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h.rows.size, 1);
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('edición local durante lectura con snapshot borrado: stale-local, no decisión obsoleta', async () => {
  const h = await harness({ snapshotExists: false, remoteVersion: 10 });
  const read = h.syncClient.ledger.read;
  h.syncClient.ledger.read = async args => { const page = await read(args); h.bumpRevision(); return page; };
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'stale-local');
  assert.equal(h.calls.backups.length, 0);
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('snapshot remoto de schema futuro: decisión con copias, no publica degradado', async () => {
  const remote = stateWith([movement('remote', -200, 20)]);
  remote.schemaVersion = 3;
  remote.version = 3;
  remote.futureCollection = [{ id: 'future-row' }];
  const h = await harness({ remoteState: remote });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'remote-schema-newer');
  assert.equal(result.remoteState.futureCollection[0].id, 'future-row');
  assert.equal(h.calls.backups.length, 1, 'copias local/remota antes de pedir decisión');
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto; no publica el merge degradado');
  assert.equal(h.rows.size, 1, 'sin reemplazo durable');
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('snapshot remoto con filas que normalize descartaría: decisión, no error en bucle', async () => {
  const remote = stateWith([movement('remote', -200, 20),
    { ...movement('bad', -300, 21), date: 'no-es-fecha' }]);
  const h = await harness({ remoteState: remote });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'remote-state-invalid');
  assert.equal(result.report.dropped.movements, 1);
  assert.equal(h.calls.backups.length, 1, 'copias local/remota antes de pedir decisión');
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h.rows.size, 1, 'sin reemplazo durable');
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('estado local con filas que normalize descartaría: decisión con copias, no error en bucle', async () => {
  const local = stateWith([movement('local', -100, 10),
    { ...movement('bad', -300, 21), date: 'no-es-fecha' }]);
  const h = await harness({ localState: local });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'local-state-invalid');
  assert.equal(result.report.dropped.movements, 1);
  assert.equal(result.localState.movements.length, 2, 'la copia local es el estado exacto capturado');
  assert.equal(h.calls.backups.length, 1, 'copias local/remota antes de pedir decisión');
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto; no publica merge perdiendo la fila');
  assert.equal(h.rows.size, 1, 'sin reemplazo durable');
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('estado local de schema futuro o no-objeto: decisión, no merge degradado ni vacío', async () => {
  const future = stateWith([movement('local', -100, 10)]);
  future.schemaVersion = 3;
  future.version = 3;
  future.futureCollection = [{ id: 'future-row' }];
  const h = await harness({ localState: future });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'local-schema-newer');
  assert.equal(result.localState.futureCollection[0].id, 'future-row');
  assert.equal(h.calls.backups.length, 1);
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h.rows.size, 1);
  assert.equal(h.rows.get(OP).state, 'pending');

  const h2 = await harness();
  h2.options.captureLocal = () => ({ state: null, revision: 1 });
  const result2 = await reconcileLedgerCommit(h2.options);
  assert.equal(result2.status, 'needs-decision');
  assert.equal(result2.reason, 'local-state-invalid');
  assert.equal(result2.localState, null);
  assert.equal(h2.calls.backups.length, 1);
  assert.equal(h2.calls.commit.length, 1, 'no publica el remoto como si local estuviera vacío');
  assert.equal(h2.rows.size, 1);
  assert.equal(h2.rows.get(OP).state, 'pending');
});

test('snapshot remoto indescifrable: decisión con copias, no error en bucle', async () => {
  const h = await harness();
  h.options.decodeSnapshot = () => { throw new Error('AINE_E2E_DECRYPT_FAILED'); };
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'remote-snapshot-undecodable');
  assert.equal(h.calls.backups.length, 1, 'copias antes de pedir decisión');
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h.rows.size, 1, 'sin reemplazo durable');
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('batch remoto indescifrable: decisión con copias, no error en bucle', async () => {
  const h = await harness({ remoteBatches: [{ batch_id: uuid(901), seq: 1,
    payload: { v: 1, ct: 'corrupto' } }] });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'remote-batch-undecodable');
  assert.equal(result.batchId, uuid(901));
  assert.equal(h.calls.backups.length, 1, 'copias antes de pedir decisión');
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h.rows.size, 1, 'sin reemplazo durable');
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('snapshot fusionado sobre límite RPC: decisión con copias, no error en bucle', async () => {
  const h = await harness();
  h.options.encodeSnapshot = () => ({ blob: 'x'.repeat(5 * 1024 * 1024 + 1) });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'snapshot-too-large');
  assert.equal(h.calls.backups.length, 1, 'copias antes de pedir decisión');
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h.rows.size, 1, 'sin reemplazo durable imposible');
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('snapshot codificado que jsonb rechaza: decisión con copias, no error en bucle', async () => {
  for (const encodeSnapshot of [
    () => ({ blob: 'a\u0000b' }),
    () => ({ blob: 'a\ud800b' }),
    () => 'no-es-objeto',
    () => { let deep = {}; let cursor = deep;
      for (let i = 0; i < 150; i++) { cursor.next = {}; cursor = cursor.next; }
      return deep; },
  ]) {
    const h = await harness();
    h.options.encodeSnapshot = encodeSnapshot;
    const result = await reconcileLedgerCommit(h.options);
    assert.equal(result.status, 'needs-decision');
    assert.equal(result.reason, 'snapshot-invalid');
    assert.equal(h.calls.backups.length, 1, 'copias antes de pedir decisión');
    assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
    assert.equal(h.rows.size, 1, 'sin reemplazo durable imposible');
    assert.equal(h.rows.get(OP).state, 'pending');
  }
});

test('batches fusionados sobre límite RPC: decisión con copias, no error en bucle', async () => {
  const local = stateWith([movement('local', -100, 10)],
    [{ c: 'movements', id: 'new-delete', at: 60 }]);
  const h = await harness({ localState: local });
  h.options.limits = { maxTotalBytes: 1 };
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'batch-too-large');
  assert.equal(h.calls.backups.length, 1, 'copias antes de pedir decisión');
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h.rows.size, 1, 'sin reemplazo durable imposible');
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('lectura remota incoherente o sobre límite: decisión con copia local, no error en bucle', async () => {
  const h = await harness();
  const read = h.syncClient.ledger.read;
  h.syncClient.ledger.read = async args => {
    const page = await read(args);
    // through_seq declara 3 lotes pero la página viene vacía y cerrada:
    // aceptarla perdería tombstones; lanzarla en cada pasada no deja salida.
    return { ...page, ledger_version: 3, through_seq: 3, next_after_seq: 0,
      has_more: false, batches: [] };
  };
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'remote-read-invalid');
  assert.equal(h.calls.backups.length, 1, 'copia local antes de pedir decisión');
  assert.equal(h.calls.backups[0].remoteState, null, 'sin captura remota parcial que respaldar');
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h.rows.size, 1, 'sin reemplazo durable');
  assert.equal(h.rows.get(OP).state, 'pending');

  const batchId = uuid(904);
  const h2 = await harness({ remoteBatches: [{ batch_id: batchId, seq: 1,
    payload: { v: 1, ct: 'x' } }] });
  const result2 = await reconcileLedgerCommit(
    { ...h2.options, readOptions: { maxBatches: 0 } });
  assert.equal(result2.status, 'needs-decision');
  assert.equal(result2.reason, 'remote-read-limit');
  assert.equal(h2.calls.backups.length, 1);
  assert.equal(h2.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h2.rows.size, 1, 'sin reemplazo durable');
  assert.equal(h2.rows.get(OP).state, 'pending');

  // Captura local obsoleta durante la lectura fallida: stale-local,
  // sin copias ni decisión apoyada en datos ya superados.
  const h3 = await harness();
  const read3 = h3.syncClient.ledger.read;
  h3.syncClient.ledger.read = async args => {
    const page = await read3(args);
    h3.bumpRevision();
    return { ...page, ledger_version: 3, through_seq: 3, next_after_seq: 0,
      has_more: false, batches: [] };
  };
  const result3 = await reconcileLedgerCommit(h3.options);
  assert.equal(result3.status, 'stale-local');
  assert.equal(h3.calls.backups.length, 0);
  assert.equal(h3.rows.get(OP).state, 'pending');
});

test('tombstone inválido en snapshot remoto: decisión con copias, no error en bucle', async () => {
  const remote = stateWith([movement('remote', -200, 20)],
    [{ c: 'movements', id: 'x'.repeat(513), at: 50 }]);
  const h = await harness({ remoteState: remote });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'remote-tombstones-invalid');
  assert.equal(h.calls.backups.length, 1, 'copias antes de pedir decisión');
  assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
  assert.equal(h.rows.size, 1, 'sin reemplazo durable');
  assert.equal(h.rows.get(OP).state, 'pending');
});

test('tombstone inválido en estado local: decisión con copias, no error en bucle', async () => {
  // Id sobre el límite del contrato y id que jsonb rechaza siempre
  // (\u0000): ambos deben pedir decisión, no lanzar en cada pasada.
  for (const id of ['x'.repeat(513), 'a\u0000b', 'a\ud800b']) {
    const local = stateWith([movement('local', -100, 10)],
      [{ c: 'movements', id, at: 50 }]);
    const h = await harness({ localState: local });
    const result = await reconcileLedgerCommit(h.options);
    assert.equal(result.status, 'needs-decision');
    assert.equal(result.reason, 'local-tombstones-invalid');
    assert.equal(h.calls.backups.length, 1, 'copias antes de pedir decisión');
    assert.equal(h.calls.commit.length, 1, 'solo replay exacto');
    assert.equal(h.rows.size, 1, 'sin reemplazo durable');
    assert.equal(h.rows.get(OP).state, 'pending');
  }
});

test('token RPC permanente en replay: decisión, no error en bucle', async () => {
  for (const [token, reason] of [
    ['AINE_COMMIT_ID_REUSED', 'commit-id-reused'],
    ['AINE_BATCH_ID_REUSED', 'batch-id-reused'],
    ['AINE_BATCH_ALREADY_COMMITTED', 'batch-already-committed'],
    ['AINE_PAYLOAD_TOO_LARGE', 'payload-too-large'],
    ['AINE_INVALID_COMMIT', 'invalid-operation'],
    ['AINE_SYNC_NOT_PROVISIONED', 'not-provisioned'],
    ['AINE_COUNTER_OVERFLOW', 'counter-overflow'],
    ['AINE_SYNC_INVARIANT_BROKEN', 'sync-invariant-broken'],
  ]) {
    const h = await harness({ commitImpl: async () => {
      throw Object.assign(new Error(token), { code: 'P0001' });
    } });
    const result = await reconcileLedgerCommit(h.options);
    assert.equal(result.status, 'needs-decision', token);
    assert.equal(result.reason, reason, token);
    assert.equal(result.token, token);
    assert.equal(h.calls.read.length, 0, token);
    assert.equal(h.rows.size, 1, token);
    assert.equal(h.rows.get(OP).state, 'pending', token);
  }
});

test('token RPC permanente al drenar reemplazo: decisión con replacementId', async () => {
  const h = await harness({ commitImpl: async (args, n) => {
    if (n === 1) throw conflict();
    throw Object.assign(new Error('AINE_PAYLOAD_TOO_LARGE'), { code: 'P0001' });
  } });
  const result = await reconcileLedgerCommit(h.options);
  assert.equal(result.status, 'needs-decision');
  assert.equal(result.reason, 'payload-too-large');
  assert.ok(result.replacementId);
  assert.equal(h.rows.get(OP).state, 'superseded');
  assert.equal(h.rows.get(result.replacementId).state, 'pending');
  // Siguiente pasada sigue la cadena y tampoco lanza en bucle.
  const again = await reconcileLedgerCommit(h.options);
  assert.equal(again.status, 'needs-decision');
  assert.equal(again.reason, 'payload-too-large');
  assert.equal(again.replacementId, result.replacementId);
});
