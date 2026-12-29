import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSyncClient, decideSync, hasData, e2eCloudProblem } from '../sync.js';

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
  // v205 (C1): la app vacía lleva las dos cuentas de partida tal cual;
  // una cuenta que no es de partida (sin id de partida) ya cuenta como
  // dato, igual que una renombrada o excluida (tests/v205.test.mjs).
  assert.equal(hasData({ onboarded: false, movements: [], bote: [], shifts: [],
    recurring: [], scheduled: [], hora: [], accounts: [
      { id: 'efectivo', name: 'Efectivo', type: 'efectivo', openingCents: 0, openingDate: null },
      { id: 'banco', name: 'Banco', type: 'banco', openingCents: 0, openingDate: null },
    ] }), false);
  assert.equal(hasData({ accounts: [{ openingCents: 0 }] }), true);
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


test('ledger RPC adapter serializa el contrato y reutiliza auth/RLS sin activarse en sync', async () => {
  const calls = [];
  const storage = memStorage();
  storage.set('aine-supabase-session-v1', JSON.stringify({
    access_token: 'ledger-access', refresh_token: 'ledger-refresh',
    expires_at: 3600000, user: { id: 'u-ledger', email: 'ledger@example.test' },
  }));
  const fetchFn = async (url, opts) => {
    calls.push({ url, opts });
    if (url.endsWith('/rest/v1/rpc/aine_sync_capabilities'))
      return jsonRes({ protocol: 1, provisioned: true, account_epoch: 3 });
    if (url.endsWith('/rest/v1/rpc/aine_sync_read'))
      return jsonRes({ account_epoch: 3, ledger_version: 7,
        snapshot_version: 4, snapshot_exists: true, through_seq: 7,
        snapshot: { data: { state: 'current' } }, batches: [] });
    if (url.endsWith('/rest/v1/rpc/aine_sync_commit'))
      return jsonRes({ ok: true, replayed: false, account_epoch: 3,
        ledger_version: 8, snapshot_version: 5 });
    if (url.endsWith('/rest/v1/rpc/aine_sync_reset'))
      return jsonRes({ ok: true, replayed: false, account_epoch: 4,
        ledger_version: 8 });
    throw new Error('RPC inesperada: ' + url);
  };
  const c = createSyncClient({ fetchFn, storage, now: () => 1000,
    url: 'https://ledger-test.supabase.co', key: 'test-publishable-key' });

  assert.deepEqual(await c.ledger.capabilities(),
    { protocol: 1, provisioned: true, account_epoch: 3 });
  const read = await c.ledger.read({
    expectedAccountEpoch: 3, afterSeq: 5, throughSeq: 7, limit: 50,
  });
  assert.equal(read.snapshot.data.state, 'current');
  assert.equal(read.through_seq, 7);
  const commitArgs = {
    commitId: '61000000-0000-4000-8000-000000000001',
    expectedAccountEpoch: 3,
    expectedSnapshotVersion: 4,
    snapshot: { state: 'next' },
    batches: [{ batch_id: '62000000-0000-4000-8000-000000000001',
      payload: [{ collection: 'movements', id: 'deleted-1' }] }],
  };
  const commit = await c.ledger.commit(commitArgs);
  assert.equal(commit.snapshot_version, 5);
  const reset = await c.ledger.reset('63000000-0000-4000-8000-000000000001', 3);
  assert.equal(reset.account_epoch, 4);

  assert.deepEqual(calls.map(x => x.url), [
    'https://ledger-test.supabase.co/rest/v1/rpc/aine_sync_capabilities',
    'https://ledger-test.supabase.co/rest/v1/rpc/aine_sync_read',
    'https://ledger-test.supabase.co/rest/v1/rpc/aine_sync_commit',
    'https://ledger-test.supabase.co/rest/v1/rpc/aine_sync_reset',
  ]);
  for (const call of calls) {
    assert.equal(call.opts.method, 'POST');
    assert.equal(call.opts.headers.apikey, 'test-publishable-key');
    assert.equal(call.opts.headers.Authorization, 'Bearer ledger-access');
    assert.equal(call.opts.headers['Content-Type'], 'application/json');
  }
  assert.deepEqual(JSON.parse(calls[0].opts.body), {});
  assert.deepEqual(JSON.parse(calls[1].opts.body), {
    p_expected_account_epoch: 3, p_after_seq: 5, p_through_seq: 7, p_limit: 50,
  });
  assert.deepEqual(JSON.parse(calls[2].opts.body), {
    p_commit_id: commitArgs.commitId,
    p_expected_account_epoch: 3,
    p_expected_snapshot_version: 4,
    p_snapshot: { state: 'next' },
    p_batches: commitArgs.batches,
  });
  assert.deepEqual(JSON.parse(calls[3].opts.body), {
    p_reset_id: '63000000-0000-4000-8000-000000000001',
    p_expected_account_epoch: 3,
  });
  // El flujo de sync sigue usando su ruta legacy hasta el corte coordinado.
  assert.equal(typeof c.fetchCloud, 'function');
  assert.equal(typeof c.pushCloud, 'function');
});

