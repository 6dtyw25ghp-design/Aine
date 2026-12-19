import test from 'node:test';
import { createE2ESession, encryptLedgerBatch, decryptLedgerBatch } from '../crypto.js';
import assert from 'node:assert/strict';
import {
  LEDGER_BATCH_LIMITS, diffLedgerTombstones, fragmentLedgerTombstones,
  postgresJsonbTextBytes, assertLedgerBatchPayload, validateLedgerBatchPayloads,
  prepareLedgerBatches,
} from '../experimental/ledger-batches.js';

const row = (c, id, at) => ({ c, id, at });

test('delta incremental omite tombstones ya confirmados y conserva el timestamp más nuevo', () => {
  const remote = [row('movements', 'gone-a', 10), row('accounts', 'gone-b', 50)];
  const merged = [
    row('accounts', 'gone-b', 40),
    row('movements', 'gone-a', 10),
    row('movements', 'gone-c', 20),
    row('movements', 'gone-a', 30),
  ];
  assert.deepEqual(diffLedgerTombstones(remote, merged), [
    row('movements', 'gone-a', 30),
    row('movements', 'gone-c', 20),
  ]);
});

test('delta es estable ante orden de entrada y deduplica por colección e ID', () => {
  const a = [row('movements', 'b', 2), row('accounts', 'a', 3), row('movements', 'b', 4)];
  assert.deepEqual(diffLedgerTombstones([], a), diffLedgerTombstones([], [...a].reverse()));
  assert.deepEqual(diffLedgerTombstones([], a), [
    row('accounts', 'a', 3), row('movements', 'b', 4),
  ]);
});

test('claves de shifts y bote usan la fecha como identidad', () => {
  const remote = [row('shifts', '2026-12-01', 10), row('bote', '2026-12-02', 20)];
  const merged = [
    row('shifts', '2026-12-01', 10),
    row('bote', '2026-12-02', 21),
    row('shifts', '2026-12-03', 30),
  ];
  assert.deepEqual(diffLedgerTombstones(remote, merged), [
    row('bote', '2026-12-02', 21),
    row('shifts', '2026-12-03', 30),
  ]);
});

test('fragmentación ordenada y determinista respeta límites por payload', () => {
  const tombstones = Array.from({ length: 40 }, (_, i) =>
    row('movements', String(i).padStart(3, '0') + '-x'.repeat(20), i + 1));
  const options = { maxBatchBytes: 220, maxTotalBytes: 10000, maxBatches: 40 };
  const batches = fragmentLedgerTombstones(tombstones, options);
  assert.ok(batches.length > 1);
  assert.deepEqual(fragmentLedgerTombstones([...tombstones].reverse(), options), batches);
  for (const batch of batches) assert.ok(postgresJsonbTextBytes(batch) <= 220);
  assert.deepEqual(batches.flat(), tombstones);
});

test('límites exactos por batch se aceptan y un byte menos se rechaza/fragmenta', () => {
  const payload = [row('movements', 'x', 1)];
  const exact = postgresJsonbTextBytes(payload);
  assert.equal(assertLedgerBatchPayload(payload, { maxBatchBytes: exact }), exact);
  assert.throws(() => assertLedgerBatchPayload(payload, { maxBatchBytes: exact - 1 }), /supera/);
  assert.deepEqual(fragmentLedgerTombstones(payload, {
    maxBatchBytes: exact, maxTotalBytes: exact, maxBatches: 1,
  }), [payload]);
});

test('tombstone individual mayor que límite, demasiados batches o total excesivo fallan cerrado', () => {
  assert.throws(() => fragmentLedgerTombstones([row('movements', 'x'.repeat(200), 1)], {
    maxBatchBytes: 100, maxTotalBytes: 1000, maxBatches: 10,
  }), /individual/);
  assert.throws(() => fragmentLedgerTombstones([
    row('movements', 'a'.repeat(20), 1), row('movements', 'b'.repeat(20), 2),
  ], { maxBatchBytes: 60, maxTotalBytes: 1000, maxBatches: 1 }), /número/);
  assert.throws(() => fragmentLedgerTombstones([
    row('movements', 'a'.repeat(20), 1), row('movements', 'b'.repeat(20), 2),
  ], { maxBatchBytes: 100, maxTotalBytes: 1, maxBatches: 10 }), /tamaño total/);
});

test('listas vacías producen cero batches y el validador comprueba límites acumulados', () => {
  assert.deepEqual(fragmentLedgerTombstones([]), []);
  assert.deepEqual(validateLedgerBatchPayloads([]), { sizes: [], totalBytes: 0 });
  assert.throws(() => validateLedgerBatchPayloads([[row('movements', 'a', 1)]], {
    maxBatchBytes: 1,
  }), /supera/);
  assert.throws(() => assertLedgerBatchPayload('not-an-object'), /object o array/);
});

test('el contador usa bytes UTF-8 y la representación jsonb con separadores', () => {
  const payload = [{ id: 'á', at: 1 }];
  assert.ok(postgresJsonbTextBytes(payload) > new TextEncoder().encode(JSON.stringify(payload)).length);
  assert.equal(postgresJsonbTextBytes('á'), 4);
  assert.throws(() => postgresJsonbTextBytes({ value: undefined }));
});

test('el contador expande la notación exponencial como numeric de PostgreSQL', () => {
  // JSON.stringify(1e21) es "1e+21", pero jsonb::text emite el numeric
  // expandido; medir el exponente aceptaría payloads que la RPC rechaza.
  assert.equal(postgresJsonbTextBytes({ v: 1e21 }),
    '{"v": 1000000000000000000000}'.length);
  assert.equal(postgresJsonbTextBytes({ v: 1.23e-7 }),
    '{"v": 0.000000123}'.length);
  assert.equal(postgresJsonbTextBytes({ v: -1.5e25 }),
    '{"v": -15000000000000000000000000}'.length);
});

