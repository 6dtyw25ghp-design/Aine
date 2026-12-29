import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  LEDGER_GATES, authLifecycleAllowsSync, defaultLedgerAccountConfig,
  evaluateLedgerRollout, initialAuthLifecycle, ledgerAccountKey,
  reduceAuthLifecycle, transitionLedgerPhase,
} from '../experimental/ledger-rollout.js';

const account = {
  projectRef: 'goczmevlwvinnbhzgpyf',
  userId: 'a1000000-0000-4000-8000-000000000001',
};
const other = { ...account, userId: 'a2000000-0000-4000-8000-000000000002' };
const allGates = Object.fromEntries(LEDGER_GATES.map(gate => [gate, true]));
const config = phase => ({ accountKey: ledgerAccountKey(account), phase, updatedAt: 1 });

test('Fase E: por defecto y por cuenta exacta se permanece en legacy', () => {
  assert.equal(defaultLedgerAccountConfig(account).phase, 'legacy');
  const absent = evaluateLedgerRollout({ account, sessionUserId: account.userId });
  assert.deepEqual([absent.mode, absent.canWriteLegacy, absent.canWriteLedger],
    ['legacy', true, false]);
  const foreign = evaluateLedgerRollout({ account,
    config: { accountKey: ledgerAccountKey(other), phase: 'ledger' },
    gates: allGates, sessionUserId: account.userId });
  assert.equal(foreign.mode, 'legacy', 'otra cuenta no hereda el rollout');
});

test('pilot/ledger sin todos los gates bloquea y nunca cae a legacy', () => {
  for (const phase of ['pilot', 'ledger']) {
    const result = evaluateLedgerRollout({ account, config: config(phase),
      gates: { ...allGates, disposableSupabaseValidated: false },
      sessionUserId: account.userId });
    assert.equal(result.mode, 'blocked');
    assert.equal(result.canWriteLegacy, false);
    assert.equal(result.canWriteLedger, false);
    assert.ok(result.reasons.includes('gate:disposableSupabaseValidated'));
  }
});

test('ledger solo escribe con gates, misma sesión y E2E desbloqueado', () => {
  const ok = evaluateLedgerRollout({ account, config: config('ledger'),
    gates: allGates, sessionUserId: account.userId });
  assert.deepEqual([ok.mode, ok.canWriteLegacy, ok.canWriteLedger],
    ['ledger', false, true]);
  assert.equal(evaluateLedgerRollout({ account, config: config('ledger'),
    gates: allGates, sessionUserId: other.userId }).mode, 'blocked');
  assert.deepEqual(evaluateLedgerRollout({ account, config: config('ledger'),
    gates: allGates, sessionUserId: account.userId, e2eLocked: true }).reasons,
    ['e2e-locked']);
});

test('sin sesión exacta ningún camino remoto escribe', () => {
  const legacy = evaluateLedgerRollout({ account });
  assert.deepEqual([legacy.mode, legacy.canWriteLegacy, legacy.reasons],
    ['legacy', false, ['session-required']]);
  for (const phase of ['pilot', 'ledger']) {
    const result = evaluateLedgerRollout({ account, config: config(phase),
      gates: allGates });
    assert.deepEqual([result.mode, result.canWriteLedger, result.reasons],
      ['blocked', false, ['session-required']]);
  }
  const upper = evaluateLedgerRollout({ account,
    config: { accountKey: ledgerAccountKey(account).toUpperCase(),
      phase: 'ledger', updatedAt: 1 },
    gates: allGates, sessionUserId: account.userId.toUpperCase() });
  assert.equal(upper.mode, 'ledger', 'UUID/accountKey no dependen de mayúsculas');
  const invalid = evaluateLedgerRollout({ account,
    config: { accountKey: ledgerAccountKey(account), phase: 'ledger' },
    gates: allGates, sessionUserId: account.userId });
  assert.deepEqual([invalid.mode, invalid.reasons], ['blocked', ['invalid-config']]);
});

test('pendientes ledger impiden legacy y rollback; hold bloquea ambos caminos', () => {
  assert.equal(evaluateLedgerRollout({ account, pendingLedgerOps: 1 }).mode, 'blocked');
  const hold = evaluateLedgerRollout({ account, config: config('rollback-hold'),
    gates: allGates, sessionUserId: account.userId });
  assert.deepEqual([hold.mode, hold.canWriteLegacy, hold.canWriteLedger],
    ['blocked', false, false]);
  assert.throws(() => transitionLedgerPhase({ account,
    config: config('rollback-hold'), nextPhase: 'legacy', pendingLedgerOps: 1,
    snapshotCompatibleVerified: true }), /ROLLBACK_PENDING/);
  assert.throws(() => transitionLedgerPhase({ account,
    config: config('rollback-hold'), nextPhase: 'legacy' }), /ROLLBACK_UNVERIFIED/);
});

