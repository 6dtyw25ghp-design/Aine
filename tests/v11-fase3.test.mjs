// Áine v11 Fase 3: sincronización y privacidad.
// Comportamiento: updated_at de servidor, fusión por registro con
// tombstones, cifrado E2E opcional, contraseña mínima y errores de red.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import { createSyncClient, decideSync, hasData, passwordProblem,
  syncRetryDelay, syncErrorInfo } from '../sync.js';
import { createSyncUI } from '../sync-ui.js';
import { createStore } from '../store.js';
import { encryptState, decryptState, isEncryptedData,
  generateRecoveryCode, PBKDF2_ITERATIONS } from '../crypto.js';

const memStorage = () => {
  const m = new Map();
  return { get: k => m.get(k) ?? null, set: (k, v) => m.set(k, v), del: k => m.delete(k), m };
};
const jsonRes = (body, status = 200) => ({
  ok: status < 400, status, text: async () => JSON.stringify(body),
});
const signedClient = async fetchFn => {
  const c = createSyncClient({ fetchFn: async (url, opts) =>
    url.includes('grant_type=password')
      ? jsonRes({ access_token: 'at', refresh_token: 'rt', expires_in: 3600,
          user: { id: 'u1', email: 'a@b.es' } })
      : fetchFn(url, opts), storage: memStorage(), now: () => 5000 });
  await c.signIn('a@b.es', 'secreta-larga');
  return c;
};
const mov = (id, cents, updatedAt, over = {}) => ({ id, date: '2026-12-01',
  kind: 'gasto', amountCents: cents, accountId: 'banco', category: 'Casa',
  note: id, link: null, ...(updatedAt ? { updatedAt } : {}), ...over });
const baseState = () => { const st = M.emptyState(); st.onboarded = true; return st; };

test('3.1 updated_at lo pone el servidor y el cliente usa el valor devuelto', async () => {
  const calls = [];
  const serverStamp = '2026-12-11T10:00:00.123456+00:00';
  const c = await signedClient(async (url, opts) => {
    calls.push([url, opts]);
    if (opts.method === 'POST') return jsonRes([{ updated_at: serverStamp }], 201);
    if (opts.method === 'PATCH') return jsonRes([{ updated_at: '2026-12-11T10:01:00+00:00' }]);
    return jsonRes([]);
  });
  // Insert: no manda updated_at (lo fija el trigger) y pide representación.
  const ins = await c.pushCloud({ onboarded: true }, 6000, null);
  assert.equal(ins.updatedAtRaw, serverStamp);
  assert.equal(ins.updatedAt, Date.parse(serverStamp));
  assert.equal(JSON.parse(calls.at(-1)[1].body).updated_at, undefined);
  assert.match(calls.at(-1)[1].headers.Prefer, /return=representation/);
  // PATCH condicional con la marca exacta leída; tampoco manda updated_at.
  const patch = await c.pushCloud({ onboarded: true }, 7000, serverStamp);
  assert.equal(patch.updatedAtRaw, '2026-12-11T10:01:00+00:00');
  assert.match(calls.at(-1)[0], /updated_at=eq\.2026-12-11T10%3A00%3A00\.123456%2B00%3A00/);
  assert.equal(JSON.parse(calls.at(-1)[1].body).updated_at, undefined);
  // El SQL trae el trigger before insert or update.
  const sql = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
  assert.match(sql, /before insert or update/i);
  assert.match(sql, /new\.updated_at\s*:?=\s*now\(\)/i);
});

test('3.2 fusión: filas distintas de dos aparatos se unen sin pérdida', () => {
  const local = baseState(); local.movements = [mov('a', 100, 1000)];
  const cloud = baseState(); cloud.movements = [mov('b', 200, 1000)];
  const { state, conflicts, changed } = M.mergeStates(local, cloud, 5000);
  assert.deepEqual(conflicts, []);
  assert.deepEqual(state.movements.map(m => m.id).sort(), ['a', 'b']);
  assert.equal(changed, 1); // un cambio venido de la nube
  assert.deepEqual(M.assertInvariants(state), []);
});

