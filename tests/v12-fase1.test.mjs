// v12 Fase 1 · sincronización y datos. Tests de comportamiento escritos
// antes del arreglo: parche JSON canónico, decideSync solo con marcas
// del servidor, nube borrada, borrado de cuenta, cifrado con clave de
// sesión + AAD, tombstones sin purga, cachés argent-* intocadas y
// versión de caché atada al contenido.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import * as M from '../model.js';
import { decideSync, createSyncClient } from '../sync.js';
import { encryptState, unlockState, createE2ESession,
  encryptWithSession, generateRecoveryCode } from '../crypto.js';
import { buildSeed } from './seed.mjs';

const plano = existsSync(new URL('../app.js', import.meta.url));
const read = p => readFileSync(new URL('../' + (plano || ['sw.js','boot.js','schema.sql'].includes(p)
  ? p : 'js/' + p), import.meta.url), 'utf8');
const jsonbOrder = v => Array.isArray(v) ? v.map(jsonbOrder)
  : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v)
        .sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0))
        .map(k => [k, jsonbOrder(v[k])]))
    : v;

test('1.1 fusión: orden de claves jsonb no crea conflictos en anidados', () => {
  const now = Date.now();
  const st = buildSeed(M);
  const rec = st.recurring[0];
  rec.paidPeriods = { '2026-12': 'pm-dec', '2026-11': 'pm-nov' };
  rec.skippedPeriods = ['2026-10'];
  st.settings.budgets = { gasto: { Comida: 30000, Ocio: 10000 }, ingreso: { Nómina: 1 } };
  st.settings.localHolidays = { '2027-11-15': 'Fiestas', '2027-11-16': 'Fiestas' };
  st.movements[0].link = { type: 'recurring', id: rec.id, period: '2026-12' };
  M.stampStateChanges(M.emptyState(), st, now - 10000);
  const local = M.normalizeState(JSON.parse(JSON.stringify(st)));
  const cloud = M.normalizeState(jsonbOrder(JSON.parse(JSON.stringify(st))));
  assert.deepEqual(M.mergeStates(local, cloud, now).conflicts, []);
  // Y un cambio real dentro de un anidado sí se detecta.
  const cloud2 = M.normalizeState(JSON.parse(JSON.stringify(st)));
  cloud2.settings.budgets.gasto.Comida = 31000;
  cloud2.settingsUpdatedAt = { ...(cloud2.settingsUpdatedAt || {}),
    budgets: (local.settingsUpdatedAt?.budgets || now) + 1000 };
  const r = M.mergeStates(local, cloud2, now);
  assert.equal(r.state.settings.budgets.gasto.Comida, 31000);
});

test('1.2 decideSync: solo marcas del servidor + dirty, sin reloj local', () => {
  const both = { localHasData: true, cloudHasData: true, cloudExists: true };
  // Nube sin moverse desde la base: dirty sube, sin dirty nada. La marca
  // local (reloj del móvil, aunque vaya adelantado) no decide.
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 2000, lastSyncedAt: 2000, dirty: true }), 'upload');
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 2000, lastSyncedAt: 2000, dirty: false }), 'none');
  // Nube movida desde la base: baja; con dirty, conflicto (fusión).
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 3000, lastSyncedAt: 2000, dirty: false }), 'download');
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 3000, lastSyncedAt: 2000, dirty: true }), 'conflict');
  // Sin base común: decisión, mande quien mande por reloj.
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 3000, lastSyncedAt: 0, dirty: true }), 'needs-decision');
  // Marca del servidor que retrocede (restauración): decisión, no pisar.
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 1000, lastSyncedAt: 2000, dirty: true }), 'needs-decision');
  // Parámetros viejos ignorados aunque vengan en la llamada.
  assert.equal(decideSync({ ...both, cloudUpdatedAt: 2000, lastSyncedAt: 2000,
    dirty: false, localUpdatedAt: 999999999, now: 1 }), 'none');
});

