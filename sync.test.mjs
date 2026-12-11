import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSyncClient, decideSync, hasData } from '../sync.js';

const memStorage = () => {
  const m = new Map();
  return { get: k => m.get(k) ?? null, set: (k, v) => m.set(k, v), del: k => m.delete(k), m };
};
const jsonRes = (body, status = 200) => ({
  ok: status < 400, status, text: async () => JSON.stringify(body),
});

test('decideSync: nube vacía sube, local vacío baja, nube nueva manda', () => {
  assert.equal(decideSync({ localHasData: true, cloudHasData: false }), 'upload');
  assert.equal(decideSync({ localHasData: false, cloudHasData: true }), 'download');
  assert.equal(decideSync({ localHasData: false, cloudHasData: false }), 'none');
  assert.equal(decideSync({ localHasData: true, cloudHasData: true,
    localUpdatedAt: 100, cloudUpdatedAt: 200, lastSyncedAt: 100 }), 'download');
  // Conflicto: cambios locales sin subir y nube más nueva.
  assert.equal(decideSync({ localHasData: true, cloudHasData: true,
    localUpdatedAt: 150, cloudUpdatedAt: 200, lastSyncedAt: 100, dirty: true }), 'conflict-download');
  // Primera entrada con datos en ambos y sin marcas: no se pisa la nube.
  assert.equal(decideSync({ localHasData: true, cloudHasData: true,
    localUpdatedAt: 0, cloudUpdatedAt: 200, lastSyncedAt: 0 }), 'conflict-download');
  assert.equal(decideSync({ localHasData: true, cloudHasData: true,
    localUpdatedAt: 300, cloudUpdatedAt: 200, lastSyncedAt: 200, dirty: true }), 'upload');
  assert.equal(decideSync({ localHasData: true, cloudHasData: true,
    localUpdatedAt: 200, cloudUpdatedAt: 200, lastSyncedAt: 200 }), 'none');
});

test('hasData distingue app vacía de app con datos', () => {
  assert.equal(hasData({ onboarded: false, movements: [], bote: [], shifts: [],
    recurring: [], scheduled: [], hora: [], accounts: [{ openingCents: 0 }] }), false);
  assert.equal(hasData({ onboarded: true }), true);
  assert.equal(hasData({ bote: [{ amountCents: 100 }] }), true);
  assert.equal(hasData(null), false);
});

test('auth REST: entrar guarda sesión persistente y salir la borra', async () => {
  const calls = [];
  const storage = memStorage();
  const fetchFn = async (url, opts) => {
    calls.push([url, opts]);
    if (url.includes('grant_type=password'))
      return jsonRes({ access_token: 'at', refresh_token: 'rt', expires_in: 3600,
        user: { id: 'u1', email: 'a@b.es' } });
    if (url.endsWith('/auth/v1/logout')) return jsonRes({});
    throw new Error('inesperado ' + url);
  };
  const c = createSyncClient({ fetchFn, storage, now: () => 1000 });
  const s = await c.signIn('a@b.es', 'secreta');
  assert.equal(s.user.id, 'u1');
  assert.ok(calls[0][1].headers.apikey.startsWith('sb_publishable_'));
  assert.equal(JSON.parse(calls[0][1].body).email, 'a@b.es');
  // Nueva instancia = recarga: la sesión sigue.
  const c2 = createSyncClient({ fetchFn, storage, now: () => 1000 });
  assert.equal(c2.session.user.email, 'a@b.es');
  await c2.signOut();
  assert.equal(c2.session, null);
  assert.equal(createSyncClient({ fetchFn, storage }).session, null);
});

test('crear cuenta con confirmación por correo no finge sesión', async () => {
  const c = createSyncClient({ storage: memStorage(),
    fetchFn: async () => jsonRes({ id: 'u2', email: 'a@b.es' }) });
  const r = await c.signUp('a@b.es', 'secreta');
  assert.equal(r.needsConfirmation, true);
  assert.equal(c.session, null);
});

test('subir y bajar datos usa RLS: apikey + Bearer y upsert por user_id', async () => {
  const calls = [];
  const storage = memStorage();
  const fetchFn = async (url, opts) => {
    calls.push([url, opts]);
    if (url.includes('grant_type=password'))
      return jsonRes({ access_token: 'at', refresh_token: 'rt', expires_in: 3600,
        user: { id: 'u1', email: 'a@b.es' } });
    if (opts.method === 'POST') return jsonRes(null, 201);
    return jsonRes([{ data: { onboarded: true }, updated_at: '2026-12-11T00:00:00Z' }]);
  };
  const c = createSyncClient({ fetchFn, storage, now: () => 5000 });
  await c.signIn('a@b.es', 'secreta');
  await c.pushCloud({ onboarded: true }, 6000);
  const [, pushOpts] = calls.at(-1);
  assert.equal(pushOpts.headers.Authorization, 'Bearer at');
  assert.match(pushOpts.headers.Prefer, /merge-duplicates/);
  assert.equal(JSON.parse(pushOpts.body).user_id, 'u1');
  const cloud = await c.fetchCloud();
  assert.equal(cloud.data.onboarded, true);
  assert.equal(cloud.updatedAt, Date.parse('2026-12-11T00:00:00Z'));
  assert.match(calls.at(-1)[0], /user_id=eq\.u1/);
});

test('token caducado se refresca y un 401 reintenta una vez', async () => {
  let dataCalls = 0;
  const storage = memStorage();
  const fetchFn = async (url, opts) => {
    if (url.includes('grant_type=password'))
      return jsonRes({ access_token: 'viejo', refresh_token: 'rt', expires_in: 10,
        user: { id: 'u1', email: 'a@b.es' } });
    if (url.includes('grant_type=refresh_token'))
      return jsonRes({ access_token: 'nuevo', refresh_token: 'rt2', expires_in: 3600,
        user: { id: 'u1', email: 'a@b.es' } });
    dataCalls++;
    if (opts.headers.Authorization === 'Bearer viejo')
      return jsonRes({ message: 'JWT expired' }, 401);
    return jsonRes([]);
  };
  let now = 0;
  const c = createSyncClient({ fetchFn, storage, now: () => now });
  await c.signIn('a@b.es', 'secreta');
  now = 60_000; // caducado: refresca antes de pedir
  assert.equal(await c.fetchCloud(), null);
  assert.equal(c.session.access_token, 'nuevo');
  assert.equal(dataCalls, 1);
});
