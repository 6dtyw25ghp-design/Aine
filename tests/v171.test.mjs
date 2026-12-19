import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import { createDispatch } from '../dispatch.js';
import { createSyncClient, e2eCloudProblem } from '../sync.js';
import { encryptState, unlockState, generatePassphrase, passphraseStrength } from '../crypto.js';

const clone = v => JSON.parse(JSON.stringify(v));

test('v171 mutadores inválidos no dejan estado a medias', () => {
  const cases = [
    st => M.moveBote(st, '2026-12-01', { date: '2026-12-02', amountCents: 10.5 }),
    st => M.closeDay(st, { date: '2026-12-01', boteCents: 10.5 }),
    st => M.upsertBote(st, { date: '2026-12-03', amountCents: 10.5 }),
    st => M.adjustAccount(st, 1, 10.5),
    st => M.setBudget(st, 'gasto', 'Comida', 10.5),
    st => M.payRecurring(st, 999, '2026-12', 10.5),
    st => M.payScheduled(st, 999),
    st => M.setBoteIncome(st, 'sí'),
  ];
  for (const fn of cases) {
    const st = M.normalizeState({ onboarded: true,
      bote: [{ date: '2026-12-01', amountCents: 5000, status: 'cobrado' }],
      shifts: [{ date: '2026-12-01', type: 'trabajado', start: '09:00', end: '17:00' }],
      movements: [{ id: 1, date: '2026-12-01', kind: 'ingreso', amountCents: 5000, accountId: 1, category: 'Bote', note: 'Bote', boteDate: '2026-12-01' }] });
    const before = clone(st);
    assert.throws(() => fn(st));
    assert.deepEqual(clone(st), before);
  }
});

test('v171 dispatch sin deshacer restaura y relanza', () => {
  let state = { n: 1 };
  const { dispatch } = createDispatch({ withUndo: () => true, save: () => true,
    render: () => {}, toast: () => {}, snapshot: () => JSON.stringify(state),
    setState: next => { state = next; } });
  assert.throws(() => dispatch({ undo: false, persist: true,
    mutate: () => { state.n = 2; throw new Error('boom'); } }), /boom/);
  assert.equal(state.n, 1);
});

test('v171 nube en claro o sobre antiguo exigen decisión', () => {
  assert.equal(e2eCloudProblem({ e2e: true, encrypted: false, cloudExists: true }), 'plain');
  assert.equal(e2eCloudProblem({ e2e: true, encrypted: true, seq: 2, maxSeq: 3 }), 'replay');
  assert.equal(e2eCloudProblem({ e2e: true, encrypted: true, seq: null, maxSeq: 3 }), 'replay');
  assert.equal(e2eCloudProblem({ e2e: true, encrypted: true, seq: null, maxSeq: 0 }), null);
  assert.equal(e2eCloudProblem({ e2e: false, encrypted: false, cloudExists: true }), null);
});

test('v171 signOut local por defecto y global aparte', async () => {
  const urls = [];
  const data = new Map([['aine-supabase-session-v1', JSON.stringify({
    access_token: 'a', refresh_token: 'r', expires_at: Date.now() + 3600000,
    user: { id: 'u1', email: 'a@b.es' } })]]);
  const storage = { get: k => data.get(k) || null, set: (k, v) => data.set(k, v), del: k => data.delete(k) };
  const fetchFn = async url => { urls.push(url); return { ok: true, text: async () => '' }; };
  const c = createSyncClient({ fetchFn, storage, url: 'https://example.test', key: 'k' });
  await c.signOut();
  assert.match(urls[0], /logout\?scope=local$/);
});

test('v171 frase NFKC en sobres nuevos y compatibilidad antigua', async () => {
  const nfc = 'café con leche y pan tostado';
  const nfd = nfc.normalize('NFD');
  const env = await encryptState({ ok: 1 }, nfc);
  assert.equal(env.norm, 1);
  assert.deepEqual((await unlockState(env, nfd)).state, { ok: 1 });
  assert.equal(generatePassphrase().trim().split(/\s+/).length, 6); // v202: 6 palabras de 1024 (≈60 bits), antes 5 de 64 (30)
  assert.ok(passphraseStrength('corta') < passphraseStrength(generatePassphrase()));
});
