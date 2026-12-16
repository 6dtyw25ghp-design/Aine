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
  // Conflicto: cambios locales sin subir y nube movida desde la base.
  // v12 Fase 1.2: ya no hay conflict-upload/download según el reloj
  // local; un solo 'conflict' y la fusión por registro decide por fila.
  assert.equal(decideSync({ localHasData: true, cloudHasData: true,
    cloudUpdatedAt: 200, lastSyncedAt: 100, dirty: true }), 'conflict');
  // Primera entrada con datos en ambos y sin base común: decide la persona.
  assert.equal(decideSync({ localHasData: true, cloudHasData: true,
    localUpdatedAt: 0, cloudUpdatedAt: 200, lastSyncedAt: 0 }), 'needs-decision');
  assert.equal(decideSync({ localHasData: true, cloudHasData: true,
    localUpdatedAt: 300, cloudUpdatedAt: 200, lastSyncedAt: 200, dirty: true }), 'upload');
  assert.equal(decideSync({ localHasData: true, cloudHasData: true,
    localUpdatedAt: 200, cloudUpdatedAt: 200, lastSyncedAt: 200 }), 'none');
});

test('hasData distingue app vacía de app con datos', () => {
  assert.equal(hasData({ onboarded: false, movements: [], bote: [], shifts: [],
    recurring: [], scheduled: [], hora: [], accounts: [{ openingCents: 0 }] }), false);
  assert.equal(hasData({ onboarded: true }), false); // onboarded solo no es dato
  assert.equal(hasData({ bote: [{ amountCents: 100 }] }), true);
  assert.equal(hasData(null), false);
  assert.equal(hasData({ settings: { budgets: { gasto: { Comida: 100 } } } }), true);
  assert.equal(hasData({ categories: { gasto: ['Mi categoría'] } }), true);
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
  const r = await c.signUp('a@b.es', 'secreta-larga'); // mínimo 8 desde Fase 3.4
  assert.equal(r.needsConfirmation, true);
  assert.equal(c.session, null);
});

