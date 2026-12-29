import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  buildAuthorizationRequest, evaluateLegacyInventory,
} from '../experimental/ledger-legacy-inventory.js';
import { ledgerAccountKey } from '../experimental/ledger-rollout.js';

const account = {
  projectRef: 'goczmevlwvinnbhzgpyf',
  userId: 'a1000000-0000-4000-8000-000000000001',
};
const other = { ...account, userId: 'a2000000-0000-4000-8000-000000000002' };
const NOW = 1_800_000_000_000;
const client = (overrides = {}) => ({
  id: 'iphone-pwa', kind: 'pwa', accountKey: ledgerAccountKey(account),
  lastSeenAt: NOW - 60_000, appVersion: 'aine-v159',
  disposition: 'updated',
  capabilities: { ledgerObserve: true, blocksWithoutRestFallback: true },
  ...overrides,
});
const complete = () => ({
  account, now: NOW, declaredComplete: true,
  inventorySource: 'manual-attestation',
  clients: [
    client(),
    client({ id: 'old-tab', kind: 'browser-tab', disposition: 'blocked',
      capabilities: {} }),
    client({ id: 'old-phone', kind: 'pwa', disposition: 'retired',
      lastSeenAt: NOW - 90 * 24 * 60 * 60 * 1000, capabilities: {} }),
  ],
});

test('inventario legacy completo: listo para pedir autorización, sin activar', () => {
  const r = evaluateLegacyInventory(complete());
  assert.equal(r.status, 'ready-for-authorization-request');
  assert.deepEqual(r.missing, []);
  assert.deepEqual(r.counts, { total: 3, updated: 1, blocked: 1, retired: 1 });
  assert.equal(r.enforced, false);
  assert.equal(r.writesPerformed, false);
  assert.equal(r.gates.legacyClientsCutOver, false);
  assert.ok(Object.isFrozen(r));
});

test('cliente legacy activo, desconocido o actualizado sin bloqueo seguro bloquea', () => {
  for (const mutate of [
    i => { i.clients[0].disposition = 'active-legacy'; },
    i => { i.clients[0].disposition = 'unknown'; },
    i => { i.clients[0].capabilities.blocksWithoutRestFallback = false; },
    i => { i.clients[0].capabilities.ledgerObserve = false; },
  ]) {
    const input = complete(); mutate(input);
    const r = evaluateLegacyInventory(input);
    assert.equal(r.status, 'incomplete');
    assert.ok(r.blockers.includes('iphone-pwa'), r.missing.join(','));
  }
});

test('inventario incompleto, duplicado, de otra cuenta o caducado no cuenta', () => {
  for (const mutate of [
    i => { i.declaredComplete = false; },
    i => { i.clients = []; },
    i => { i.clients.push(client()); },
    i => { i.clients[0].accountKey = ledgerAccountKey(other); },
    i => { i.clients[0].lastSeenAt = NOW - 31 * 24 * 60 * 60 * 1000; },
    i => { i.clients[0].lastSeenAt = NOW + 1; },
    i => { i.inventorySource = ''; },
  ]) {
    const input = complete(); mutate(input);
    const r = evaluateLegacyInventory(input);
    assert.equal(r.status, 'incomplete');
    assert.ok(r.missing.length > 0);
  }
});

const rehearsalReady = () => ({
  status: 'ready-for-authorization-request',
  accountKey: ledgerAccountKey(account), missing: [], evaluatedAt: NOW,
  enforced: false, writesPerformed: false,
  authorizationMissing: [
    'pilotAuthorization', 'migrationAuthorization', 'grantsAuthorization',
  ],
  gates: {
    backupVerified: false, rollbackVerified: false,
    legacyClientsCutOver: false,
  },
});

test('paquete de autorización exacto: prepara la petición, no autoriza ni ejecuta', () => {
  const inventory = evaluateLegacyInventory(complete());
  const r = buildAuthorizationRequest({
    account, now: NOW, expiresAt: NOW + 24 * 60 * 60 * 1000,
    targetProjectRef: account.projectRef,
    rehearsal: rehearsalReady(), inventory,
    requestedScopes: ['pilot', 'migration', 'grants'],
  });
  assert.equal(r.status, 'ready-to-ask');
  assert.equal(r.authorizationGranted, false);
  assert.equal(r.executionAllowed, false);
  assert.deepEqual(r.requestedScopes, ['pilot', 'migration', 'grants']);
  assert.equal(r.targetProjectRef, account.projectRef);
  assert.ok(r.requiredExplicitConfirmation.includes('piloto'));
  assert.ok(r.requiredExplicitConfirmation.includes('migración'));
  assert.ok(r.requiredExplicitConfirmation.includes('grants'));
});