test('transiciones graduales exigen gates y no permiten saltos', () => {
  assert.throws(() => transitionLedgerPhase({ account,
    config: config('legacy'), nextPhase: 'ledger', gates: allGates }),
    /TRANSITION_DENIED/);
  assert.throws(() => transitionLedgerPhase({ account,
    config: config('legacy'), nextPhase: 'pilot', gates: {} }),
    /GATES_INCOMPLETE/);
  const pilot = transitionLedgerPhase({ account, config: config('legacy'),
    nextPhase: 'pilot', gates: allGates, updatedAt: 2 });
  const ledger = transitionLedgerPhase({ account, config: pilot,
    nextPhase: 'ledger', gates: allGates, updatedAt: 3 });
  assert.equal(ledger.phase, 'ledger');
  const hold = transitionLedgerPhase({ account, config: ledger,
    nextPhase: 'rollback-hold', updatedAt: 4 });
  assert.equal(transitionLedgerPhase({ account, config: hold,
    nextPhase: 'legacy', snapshotCompatibleVerified: true }).phase, 'legacy');
});

test('Auth: completaciones tardías y E2E no sobreviven a logout/cambio', () => {
  let state = initialAuthLifecycle();
  state = reduceAuthLifecycle(state, { type: 'sign-in-started' });
  const generation = state.generation;
  state = reduceAuthLifecycle(state, { type: 'sign-in-succeeded',
    generation, userId: account.userId });
  assert.equal(authLifecycleAllowsSync(state, account.userId), true);
  state = reduceAuthLifecycle(state, { type: 'e2e-unlocked',
    generation, userId: account.userId });
  assert.equal(state.e2eUnlocked, true);
  const signingOut = reduceAuthLifecycle(state, { type: 'sign-out-started' });
  assert.equal(signingOut.e2eUnlocked, false);
  assert.equal(authLifecycleAllowsSync(signingOut, account.userId), false);
  const lateRefresh = reduceAuthLifecycle(signingOut, { type: 'refresh-succeeded',
    generation, userId: account.userId });
  assert.equal(lateRefresh.status, 'signing-out');
  const expired = reduceAuthLifecycle(state, { type: 'session-expired' });
  assert.deepEqual([expired.status, expired.userId, expired.e2eUnlocked],
    ['signed-out', null, false]);
});

test('Auth: fallos de login/refresh cierran sesión y bloquean E2E', () => {
  let state = reduceAuthLifecycle(initialAuthLifecycle(), { type: 'sign-in-started' });
  state = reduceAuthLifecycle(state, { type: 'sign-in-failed',
    generation: state.generation });
  assert.deepEqual([state.status, state.userId, state.e2eUnlocked],
    ['signed-out', null, false]);

  state = reduceAuthLifecycle(initialAuthLifecycle(), { type: 'sign-in-started' });
  const generation = state.generation;
  state = reduceAuthLifecycle(state, { type: 'sign-in-succeeded',
    generation, userId: account.userId.toUpperCase() });
  assert.equal(state.userId, account.userId);
  assert.equal(authLifecycleAllowsSync(state, account.userId.toUpperCase()), true);
  state = reduceAuthLifecycle(state, { type: 'e2e-unlocked',
    generation, userId: account.userId });
  state = reduceAuthLifecycle(state, { type: 'refresh-started' });
  assert.equal(authLifecycleAllowsSync(state, account.userId), false);
  state = reduceAuthLifecycle(state, { type: 'refresh-failed',
    generation, userId: account.userId });
  assert.deepEqual([state.status, state.userId, state.e2eUnlocked],
    ['signed-out', null, false]);
});

test('observación: ledger-rollout solo en experimental vía ledger-observe, fuera del runtime', () => {
  const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  assert.match(read('experimental/ledger-observe.js'), /ledger-rollout/);
  assert.doesNotMatch(read('app.js'), /ledger-rollout/);
  assert.doesNotMatch(read('sw.js'), /'ledger-rollout\.js'/);
});