test('1.2 reloj híbrido: editar tras ver una marca futura la supera', () => {
  const prev = buildSeed(M);
  const future = Date.now() + 86400000;
  M.stampStateChanges(M.emptyState(), prev, future); // otro aparato, reloj mal
  const next = JSON.parse(JSON.stringify(prev));
  next.movements[0].note = 'Editado aquí con la hora bien';
  M.stampStateChanges(prev, next, Date.now());
  assert.ok(next.movements[0].updatedAt > future,
    'la edición causal gana a la marca futura que ya había visto');
  const r = M.mergeStates(next, prev, Date.now());
  assert.equal(r.state.movements.find(m => m.id === next.movements[0].id).note,
    'Editado aquí con la hora bien');
});

test('1.3 nube borrada con sync previa: decisión, no resubida silenciosa', () => {
  assert.equal(decideSync({ localHasData: true, cloudHasData: false,
    cloudExists: false, lastSyncedAt: 2000, dirty: false }), 'cloud-deleted');
  assert.equal(decideSync({ localHasData: true, cloudHasData: false,
    cloudExists: true, lastSyncedAt: 2000, dirty: true }), 'cloud-deleted');
  // Sin sync previa es la primera subida normal.
  assert.equal(decideSync({ localHasData: true, cloudHasData: false,
    cloudExists: false, lastSyncedAt: 0 }), 'upload');
  assert.equal(decideSync({ localHasData: false, cloudHasData: false,
    cloudExists: false, lastSyncedAt: 2000 }), 'none');
  const ui = read('sync-ui.js');
  assert.match(ui, /cloud-deleted/);
});

test('1.4 borrado de cuenta: RPC security definer y hoja de confirmación', async () => {
  const calls = [];
  const storage = { get: () => null, set: () => {}, del: () => {} };
  const client = createSyncClient({ storage, fetchFn: async (url, opts) => {
    calls.push([url, opts?.method]);
    if (url.includes('/auth/v1/token'))
      return { ok: true, status: 200, text: async () => JSON.stringify({
        access_token: 'tok', refresh_token: 'ref', expires_in: 3600,
        user: { id: 'u1', email: 'a@b.es' } }) };
    return { ok: true, status: 200, text: async () => 'null' };
  } });
  await client.signIn('a@b.es', 'password-larga');
  await client.deleteAccount();
  assert.ok(calls.some(([u, m]) => u.includes('/rest/v1/rpc/aine_delete_account') && m === 'POST'));
  const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8');
  assert.match(schema, /create or replace function public\.aine_delete_account\(\)/);
  assert.match(schema, /security definer/);
  assert.match(schema, /delete from auth\.users where id = auth\.uid\(\)/);
  assert.match(schema, /user_id uuid primary key references auth\.users \(id\) on delete cascade/i,
    'el borrado de la cuenta debe eliminar también su fila de datos en la nube');
  assert.match(schema, /revoke all on function public\.aine_delete_account\(\) from public, anon/);
  assert.match(schema, /grant execute on function public\.aine_delete_account\(\) to authenticated/);
  assert.match(read('sync-ui.js'), /openDeleteAccountSheet/);
  assert.match(read('sync-ui.js'), /Exporta una copia antes si quieres/,
    'la confirmación debe recordar exportar antes del borrado irreversible');
});

