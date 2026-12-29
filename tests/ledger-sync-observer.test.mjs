import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLedgerSyncObserver } from '../experimental/ledger-sync-observer.js';
import { LEDGER_GATES, ledgerAccountKey } from '../experimental/ledger-rollout.js';

const projectRef = 'goczmevlwvinnbhzgpyf';
const userId = 'a1000000-0000-4000-8000-000000000001';
const otherUserId = 'a2000000-0000-4000-8000-000000000002';
const allGates = Object.fromEntries(LEDGER_GATES.map(gate => [gate, true]));
const ledgerConfig = { accountKey: ledgerAccountKey({ projectRef, userId }),
  phase: 'ledger', updatedAt: 1, revision: 1 };

function signedIn(observer, id = userId) {
  const token = observer.beginSignIn();
  assert.equal(observer.completeSignIn(token, id), true);
  return token;
}

test('flag apagado: no lee sesión/configuración ni impone decisión', async () => {
  let calls = 0;
  const observer = createLedgerSyncObserver({
    getSession: () => { calls++; throw new Error('no debe leerse'); },
    loadConfig: () => { calls++; throw new Error('no debe leerse'); },
  });
  assert.deepEqual(await observer.observe(), {
    enabled: false, enforced: false, action: 'disabled', decision: null, reasons: [],
    lifecycle: { status: 'signed-out', userId: null, generation: 0,
      e2eUnlocked: false },
  });
  assert.equal(calls, 0);
});

test('observación habilitada en test calcula, pero nunca autoriza escritura', async () => {
  const observer = createLedgerSyncObserver({
    enabled: true, projectRef,
    loadConfig: async account => {
      assert.deepEqual(account, { projectRef, userId });
      return ledgerConfig;
    },
    getGates: () => allGates,
    getPendingLedgerOps: () => 0,
    getE2EState: () => 'on',
    getCapabilities: async account => {
      assert.deepEqual(account, { projectRef, userId });
      return { status: 'ready', protocol: 1, provisioned: true, accountEpoch: 1 };
    },
  });
  signedIn(observer);
  observer.setE2EUnlocked(userId, true);
  const result = await observer.observe();
  assert.equal(result.action, 'observe-only');
  assert.equal(result.enforced, false);
  assert.equal(result.decision.mode, 'ledger');
  assert.equal(result.decision.canWriteLedger, true,
    'la decisión se observa; este adaptador no ejecuta ni habilita el camino');
});

test('completaciones Auth tardías no resucitan sesión ni desbloquean E2E', async () => {
  const observer = createLedgerSyncObserver({ enabled: true, projectRef });
  const first = observer.beginSignIn();
  observer.signOut();
  assert.equal(observer.completeSignIn(first, userId), false);
  assert.equal(observer.setE2EUnlocked(userId, true), false);
  assert.deepEqual(observer.lifecycle(), {
    status: 'signed-out', userId: null, generation: 3, e2eUnlocked: false,
  });

  signedIn(observer);
  observer.setE2EUnlocked(userId, true);
  observer.sessionExpired();
  assert.equal(observer.lifecycle().e2eUnlocked, false);
  const result = await observer.observe();
  assert.equal(result.decision, null);
  assert.equal(result.action, 'observe-only');
  assert.deepEqual(result.reasons, ['session-required']);
});

test('cambio de cuenta durante la lectura descarta la observación obsoleta', async () => {
  let release;
  const observer = createLedgerSyncObserver({
    enabled: true, projectRef,
    loadConfig: () => new Promise(resolve => { release = () => resolve(ledgerConfig); }),
    getGates: () => allGates,
  });
  signedIn(observer);
  const pending = observer.observe();
  observer.signOut();
  signedIn(observer, otherUserId);
  release();
  const result = await pending;
  assert.equal(result.action, 'stale');
  assert.equal(result.decision, null);
  assert.equal(result.lifecycle.userId, otherUserId);
});

test('recuperación: config ilegible, E2E desconocido o pendientes inválidos bloquean', async () => {
  const brokenConfig = createLedgerSyncObserver({
    enabled: true, projectRef,
    loadConfig: async () => { throw new Error('corrupt'); },
  });
  signedIn(brokenConfig);
  let result = await brokenConfig.observe();
  assert.equal(result.decision.mode, 'blocked');
  assert.deepEqual(result.reasons, ['config-unavailable']);

  const unknownE2E = createLedgerSyncObserver({
    enabled: true, projectRef, loadConfig: async () => ledgerConfig,
    getGates: () => allGates, getE2EState: () => 'desconocido',
  });
  signedIn(unknownE2E);
  result = await unknownE2E.observe();
  assert.equal(result.decision.mode, 'blocked');
  assert.deepEqual(result.reasons, ['e2e-state-unknown']);

  const invalidPending = createLedgerSyncObserver({
    enabled: true, projectRef, loadConfig: async () => ledgerConfig,
    getGates: () => allGates, getPendingLedgerOps: () => -1,
  });
  signedIn(invalidPending);
  result = await invalidPending.observe();
  assert.equal(result.decision.mode, 'blocked');
  assert.deepEqual(result.reasons, ['pending-ops-unavailable']);
});

test('E2E bloqueado se refleja sin fallback y proyecto inválido no observa', async () => {
  const observer = createLedgerSyncObserver({
    enabled: true, projectRef, loadConfig: async () => ledgerConfig,
    getGates: () => allGates, getE2EState: () => 'locked',
  });
  signedIn(observer);
  const result = await observer.observe();
  assert.equal(result.decision.mode, 'blocked');
  assert.deepEqual(result.decision.reasons, ['e2e-locked']);

  const invalidProject = createLedgerSyncObserver({
    enabled: true, projectRef: 'produccion',
    loadConfig: async () => { throw new Error('no debe cargar'); },
  });
  signedIn(invalidProject);
  assert.deepEqual((await invalidProject.observe()).reasons, ['invalid-project']);
});

