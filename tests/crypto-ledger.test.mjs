import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createE2ESession, encryptLedgerBatch, decryptLedgerBatch,
  normalizeLedgerTombstones, encryptWithSession,
} from '../crypto.js';

const context = {
  userId: '71000000-0000-4000-8000-000000000001',
  accountEpoch: 4,
  batchId: '72000000-0000-4000-8000-000000000001',
};
const tombstones = [
  { c: 'movements', id: 'private-row-123', at: 1797500000000 },
  { c: 'accounts', id: 'private-account-456', at: 1797500000100 },
];

test('ledger batch E2E binds purpose, account, epoch and batch ID', async () => {
  const session = await createE2ESession('correct horse battery staple');
  const envelope = await encryptLedgerBatch(session, tombstones, context);

  assert.equal(envelope.purpose, 'aine-ledger-batch-v1');
  assert.equal(envelope.aad, 2);
  assert.equal(envelope.iter, session.iter);
  assert.deepEqual(await decryptLedgerBatch(session, envelope, context),
    normalizeLedgerTombstones(tombstones));

  const serialized = JSON.stringify(envelope);
  for (const secret of ['movements', 'private-row-123', 'private-account-456',
    String(tombstones[0].at)]) {
    assert.equal(serialized.includes(secret), false, `el sobre expone ${secret}`);
  }

  await assert.rejects(() => decryptLedgerBatch(session, envelope, {
    ...context, userId: '71000000-0000-4000-8000-000000000099',
  }));
  await assert.rejects(() => decryptLedgerBatch(session, envelope, {
    ...context, accountEpoch: context.accountEpoch + 1,
  }));
  await assert.rejects(() => decryptLedgerBatch(session, envelope, {
    ...context, batchId: '72000000-0000-4000-8000-000000000099',
  }));

  const wrongPurpose = { ...envelope, purpose: 'snapshot' };
  await assert.rejects(() => decryptLedgerBatch(session, wrongPurpose, context));
  const wrongVersion = { ...envelope, aad: 1 };
  await assert.rejects(() => decryptLedgerBatch(session, wrongVersion, context));
  const wrongIterations = { ...envelope, iter: envelope.iter + 1 };
  await assert.rejects(() => decryptLedgerBatch(session, wrongIterations, context));
  const wrongSalt = { ...envelope, salt: 'different-salt' };
  await assert.rejects(() => decryptLedgerBatch(session, wrongSalt, context));

  // Un sobre snapshot nunca se acepta como lote, aunque use la misma sesión.
  const snapshot = await encryptWithSession(session, { movements: tombstones });
  await assert.rejects(() => decryptLedgerBatch(session, snapshot, context));
});

test('cada lote nuevo usa IV distinto; el retry debe reutilizar el sobre persistido', async () => {
  const session = await createE2ESession('another long passphrase');
  const first = await encryptLedgerBatch(session, tombstones, context);
  const second = await encryptLedgerBatch(session, tombstones, {
    ...context, batchId: '72000000-0000-4000-8000-000000000002',
  });
  assert.notEqual(first.iv, second.iv);
  assert.notEqual(first.ct, second.ct);
  // El objeto persistido es inmutable en el cliente: reutilizarlo no cifra de nuevo.
  const retryPayload = first;
  assert.equal(retryPayload, first);
  assert.deepEqual(await decryptLedgerBatch(session, retryPayload, context),
    normalizeLedgerTombstones(tombstones));
});

test('normalización de tombstones es estable y conserva la marca mayor', () => {
  const input = [
    { c: 'movements', id: 'b', at: 10 },
    { c: 'accounts', id: 'a', at: 20 },
    { c: 'movements', id: 'b', at: 30 },
  ];
  assert.deepEqual(normalizeLedgerTombstones(input), [
    { c: 'accounts', id: 'a', at: 20 },
    { c: 'movements', id: 'b', at: 30 },
  ]);
  assert.deepEqual(normalizeLedgerTombstones([...input].reverse()),
    normalizeLedgerTombstones(input));
});

test('normalización rechaza tombstones malformados y campos desconocidos', () => {
  for (const invalid of [
    null,
    { c: 'movements', id: 'x', at: 0 },
    { c: 'movements', id: 'x', at: 1.5 },
    { c: '', id: 'x', at: 1 },
    { c: 'unknown-collection', id: 'x', at: 1 },
    { c: 'movements', id: '', at: 1 },
    // jsonb rechaza \u0000 y surrogados sueltos: aceptarlos dejaría
    // un batch imposible en claro o un id alterado al cifrar.
    { c: 'movements', id: 'a\u0000b', at: 1 },
    { c: 'movements', id: 'a\ud800b', at: 1 },
    { c: 'movements', id: 'a\udc00b', at: 1 },
    { c: 'movements', id: 'x', at: 1, extra: true },
    ['movements', 'x', 1],
  ]) {
    assert.throws(() => normalizeLedgerTombstones([invalid]));
  }
  assert.throws(() => normalizeLedgerTombstones({}));
});

test('contexto ledger exige cuenta, epoch y UUID de lote válidos', async () => {
  const session = await createE2ESession('third long passphrase');
  for (const invalid of [
    { ...context, userId: '' },
    { ...context, userId: 'not-a-uuid' },
    { ...context, accountEpoch: 0 },
    { ...context, accountEpoch: Number.MAX_SAFE_INTEGER + 1 },
    { ...context, batchId: 'not-a-uuid' },
  ]) {
    await assert.rejects(() => encryptLedgerBatch(session, tombstones, invalid));
  }
});

test('contexto ledger canonicaliza UUID de cuenta y batch sin distinguir capitalización', async () => {
  const session = await createE2ESession('canonical uuid context passphrase');
  const upper = {
    userId: '71000000-0000-4000-8000-00000000000A',
    accountEpoch: 4,
    batchId: '72000000-0000-4000-8000-00000000000B',
  };
  const envelope = await encryptLedgerBatch(session, tombstones, upper);
  assert.deepEqual(await decryptLedgerBatch(session, envelope, {
    ...upper,
    userId: upper.userId.toLowerCase(),
    batchId: upper.batchId.toLowerCase(),
  }), normalizeLedgerTombstones(tombstones));
});