test('paquete se niega con otra cuenta/proyecto, scopes extra o caducidad larga', () => {
  const inventory = evaluateLegacyInventory(complete());
  for (const mutate of [
    i => { i.targetProjectRef = 'maektudgytoaygyetsoj'; },
    i => { i.rehearsal.accountKey = ledgerAccountKey(other); },
    i => { i.inventory = { ...inventory, status: 'incomplete' }; },
    i => { i.requestedScopes = ['pilot', 'migration', 'grants', 'merge']; },
    i => { i.expiresAt = NOW + 8 * 24 * 60 * 60 * 1000; },
    i => { i.expiresAt = NOW; },
    // Evidencia que se declara lista pero arrastra faltas/bloqueos,
    // o que ya caducó, no prepara petición alguna.
    i => { i.rehearsal.missing = ['backup:sha256']; },
    i => { i.inventory = { ...i.inventory, blockers: ['old-tab'] }; },
    i => { i.rehearsal.evaluatedAt = NOW - 8 * 24 * 60 * 60 * 1000; },
    i => { i.inventory = { ...i.inventory,
      evaluatedAt: NOW - 8 * 24 * 60 * 60 * 1000 }; },
    i => { i.rehearsal.evaluatedAt = NOW + 1; },
    // La ventana pedida no puede sobrevivir a la evidencia: ensayo de
    // hace 6 días + caducidad a 2 días = evidencia de 8 días al ejecutar.
    i => { i.rehearsal.evaluatedAt = NOW - 6 * 24 * 60 * 60 * 1000;
      i.expiresAt = NOW + 2 * 24 * 60 * 60 * 1000; },
    // Evidencia forjada que ya dice haber activado/escrito o que ya
    // no necesita autorización no es el ensayo en seco preparado.
    i => { i.rehearsal.enforced = true; },
    i => { i.rehearsal.writesPerformed = true; },
    i => { i.rehearsal.gates.backupVerified = true; },
    i => { i.rehearsal.authorizationMissing = []; },
    i => { i.inventory = { ...i.inventory, enforced: true }; },
    i => { i.inventory = { ...i.inventory, writesPerformed: true }; },
    i => { i.inventory = { ...i.inventory,
      gates: { legacyClientsCutOver: true } }; },
    // Recuentos imposibles tampoco describen un inventario real.
    i => { i.inventory = { ...i.inventory,
      counts: { total: 0, updated: 1, blocked: 0, retired: 0 } }; },
    i => { i.inventory = { ...i.inventory,
      counts: { total: 3, updated: 1, blocked: -1, retired: 3 } }; },
    i => { i.inventory = { ...i.inventory,
      counts: { total: 2, updated: 1, blocked: 1, retired: 1 } }; },
  ]) {
    const input = {
      account, now: NOW, expiresAt: NOW + 60_000,
      targetProjectRef: account.projectRef,
      rehearsal: rehearsalReady(), inventory,
      requestedScopes: ['pilot', 'migration', 'grants'],
    };
    mutate(input);
    const r = buildAuthorizationRequest(input);
    assert.equal(r.status, 'incomplete');
    assert.equal(r.authorizationGranted, false);
    assert.equal(r.executionAllowed, false);
  }
});

test('aislamiento: inventario/autorización no se conectan a UI ni a sync', () => {
  for (const file of ['sync-ui.js', 'app.js', 'experimental/ledger-observe.js', 'sw.js']) {
    const src = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    assert.ok(!src.includes('ledger-legacy-inventory'), file);
  }
});

test('sin cliente actualizado no hay piloto que autorizar', () => {
  for (const clients of [
    [client({ disposition: 'blocked', capabilities: {} })],
    [client({ disposition: 'retired',
      lastSeenAt: NOW - 90 * 24 * 60 * 60 * 1000, capabilities: {} })],
  ]) {
    const inventory = evaluateLegacyInventory({
      account, now: NOW, declaredComplete: true,
      inventorySource: 'manual-attestation', clients,
    });
    assert.equal(inventory.status, 'incomplete');
    assert.ok(inventory.missing.includes('inventory:no-updated-client'));
  }
  // Ni siquiera si alguien presenta un inventario forjado como listo.
  const forged = {
    ...evaluateLegacyInventory(complete()),
    counts: { total: 1, updated: 0, blocked: 1, retired: 0 },
  };
  const r = buildAuthorizationRequest({
    account, now: NOW, expiresAt: NOW + 60_000,
    targetProjectRef: account.projectRef,
    rehearsal: rehearsalReady(), inventory: forged,
    requestedScopes: ['pilot', 'migration', 'grants'],
  });
  assert.equal(r.status, 'incomplete');
  assert.ok(r.missing.includes('inventory:not-ready'));
});
