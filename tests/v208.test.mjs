// v208 · Fase 1 del prompt v207: fallos pendientes de la auditoría
// v206/v207. Seq E2E quemado antes de subir, contaminación E2E entre
// cuentas, copia vieja importada que ganaba a la nube, ediciones
// durante la copia previa de sync y hojas que cerraban como guardado
// cuando save() fallaba. Conductual con fetch/localStorage falsos,
// como fase0-p0; sin tocar Supabase real.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import { createSyncUI } from '../sync-ui.js';
import { encryptState, decryptState } from '../crypto.js';

const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CLOUD_AT = '2026-12-11T10:00:00.000Z';
const CLOUD_MS = Date.parse(CLOUD_AT);

const stateWith = id => {
  const st = M.emptyState();
  st.onboarded = true;
  st.movements.push({ id, date: '2026-12-02', kind: 'gasto', amountCents: 50,
    accountId: 'banco', category: 'Otros', note: id });
  return st;
};
const fakeEl = () => ({
  value: '', textContent: '', innerHTML: '', hidden: false, dataset: {},
  classList: { add() {}, remove() {}, toggle() {} },
  addEventListener() {}, click() { this.onclick?.(); },
});
const fakeSheet = () => {
  const byId = new Map();
  return {
    querySelector(sel) {
      if (!byId.has(sel)) byId.set(sel, fakeEl());
      return byId.get(sel);
    },
    querySelectorAll() { return []; },
  };
};

// SyncUI con sesión y nube falsas. fetchImpl puede interceptar
// escrituras; por defecto GET devuelve cloudData y PATCH/POST ok.
function makeSync({ meta = {}, userId = 'u1', cloudData = null, local,
  fetchImpl = null, saveAutoBackup = null }) {
  const mem = new Map();
  globalThis.localStorage = {
    getItem: k => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: k => mem.delete(k),
    key: i => [...mem.keys()][i] ?? null,
    get length() { return mem.size; },
  };
  mem.set('aine-supabase-session-v1', JSON.stringify({
    access_token: 'tok', refresh_token: 'ref',
    expires_at: Date.now() + 3600_000, user: { id: userId, email: 'a@b.es' } }));
  mem.set('aine-sync-meta-v1', JSON.stringify(meta));
  globalThis.document = { activeElement: null, querySelector: () => null };
  const calls = [], sheets = [], backups = [];
  let state = local;
  globalThis.fetch = async (url, opts = {}) => {
    const method = opts.method || 'GET';
    const body = opts.body ? JSON.parse(opts.body) : null;
    calls.push({ method, url, body });
    if (fetchImpl) {
      const r = await fetchImpl({ method, url, body, calls });
      if (r) return r;
    }
    const data = method === 'GET'
      ? (cloudData ? [{ data: cloudData, updated_at: CLOUD_AT }] : [])
      : [{ updated_at: '2026-12-12T10:00:00.000Z' }];
    return { ok: true, status: 200, text: async () => JSON.stringify(data) };
  };
  const ui = createSyncUI({
    getState: () => state, setState: next => { state = next; },
    save: () => true, ensureStateShape: st => st,
    saveAutoBackup: saveAutoBackup || (async text => { backups.push(text); }),
    isCorruptDecisionPending: () => false, getTab: () => 'hoy',
    render: () => {}, toast: () => {}, field: (l, i) => i,
    openSheet: (html, fn) => sheets.push({ html, binder: fn }),
    closeSheet: () => {}, clearUndo: () => {}, setSkipTypedOnce: () => {},
  });
  return { ui, calls, sheets, backups, getState: () => state,
    writes: () => calls.filter(c => c.method !== 'GET') };
}
const choose = async (sheets, id) => {
  const sheet = fakeSheet();
  sheets[sheets.length - 1].binder(sheet);
  await sheet.querySelector(id).onclick();
};

