import test from 'node:test';
import assert from 'node:assert/strict';
import { createE2ESession, decryptLedgerBatch } from '../crypto.js';
import { enqueueLedgerCommit } from '../experimental/ledger-commit.js';

const USER = '91000000-0000-4000-8000-000000000001';
const row = (c, id, at) => ({ c, id, at });
function ids() {
  let n = 1;
  return () => '92000000-0000-4000-8000-' + String(n++).padStart(12, '0');
}
function queueHarness() {
  const records = [];
  return {
    records,
    queue: { async enqueue(operation) {
      records.push(structuredClone(operation));
      return { stored: true, replay: false, id: operation.id };
    } },
  };
}

test('construye commit, cifra solo tombstones nuevos y persiste antes de cualquier envío', async () => {
  const session = await createE2ESession('commit queue integration passphrase');
  const h = queueHarness();
  const snapshot = { v: 1, purpose: 'aine-e2e', salt: 'snapshot-salt', iv: 'iv', ct: 'ciphertext' };
  const remote = [row('movements', 'deleted-old', 10)];
  const merged = [
    row('movements', 'deleted-old', 10),
    row('accounts', 'deleted-new', 20),
  ];
  const result = await enqueueLedgerCommit({
    queue: h.queue, session, userId: USER, activeUserId: USER, accountEpoch: 5,
    expectedSnapshotVersion: 12, snapshot,
    remoteTombstones: remote, mergedTombstones: merged,
    createId: ids(), createdAt: 1797500000000,
  });

  assert.deepEqual(result, {
    stored: true, replay: false, id: '92000000-0000-4000-8000-000000000001',
    batchCount: 1, tombstoneCount: 1,
  });
  assert.equal(h.records.length, 1);
  const operation = h.records[0];
  assert.equal(operation.kind, 'commit');
  assert.deepEqual(operation.snapshot, snapshot);
  assert.equal(operation.expectedSnapshotVersion, 12);
  assert.equal(operation.batches.length, 1);
  assert.deepEqual(await decryptLedgerBatch(session, operation.batches[0].payload, {
    userId: USER, accountEpoch: 5, batchId: operation.batches[0].batch_id,
  }), [row('accounts', 'deleted-new', 20)]);
});

test('un commit sin tombstones persiste snapshot con batches vacíos', async () => {
  const session = await createE2ESession('empty batch integration passphrase');
  const h = queueHarness();
  const result = await enqueueLedgerCommit({
    queue: h.queue, session, userId: USER, activeUserId: USER, accountEpoch: 2,
    expectedSnapshotVersion: 0, snapshot: { v: 1, ct: 'opaque' },
    remoteTombstones: [], mergedTombstones: [],
    createId: ids(), createdAt: 1,
  });
  assert.equal(result.batchCount, 0);
  assert.deepEqual(h.records[0].batches, []);
});

test('no persiste si la sesión pertenece a otra cuenta', async () => {
  const session = await createE2ESession('wrong account integration passphrase');
  const h = queueHarness();
  await assert.rejects(enqueueLedgerCommit({
    queue: h.queue, session, userId: USER,
    activeUserId: '93000000-0000-4000-8000-000000000001', accountEpoch: 1, expectedSnapshotVersion: 0,
    snapshot: { v: 1, ct: 'opaque' }, remoteTombstones: [], mergedTombstones: [],
    createId: ids(),
  }), /sesión no coincide/);
  assert.equal(h.records.length, 0);
});

test('rechaza UUID inválido y no deja operación parcial en cola', async () => {
  const session = await createE2ESession('invalid id integration passphrase');
  const h = queueHarness();
  await assert.rejects(enqueueLedgerCommit({
    queue: h.queue, session, userId: USER, activeUserId: USER, accountEpoch: 1,
    expectedSnapshotVersion: 0, snapshot: { v: 1, ct: 'opaque' },
    remoteTombstones: [], mergedTombstones: [], createId: () => 'not-a-uuid',
  }), /UUID/);
  assert.equal(h.records.length, 0);
});

test('no persiste un commit cuya versión de snapshot no puede incrementarse', async () => {
  const h = queueHarness();
  // El head limita snapshot_version a MAX_SAFE_INTEGER y la RPC lo
  // incrementa exactamente una vez: esperar ese valor deja una
  // operación durable que el servidor rechazará en cada reintento.
  await assert.rejects(enqueueLedgerCommit({
    queue: h.queue, session: null, e2eMode: 'off', userId: USER, activeUserId: USER,
    accountEpoch: 1, expectedSnapshotVersion: Number.MAX_SAFE_INTEGER,
    snapshot: { movements: [] }, remoteTombstones: [], mergedTombstones: [],
    createId: ids(), createdAt: 1,
  }), /Versión de snapshot inválida/);
  assert.equal(h.records.length, 0);
});

test('no persiste batches si ledger_version remoto no puede avanzar', async () => {
  const h = queueHarness();
  await assert.rejects(enqueueLedgerCommit({
    queue: h.queue, session: null, e2eMode: 'off', userId: USER, activeUserId: USER,
    accountEpoch: 1, expectedSnapshotVersion: 12,
    remoteLedgerVersion: Number.MAX_SAFE_INTEGER,
    snapshot: { movements: [] }, remoteTombstones: [],
    mergedTombstones: [row('accounts', 'deleted-new', 20)],
    createId: ids(), createdAt: 1,
  }), /AINE_LEDGER_VERSION_OVERFLOW/);
  assert.equal(h.records.length, 0);
  const result = await enqueueLedgerCommit({
    queue: h.queue, session: null, e2eMode: 'off', userId: USER, activeUserId: USER,
    accountEpoch: 1, expectedSnapshotVersion: 12,
    remoteLedgerVersion: Number.MAX_SAFE_INTEGER,
    snapshot: { movements: [] }, remoteTombstones: [], mergedTombstones: [],
    createId: ids(), createdAt: 1,
  });
  assert.equal(result.batchCount, 0, 'sin batches no hace falta avanzar ledger_version');
});

test('E2E desactivado explícito persiste batches en claro normalizados', async () => {
  const h = queueHarness();
  const result = await enqueueLedgerCommit({
    queue: h.queue, session: null, e2eMode: 'off', userId: USER, activeUserId: USER,
    accountEpoch: 5, expectedSnapshotVersion: 12, snapshot: { movements: [] },
    remoteTombstones: [row('movements', 'deleted-old', 10)],
    mergedTombstones: [
      row('movements', 'deleted-old', 10),
      row('accounts', 'deleted-new', 20),
    ],
    createId: ids(), createdAt: 1797500000000,
  });
  assert.equal(result.batchCount, 1);
  assert.deepEqual(h.records[0].batches[0].payload, [row('accounts', 'deleted-new', 20)]);
});

test('E2E desactivado no acepta una sesión cifrada contradictoria', async () => {
  const session = await createE2ESession('contradictory e2e mode passphrase');
  const h = queueHarness();
  await assert.rejects(enqueueLedgerCommit({
    queue: h.queue, session, e2eMode: 'off', userId: USER, activeUserId: USER,
    accountEpoch: 5, expectedSnapshotVersion: 12, snapshot: { movements: [] },
    remoteTombstones: [], mergedTombstones: [row('accounts', 'deleted-new', 20)],
    createId: ids(), createdAt: 1797500000000,
  }), /E2E.*contradict|modo E2E/i);
  assert.equal(h.records.length, 0);
});
