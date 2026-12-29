import test from 'node:test';
import assert from 'node:assert/strict';
import { LEDGER_GATES, ledgerAccountKey } from '../experimental/ledger-rollout.js';
import {
  createLedgerRolloutStore, ledgerRolloutStorageKey,
} from '../experimental/ledger-rollout-store.js';

const account = {
  projectRef: 'goczmevlwvinnbhzgpyf',
  userId: 'a1000000-0000-4000-8000-000000000001',
};
const other = { ...account, userId: 'a2000000-0000-4000-8000-000000000002' };
const allGates = Object.fromEntries(LEDGER_GATES.map(gate => [gate, true]));

function fakeStorage(initial = {}) {
  const rows = new Map(Object.entries(initial));
  return {
    rows,
    writes: 0,
    getItem: key => rows.has(key) ? rows.get(key) : null,
    setItem(key, value) { this.writes++; rows.set(key, String(value)); },
    removeItem: key => rows.delete(key),
  };
}

function fakeLocks() {
  let tail = Promise.resolve();
  return {
    request(name, callback) {
      const run = tail.then(() => callback({ name }));
      tail = run.catch(() => {});
      return run;
    },
  };
}

const makeStore = (storage = fakeStorage(), locks = fakeLocks()) =>
  createLedgerRolloutStore({ storage, locks, settleMs: 0 });

test('persistencia rollout: ausente es legacy solo para esa cuenta', async () => {
  const storage = fakeStorage();
  const store = makeStore(storage);
  assert.deepEqual(store.read(account), {
    status: 'absent', accountKey: ledgerAccountKey(account),
    config: { accountKey: ledgerAccountKey(account), phase: 'legacy', updatedAt: 0, revision: 0 },
    revision: 0,
  });
  const pilot = await store.transition({ account, nextPhase: 'pilot',
    gates: allGates, expectedRevision: 0, updatedAt: 10 });
  assert.deepEqual([pilot.status, pilot.config.phase, pilot.revision], ['ok', 'pilot', 1]);
  assert.equal(store.read(other).status, 'absent', 'otra cuenta no hereda fase');
  assert.equal(store.evaluate(other, { sessionUserId: other.userId }).mode, 'legacy');
  assert.equal(store.evaluate(account, { gates: allGates,
    sessionUserId: account.userId }).mode, 'ledger');
});

test('persistencia rollout: CAS evita que una pestaña obsoleta sobrescriba', async () => {
  const store = makeStore();
  const attempts = await Promise.allSettled([
    store.transition({ account, nextPhase: 'pilot', gates: allGates,
      expectedRevision: 0, updatedAt: 10 }),
    store.transition({ account, nextPhase: 'pilot', gates: allGates,
      expectedRevision: 0, updatedAt: 11 }),
  ]);
  assert.equal(attempts.filter(x => x.status === 'fulfilled').length, 1);
  assert.match(attempts.find(x => x.status === 'rejected').reason.message,
    /AINE_LEDGER_ROLLOUT_STALE/);
  assert.equal(store.read(account).revision, 1);
});

test('persistencia rollout: CAS aguanta localStorage obsoleto tras el lock (WebKit)', async () => {
  // WebKit serializa el Web Lock entre pestañas, pero la escritura
  // localStorage de la ganadora puede tardar en verse en la otra:
  // sin ventana de asentamiento dentro del lock, la perdedora lee
  // «absent» obsoleto y ambas transiciones ganan (CI WebKit v309).
  const shared = fakeStorage();
  const locks = fakeLocks();
  let writtenAt = 0;
  let ownWrite = false;
  const staleStorage = {
    getItem: key => (!ownWrite && writtenAt && Date.now() - writtenAt < 25
      ? null : shared.getItem(key)),
    setItem(key, value) { ownWrite = true; shared.setItem(key, value); },
  };
  const winner = createLedgerRolloutStore(
    { storage: { getItem: shared.getItem,
        setItem(key, value) { writtenAt = Date.now(); shared.setItem(key, value); } },
      locks, settleMs: 0 });
  const loser = createLedgerRolloutStore(
    { storage: staleStorage, locks, settleMs: 60 });
  const attempts = await Promise.allSettled([
    winner.transition({ account, nextPhase: 'pilot', gates: allGates,
      expectedRevision: 0, updatedAt: 10 }),
    loser.transition({ account, nextPhase: 'pilot', gates: allGates,
      expectedRevision: 0, updatedAt: 11 }),
  ]);
  assert.equal(attempts.filter(x => x.status === 'fulfilled').length, 1,
    'solo una pestaña gana aunque localStorage llegue tarde');
  assert.match(attempts.find(x => x.status === 'rejected').reason.message,
    /AINE_LEDGER_ROLLOUT_STALE/);
});

test('persistencia rollout: misma fase es idempotente y no reescribe', async () => {
  const storage = fakeStorage();
  const store = makeStore(storage);
  await store.transition({ account, nextPhase: 'pilot', gates: allGates,
    expectedRevision: 0, updatedAt: 10 });
  const writes = storage.writes;
  const again = await store.transition({ account, nextPhase: 'pilot',
    gates: allGates, expectedRevision: 1, updatedAt: 99 });
  assert.equal(again.revision, 1);
  assert.equal(again.config.updatedAt, 10);
  assert.equal(storage.writes, writes);
});