test('v208 · seq E2E: una subida fallida no quema el seq ni finge replay', async () => {
  const pass = 'frase de prueba larga';
  const cloudState = { ...stateWith('cloud'), syncSeq: 5 };
  const envelope = await encryptState(cloudState, pass, 'ABCD-EFGH-JKLM-NPQR');
  let patches = 0, uploaded = null;
  const { ui, sheets, writes } = makeSync({
    meta: { userId: 'u1', e2e: true, e2eSyncSeqMax: 5,
      lastSyncedAt: CLOUD_MS, dirty: true, localUpdatedAt: 1 },
    cloudData: envelope, local: stateWith('local'),
    fetchImpl: ({ method, body }) => {
      if (method === 'GET') return null;
      patches++;
      if (patches === 1)
        return { ok: false, status: 403, text: async () => '{"message":"forbidden"}' };
      uploaded = body.data;
      return null;
    },
  });
  await ui.runSync('manual'); // bloqueado: pide la frase
  assert.match(sheets.at(-1).html, /Desbloquear tus datos cifrados/);
  const unlock = fakeSheet();
  sheets.at(-1).binder(unlock);
  unlock.querySelector('#e2e-secret').value = pass;
  unlock.querySelector('#e2e-unlock-go').onclick();
  for (let i = 0; i < 100 && patches < 1; i++) await sleep(50);
  assert.equal(patches, 1, 'la primera subida se intentó y falló');
  await sleep(100);
  assert.equal(ui.syncMeta().e2eSyncSeqMax, 5,
    'el seq no se quema antes de que la subida exista en la nube');
  const sheetsBefore = sheets.length;
  await ui.runSync('manual');
  assert.ok(!sheets.slice(sheetsBefore).some(s => /copia antigua/.test(s.html)),
    'sin falso aviso de replay tras el fallo');
  assert.equal(patches, 2, 'el reintento sube');
  assert.equal(ui.syncMeta().e2eSyncSeqMax, 6, 'el seq se sella tras subir');
  const opened = await decryptState(uploaded, pass);
  assert.equal(opened.syncSeq, 6);
  assert.equal(opened.movements[0].id, 'local');
  assert.ok(uploaded.rec, 'el código de recuperación se conserva');
  assert.equal(writes().length, 2);
});

test('v208 · otra cuenta no hereda cifrado, seq ni oferta de la anterior', async () => {
  const { ui, sheets, writes } = makeSync({
    meta: { userId: 'uA', e2e: true, e2eSyncSeqMax: 9, lastSyncedAt: 123,
      dirty: true, e2eOfferPending: true },
    userId: 'uB', cloudData: stateWith('cloud'), local: stateWith('local'),
  });
  await ui.runSync('manual');
  assert.match(sheets.at(-1).html, /¿Qué datos mandan\?/,
    'sin base común con la cuenta nueva: decide la persona');
  assert.doesNotMatch(sheets.at(-1).html, /dejó de estar cifrada/);
  assert.equal(ui.syncMeta().e2e, false, 'el cifrado de A no se aplica a B');
  assert.equal(ui.syncMeta().e2eSyncSeqMax, 0);
  assert.equal(ui.syncMeta().e2eOfferPending, false);
  await choose(sheets, '#sync-choose-device');
  const [write] = writes();
  assert.equal(write.body.data.movements[0].id, 'local');
  assert.equal(write.body.data.ct, undefined, 'sube en claro: nada heredado cifra por B');
  assert.equal(write.body.data.rec, undefined, 'sin código de recuperación heredado');
});

test('v208 · importar una copia vieja no gana a la nube sin decidir', async () => {
  const { ui, sheets, writes, backups } = makeSync({
    meta: { userId: 'u1', lastSyncedAt: CLOUD_MS, dirty: true,
      localUpdatedAt: 5, pendingImportDecision: true },
    cloudData: stateWith('cloud'), local: stateWith('importado-viejo'),
  });
  await ui.runSync('manual');
  assert.match(sheets.at(-1).html, /¿Qué datos mandan\?/,
    'aunque la nube sea la base conocida, la copia importada pregunta');
  assert.deepEqual(writes(), [], 'nada sube antes de decidir');
  await choose(sheets, '#sync-choose-device');
  assert.equal(writes().length, 1, 'al elegir este aparato, sube');
  assert.match(backups.join(''), /cloud/, 'la nube quedó en la copia previa');
  assert.equal(ui.syncMeta().pendingImportDecision, false,
    'la decisión consume la marca de importado');
  // La hoja de importar no sella la copia como edición nueva y avisa
  // a sync para que pregunte en vez de ganar en silencio.
  assert.match(src('sheets-misc.js'), /saveDurable\(\{ stamp: false \}\)/, 'v281: importar espera durable sin sellar');
  assert.match(src('sheets-misc.js'), /markImportedState\?\.\(\)/);
  assert.match(src('app.js'), /markImportedState/);
});