test('subir y bajar datos usa RLS: apikey + Bearer e insert condicionado por user_id', async () => {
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
  assert.equal(pushOpts.method, 'POST');
  assert.match(pushOpts.headers.Prefer, /return=representation/); // Fase 3.1: marca del servidor
  assert.doesNotMatch(calls.at(-1)[0], /on_conflict/);
  assert.equal(JSON.parse(pushOpts.body).user_id, 'u1');
  assert.equal(JSON.parse(pushOpts.body).updated_at, undefined); // lo pone el trigger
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

test('42501 conserva código: es permiso de tabla, no tabla ausente', async () => {
  const storage = memStorage();
  const fetchFn = async url => url.includes('grant_type=password')
    ? jsonRes({ access_token: 'tok', refresh_token: 'ref', expires_in: 3600,
        user: { id: 'u1', email: 'a@b.es' } })
    : jsonRes({ code: '42501', message: 'permission denied for table aine_data',
        hint: 'Grant the required privileges to the current role' }, 401);
  const c = createSyncClient({ fetchFn, storage });
  await c.signIn('a@b.es', 'secreta');
  await assert.rejects(() => c.fetchCloud(),
    e => e.code === '42501' && /permission denied/.test(e.message));
});

test('recuperación: correo, adopción del enlace y contraseña nueva', async () => {
  const calls = [];
  const storage = memStorage();
  const fetchFn = async (url, opts) => {
    calls.push([url, opts]);
    if (url.includes('/auth/v1/recover')) return jsonRes({});
    if (url.endsWith('/auth/v1/user') && opts.method === 'GET')
      return jsonRes({ id: 'u1', email: 'a@b.es' });
    if (url.endsWith('/auth/v1/user') && opts.method === 'PUT') return jsonRes({ id: 'u1' });
    return jsonRes({}, 404);
  };
  const c = createSyncClient({ fetchFn, storage, now: () => 1000 });
  await c.recoverPassword('a@b.es', 'https://ejemplo.es/Aine/');
  assert.match(calls.at(-1)[0], /\/auth\/v1\/recover\?redirect_to=https%3A%2F%2Fejemplo\.es%2FAine%2F/);
  const params = new URLSearchParams('access_token=tok-rec&refresh_token=ref&expires_in=3600&type=recovery');
  assert.equal(await c.adoptRecoverySession(params), true);
  assert.equal(c.session.user.id, 'u1');
  await c.updatePassword('nueva-secreta');
  assert.equal(calls.at(-1)[1].method, 'PUT');
  assert.equal(JSON.parse(calls.at(-1)[1].body).password, 'nueva-secreta');
  assert.equal(await c.adoptRecoverySession(new URLSearchParams('type=signup')), false);
});

test('borrar datos de la nube: DELETE solo de la fila propia', async () => {
  const calls = [];
  const storage = memStorage();
  const fetchFn = async (url, opts) => {
    calls.push([url, opts]);
    if (url.includes('grant_type=password'))
      return jsonRes({ access_token: 'tok', refresh_token: 'ref', expires_in: 3600,
        user: { id: 'u1', email: 'a@b.es' } });
    return jsonRes(null, 204);
  };
  const c = createSyncClient({ fetchFn, storage, now: () => 5000 });
  await c.signIn('a@b.es', 'secreta');
  await c.deleteCloud();
  const [url, opts] = calls.at(-1);
  assert.equal(opts.method, 'DELETE');
  assert.match(url, /aine_data\?user_id=eq\.u1/);
});

test('conflicto único con marcas del servidor (v12 Fase 1.2)', () => {
  // Antes: conflict-upload/download comparando con el reloj del móvil.
  // Ahora: si la nube se movió desde la base y hay dirty, 'conflict'
  // (fusión); el reloj local, adelantado o no, no decide.
  const base = { localHasData: true, cloudHasData: true, dirty: true };
  assert.equal(decideSync({ ...base, cloudUpdatedAt: 1000, lastSyncedAt: 500 }), 'conflict');
  assert.equal(decideSync({ ...base, cloudUpdatedAt: 2000, lastSyncedAt: 500 }), 'conflict');
  assert.equal(decideSync({ ...base, cloudUpdatedAt: 1000, lastSyncedAt: 0 }), 'needs-decision');
  assert.equal(decideSync({ ...base, cloudUpdatedAt: 1000, lastSyncedAt: 1000 }), 'upload');
  assert.equal(decideSync({ ...base, cloudUpdatedAt: 100000 + 86400000, lastSyncedAt: 500 }), 'conflict');
});

test('refresco concurrente comparte promesa y no borra sesión ajena', async () => {
  let refreshCalls = 0;
  const storage = memStorage();
  const fetchFn = async (url, opts) => {
    if (url.includes('grant_type=password'))
      return jsonRes({ access_token: 'tok', refresh_token: 'r1', expires_in: 1,
        user: { id: 'u1', email: 'a@b.es' } });
    if (url.includes('grant_type=refresh_token')) {
      refreshCalls++;
      await new Promise(r => setTimeout(r, 10));
      return jsonRes({ access_token: 'tok2', refresh_token: 'r2', expires_in: 3600,
        user: { id: 'u1', email: 'a@b.es' } });
    }
    return jsonRes([]);
  };
  const c = createSyncClient({ fetchFn, storage, now: () => 100000 });
  await c.signIn('a@b.es', 'secreta');
  await Promise.all([c.fetchCloud(), c.fetchCloud()]);
  assert.equal(refreshCalls, 1);
  assert.equal(c.session.access_token, 'tok2');
});

test('borrar cuenta llama al RPC autenticado y no cierra sesión si falla', async () => {
  const calls = [];
  const storage = memStorage();
  const fetchFn = async (url, opts) => {
    calls.push([url, opts]);
    if (url.includes('grant_type=password'))
      return jsonRes({ access_token: 'tok', refresh_token: 'ref', expires_in: 3600,
        user: { id: 'u-delete', email: 'a@b.es' } });
    if (url.endsWith('/rpc/aine_delete_account')) {
      assert.equal(opts.method, 'POST');
      assert.equal(opts.headers.Authorization, 'Bearer tok');
      assert.deepEqual(JSON.parse(opts.body), {});
      return jsonRes({ message: 'SQL function missing', code: 'PGRST202' }, 404);
    }
    throw new Error('petición inesperada: ' + url);
  };
  const c = createSyncClient({ fetchFn, storage, now: () => 5000 });
  await c.signIn('a@b.es', 'secreta');
  await assert.rejects(() => c.deleteAccount(), e =>
    e.status === 404 && e.code === 'PGRST202');
  assert.equal(c.session.user.id, 'u-delete');
  assert.equal(JSON.parse(storage.get('aine-supabase-session-v1')).user.id, 'u-delete');
  assert.equal(calls.filter(([url]) => url.endsWith('/rpc/aine_delete_account')).length, 1);
});

test('pushCloud no sobrescribe si la fila cambia entre lectura y PATCH', async () => {
  const storage = memStorage();
  const calls = [];
  const fetchFn = async (url, opts) => {
    calls.push([url, opts]);
    if (url.includes('grant_type=password'))
      return jsonRes({ access_token: 'tok', refresh_token: 'ref', expires_in: 3600,
        user: { id: 'u-race', email: 'a@b.es' } });
    // El servidor no devuelve filas porque updated_at ya no coincide.
    return jsonRes([]);
  };
  const c = createSyncClient({ fetchFn, storage, now: () => 5000 });
  await c.signIn('a@b.es', 'secreta');
  await assert.rejects(() => c.pushCloud({ movements: [{ id: 'local' }] },
    6000, '2026-12-16T10:00:00.000Z'), e => e.code === 'AINE_SYNC_RACE');
  const [url, opts] = calls.at(-1);
  assert.equal(opts.method, 'PATCH');
  assert.match(url, /updated_at=eq\.2026-12-16T10%3A00%3A00\.000Z/);
});

test('pushCloud convierte conflicto de inserción en carrera recuperable', async () => {
  const storage = memStorage();
  const fetchFn = async (url, opts) => {
    if (url.includes('grant_type=password'))
      return jsonRes({ access_token: 'tok', refresh_token: 'ref', expires_in: 3600,
        user: { id: 'u-insert-race', email: 'a@b.es' } });
    return jsonRes({ code: '23505', message: 'duplicate key' }, 409);
  };
  const c = createSyncClient({ fetchFn, storage, now: () => 5000 });
  await c.signIn('a@b.es', 'secreta');
  await assert.rejects(() => c.pushCloud({ movements: [{ id: 'local' }] }),
    e => e.code === 'AINE_SYNC_RACE');
});

test('refresh tardío no resucita una sesión cerrada', async () => {
  const storage = memStorage();
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  const fetchFn = async (url, opts) => {
    if (url.includes('grant_type=password'))
      return jsonRes({ access_token: 'old', refresh_token: 'r-old', expires_in: 1,
        user: { id: 'u-old', email: 'old@b.es' } });
    if (url.includes('grant_type=refresh_token')) {
      await waiting;
      return jsonRes({ access_token: 'refreshed', refresh_token: 'r-new', expires_in: 3600,
        user: { id: 'u-old', email: 'old@b.es' } });
    }
    if (url.endsWith('/auth/v1/logout')) return jsonRes({});
    return jsonRes([]);
  };
  const c = createSyncClient({ fetchFn, storage, now: () => 100000 });
  await c.signIn('old@b.es', 'secreta');
  const pending = c.fetchCloud();
  await new Promise(resolve => setImmediate(resolve));
  await c.signOut();
  release();
  await assert.rejects(() => pending, /sesión cambió/i);
  assert.equal(c.session, null);
  assert.equal(storage.get('aine-supabase-session-v1'), null);
});

test('refresh tardío no reemplaza una cuenta iniciada mientras esperaba', async () => {
  const storage = memStorage();
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  const fetchFn = async (url, opts) => {
    if (url.includes('grant_type=password')) {
      const body = JSON.parse(opts.body);
      return body.email === 'old@b.es'
        ? jsonRes({ access_token: 'old', refresh_token: 'r-old', expires_in: 1,
            user: { id: 'u-old', email: body.email } })
        : jsonRes({ access_token: 'new-account', refresh_token: 'r-account', expires_in: 3600,
            user: { id: 'u-new', email: body.email } });
    }
    if (url.includes('grant_type=refresh_token')) {
      await waiting;
      return jsonRes({ access_token: 'refreshed-old', refresh_token: 'r-refreshed', expires_in: 3600,
        user: { id: 'u-old', email: 'old@b.es' } });
    }
    return jsonRes([]);
  };
  const c = createSyncClient({ fetchFn, storage, now: () => 100000 });
  await c.signIn('old@b.es', 'secreta');
  const pending = c.fetchCloud();
  await new Promise(resolve => setImmediate(resolve));
  await c.signIn('new@b.es', 'secreta');
  release();
  await assert.rejects(() => pending, /sesión cambió/i);
  assert.equal(c.session.user.id, 'u-new');
  assert.equal(c.session.access_token, 'new-account');
  assert.equal(JSON.parse(storage.get('aine-supabase-session-v1')).user.id, 'u-new');
});


test('una petición antigua no se reintenta con el token de otra cuenta', async () => {
  const storage = memStorage();
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  let protectedCalls = 0;
  const fetchFn = async (url, opts) => {
    if (url.includes('grant_type=password')) {
      const body = JSON.parse(opts.body);
      return body.email === 'old@b.es'
        ? jsonRes({ access_token: 'old-token', refresh_token: 'old-refresh', expires_in: 3600,
            user: { id: 'u-old', email: body.email } })
        : jsonRes({ access_token: 'new-token', refresh_token: 'new-refresh', expires_in: 3600,
            user: { id: 'u-new', email: body.email } });
    }
    if (url.includes('/rest/v1/aine_data')) {
      protectedCalls++;
      assert.equal(opts.headers.Authorization, 'Bearer old-token');
      await waiting;
      return jsonRes({ message: 'JWT expired' }, 401);
    }
    throw new Error('petición inesperada: ' + url);
  };
  const c = createSyncClient({ fetchFn, storage, now: () => 5000 });
  await c.signIn('old@b.es', 'secreta');
  const pending = c.fetchCloud();
  await new Promise(resolve => setImmediate(resolve));
  await c.signIn('new@b.es', 'secreta');
  release();
  await assert.rejects(() => pending, /sesión cambió/i);
  assert.equal(protectedCalls, 1, 'no debe repetir la petición con el token nuevo');
  assert.equal(c.session.user.id, 'u-new');
  assert.equal(c.session.access_token, 'new-token');
});


test('refresh no adopta ni sobrescribe una sesión de otra cuenta guardada en otra pestaña', async () => {
  const storage = memStorage();
  let release;
  const waiting = new Promise(resolve => { release = resolve; });
  const fetchFn = async (url) => {
    if (url.includes('grant_type=password'))
      return jsonRes({ access_token: 'old-token', refresh_token: 'old-refresh', expires_in: 1,
        user: { id: 'u-old', email: 'old@b.es' } });
    if (url.includes('grant_type=refresh_token')) {
      await waiting;
      return jsonRes({ access_token: 'refreshed-old', refresh_token: 'refreshed-old-r', expires_in: 3600,
        user: { id: 'u-old', email: 'old@b.es' } });
    }
    return jsonRes([]);
  };
  const c = createSyncClient({ fetchFn, storage, now: () => 100000 });
  await c.signIn('old@b.es', 'secreta');
  const pending = c.fetchCloud();
  await new Promise(resolve => setImmediate(resolve));
  const other = { access_token: 'new-token', refresh_token: 'new-refresh',
    expires_at: 9999999, user: { id: 'u-new', email: 'new@b.es' } };
  storage.set('aine-supabase-session-v1', JSON.stringify(other));
  release();
  await assert.rejects(() => pending, /sesión cambió/i);
  assert.equal(c.session.user.id, 'u-old');
  assert.equal(JSON.parse(storage.get('aine-supabase-session-v1')).user.id, 'u-new');
});
