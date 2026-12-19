import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLedgerAuthLifecycle } from '../experimental/ledger-auth-lifecycle.js';

const userA = 'a1000000-0000-4000-8000-000000000001';
const userB = 'a2000000-0000-4000-8000-000000000002';

function harness() {
  let clears = 0;
  const lifecycle = createLedgerAuthLifecycle({
    clearE2ESecret: () => { clears++; },
  });
  return { lifecycle, clears: () => clears };
}

function signIn(lifecycle, userId = userA) {
  const sheet = lifecycle.openAuthSheet('sign-in');
  assert.equal(lifecycle.beginAuth(sheet), true);
  assert.equal(lifecycle.completeAuth(sheet, userId), true);
  return sheet;
}

test('hojas Auth: abrir otra invalida la anterior y su completación tardía', () => {
  const { lifecycle } = harness();
  const first = lifecycle.openAuthSheet('sign-in');
  assert.equal(lifecycle.beginAuth(first), true);
  const second = lifecycle.openAuthSheet('sign-up');
  assert.equal(lifecycle.completeAuth(first, userA), false);
  assert.equal(lifecycle.snapshot().status, 'signed-out');
  assert.equal(lifecycle.beginAuth(second), true);
  assert.equal(lifecycle.completeAuth(second, userA), true);
  assert.equal(lifecycle.snapshot().userId, userA);
});

test('cambio de cuenta limpia secreto E2E antes de desbloquear la nueva', () => {
  const { lifecycle, clears } = harness();
  signIn(lifecycle, userA);
  assert.equal(lifecycle.setE2EUnlocked(userA, true), true);
  const before = clears();
  signIn(lifecycle, userB);
  assert.equal(clears(), before + 1);
  assert.equal(lifecycle.snapshot().e2eUnlocked, false);
  assert.equal(lifecycle.setE2EUnlocked(userA, true), false);
  assert.equal(lifecycle.setE2EUnlocked(userB, true), true);
});

test('adoptar recuperación limpia secreto, invalida hojas y exige nueva contraseña', () => {
  const { lifecycle, clears } = harness();
  signIn(lifecycle, userA);
  lifecycle.setE2EUnlocked(userA, true);
  const sheet = lifecycle.openAuthSheet('sign-in');
  const before = clears();
  assert.equal(lifecycle.adoptRecoverySession(userA), true);
  assert.equal(clears(), before + 1);
  assert.equal(lifecycle.beginAuth(sheet), false);
  assert.deepEqual(
    (({ status, userId, e2eUnlocked, visualStatus }) =>
      ({ status, userId, e2eUnlocked, visualStatus }))(lifecycle.snapshot()),
    { status: 'recovery', userId: userA, e2eUnlocked: false,
      visualStatus: 'pending' });
  assert.equal(lifecycle.completePasswordReset(userB), false);
  assert.equal(lifecycle.completePasswordReset(userA), true);
  assert.equal(lifecycle.snapshot().status, 'signed-in');
});

test('otra pestaña: refresh de la misma cuenta conserva E2E; cambio o logout limpia', () => {
  const { lifecycle, clears } = harness();
  signIn(lifecycle, userA);
  lifecycle.setE2EUnlocked(userA, true);
  const before = clears();
  assert.deepEqual(lifecycle.externalSessionChanged({ userId: userA }),
    { changed: false, identityChanged: false });
  assert.equal(clears(), before);
  assert.equal(lifecycle.snapshot().e2eUnlocked, true);

  assert.deepEqual(lifecycle.externalSessionChanged({ userId: userB }),
    { changed: true, identityChanged: true });
  assert.equal(clears(), before + 1);
  assert.equal(lifecycle.snapshot().userId, userB);
  assert.equal(lifecycle.snapshot().e2eUnlocked, false);

  lifecycle.setE2EUnlocked(userB, true);
  assert.deepEqual(lifecycle.externalSessionChanged(null),
    { changed: true, identityChanged: true });
  assert.equal(lifecycle.snapshot().status, 'signed-out');
  assert.equal(lifecycle.snapshot().visualStatus, 'local');
  assert.equal(lifecycle.snapshot().e2eUnlocked, false);
});

test('sesión externa ilegible bloquea y limpia, nunca conserva la identidad anterior', () => {
  const { lifecycle, clears } = harness();
  signIn(lifecycle, userA);
  lifecycle.setE2EUnlocked(userA, true);
  const before = clears();
  assert.deepEqual(lifecycle.externalSessionChanged({ userId: 'no-es-uuid' }),
    { changed: true, identityChanged: true });
  assert.equal(clears(), before + 1);
  assert.equal(lifecycle.snapshot().status, 'blocked');
  assert.equal(lifecycle.snapshot().userId, null);
  assert.equal(lifecycle.snapshot().visualStatus, 'error');
});

test('fallo al borrar con sesión viva no pinta local: locked, pending o error', () => {
  for (const [options, visualStatus] of [
    [{ sessionAlive: true, e2eEnabled: true, dirty: false }, 'locked'],
    [{ sessionAlive: true, e2eEnabled: false, dirty: true }, 'pending'],
    [{ sessionAlive: true, e2eEnabled: false, dirty: false }, 'error'],
  ]) {
    const { lifecycle, clears } = harness();
    signIn(lifecycle, userA);
    lifecycle.setE2EUnlocked(userA, true);
    const before = clears();
    const deletion = lifecycle.beginDelete('cloud');
    assert.ok(deletion);
    assert.equal(clears(), before + 1, 'el secreto se limpia antes de borrar');
    assert.equal(lifecycle.snapshot().visualStatus, 'deleting');
    assert.equal(lifecycle.failDelete(deletion, options), true);
    assert.equal(lifecycle.snapshot().status, 'signed-in');
    assert.equal(lifecycle.snapshot().userId, userA);
    assert.equal(lifecycle.snapshot().visualStatus, visualStatus);
    assert.equal(lifecycle.snapshot().e2eUnlocked, false);
  }
});

test('borrado confirmado o sesión ya muerta sí termina local; token tardío no manda', () => {
  const { lifecycle } = harness();
  signIn(lifecycle, userA);
  const deletion = lifecycle.beginDelete('account');
  const sheet = lifecycle.openAuthSheet('sign-in');
  assert.equal(lifecycle.completeDelete(deletion), false,
    'abrir otra hoja invalida la completación visual tardía');
  assert.equal(lifecycle.beginAuth(sheet), true);
  assert.equal(lifecycle.completeAuth(sheet, userB), true);

  const second = lifecycle.beginDelete('cloud');
  assert.equal(lifecycle.failDelete(second, { sessionAlive: false }), true);
  assert.equal(lifecycle.snapshot().status, 'signed-out');
  assert.equal(lifecycle.snapshot().visualStatus, 'local');
});

test('aislamiento: el ciclo Auth preparado no entra en UI, ASSETS ni modulepreload', () => {
  const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  for (const path of ['app.js', 'sync-ui.js', 'index.html', 'sw.js'])
    assert.doesNotMatch(read(path), /ledger-auth-lifecycle/, path);
});