test('ledger RPC adapter renueva sesión caducada antes de llamar la RPC', async () => {
  const calls = [];
  const storage = memStorage();
  storage.set('aine-supabase-session-v1', JSON.stringify({
    access_token: 'expired-access', refresh_token: 'old-refresh',
    expires_at: 1, user: { id: 'u-ledger', email: 'ledger@example.test' },
  }));
  const fetchFn = async (url, opts) => {
    calls.push({ url, opts });
    if (url.includes('/auth/v1/token?grant_type=refresh_token'))
      return jsonRes({ access_token: 'fresh-access', refresh_token: 'rotated-refresh',
        expires_in: 3600, user: { id: 'u-ledger', email: 'ledger@example.test' } });
    if (url.endsWith('/rest/v1/rpc/aine_sync_capabilities'))
      return jsonRes({ protocol: 1, provisioned: true, account_epoch: 1 });
    throw new Error('RPC inesperada: ' + url);
  };
  const c = createSyncClient({ fetchFn, storage, now: () => 1000000,
    url: 'https://ledger-test.supabase.co', key: 'test-publishable-key' });
  await c.ledger.capabilities();
  assert.equal(calls.length, 2);
  assert.equal(calls[0].url,
    'https://ledger-test.supabase.co/auth/v1/token?grant_type=refresh_token');
  assert.equal(JSON.parse(calls[0].opts.body).refresh_token, 'old-refresh');
  assert.equal(calls[1].opts.headers.Authorization, 'Bearer fresh-access');
  assert.equal(c.session.refresh_token, 'rotated-refresh');
});

test('v323 riesgo 3 · setMeta entre pestañas no pisa claves ajenas ni resucita E2E', () => {
  const storage = memStorage();
  storage.set('aine-sync-meta-v1', JSON.stringify(
    { userId: 'u1', lastSyncedAt: 100, dirty: false }));
  const a = createSyncClient({ storage, fetchFn: async () => jsonRes([]) });
  const b = createSyncClient({ storage, fetchFn: async () => jsonRes([]) });
  a.setMeta({ lastSyncedAt: 200, lastSyncedHash: 'h2',
    e2e: true, pendingEncryptUpload: true,
    pendingE2ERecovery: { rec: 1 }, pendingE2EVerifier: { v: 1 } });
  b.setMeta({ dirty: true, localUpdatedAt: 999 });
  const stored = JSON.parse(storage.get('aine-sync-meta-v1'));
  assert.equal(stored.lastSyncedAt, 200);
  assert.equal(stored.lastSyncedHash, 'h2');
  assert.equal(stored.dirty, true);
  assert.equal(stored.pendingEncryptUpload, true);
  assert.deepEqual(stored.pendingE2ERecovery, { rec: 1 });
  assert.equal(b.meta.lastSyncedAt, 200);
  // Y al revés: limpiar la intención en A no resucita por B.
  a.setMeta({ pendingEncryptUpload: false, pendingE2ERecovery: null,
    pendingE2EVerifier: null });
  b.setMeta({ localUpdatedAt: 1000 });
  const stored2 = JSON.parse(storage.get('aine-sync-meta-v1'));
  assert.equal(stored2.pendingEncryptUpload, false);
  assert.equal(stored2.pendingE2ERecovery, null);
  assert.equal(stored2.lastSyncedAt, 200);
});

