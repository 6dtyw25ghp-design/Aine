import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { evaluateAccountRehearsal } from '../experimental/ledger-rehearsal.js';
import { ledgerAccountKey } from '../experimental/ledger-rollout.js';

const account = {
  projectRef: 'goczmevlwvinnbhzgpyf',
  userId: 'a1000000-0000-4000-8000-000000000001',
};
const other = { ...account, userId: 'a2000000-0000-4000-8000-000000000002' };
const HASH = 'a'.repeat(64);
const NOW = 1_800_000_000_000;

const complete = () => ({
  account, dryRun: true, now: NOW, pendingLedgerOps: 0,
  backup: {
    accountKey: ledgerAccountKey(account), sha256: HASH,
    snapshotSha256: HASH, bytes: 4096, createdAt: NOW - 60_000,
    verifiedByReread: true,
  },
  snapshot: {
    reconstructed: true, includesTombstones: true,
    tombstoneCount: 3, batchTombstoneCount: 3, sha256: HASH,
  },
  rollback: {
    holdEntered: true, writesStopped: true, restoredFromBackup: true,
  },
  cutover: {
    clientsInventoried: true, oldTabsBlockedOrUpdated: true,
    obsoleteClientBlocksWithoutRestFallback: true,
    directRestDenialTestedDisposable: true, rpcPathTestedDisposable: true,
  },
});

test('ensayo por cuenta completo: listo para pedir autorización, sin activar nada', () => {
  const r = evaluateAccountRehearsal(complete());
  assert.equal(r.status, 'ready-for-authorization-request');
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.authorizationMissing,
    ['pilotAuthorization', 'migrationAuthorization', 'grantsAuthorization']);
  assert.equal(r.enforced, false);
  assert.equal(r.writesPerformed, false);
  // El ensayo no abre gates: la evidencia es por cuenta y la activación
  // sigue necesitando autorización explícita separada.
  assert.deepEqual(r.gates, {
    backupVerified: false, rollbackVerified: false,
    legacyClientsCutOver: false,
  });
  assert.ok(Object.isFrozen(r));
});

test('backup de otra cuenta, sin relectura o caducado no cuenta', () => {
  for (const mutate of [
    i => { i.backup.accountKey = ledgerAccountKey(other); },
    i => { i.backup.verifiedByReread = false; },
    i => { i.backup.sha256 = 'zz'; },
    i => { i.backup.createdAt = NOW + 1; },
    i => { i.backup.createdAt = NOW - 8 * 24 * 60 * 60 * 1000; },
    i => { i.now = undefined; },
    i => { i.backup.bytes = 0; },
  ]) {
    const input = complete(); mutate(input);
    const r = evaluateAccountRehearsal(input);
    assert.equal(r.status, 'incomplete');
    assert.ok(r.missing.some(m => m.startsWith('backup:')), r.missing.join(','));
  }
});

test('snapshot incompatible o con tombstones descuadrados bloquea el ensayo', () => {
  for (const mutate of [
    i => { i.snapshot.reconstructed = false; },
    i => { i.snapshot.includesTombstones = false; },
    i => { i.snapshot.tombstoneCount = 2; },
    i => { i.snapshot.sha256 = 'b'.repeat(64); },
  ]) {
    const input = complete(); mutate(input);
    const r = evaluateAccountRehearsal(input);
    assert.equal(r.status, 'incomplete');
    assert.ok(r.missing.some(m => m.startsWith('snapshot:')), r.missing.join(','));
  }
});

test('pendientes ledger o contador ilegible impiden dar el rollback por ensayado', () => {
  for (const pending of [1, -1, 1.5, '0', null]) {
    const input = complete(); input.pendingLedgerOps = pending;
    const r = evaluateAccountRehearsal(input);
    assert.equal(r.status, 'incomplete');
    assert.ok(r.missing.includes('pending-ledger-ops'), r.missing.join(','));
  }
});

test('rollback sin hold, sin parar escrituras o sin restaurar no cuenta', () => {
  for (const key of ['holdEntered', 'writesStopped', 'restoredFromBackup']) {
    const input = complete(); input.rollback[key] = false;
    const r = evaluateAccountRehearsal(input);
    assert.equal(r.status, 'incomplete');
    assert.ok(r.missing.includes(`rollback:${key}`), r.missing.join(','));
  }
});

test('cutover sin inventario, pestañas viejas o denegación REST probada no cuenta', () => {
  for (const key of ['clientsInventoried', 'oldTabsBlockedOrUpdated',
    'obsoleteClientBlocksWithoutRestFallback',
    'directRestDenialTestedDisposable', 'rpcPathTestedDisposable']) {
    const input = complete(); input.cutover[key] = false;
    const r = evaluateAccountRehearsal(input);
    assert.equal(r.status, 'incomplete');
    assert.ok(r.missing.includes(`cutover:${key}`), r.missing.join(','));
  }
});

test('sin dry-run el ensayo se niega: nunca escribe ni migra', () => {
  const input = complete(); input.dryRun = false;
  const r = evaluateAccountRehearsal(input);
  assert.equal(r.status, 'refused');
  assert.deepEqual(r.missing, ['dry-run-required']);
  assert.equal(r.writesPerformed, false);
});

test('la autorización nunca se infiere del ensayo', () => {
  const input = complete();
  input.authorization = { pilot: true, migration: true, grants: true };
  const r = evaluateAccountRehearsal(input);
  // Aunque alguien pase flags, este módulo no los acepta como autorización:
  // eso llega por un canal explícito separado, no por el ensayo.
  assert.deepEqual(r.authorizationMissing,
    ['pilotAuthorization', 'migrationAuthorization', 'grantsAuthorization']);
  assert.equal(r.gates.backupVerified, false);
});

test('aislamiento: el ensayo no se conecta a UI ni a sync', () => {
  for (const file of ['sync-ui.js', 'app.js', 'experimental/ledger-observe.js', 'sw.js']) {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.ok(!src.includes('ledger-rehearsal'), `${file} no debe importar el ensayo`);
  }
  const observe = readFileSync(new URL('../experimental/ledger-observe.js', import.meta.url), 'utf8');
  assert.ok(observe.includes('backupVerified: false'));
  assert.ok(observe.includes('rollbackVerified: false'));
  assert.ok(observe.includes('legacyClientsCutOver: false'));
});