test('el contador rechaza anidamiento excesivo en vez de agotar la pila', () => {
  // Un payload anidado miles de niveles se mediría por recursión hasta
  // RangeError, y jsonb/el otro aparato pueden rechazarlo siempre.
  let deep = [];
  let cursor = deep;
  for (let i = 0; i < 1000; i++) { const next = []; cursor.push(next); cursor = next; }
  assert.throws(() => postgresJsonbTextBytes(deep), /profundidad/);
  assert.throws(() => assertLedgerBatchPayload({ a: deep }), /profundidad/);
});

test('límites predeterminados coinciden con la RPC del ledger', () => {
  assert.deepEqual(LEDGER_BATCH_LIMITS, {
    maxBatchBytes: 262144, maxTotalBytes: 2097152, maxBatches: 100,
  });
});


test('preparación cifra primero y subdivide cuando el sobre supera el límite RPC', async () => {
  let next = 1;
  const ids = [];
  const tombstones = [row('movements', 'a', 1), row('movements', 'b', 2),
    row('movements', 'c', 3), row('movements', 'd', 4)];
  const batches = await prepareLedgerBatches(tombstones, {
    createBatchId: () => {
      const id = '81000000-0000-4000-8000-' + String(next++).padStart(12, '0');
      ids.push(id);
      return id;
    },
    encryptBatch: async (items, batchId) => ({
      v: 1, purpose: 'aine-ledger-batch-v1', batchId,
      ct: 'x'.repeat(items.length * 100),
    }),
    limits: { maxBatchBytes: 220, maxTotalBytes: 2000, maxBatches: 10 },
  });
  assert.equal(batches.length, 4);
  assert.equal(new Set(batches.map(x => x.batch_id)).size, 4);
  assert.ok(batches.every(x => postgresJsonbTextBytes(x.payload) <= 220));
  assert.deepEqual(batches.map(x => x.payload.ct.length), [100, 100, 100, 100]);
  assert.ok(ids.length > batches.length, 'se descartaron sobres demasiado grandes antes de persistir');
});

test('preparación falla cerrada si ni un tombstone cabe cifrado', async () => {
  await assert.rejects(prepareLedgerBatches([row('movements', 'a', 1)], {
    createBatchId: () => '82000000-0000-4000-8000-000000000001',
    encryptBatch: async () => ({ ct: 'x'.repeat(500) }),
    limits: { maxBatchBytes: 100, maxTotalBytes: 1000, maxBatches: 10 },
  }), /supera el límite/);
});

test('preparación rechaza IDs de batch repetidos', async () => {
  await assert.rejects(prepareLedgerBatches([
    row('movements', 'a', 1), row('movements', 'b', 2),
  ], {
    createBatchId: () => '83000000-0000-4000-8000-000000000001',
    encryptBatch: async items => ({ ct: 'x'.repeat(items.length * 200) }),
    limits: { maxBatchBytes: 220, maxTotalBytes: 1000, maxBatches: 10 },
  }), /UUID únicos/);
  // PostgreSQL compara UUID sin distinguir capitalización: el mismo ID
  // en mayúsculas no es un batch nuevo.
  const ids = ['83000000-0000-4000-8000-00000000000b',
    '83000000-0000-4000-8000-00000000000a',
    '83000000-0000-4000-8000-00000000000A'];
  await assert.rejects(prepareLedgerBatches([
    row('movements', 'a', 1), row('movements', 'b', 2),
  ], {
    createBatchId: () => ids.shift(),
    encryptBatch: async items => ({ ct: 'x'.repeat(items.length * 200) }),
    limits: { maxBatchBytes: 220, maxTotalBytes: 1000, maxBatches: 10 },
  }), /UUID únicos/);
});


test('preparación integrada produce sobres E2E descifrables y ligados a cada batch_id', async () => {
  const session = await createE2ESession('ledger batch integration test passphrase');
  const userId = '84000000-0000-4000-8000-000000000001';
  const base = { userId, accountEpoch: 7 };
  let next = 1;
  const source = [row('movements', 'private-a', 10), row('accounts', 'private-b', 20)];
  const batches = await prepareLedgerBatches(source, {
    createBatchId: () => '85000000-0000-4000-8000-' + String(next++).padStart(12, '0'),
    encryptBatch: (items, batchId) => encryptLedgerBatch(session, items, { ...base, batchId }),
  });
  assert.equal(batches.length, 1);
  assert.equal(batches[0].payload.purpose, 'aine-ledger-batch-v1');
  assert.deepEqual(await decryptLedgerBatch(session, batches[0].payload, {
    ...base, batchId: batches[0].batch_id,
  }), [source[1], source[0]]);
  await assert.rejects(() => decryptLedgerBatch(session, batches[0].payload, {
    ...base, accountEpoch: 8, batchId: batches[0].batch_id,
  }));
});

test('preparación canonicaliza batch_id antes de cifrar y persistir', async () => {
  let encryptedWith = null;
  const batches = await prepareLedgerBatches([row('movements', 'a', 1)], {
    createBatchId: () => '85000000-0000-4000-8000-00000000000A',
    encryptBatch: async (items, batchId) => {
      encryptedWith = batchId;
      return { v: 1, purpose: 'aine-ledger-batch-v1', ct: 'x' };
    },
  });
  assert.equal(encryptedWith, '85000000-0000-4000-8000-00000000000a');
  assert.equal(batches[0].batch_id, encryptedWith);
});
