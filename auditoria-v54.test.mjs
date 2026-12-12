// Auditoría v54: regresiones de los fallos reales cazados revisando
// interfaz, animaciones, código, datos y sync sin añadir ruido.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import { createSyncClient, hasData } from '../sync.js';
import { createStore } from '../store.js';
import { createDispatch } from '../dispatch.js';

const fakeStorage = () => {
  const map = new Map();
  return {
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  };
};
const memStorage = () => {
  const m = new Map();
  return { get: k => m.get(k) ?? null, set: (k, v) => m.set(k, v), del: k => m.delete(k) };
};
const jsonRes = (body, status = 200) => ({
  ok: status < 400, status, text: async () => JSON.stringify(body),
});

test('v54 sync: la app vacía no «tiene datos» por los sobres vacíos', () => {
  assert.equal(hasData(M.emptyState()), false);
  assert.equal(hasData(M.normalizeState(M.emptyState())), false);
  const st = M.emptyState();
  st.settings.budgets.gasto.Comida = 10000;
  assert.equal(hasData(st), true);
});

test('v54 datos: schemaVersion futuro dentro de data no se enmascara', () => {
  const wrapped = JSON.stringify({ app: 'Áine', version: M.SCHEMA_VERSION,
    schemaVersion: M.SCHEMA_VERSION,
    data: { ...M.emptyState(), schemaVersion: M.SCHEMA_VERSION + 1,
      movements: [{ id: 'x' }] } });
  assert.throws(() => M.importBackup(wrapped), /versión más nueva/);
  const future = { ...M.emptyState(), version: 99 };
  assert.equal(M.normalizeState(future), future); // tal cual, sin degradar
});

test('v54 store: parseable pero dañado bloquea save y respalda el texto', () => {
  for (const raw of ['12345', '[{"id":1}]',
      JSON.stringify({ movements: 'corrupto', bote: [{ date: '2026-12-01', amountCents: 5000 }] }),
      JSON.stringify({ settings: 'roto' })]) {
    globalThis.localStorage = fakeStorage();
    localStorage.setItem('aine-data-v1', raw);
    const store = createStore({ onLocalChange: () => {}, notify: () => {},
      getTab: () => 'hoy', getCalView: () => 'mes' });
    assert.equal(store.corrupt.decisionPending, true, raw);
    assert.equal(localStorage.getItem(store.corrupt.backupKey), raw);
    assert.equal(store.save(), false);
    assert.equal(localStorage.getItem('aine-data-v1'), raw); // intacto
  }
  // Estado sano: ni decisión ni bloqueo.
  globalThis.localStorage = fakeStorage();
  localStorage.setItem('aine-data-v1', JSON.stringify(M.emptyState()));
  const ok = createStore({ onLocalChange: () => {}, notify: () => {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  assert.equal(ok.corrupt.decisionPending, false);
  assert.equal(ok.save(), true);
});

test('v54 store: copia automática rota a dos huecos sin perder la anterior', async () => {
  globalThis.localStorage = fakeStorage();
  const store = createStore({ onLocalChange: () => {}, notify: () => {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  await store.saveAutoBackup('primera');
  await store.saveAutoBackup('segunda');
  assert.equal(localStorage.getItem('aine-auto-backup'), 'segunda');
  assert.equal(localStorage.getItem('aine-auto-backup-prev'), 'primera');
  await store.saveAutoBackup('segunda'); // misma: no rota ni destruye
  assert.equal(localStorage.getItem('aine-auto-backup-prev'), 'primera');
});

test('v54 sync: push condicionado no pisa una subida ajena entre lectura y escritura', async () => {
  const storage = memStorage();
  storage.set('aine-supabase-session-v1', JSON.stringify({
    access_token: 'tok', refresh_token: 'ref', expires_at: Date.now() + 3600e3,
    user: { id: 'u1', email: 'a@b.es' } }));
  const calls = [];
  const fetchFn = async (url, opts = {}) => {
    calls.push([url, opts.method || 'GET']);
    if ((opts.method || 'GET') === 'PATCH') return jsonRes([]); // ya no casa updated_at
    return jsonRes([{ data: { onboarded: true }, updated_at: '2026-12-11T00:00:00.000Z' }]);
  };
  const c = createSyncClient({ fetchFn, storage });
  const cloud = await c.fetchCloud();
  assert.equal(cloud.updatedAtRaw, '2026-12-11T00:00:00.000Z');
  await assert.rejects(() => c.pushCloud({ onboarded: true }, 2000, cloud.updatedAtRaw),
    e => e.code === 'AINE_SYNC_RACE');
  assert.match(calls[1][0], /updated_at=eq\.2026-12-11T00%3A00%3A00\.000Z/);
  // Sin fila previa: insertar; si otro aparato creó la fila, 409 -> carrera.
  const c2 = createSyncClient({ storage,
    fetchFn: async () => jsonRes({ code: '23505' }, 409) });
  await assert.rejects(() => c2.pushCloud({ onboarded: true }, 2000, null),
    e => e.code === 'AINE_SYNC_RACE');
});

test('v54 invariantes: bolsa de horas y salario también se comprueban', () => {
  const st = M.emptyState();
  st.hora = [{ id: 'h1', date: 'no-es-fecha', minutes: 999999 },
             { id: 'h1', date: '2026-12-01', minutes: 60 }];
  st.settings.salaryCents = -5;
  const problems = M.assertInvariants(st).join(' | ');
  assert.match(problems, /bolsa/);
  assert.match(problems, /salaryCents/);
  const ok = M.emptyState();
  ok.hora = [{ id: 'h1', date: '2026-12-01', minutes: -60 }];
  ok.settings.salaryCents = 145000;
  assert.deepEqual(M.assertInvariants(ok), []);
});

test('v54 dispatch: persist/renderAfter se respetan también con deshacer', () => {
  const seen = [];
  const { dispatch } = createDispatch({
    withUndo: (msg, fn, opts) => { fn(); seen.push(opts); return true; },
    save: () => true, render: () => {}, toast: () => {}, onAction: () => {},
  });
  dispatch({ msg: 'X.', mutate: () => {}, persist: false, renderAfter: false });
  assert.deepEqual(seen, [{ persist: false, renderAfter: false }]);
});

test('v54 interfaz: vencido legible, foco en text-input, barras sin re-animar', () => {
  const css = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.match(css, /html\[data-theme="dark"\] \.overdue-label\{color:var\(--[a-z][a-z0-9-]+\)\}/);
  assert.doesNotMatch(css, /\.week-row/); // semana eliminada (Fase 4)
  assert.match(css, /\.text-input:focus-visible/);
  // Las barras solo crecen al entrar en la pestaña, no en cada render.
  assert.match(css, /\.page\.enter \.bar,\.page\.tab-in-right \.bar/);
  assert.doesNotMatch(css, /^\.bar\{animation:bar-grow/m);
  assert.doesNotMatch(css, /\.state-dot|\.grid3|\.big-section/);
  const app = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
  assert.doesNotMatch(app, /HOLIDAYS_2027|naturales'\)\.toString|if \(M\.setBoteIncome\)/);
});