test('1.5 cifrado: clave de sesión, IV nuevo, AAD e iter acotado', async () => {
  const st = { movements: [{ id: 'm1', amountCents: 100 }] };
  const session = await createE2ESession('frase larga de prueba');
  const a = await encryptWithSession(session, st);
  const b = await encryptWithSession(session, st);
  assert.notEqual(a.iv, b.iv, 'IV nuevo por subida');
  assert.equal(a.salt, b.salt, 'misma sal de sesión: clave derivada una vez');
  assert.equal(a.aad, 1);
  assert.deepEqual((await unlockState(a, 'frase larga de prueba')).state, st);
  // Manipular iter o versión rompe la autenticación (AAD).
  await assert.rejects(() => unlockState({ ...a, iter: a.iter + 1 }, 'frase larga de prueba'));
  await assert.rejects(() => unlockState({ ...a, iter: 99999999 }, 'frase larga de prueba'),
    /iteraciones|no abre/);
  await assert.rejects(() => unlockState({ ...a, iter: 10 }, 'frase larga de prueba'));
  // Sobre antiguo sin AAD sigue abriendo (compatibilidad).
  const legacy = await encryptState(st, 'frase larga de prueba');
  assert.deepEqual((await unlockState(legacy, 'frase larga de prueba')).state, st);
  // Ofrecerlo al crear la cuenta.
  assert.match(read('sync-ui.js'), /auth-e2e|Activar el cifrado.*recomendado|recomendado.*cifrado/i);
});

test('1.6 tombstones viejos no resucitan filas tras >90 días', () => {
  const now = Date.now();
  const old = now - 200 * 864e5;
  const local = buildSeed(M);
  const cloud = buildSeed(M);
  const victim = cloud.movements[0];
  local.movements = local.movements.filter(m => m.id !== victim.id);
  local.tombstones = [{ c: 'movements', id: victim.id, at: old }];
  victim.updatedAt = old - 1000;
  const r = M.mergeStates(local, cloud, now);
  assert.ok(!r.state.movements.some(m => m.id === victim.id),
    'el borrado antiguo sigue ganando');
  // Y al guardar tampoco se purga.
  const next = JSON.parse(JSON.stringify(local));
  M.stampStateChanges(local, next, now);
  assert.ok((next.tombstones || []).some(t => t.id === victim.id));
});

test('1.7 sw/boot no borran cachés argent-*', () => {
  for (const f of ['sw.js', 'boot.js']) {
    const src = read(f);
    assert.doesNotMatch(src, /startsWith\('argent-'\)|indexOf\('argent-'\)/,
      `${f} no debe borrar argent-*`);
  }
});

test('1.8 versión de caché atada al contenido', async () => {
  const { checkCacheVersion } = await import('./check-cache-version.mjs');
  const r = checkCacheVersion();
  assert.equal(r.ok, true, r.message);
});


test('1.9 código de recuperación sobrevive a subidas cifradas sucesivas', async () => {
  const state = { movements: [{ id: 'm1', amountCents: 1250 }] };
  const passphrase = 'frase de cifrado de prueba';
  const code = generateRecoveryCode();
  assert.match(code, /^[A-HJ-NP-Z2-9]{4}(?:-[A-HJ-NP-Z2-9]{4}){5}$/);
  const session = await createE2ESession(passphrase);
  const first = await encryptWithSession(session, state, code);
  const second = await encryptWithSession(session, { ...state, revision: 2 });
  assert.deepEqual((await unlockState(second, code)).state, { ...state, revision: 2 });
  assert.deepEqual((await unlockState(second, passphrase)).state, { ...state, revision: 2 });
  assert.deepEqual((await unlockState(first, code)).state, state);
});


test('1.10 sync cancela operaciones asíncronas al cambiar de cuenta', () => {
  const ui = read('sync-ui.js');
  assert.match(ui, /const assertCurrentSync = \(\) =>/);
  assert.match(ui, /gen !== syncGeneration \|\| syncClient\.session\?\.user\?\.id !== userId/);
  assert.match(ui, /assertCurrentSync\(\);[\s\S]{0,500}const pushedHash/,
    'la subida comprueba la sesión tras las copias previas');
  assert.match(ui, /await encryptWithSession\(e2eSession, payload\);[\s\S]{0,160}assertCurrentSync\(\);/,
    'la subida vuelve a comprobar después del cifrado');
  assert.match(ui, /assertCurrentSync\(\);[\s\S]{0,400}const before = JSON\.stringify\(getState\(\)\)/,
    'la descarga no sustituye el estado tras cambiar de sesión');
  const decryptAt = ui.indexOf('await unlockState(cloudRaw.data, e2ePassphrase,'); // v251: con sesión reutilizable
  const uploadAt = ui.indexOf('await syncClient.pushCloud(payload,');
  assert.ok(decryptAt >= 0 && ui.indexOf('assertCurrentSync();', decryptAt) > decryptAt,
    'el descifrado no permite continuar con una sesión distinta');
  assert.ok(uploadAt >= 0 && ui.indexOf('assertCurrentSync();', uploadAt) > uploadAt,
    'la respuesta de subida no actualiza metadatos de otra cuenta');
  assert.match(ui, /AINE_SYNC_CANCELLED/);
});