test('persistencia rollout: registro corrupto o manipulado bloquea, nunca legacy', async () => {
  const storage = fakeStorage();
  const store = makeStore(storage);
  await store.transition({ account, nextPhase: 'pilot', gates: allGates,
    expectedRevision: 0, updatedAt: 10 });
  const key = ledgerRolloutStorageKey(account);
  const tampered = JSON.parse(storage.rows.get(key));
  tampered.phase = 'legacy'; // sin actualizar checksum
  storage.rows.set(key, JSON.stringify(tampered));
  assert.equal(store.read(account).status, 'corrupt');
  const decision = store.evaluate(account, { gates: allGates,
    sessionUserId: account.userId });
  assert.deepEqual([decision.mode, decision.canWriteLegacy, decision.canWriteLedger],
    ['blocked', false, false]);
  assert.deepEqual(decision.reasons, ['rollout-config-corrupt']);
  await assert.rejects(store.transition({ account, nextPhase: 'rollback-hold',
    expectedRevision: 1, updatedAt: 11 }), /AINE_LEDGER_ROLLOUT_CORRUPT/);
  assert.equal(JSON.parse(storage.rows.get(key)).phase, 'legacy',
    'no se sobrescribe el registro corrupto: queda para diagnóstico/recuperación');
});

test('persistencia rollout: versión/cuenta/campos desconocidos son corruptos', async () => {
  for (const mutate of [
    row => { row.v = 2; },
    row => { row.accountKey = ledgerAccountKey(other); },
    row => { row.extra = true; },
    row => { row.revision = 0; },
  ]) {
    const storage = fakeStorage();
    const store = makeStore(storage);
    await store.transition({ account, nextPhase: 'pilot', gates: allGates,
      expectedRevision: 0, updatedAt: 10 });
    const key = ledgerRolloutStorageKey(account);
    const row = JSON.parse(storage.rows.get(key));
    mutate(row);
    storage.rows.set(key, JSON.stringify(row));
    assert.equal(store.read(account).status, 'corrupt');
  }
});

test('persistencia rollout: sin lock no muta; sin storage no decide legacy', async () => {
  const storage = fakeStorage();
  const unlocked = createLedgerRolloutStore({ storage, locks: null });
  await assert.rejects(unlocked.transition({ account, nextPhase: 'pilot',
    gates: allGates, expectedRevision: 0, updatedAt: 10 }),
  /AINE_LEDGER_ROLLOUT_LOCK_UNAVAILABLE/);
  assert.equal(storage.rows.size, 0);

  const broken = createLedgerRolloutStore({
    storage: { getItem() { throw new Error('denied'); },
      setItem() { throw new Error('denied'); } },
    locks: fakeLocks(),
  });
  assert.equal(broken.read(account).status, 'unavailable');
  assert.equal(broken.evaluate(account, { sessionUserId: account.userId }).mode,
    'blocked');
});

test('persistencia rollout: fallo al escribir conserva el registro anterior', async () => {
  const storage = fakeStorage();
  const store = makeStore(storage);
  await store.transition({ account, nextPhase: 'pilot', gates: allGates,
    expectedRevision: 0, updatedAt: 10 });
  const before = storage.rows.get(ledgerRolloutStorageKey(account));
  storage.setItem = () => { throw new Error('quota'); };
  await assert.rejects(store.transition({ account, nextPhase: 'ledger',
    gates: allGates, expectedRevision: 1, updatedAt: 11 }), /quota/);
  assert.equal(storage.rows.get(ledgerRolloutStorageKey(account)), before);
  assert.equal(store.read(account).config.phase, 'pilot');
});

test('persistencia rollout: revisión máxima no se sobrescribe con un entero inseguro', async () => {
  const storage = fakeStorage();
  const store = makeStore(storage);
  await store.transition({ account, nextPhase: 'pilot', gates: allGates,
    expectedRevision: 0, updatedAt: 10 });
  const key = ledgerRolloutStorageKey(account);
  const row = JSON.parse(storage.rows.get(key));
  row.revision = Number.MAX_SAFE_INTEGER;
  const text = [row.v, row.accountKey, row.phase, row.revision, row.updatedAt].join('|');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  row.checksum = hash.toString(16).padStart(8, '0');
  storage.rows.set(key, JSON.stringify(row));
  const before = storage.rows.get(key);
  await assert.rejects(store.transition({ account, nextPhase: 'ledger',
    gates: allGates, expectedRevision: Number.MAX_SAFE_INTEGER, updatedAt: 11 }),
  /AINE_LEDGER_ROLLOUT_REVISION_EXHAUSTED/);
  assert.equal(storage.rows.get(key), before);
});

test('persistencia rollout: no ofrece borrado que reactive legacy', () => {
  const store = makeStore();
  assert.equal(store.clear, undefined);
  assert.equal(store.delete, undefined);
  assert.equal(store.remove, undefined);
});