test('v208 · edición durante la copia previa de descarga no se pisa', async () => {
  const local = stateWith('local');
  let uiRef = null, edited = false;
  const made = makeSync({
    meta: { userId: 'u1', lastSyncedAt: CLOUD_MS - 1000, dirty: false },
    cloudData: stateWith('cloud'), local,
    saveAutoBackup: async () => {
      if (edited) return;
      edited = true;
      local.movements.push({ id: 'edit', date: '2026-12-03', kind: 'gasto',
        amountCents: 75, accountId: 'banco', category: 'Otros', note: 'edit' });
      uiRef.syncClient.setMeta({ dirty: true, localUpdatedAt: Date.now() });
    },
  });
  uiRef = made.ui;
  await made.ui.runSync('manual');
  assert.equal(made.getState(), local, 'la descarga no sustituye lo editado en vuelo');
  assert.deepEqual(made.getState().movements.map(m => m.id), ['local', 'edit']);
  assert.deepEqual(made.writes(), [], 'nada se subió pisando la edición');
  await sleep(700); // el reintento redecide y fusiona sin perder la edición
  assert.ok(made.getState().movements.some(m => m.id === 'edit'),
    'la edición sobrevive a la redecisión');
});

test('v208 · edición durante la copia previa de fusión no se pisa', async () => {
  const local = stateWith('local');
  let uiRef = null, edited = false;
  const made = makeSync({
    meta: { userId: 'u1', lastSyncedAt: CLOUD_MS - 1000, dirty: true,
      localUpdatedAt: 5 },
    cloudData: stateWith('cloud'), local,
    saveAutoBackup: async () => {
      if (edited) return;
      edited = true;
      local.movements.push({ id: 'edit', date: '2026-12-03', kind: 'gasto',
        amountCents: 75, accountId: 'banco', category: 'Otros', note: 'edit' });
      uiRef.syncClient.setMeta({ dirty: true, localUpdatedAt: Date.now() });
    },
  });
  uiRef = made.ui;
  await made.ui.runSync('manual');
  assert.equal(made.getState(), local, 'la fusión vieja no sustituye lo editado');
  assert.deepEqual(made.writes(), [], 'la fusión sin la edición no se sube');
  await sleep(700);
  assert.ok(made.getState().movements.some(m => m.id === 'edit'));
  assert.ok(made.getState().movements.some(m => m.id === 'cloud'),
    'la redecisión fusiona con la edición incluida');
});

test('v208 · la hoja no cierra como guardado si dispatch/save falla', async () => {
  const { createSheetsDinero } = await import('../sheets-dinero.js');
  let closes = 0, dispatchOk = false, sheetHtml = '', binder = null;
  const state = stateWith('local');
  const dinero = createSheetsDinero({
    getState: () => state, toast: () => {},
    dispatch: () => dispatchOk,
    openSheet: (html, fn) => { sheetHtml = html; binder = fn; },
    closeSheet: () => { closes++; }, openSheetAfterClose: () => {},
    amountKeypadHTML: () => '', bindAmountKeypad: () => ({ cents: () => 100, setSource() {} }),
    field: (l, i) => i, signField: () => '', accountOptions: () => '',
    categoryOptions: () => '', renameCategoryEverywhere: () => {},
    deleteCategoryReassignEverywhere: () => {}, recurringStart: () => '2026-12',
    today: () => '2026-12-19', getFinMonth: () => '2026-12',
    openBoteSheet: () => {}, openContextMenu: () => {},
  });
  dinero.openMovementSheet(null, 'gasto');
  assert.match(sheetHtml, /Nuevo gasto/);
  const sheet = fakeSheet();
  binder(sheet);
  sheet.querySelector('#m-date').value = '2026-12-19';
  sheet.querySelector('#m-account').value = 'banco';
  sheet.querySelector('#m-category').value = 'Otros';
  sheet.querySelector('#m-save').onclick();
  assert.equal(closes, 0, 'con save() fallido la hoja sigue abierta con lo tecleado');
  dispatchOk = true;
  sheet.querySelector('#m-save').onclick();
  assert.equal(closes, 1, 'guardando bien, cierra como siempre');
  // Ninguna hoja de día/dinero cierra en línea suelta tras dispatch:
  // el cierre va condicionado al resultado (patrón de importar CSV).
  for (const f of ['sheets-dia.js', 'sheets-dinero.js'])
    assert.doesNotMatch(src(f), /^\s+closeSheet\(\);$/m,
      `${f}: cierre sin condicionar a que guardar haya ido bien`);
});