test('1.12 fusión que supera 200.000 tombstones se marca y no se normaliza en silencio', () => {
  const limit = M.LIMITS.MAX_ROWS_PER_COLLECTION;
  const local = M.emptyState(), cloud = M.emptyState();
  const localCount = Math.floor(limit / 2) + 1;
  const cloudCount = limit - localCount + 1;
  local.tombstones = Array.from({ length: localCount },
    (_, i) => ({ c: 'movements', id: `local-deleted-${i}`, at: i + 1 }));
  cloud.tombstones = Array.from({ length: cloudCount },
    (_, i) => ({ c: 'movements', id: `cloud-deleted-${i}`, at: i + 1 }));
  const merged = M.mergeStates(local, cloud);
  assert.equal(merged.state.tombstones.length, limit + 1);
  assert.deepEqual(merged.oversized, ['tombstones'],
    'la fusión debe señalar que la unión supera el límite aunque cada lado sea válido');
  assert.equal(local.tombstones.length, localCount);
  assert.equal(cloud.tombstones.length, cloudCount);
  const ui = read('sync-ui.js');
  assert.match(ui, /La fusión supera el límite seguro/);
  assert.match(ui, /mergeTooLarge/,
    'la sincronización debe pedir elegir una copia y no aplicar la fusión oversized');
});

test('1.11 carga local con más de 200.000 tombstones conserva el estado intacto', () => {
  const raw = M.emptyState();
  raw.movements = [{ id: 'm1', date: '2026-12-01', kind: 'gasto',
    amountCents: 100, accountId: raw.accounts[0].id, category: 'Otros', note: '' }];
  raw.tombstones = Array.from({ length: M.LIMITS.MAX_ROWS_PER_COLLECTION + 1 },
    (_, i) => ({ c: 'movements', id: `deleted-${i}`, at: i + 1 }));
  const loaded = M.normalizeStateWithReport(raw);
  assert.strictEqual(loaded.state, raw,
    'el normalizador debe devolver el estado original, no caer a uno vacío');
  assert.equal(loaded.state.tombstones.length, M.LIMITS.MAX_ROWS_PER_COLLECTION + 1);
  assert.equal(M.droppedTotal(loaded.report), 0);
  assert.deepEqual(loaded.report.oversized, ['tombstones'],
    'la carga debe señalar que la colección se conserva sin normalizar');
  const storeSource = read('store.js');
  assert.match(storeSource, /loaded\.report\.oversized\?\.length/,
    'el almacén debe bloquear guardados y respaldar el original');
  assert.match(storeSource, /'tombstones','entryTombstones','categoryRenames'\]/,
    'un tombstones que no sea lista también requiere revisión');
  const appSource = read('app.js');
  assert.match(appSource, /report\.oversized\?\.length/,
    'los cambios recibidos desde otra pestaña tampoco se aplican en silencio');
  assert.match(appSource, /const malformed =/,
    'una colección con forma incorrecta recibida de otra pestaña requiere revisión');
  assert.match(appSource, /Number\(parsed\.schemaVersion\) > M\.SCHEMA_VERSION/,
    'una versión futura recibida de otra pestaña no debe poder sobrescribirse');
  assert.throws(() => M.importBackup(JSON.stringify(raw)), /demasiado grande/,
    'la importación explícita sigue rechazando copias que superan el límite');
});
