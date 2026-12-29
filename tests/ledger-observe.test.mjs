import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createLedgerObservation, LEDGER_OBSERVE_FLAG }
  from '../experimental/ledger-observe.js';

const userId = 'a1000000-0000-4000-8000-000000000001';
const storageOf = (initial = {}) => {
  const map = new Map(Object.entries(initial));
  return { map, getItem: k => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, v), removeItem: k => map.delete(k) };
};
const client = (calls) => ({
  session: { user: { id: userId } },
  ledger: { capabilities: async () => { calls.push('capabilities');
    return { protocol: 1, provisioned: true, account_epoch: 1 }; } },
});

test('observación conectada: legacy sin red ni escrituras, diagnóstico visible', async () => {
  const calls = [];
  const obs = createLedgerObservation({ syncClient: client(calls),
    storage: storageOf(), getE2EState: () => 'off',
    countPending: async () => { calls.push('count'); return 0; } });
  const result = await obs.observeNow();
  assert.equal(result.action, 'observe-only');
  assert.equal(result.enforced, false);
  assert.equal(result.decision.mode, 'legacy');
  assert.deepEqual(calls, ['count'], 'en legacy no se consulta capabilities');
  assert.match(obs.diagnosticText(), /observación.*legacy/i);
});

test('rollback: flag off no lee sesión, config ni cola', async () => {
  const calls = [];
  const storage = storageOf({ [LEDGER_OBSERVE_FLAG]: 'off' });
  const obs = createLedgerObservation({ syncClient: client(calls), storage,
    getE2EState: () => 'off',
    countPending: async () => { calls.push('count'); return 0; } });
  assert.equal((await obs.observeNow()).action, 'disabled');
  assert.deepEqual(calls, []);
  assert.match(obs.diagnosticText(), /desactivada/i);
  obs.setEnabled(true);
  assert.equal(storage.map.has(LEDGER_OBSERVE_FLAG), false);
  obs.setEnabled(false);
  assert.equal(storage.map.get(LEDGER_OBSERVE_FLAG), 'off');
});

test('config corrupta observa blocked, nunca legacy', async () => {
  const storage = storageOf();
  const obs = createLedgerObservation({ syncClient: client([]), storage,
    getE2EState: () => 'off', countPending: async () => 0 });
  // Siembra un registro corrupto en la clave por cuenta del store.
  const { ledgerRolloutStorageKey } = await import('../experimental/ledger-rollout-store.js');
  const { SUPABASE_URL } = await import('../sync.js');
  const projectRef = new URL(SUPABASE_URL).hostname.split('.')[0];
  storage.setItem(ledgerRolloutStorageKey({ projectRef, userId }), '{corrupto');
  const result = await obs.observeNow();
  assert.equal(result.decision.mode, 'blocked');
  assert.match(obs.diagnosticText(), /bloqueada/i);
});

test('cableado v314: observación retirada del runtime, sin diagnóstico', () => {
  const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
  assert.doesNotMatch(read('sync-ui.js'), /createLedgerObservation|observeNow/);
  assert.doesNotMatch(read('sync-ui.js'), /ledger\.commit|ledger\.reset/);
  assert.doesNotMatch(read('app.js'), /ledgerObservationText/);
  assert.doesNotMatch(read('view-ajustes.js'), /ledgerObservationText|Sincronización ledger/);
  for (const asset of ['ledger-observe.js', 'ledger-sync-observer.js',
    'ledger-rollout.js', 'ledger-rollout-store.js', 'ledger-capabilities.js'])
    assert.doesNotMatch(read('sw.js'), new RegExp(`'${asset}'`), asset);
});

test('piloto observación: avisa al terminar para repintar diagnóstico, sin romper si el aviso falla', async () => {
  const seen = [];
  const obs = createLedgerObservation({ syncClient: client([]),
    storage: storageOf(), getE2EState: () => 'off',
    countPending: async () => 0,
    onObserved: result => { seen.push(result.decision.mode); } });
  await obs.observeNow();
  assert.deepEqual(seen, ['legacy']);
  const broken = createLedgerObservation({ syncClient: client([]),
    storage: storageOf(), getE2EState: () => 'off',
    countPending: async () => 0,
    onObserved: () => { throw new Error('render roto'); } });
  assert.equal((await broken.observeNow()).decision.mode, 'legacy');
});