test('3.2 fusión: gana la edición más reciente y la misma fila en ambos es conflicto', () => {
  const local = baseState(); local.movements = [mov('a', 100, 2000)];
  const cloud = baseState(); cloud.movements = [mov('a', 999, 1000)];
  const r1 = M.mergeStates(local, cloud, 5000);
  assert.equal(r1.state.movements[0].amountCents, 100);
  assert.deepEqual(r1.conflicts, []);
  // Misma marca y contenido distinto: no se decide a ciegas.
  cloud.movements = [mov('a', 999, 2000)];
  const r2 = M.mergeStates(local, cloud, 5000);
  assert.equal(r2.conflicts.length, 1);
  assert.equal(r2.conflicts[0].c, 'movements');
  // Sin marcas (legado) y contenido distinto: también conflicto.
  const l3 = baseState(); l3.movements = [mov('a', 100, 0)];
  const c3 = baseState(); c3.movements = [mov('a', 999, 0)];
  assert.equal(M.mergeStates(l3, c3, 5000).conflicts.length, 1);
  // Ajustes por clave: cada clave gana por su marca.
  const l4 = baseState(); l4.settings.theme = 'light';
  l4.settingsUpdatedAt = { theme: 2000, municipality: 1000 };
  const c4 = baseState(); c4.settings.municipality = 'Benidorm';
  c4.settingsUpdatedAt = { theme: 1000, municipality: 3000 };
  const r4 = M.mergeStates(l4, c4, 5000);
  assert.equal(r4.state.settings.theme, 'light');
  assert.equal(r4.state.settings.municipality, 'Benidorm');
});

test('3.2 tombstones: borrado posterior gana, edición posterior resucita, sin purga (v12 1.6)', () => {
  const now = 200 * 864e5;
  const local = baseState();
  local.tombstones = [{ c: 'movements', id: 'a', at: now - 1000 }];
  const cloud = baseState(); cloud.movements = [mov('a', 100, now - 2000)];
  const r1 = M.mergeStates(local, cloud, now);
  assert.equal(r1.state.movements.length, 0);
  assert.equal(r1.state.tombstones.length, 1);
  // Edición posterior al borrado: la fila se queda.
  cloud.movements = [mov('a', 100, now - 500)];
  assert.equal(M.mergeStates(local, cloud, now).state.movements.length, 1);
  // v12 Fase 1.6: ya no hay purga a 90 días; un aparato que vuelve
  // tras meses sin sincronizar no resucita lo borrado.
  local.tombstones = [{ c: 'movements', id: 'a', at: now - 91 * 864e5 }];
  cloud.movements = [];
  assert.equal((M.mergeStates(local, cloud, now).state.tombstones || []).length, 1);
  // Turnos/bote se identifican por fecha en la fusión.
  const l2 = baseState();
  l2.shifts = [{ id: 'x', date: '2026-12-01', type: 'libre', updatedAt: 1000 }];
  const c2 = baseState();
  c2.shifts = [{ id: 'y', date: '2026-12-01', type: 'vacaciones', updatedAt: 2000 }];
  const r2 = M.mergeStates(l2, c2, now);
  assert.equal(r2.state.shifts.length, 1);
  assert.equal(r2.state.shifts[0].type, 'vacaciones');
});

test('3.2 guardar sella updatedAt, crea tombstones y la copia los conserva', () => {
  const backing = new Map();
  globalThis.localStorage = {
    getItem: k => backing.get(k) ?? null,
    setItem: (k, v) => backing.set(k, String(v)),
    removeItem: k => backing.delete(k),
    key: i => [...backing.keys()][i] ?? null,
    get length() { return backing.size; },
  };
  try {
    const store = createStore({ onLocalChange() {}, notify() {},
      getTab: () => 'hoy', getCalView: () => 'mes' });
    const st = store.getState();
    st.onboarded = true;
    st.movements.push(mov('a', 100, 0));
    assert.equal(store.save(), true);
    assert.ok(st.movements[0].updatedAt > 0, 'fila nueva sellada');
    const stamp = st.movements[0].updatedAt;
    st.movements[0].amountCents = 150;
    store.save();
    assert.ok(st.movements[0].updatedAt >= stamp);
    st.settings.theme = 'light';
    store.save();
    assert.equal(st.settingsUpdatedAt?.theme, undefined); // v172 tema local
    st.movements = [];
    store.save();
    assert.equal(st.tombstones.length, 1);
    assert.equal(st.tombstones[0].c, 'movements');
    assert.equal(st.tombstones[0].id, 'a');
    // Ida y vuelta de copia: updatedAt, tombstones y marcas de ajustes.
    st.movements.push(mov('b', 200, 123456));
    const round = M.importBackup(M.exportBackup(st));
    assert.equal(round.movements[0].updatedAt, 123456);
    assert.equal(round.tombstones.length, 1);
    assert.equal(round.settingsUpdatedAt?.theme, undefined);
    assert.equal(hasData({ tombstones: [{ c: 'movements', id: 'a', at: 1 }] }), true);
  } finally { delete globalThis.localStorage; }
});