test('v323 riesgo 3 · logout o cambio de cuenta en otra pestaña detiene esta', async () => {
  const storage = memStorage();
  const seed = (id, tok) => storage.set('aine-supabase-session-v1',
    JSON.stringify({ access_token: tok, refresh_token: 'r-' + tok,
      expires_at: Date.now() + 3600_000, user: { id, email: id + '@b.es' } }));
  seed('u1', 'tok-u1');
  const calls = [];
  const fetchFn = async (url, opts) => { calls.push([url, opts]); return jsonRes([]); };
  const b = createSyncClient({ storage, fetchFn });
  // Logout en la otra pestaña: esta no baja nada con el token viejo.
  storage.del('aine-supabase-session-v1');
  await assert.rejects(() => b.fetchCloud(), /sesión cambió|Sin sesión/i);
  assert.equal(calls.length, 0);
  assert.equal(b.session, null);
  // Cambio de cuenta: no se sube nada a la cuenta anterior; la
  // operación nacida bajo u1 se cancela y la sesión u2 se adopta.
  seed('u1', 'tok-u1');
  const c = createSyncClient({ storage, fetchFn });
  seed('u2', 'tok-u2');
  await assert.rejects(() => c.pushCloud({ onboarded: true }),
    /sesión cambió/i);
  assert.equal(calls.length, 0, 'cero peticiones a la cuenta anterior');
  assert.equal(c.session.user.id, 'u2');
  await c.fetchCloud();
  assert.match(calls.at(-1)[0], /user_id=eq\.u2/);
  assert.equal(calls.at(-1)[1].headers.Authorization, 'Bearer tok-u2');
  // signOut de una pestaña vieja no borra la sesión nueva.
  seed('u1', 'tok-u1');
  const d = createSyncClient({ storage, fetchFn });
  seed('u2', 'tok-u2');
  await d.signOut();
  assert.equal(d.session, null);
  assert.equal(JSON.parse(storage.get('aine-supabase-session-v1')).user.id, 'u2');
  // Token rotado de la misma cuenta se adopta sin cancelar.
  seed('u1', 'tok-viejo');
  const e = createSyncClient({ storage, fetchFn });
  seed('u1', 'tok-nuevo');
  await e.fetchCloud();
  assert.equal(calls.at(-1)[1].headers.Authorization, 'Bearer tok-nuevo');
});

test('v324 riesgo 5 · e2eCloudProblem detecta rec retirado', () => {
  assert.equal(e2eCloudProblem({ e2e: true, encrypted: true, seq: 5,
    maxSeq: 5, recExpected: true, recPresent: false }), 'rec');
  assert.equal(e2eCloudProblem({ e2e: true, encrypted: true, seq: 5,
    maxSeq: 5, recExpected: true, recPresent: true }), null);
  assert.equal(e2eCloudProblem({ e2e: true, encrypted: true, seq: 5,
    maxSeq: 5, recExpected: false, recPresent: false }), null);
  assert.equal(e2eCloudProblem({ e2e: true, encrypted: true, seq: 5,
    maxSeq: 5 }), null, 'sobre viejo sin marca: compatible');
});

test('v325 auditoría · diff de meta no persistido no pisa claves nuevas de otra pestaña', () => {
  const storage = memStorage();
  storage.set('aine-sync-meta-v1', JSON.stringify(
    { userId: 'u1', dirty: true, pendingE2ERecovery: { rec: 'viejo' },
      e2eSyncSeqMax: 5 }));
  const a = createSyncClient({ storage, fetchFn: async () => jsonRes([]) });
  const realSet = storage.set;
  storage.set = () => {}; // cuota: no persiste
  a.setMeta({ dirty: false, pendingE2ERecovery: null, e2eSyncSeqMax: 5 });
  storage.set = realSet;
  // Otra pestaña persiste valores nuevos en esas claves.
  storage.set('aine-sync-meta-v1', JSON.stringify(
    { userId: 'u1', dirty: true, pendingE2ERecovery: { rec: 'nuevo' },
      e2eSyncSeqMax: 9 }));
  a.reloadExternal();
  assert.equal(a.meta.dirty, true);
  assert.deepEqual(a.meta.pendingE2ERecovery, { rec: 'nuevo' });
  assert.equal(a.meta.e2eSyncSeqMax, 9);
  a.setMeta({ localUpdatedAt: 123 });
  const stored = JSON.parse(storage.get('aine-sync-meta-v1'));
  assert.equal(stored.dirty, true);
  assert.deepEqual(stored.pendingE2ERecovery, { rec: 'nuevo' });
  assert.equal(stored.e2eSyncSeqMax, 9);
});
