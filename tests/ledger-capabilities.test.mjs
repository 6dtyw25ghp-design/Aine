import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { negotiateLedgerCapabilities } from '../experimental/ledger-capabilities.js';

const USER = '94000000-0000-4000-8000-000000000001';
const OTHER = '95000000-0000-4000-8000-000000000001';
const client = (response, onCall = null) => {
  const syncClient = { session: { user: { id: USER } }, ledger: {
    async capabilities() {
      onCall?.(syncClient);
      if (response instanceof Error) throw response;
      return response;
    },
  } };
  return syncClient;
};
const ready = { protocol: 1, provisioned: true, account_epoch: 4 };

test('capabilities: protocolo 1 provisionado devuelve ready con epoch exacto', async () => {
  assert.deepEqual(await negotiateLedgerCapabilities({
    syncClient: client(ready), userId: USER, expectedAccountEpoch: 4,
  }), { status: 'ready', protocol: 1, provisioned: true, accountEpoch: 4 });
});

test('capabilities: sin provisioning es un estado explícito, nunca ready ni legacy', async () => {
  assert.deepEqual(await negotiateLedgerCapabilities({
    syncClient: client({ protocol: 1, provisioned: false, account_epoch: null }),
    userId: USER,
  }), { status: 'not-provisioned', protocol: 1, provisioned: false, accountEpoch: null });
});

test('capabilities: protocolo distinto no se interpreta como compatible', async () => {
  assert.deepEqual(await negotiateLedgerCapabilities({
    syncClient: client({ protocol: 2, provisioned: true, account_epoch: 4 }),
    userId: USER,
  }), { status: 'protocol-unsupported', protocol: 2, provisioned: true, accountEpoch: 4 });
});

test('capabilities: epoch distinto del esperado bloquea como epoch-changed', async () => {
  assert.deepEqual(await negotiateLedgerCapabilities({
    syncClient: client(ready), userId: USER, expectedAccountEpoch: 3,
  }), { status: 'epoch-changed', protocol: 1, provisioned: true, accountEpoch: 4 });
});

test('capabilities: respuestas incoherentes fallan cerradas', async () => {
  for (const response of [
    null, [], {}, { protocol: '1', provisioned: true, account_epoch: 4 },
    { protocol: 1, provisioned: 'true', account_epoch: 4 },
    { protocol: 1, provisioned: true, account_epoch: null },
    { protocol: 1, provisioned: true, account_epoch: 0 },
    { protocol: 1, provisioned: true, account_epoch: 4.5 },
    { protocol: 1, provisioned: false, account_epoch: 4 },
    { protocol: 1, provisioned: false },
  ]) {
    await assert.rejects(negotiateLedgerCapabilities({
      syncClient: client(response), userId: USER,
    }), /AINE_LEDGER_CAPABILITIES_INVALID/);
  }
});

test('capabilities: cambio de sesión durante la llamada descarta la respuesta', async () => {
  await assert.rejects(negotiateLedgerCapabilities({
    syncClient: client(ready, c => { c.session.user.id = OTHER; }),
    userId: USER,
  }), /AINE_QUEUE_SESSION_CHANGED/);
});

test('capabilities: errores de red se propagan sin inventar estado', async () => {
  await assert.rejects(negotiateLedgerCapabilities({
    syncClient: client(new Error('red interrumpida')), userId: USER,
  }), /red interrumpida/);
});

test('observación: capabilities solo en experimental vía ledger-observe, fuera del runtime', () => {
  const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
  assert.match(read('experimental/ledger-observe.js'), /ledger-capabilities/);
  assert.doesNotMatch(read('app.js'), /ledger-capabilities/);
  assert.doesNotMatch(read('sw.js'), /'ledger-capabilities\.js'/);
});

test('capabilities: la misma cuenta UUID con distinta capitalización no es cambio de sesión', async () => {
  const userId = '94000000-0000-4000-8000-00000000000A';
  const syncClient = client(ready);
  syncClient.session.user.id = userId.toLowerCase();
  assert.equal((await negotiateLedgerCapabilities({ syncClient, userId })).status, 'ready');
});