test('pilot/ledger sin capabilities ready bloquea y nunca cae a legacy', async () => {
  for (const capabilities of [undefined,
    { status: 'not-provisioned' }, { status: 'protocol-unsupported' },
    { status: 'epoch-changed' }, { status: 'ready', protocol: 2 },
    null]) {
    const observer = createLedgerSyncObserver({
      enabled: true, projectRef, loadConfig: async () => ledgerConfig,
      getGates: () => allGates, getE2EState: () => 'off',
      ...(capabilities === undefined ? {} : {
        getCapabilities: async () => capabilities,
      }),
    });
    signedIn(observer);
    const result = await observer.observe();
    assert.equal(result.decision.mode, 'blocked', JSON.stringify(capabilities));
    assert.equal(result.decision.canWriteLegacy, false);
    assert.equal(result.decision.canWriteLedger, false);
    assert.match(result.reasons[0], /^capabilities-/);
  }

  const failing = createLedgerSyncObserver({
    enabled: true, projectRef, loadConfig: async () => ledgerConfig,
    getGates: () => allGates, getE2EState: () => 'off',
    getCapabilities: async () => { throw new Error('network'); },
  });
  signedIn(failing);
  assert.deepEqual((await failing.observe()).reasons,
    ['capabilities-unavailable']);
});

test('capabilities no se consulta en legacy y un cambio de sesión la descarta', async () => {
  let calls = 0;
  const legacy = createLedgerSyncObserver({
    enabled: true, projectRef, loadConfig: async () => null,
    getCapabilities: async () => { calls++; return { status: 'ready' }; },
  });
  signedIn(legacy);
  assert.equal((await legacy.observe()).decision.mode, 'legacy');
  assert.equal(calls, 0);

  let release;
  const changing = createLedgerSyncObserver({
    enabled: true, projectRef, loadConfig: async () => ledgerConfig,
    getGates: () => allGates, getE2EState: () => 'off',
    getCapabilities: () => new Promise(resolve => {
      release = () => resolve({ status: 'ready', protocol: 1,
        provisioned: true, accountEpoch: 1 });
    }),
  });
  signedIn(changing);
  const pending = changing.observe();
  await Promise.resolve();
  changing.signOut();
  signedIn(changing, otherUserId);
  release();
  const result = await pending;
  assert.equal(result.action, 'stale');
  assert.equal(result.decision, null);
});

test('config ajena o malformada del adaptador bloquea, nunca cae a legacy', async () => {
  for (const config of [
    { accountKey: ledgerAccountKey({ projectRef, userId: otherUserId }),
      phase: 'ledger', updatedAt: 1, revision: 1 },
    'corrupt', [], { phase: 'ledger', updatedAt: 1, revision: 1 },
    { ...ledgerConfig, phase: 'desconocida' },
    { ...ledgerConfig, updatedAt: -1 },
    { ...ledgerConfig, revision: 1.5 },
    { ...ledgerConfig, unexpected: true },
  ]) {
    const observer = createLedgerSyncObserver({
      enabled: true, projectRef, loadConfig: async () => config,
      getGates: () => allGates, getE2EState: () => 'off',
    });
    signedIn(observer);
    const result = await observer.observe();
    assert.equal(result.decision.mode, 'blocked', JSON.stringify(config));
    assert.equal(result.decision.canWriteLegacy, false);
    assert.equal(result.decision.canWriteLedger, false);
    assert.deepEqual(result.reasons, ['invalid-config']);
  }
});

test('cambios durante capabilities descartan la decisión escribible obsoleta', async () => {
  for (const mutate of ['e2e', 'gates', 'config', 'pending']) {
    let e2eState = 'off';
    let gates = allGates;
    let config = ledgerConfig;
    let pendingLedgerOps = 0;
    let release;
    const observer = createLedgerSyncObserver({
      enabled: true, projectRef, loadConfig: async () => config,
      getGates: () => gates, getE2EState: () => e2eState,
      getPendingLedgerOps: () => pendingLedgerOps,
      getCapabilities: () => new Promise(resolve => {
        release = () => resolve({ status: 'ready', protocol: 1,
          provisioned: true, accountEpoch: 1 });
      }),
    });
    signedIn(observer);
    const pending = observer.observe();
    await Promise.resolve();
    if (mutate === 'e2e') e2eState = 'locked';
    if (mutate === 'gates') gates = { ...allGates, backupVerified: false };
    if (mutate === 'config')
      config = { ...ledgerConfig, phase: 'rollback-hold', revision: 2 };
    if (mutate === 'pending') pendingLedgerOps = 1;
    release();
    const result = await pending;
    assert.equal(result.action, 'stale', mutate);
    assert.equal(result.decision, null, mutate);
    assert.deepEqual(result.reasons, ['decision-changed'], mutate);
  }
});

test('observación: ledger-sync-observer solo en experimental vía ledger-observe, fuera del runtime', () => {
  const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  assert.match(read('experimental/ledger-observe.js'), /ledger-sync-observer/);
  assert.doesNotMatch(read('app.js'), /ledger-sync-observer/);
  assert.doesNotMatch(read('sw.js'), /'ledger-sync-observer\.js'/);
});