test('3.3 cifrado E2E: frase y código de recuperación descifran, otra clave no', async () => {
  assert.ok(PBKDF2_ITERATIONS >= 600000);
  const st = baseState(); st.movements = [mov('a', 12345, 1000)];
  const recovery = generateRecoveryCode();
  assert.match(recovery, /^[A-Z0-9]{4}(-[A-Z0-9]{4}){5}$/);
  const env = await encryptState(st, 'frase-larga-de-cifrado', recovery);
  assert.equal(isEncryptedData(env), true);
  assert.equal(env.v, 1);
  assert.ok(env.salt && env.iv && env.ct);
  assert.doesNotMatch(JSON.stringify(env), /12345|movements/);
  assert.deepEqual((await decryptState(env, 'frase-larga-de-cifrado')).movements[0].amountCents, 12345);
  assert.deepEqual((await decryptState(env, recovery)).movements[0].amountCents, 12345);
  await assert.rejects(() => decryptState(env, 'otra-frase-distinta'), /frase|código/i);
  // Re-cifrar conservando el envoltorio de recuperación: el código sigue valiendo.
  st.movements[0].amountCents = 999;
  const env2 = await encryptState(st, 'frase-larga-de-cifrado', null, env);
  assert.equal((await decryptState(env2, recovery)).movements[0].amountCents, 999);
  assert.equal(isEncryptedData(st), false);
  // El tope de 5 MB mide el texto cifrado: un sobre gigante no sube.
  const c = await signedClient(async () => jsonRes([{ updated_at: '2026-12-11T00:00:00Z' }], 201));
  await assert.rejects(
    () => c.pushCloud({ v: 1, salt: 'x', iv: 'y', ct: 'A'.repeat(6 * 1024 * 1024) }, 1, null),
    /5 MB/);
});

test('3.4 contraseña: mínimo 8 al crear/cambiar, entrar con 6 sigue valiendo', async () => {
  assert.match(passwordProblem('corta12'), /8/); // 7 caracteres
  assert.equal(passwordProblem('ocho-ocho'), null);
  const calls = [];
  const c = createSyncClient({ storage: memStorage(), fetchFn: async (url, opts) => {
    calls.push(url);
    return jsonRes({ access_token: 'at', refresh_token: 'rt', expires_in: 3600,
      user: { id: 'u1', email: 'a@b.es' } });
  } });
  await assert.rejects(() => c.signUp('a@b.es', 'corta12'), /8/);
  assert.equal(calls.length, 0); // ni llega a la red
  await c.signIn('a@b.es', 'seis66'); // cuenta antigua de 6: entra
  await assert.rejects(() => c.updatePassword('corta12'), /8/);
  await c.updatePassword('ocho-ocho');
});

test('3.5 errores accionables, espera creciente y última sync en la píldora', () => {
  assert.equal(syncRetryDelay(0), 5000);
  assert.ok(syncRetryDelay(1) > syncRetryDelay(0));
  assert.ok(syncRetryDelay(99) <= 60000);
  const offline = syncErrorInfo(new TypeError('Failed to fetch'));
  assert.equal(offline.kind, 'offline');
  assert.match(offline.text, /sin conexión/i);
  assert.equal(offline.retry, true);
  const perm = syncErrorInfo(Object.assign(new Error('permission denied'), { code: '42501' }));
  assert.match(perm.text, /SQL/);
  assert.equal(perm.retry, false);
  const server = syncErrorInfo(Object.assign(new Error('boom'), { status: 503 }));
  assert.match(server.text, /reintentará|vuelve a intentarlo/i);
  assert.equal(server.retry, true);
  const auth = syncErrorInfo(Object.assign(new Error('JWT expired'), { status: 401 }));
  assert.match(auth.text, /sesión|entra/i);
  // La píldora muestra la hora de la última sincronización correcta,
  // aunque haya cambios pendientes después.
  const ui = createSyncUI({ getState: () => baseState(), setState() {}, save: () => true,
    ensureStateShape: s => s, saveAutoBackup: async () => {},
    isCorruptDecisionPending: () => false, getTab: () => 'ajustes',
    render() {}, toast() {}, field: (l, i) => i, openSheet() {}, closeSheet() {},
    clearUndo() {}, setSkipTypedOnce() {} });
  ui.syncClient.setMeta({ lastSyncOkAt: Date.parse('2026-12-11T09:30:00'), dirty: true });
  // Sin sesión no hay píldora; el texto de estado sí nombra la última sync.
  assert.match(ui.syncStatusText(), /09:30/);
});
