// v248 · Tanda P0 de la auditoría externa sobre v246.
// 1) La fusión entre aparatos borraba pagos (paidPeriods/skippedPeriods,
//    patas de bote y scheduled se fusionan por entrada, no por fila).
// 3) El código de recuperación E2E se podía perder: nada se activa hasta
//    confirmar que se ha guardado tecleando un grupo del código.
// 4) Desactivar el cifrado podía revertirse solo tras recargar: la
//    intención vive en los metadatos locales de sync hasta subir.
// 5) localHolidays/budgets/categories se fusionaban como bloque y la
//    edición perdedora de una fila no se avisaba (discarded + mensaje).
// Conductual: modelo puro y sync-ui con fetch/localStorage falsos,
// como v208. Sin tocar Supabase real.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import { createSyncUI } from '../sync-ui.js';
import { encryptState, decryptState, isEncryptedData } from '../crypto.js';

const clone = x => JSON.parse(JSON.stringify(x));
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Base común sellada en ~1000: cada aparato edita después (2000/3000)
// y mergeStates recibe baseAt=1500 (la marca de servidor de la última
// sync común, posterior a los sellos de la base), como sync-ui pasa
// lastSyncedAt.
function baseState() {
  const st = M.emptyState();
  st.onboarded = true;
  st.recurring.push({ id: 'r1', name: 'Alquiler', kind: 'gasto',
    amountCents: 20000, day: 5, accountId: 'banco', category: 'Casa',
    everyMonths: 1, createdAt: '2026-10-01', paidPeriods: {} });
  st.scheduled.push({ id: 's1', name: 'Taller', amountCents: 12113,
    date: '2026-12-31', kind: 'gasto', accountId: 'banco',
    category: 'Transporte', paidMovementId: null });
  M.stampStateChanges(M.emptyState(), st, 1000);
  return st;
}
const device = (base, at, edit) => {
  const st = clone(base);
  edit(st);
  M.stampStateChanges(base, st, at);
  return st;
};
const merge = (a, b) => M.mergeStates(clone(a), clone(b), 10000, { baseAt: 1500 });

test('v248 P0-1 · meses distintos en cada aparato: se unen, saldo −400 €', () => {
  const base = baseState();
  const a = device(base, 2000, st => M.payRecurring(st, 'r1', '2026-11'));
  const b = device(base, 3000, st => M.payRecurring(st, 'r1', '2026-12'));
  const r = merge(a, b);
  assert.deepEqual(r.conflicts, []);
  assert.deepEqual(Object.keys(r.state.recurring[0].paidPeriods).sort(),
    ['2026-11', '2026-12']);
  assert.equal(r.state.movements.length, 2);
  assert.equal(M.totalBalance(r.state), -40000);
  assert.equal(r.discarded, 0, 'nadie editó lo mismo: nada descartado');
  // Conmutativa: el orden local/nube no cambia el resultado en dinero.
  const rev = merge(b, a);
  assert.equal(M.totalBalance(rev.state), -40000);
  assert.deepEqual(Object.keys(rev.state.recurring[0].paidPeriods).sort(),
    ['2026-11', '2026-12']);
  assert.deepEqual(M.assertInvariants(r.state), []);
});

test('v248 P0-1 · mismo mes en ambos: un solo movimiento, nunca dos', () => {
  const base = baseState();
  const a = device(base, 2000, st => M.payRecurring(st, 'r1', '2026-11'));
  const b = device(base, 3000, st => M.payRecurring(st, 'r1', '2026-11'));
  const r = merge(a, b);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.state.movements.length, 1);
  assert.equal(M.totalBalance(r.state), -20000);
  assert.equal(r.state.recurring[0].paidPeriods['2026-11'],
    r.state.movements[0].id);
  // Mismo mes con importes distintos: conflicto, no se decide a ciegas.
  const c = device(base, 3000, st => M.payRecurring(st, 'r1', '2026-11', 21000));
  const r2 = merge(a, c);
  assert.equal(r2.conflicts.length, 1);
  assert.equal(r2.conflicts[0].c, 'recurring');
});

test('v248 P0-1 · apuntar contra desapuntar: manda el desapuntado real', () => {
  const base = baseState();
  M.payRecurring(base, 'r1', '2026-11');
  M.stampStateChanges(M.emptyState(), base, 1000);
  const unpay = device(base, 2000, st => M.unpayRecurring(st, 'r1', '2026-11'));
  const idle = clone(base);
  for (const r of [merge(unpay, idle), merge(idle, unpay)]) {
    assert.deepEqual(r.conflicts, []);
    assert.deepEqual(r.state.recurring[0].paidPeriods, {});
    assert.equal(r.state.movements.length, 0);
    assert.equal(M.totalBalance(r.state), 0);
  }
  // Desapuntar y volver a apuntar (movimiento nuevo) gana al desapuntado.
  const repay = device(base, 3000, st => {
    M.unpayRecurring(st, 'r1', '2026-11');
    M.payRecurring(st, 'r1', '2026-11');
  });
  const r = merge(unpay, repay);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.state.movements.length, 1);
  assert.equal(M.totalBalance(r.state), -20000);
});

test('v248 P0-1 · omitir contra apuntar y omisión que no se pierde', () => {
  const base = baseState();
  const skip = device(base, 2000, st => M.skipRecurring(st, 'r1', '2026-11'));
  const paySame = device(base, 3000, st => M.payRecurring(st, 'r1', '2026-11'));
  const r = merge(skip, paySame);
  assert.deepEqual(r.conflicts, []);
  assert.ok(r.state.recurring[0].paidPeriods['2026-11'], 'apuntado manda');
  assert.ok(!(r.state.recurring[0].skippedPeriods || []).includes('2026-11'));
  assert.equal(M.totalBalance(r.state), -20000);
  // Omitir un mes y apuntar otro: las dos cosas sobreviven.
  const payOther = device(base, 3000, st => M.payRecurring(st, 'r1', '2026-12'));
  const r2 = merge(skip, payOther);
  assert.deepEqual(r2.conflicts, []);
  assert.deepEqual(r2.state.recurring[0].skippedPeriods, ['2026-11']);
  assert.ok(r2.state.recurring[0].paidPeriods['2026-12']);
});

test('v248 P0-1 · scheduled: pagar en uno y editar el nombre en otro', () => {
  const base = baseState();
  const pay = device(base, 2000, st => M.payScheduled(st, 's1'));
  const rename = device(base, 3000,
    st => { st.scheduled[0].name = 'Taller (revisado)'; });
  const r = merge(pay, rename);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.state.scheduled[0].name, 'Taller (revisado)');
  assert.ok(r.state.scheduled[0].paidMovementId, 'el pago no se pierde');
  assert.equal(r.state.movements.length, 1);
  assert.equal(M.totalBalance(r.state, '2026-12-31'), -12113); // v252: el 31 es Programado hasta su fecha
  // Desapuntar de verdad (tombstone) sí quita el pago.
  const basePaid = baseState();
  M.payScheduled(basePaid, 's1');
  M.stampStateChanges(M.emptyState(), basePaid, 1000);
  const unpay = device(basePaid, 2000, st => M.unpayScheduled(st, 's1'));
  const r2 = merge(unpay, clone(basePaid));
  assert.equal(r2.state.scheduled[0].paidMovementId, null);
  assert.equal(r2.state.movements.length, 0);
});

test('v248 P0-1 · bote cobrado en ambos: una sola pata; cobrado contra pendiente avisa', () => {
  const base = baseState();
  const a = device(base, 2000,
    st => M.upsertBote(st, { date: '2026-12-10', amountCents: 5000 }));
  const b = device(base, 3000,
    st => M.upsertBote(st, { date: '2026-12-10', amountCents: 5000 }));
  const r = merge(a, b);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.state.bote.length, 1);
  assert.equal(r.state.movements.length, 1, 'sin patas duplicadas');
  assert.equal(M.totalBalance(r.state), 5000);
  assert.equal(r.discarded, 0);
  // Cobrado en uno, pendiente (posterior) en otro: manda el posterior,
  // pero queda contado como edición coincidente, no en silencio.
  const pending = device(base, 3000, st => M.upsertBote(st,
    { date: '2026-12-10', amountCents: 0, status: 'pendiente', note: 'aún no' }));
  const r2 = merge(a, pending);
  assert.deepEqual(r2.conflicts, []);
  assert.equal(r2.state.bote[0].status, 'pendiente');
  assert.equal(r2.state.movements.length, 0);
  assert.equal(r2.discarded, 1);
});

test('v248 P0-5 · festivos, presupuestos y categorías se unen por entrada', () => {
  const base = baseState();
  const a = device(base, 2000, st => {
    st.settings.localHolidays = { '2027-01-06': 'Reyes' };
    st.settings.budgets = { gasto: { Comida: 30000 }, ingreso: {} };
    st.categories.gasto = [...st.categories.gasto, 'Mascota'];
  });
  const b = device(base, 3000, st => {
    st.settings.localHolidays = { '2027-05-01': 'Trabajo' };
    st.settings.budgets = { gasto: { Ocio: 10000 }, ingreso: {} };
    st.categories.gasto = [...st.categories.gasto, 'Deporte'];
  });
  const r = merge(a, b);
  assert.deepEqual(r.conflicts, []);
  assert.deepEqual(r.state.settings.localHolidays,
    { '2027-01-06': 'Reyes', '2027-05-01': 'Trabajo' });
  assert.deepEqual(r.state.settings.budgets.gasto,
    { Comida: 30000, Ocio: 10000 });
  assert.ok(r.state.categories.gasto.includes('Mascota'));
  assert.ok(r.state.categories.gasto.includes('Deporte'));
  assert.equal(r.discarded, 0);
  // Misma entrada con valores distintos: manda el sello posterior y
  // la edición coincidente queda contada.
  const c = device(base, 2000, st => {
    st.settings.localHolidays = { '2027-01-06': 'Reyes' };
    st.settings.budgets = { gasto: { Comida: 30000 }, ingreso: {} };
  });
  const d = device(base, 3000, st => {
    st.settings.localHolidays = { '2027-01-06': 'Epifanía' };
    st.settings.budgets = { gasto: { Comida: 35000 }, ingreso: {} };
  });
  const r2 = merge(c, d);
  assert.deepEqual(r2.conflicts, []);
  assert.equal(r2.state.settings.localHolidays['2027-01-06'], 'Epifanía');
  assert.equal(r2.state.settings.budgets.gasto.Comida, 35000);
  assert.equal(r2.discarded, 2);
});

test('v248 P0-5 · misma fila editada en ambos: gana la última y se cuenta', () => {
  const base = baseState();
  base.movements.push({ id: 'm1', date: '2026-12-02', kind: 'gasto',
    amountCents: 1000, accountId: 'banco', category: 'Casa', note: 'x' });
  M.stampStateChanges(M.emptyState(), base, 1000);
  const a = device(base, 2000, st => { st.movements[0].amountCents = 1500; });
  const b = device(base, 3000, st => { st.movements[0].amountCents = 1800; });
  const r = merge(a, b);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.state.movements[0].amountCents, 1800);
  assert.equal(r.discarded, 1);
  // Editada solo en un aparato (el otro trae la base): nada descartado.
  const r2 = merge(a, clone(base));
  assert.equal(r2.state.movements[0].amountCents, 1500);
  assert.equal(r2.discarded, 0);
});

// ---------- sync-ui con fetch/localStorage falsos (como v208) ----------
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
function makeSync({ meta = {}, cloudData = null, local, fetchImpl = null,
  mem = new Map(), shareOrDownload = null }) {
  globalThis.localStorage = {
    getItem: k => mem.get(k) ?? null,
    setItem: (k, v) => mem.set(k, String(v)),
    removeItem: k => mem.delete(k),
    key: i => [...mem.keys()][i] ?? null,
    get length() { return mem.size; },
  };
  if (!mem.has('aine-supabase-session-v1'))
    mem.set('aine-supabase-session-v1', JSON.stringify({
      access_token: 'tok', refresh_token: 'ref',
      expires_at: Date.now() + 3600_000,
      user: { id: 'u1', email: 'a@b.es' } }));
  if (!mem.has('aine-sync-meta-v1'))
    mem.set('aine-sync-meta-v1', JSON.stringify(meta));
  globalThis.document = { activeElement: null, querySelector: () => null };
  const calls = [], sheets = [], toasts = [];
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
    saveAutoBackup: async () => {},
    isCorruptDecisionPending: () => false, getTab: () => 'hoy',
    render: () => {}, toast: msg => toasts.push(msg),
    field: (l, i) => i,
    openSheet: (html, fn) => sheets.push({ html, binder: fn }),
    closeSheet: () => {}, clearUndo: () => {}, setSkipTypedOnce: () => {},
    shareOrDownload,
  });
  return { ui, calls, sheets, toasts, mem, getState: () => state,
    writes: () => calls.filter(c => c.method !== 'GET') };
}
const bindLast = sheets => {
  const sheet = fakeSheet();
  sheets[sheets.length - 1].binder(sheet);
  return sheet;
};

test('v248 P0-3/4 · activar E2E: nada se activa hasta guardar el código; recargar antes de subir no lo pierde', async () => {
  const pass = 'frase de prueba larga';
  const local = stateWith('local');
  let failWrites = true;
  const shared = [];
  const made = makeSync({
    meta: { userId: 'u1', lastSyncedAt: CLOUD_MS, dirty: false },
    cloudData: clone(local), local,
    fetchImpl: ({ method }) => (method !== 'GET' && failWrites)
      ? { ok: false, status: 403, text: async () => '{"message":"forbidden"}' }
      : null,
    shareOrDownload: async (blob, filename) => {
      shared.push({ text: await blob.text(), filename });
      return 'shared';
    },
  });
  const { ui, sheets } = made;
  ui.openE2ESheet();
  const form = bindLast(sheets);
  form.querySelector('#e2e-pass').value = pass;
  form.querySelector('#e2e-pass2').value = pass;
  await form.querySelector('#e2e-on-go').onclick();
  // Hoja del código: el cifrado aún NO está activado en metadatos.
  assert.match(sheets.at(-1).html, /código de recuperación/i);
  assert.ok(!ui.syncMeta().e2e, 'sin confirmar el código no se activa');
  assert.ok(!ui.syncMeta().pendingEncryptUpload);
  const recovery = sheets.at(-1).html.match(/[A-Z0-9]{4}(?:-[A-Z0-9]{4}){5}/)[0];
  const sheet = bindLast(sheets);
  // Exportar usa el mismo camino que las copias (shareOrDownload).
  await sheet.querySelector('#e2e-rec-export').onclick();
  assert.equal(shared.length, 1);
  assert.match(shared[0].text, new RegExp(recovery));
  assert.equal(shared[0].filename, 'aine-codigo-recuperacion.txt');
  // Cerrar sin confirmar (X/gesto/cancelar): sigue sin activarse y al
  // reabrir se ofrece activar de nuevo, no «está activado».
  ui.openE2ESheet();
  assert.match(sheets.at(-1).html, /Activar el cifrado/);
  assert.ok(!ui.syncMeta().e2e);
  // Confirmación tecleando un grupo: grupo erróneo no activa.
  const form2 = bindLast(sheets);
  form2.querySelector('#e2e-pass').value = pass;
  form2.querySelector('#e2e-pass2').value = pass;
  await form2.querySelector('#e2e-on-go').onclick();
  const recovery2 = sheets.at(-1).html.match(/[A-Z0-9]{4}(?:-[A-Z0-9]{4}){5}/)[0];
  const sheet2 = bindLast(sheets);
  sheet2.querySelector('#e2e-rec-confirm').value = 'ZZZZ';
  await sheet2.querySelector('#e2e-rec-done').onclick();
  assert.ok(!ui.syncMeta().e2e, 'grupo erróneo: no se activa');
  assert.match(sheet2.querySelector('#e2e-rec-error').textContent, /grupo/i);
  // Grupo correcto: se activa y la intención + sobre de recuperación
  // quedan persistidos en metadatos locales hasta subir.
  sheet2.querySelector('#e2e-rec-confirm').value = recovery2.split('-')[0];
  await sheet2.querySelector('#e2e-rec-done').onclick();
  for (let i = 0; i < 100 && !made.writes().length; i++) await sleep(50);
  await sleep(100);
  assert.equal(ui.syncMeta().e2e, true);
  assert.equal(ui.syncMeta().pendingEncryptUpload, true,
    'la subida falló: la intención persiste');
  assert.ok(ui.syncMeta().pendingE2ERecovery,
    'el sobre de recuperación persiste hasta subir');
  // Recargar (nuevo sync-ui, mismo localStorage): la nube sigue en
  // claro, no sale «ha dejado de estar cifrada» y al desbloquear con
  // la frase sube cifrado conservando el código de recuperación.
  failWrites = false;
  const reloaded = makeSync({ cloudData: clone(local), local: clone(local),
    mem: made.mem });
  await reloaded.ui.runSync('manual');
  assert.ok(!reloaded.sheets.some(s => /dejó de estar cifrada/.test(s.html)),
    'sin falso aviso de nube descifrada');
  assert.match(reloaded.sheets.at(-1).html, /Desbloquear/);
  const unlock = bindLast(reloaded.sheets);
  unlock.querySelector('#e2e-secret').value = pass;
  unlock.querySelector('#e2e-unlock-go').onclick();
  for (let i = 0; i < 100 && !reloaded.writes().length; i++) await sleep(50);
  const [write] = reloaded.writes();
  assert.ok(isEncryptedData(write.body.data), 'sube cifrado tras recargar');
  assert.ok(write.body.data.rec, 'conserva el código de recuperación');
  const opened = await decryptState(write.body.data, recovery2);
  assert.equal(opened.movements[0].id, 'local',
    'el código guardado abre lo subido');
  assert.equal(reloaded.ui.syncMeta().pendingEncryptUpload, false);
  assert.ok(!reloaded.ui.syncMeta().pendingE2ERecovery,
    'confirmada la subida, el sobre local se limpia');
});

test('v248 P0-4 · desactivar E2E: si la subida en claro falla y se recarga, no se reactiva solo', async () => {
  const pass = 'frase de prueba larga';
  const local = stateWith('local');
  const envelope = await encryptState(clone(local), pass, 'ABCD-EFGH-JKLM-NPQR');
  let failWrites = true;
  const made = makeSync({
    meta: { userId: 'u1', e2e: true, lastSyncedAt: CLOUD_MS, dirty: false },
    cloudData: envelope, local,
    fetchImpl: ({ method }) => (method !== 'GET' && failWrites)
      ? { ok: false, status: 403, text: async () => '{"message":"forbidden"}' }
      : null,
  });
  const { ui, sheets } = made;
  await ui.runSync('manual'); // bloqueado: pide la frase
  const unlock = bindLast(sheets);
  unlock.querySelector('#e2e-secret').value = pass;
  unlock.querySelector('#e2e-unlock-go').onclick();
  await sleep(300);
  ui.openE2ESheet();
  assert.match(sheets.at(-1).html, /Está activado/);
  const sheet = bindLast(sheets);
  sheet.querySelector('#e2e-off').onclick();
  for (let i = 0; i < 100 && !made.writes().length; i++) await sleep(50);
  await sleep(100);
  assert.equal(ui.syncMeta().e2e, false);
  assert.equal(ui.syncMeta().pendingEncryptUpload, true,
    'la intención de desactivar persiste tras el fallo');
  // Recargar: la nube sigue cifrada, pero la desactivación no se
  // revierte; al poner la frase se resube en claro.
  failWrites = false;
  const reloaded = makeSync({ cloudData: envelope, local: clone(local),
    mem: made.mem });
  await reloaded.ui.runSync('manual');
  assert.equal(reloaded.ui.syncMeta().e2e, false,
    'no vuelve a e2e:true por ver la nube cifrada');
  assert.match(reloaded.sheets.at(-1).html, /Desbloquear/);
  const unlock2 = bindLast(reloaded.sheets);
  unlock2.querySelector('#e2e-secret').value = pass;
  unlock2.querySelector('#e2e-unlock-go').onclick();
  // La escritura se registra antes de limpiar la intención en metadatos:
  // esperar a ambas cosas (bajo carga, mirar solo writes era intermitente).
  for (let i = 0; i < 100 && (!reloaded.writes().length ||
    reloaded.ui.syncMeta().pendingEncryptUpload !== false); i++) await sleep(50);
  const [write] = reloaded.writes();
  assert.ok(!isEncryptedData(write.body.data), 'resube en claro');
  assert.equal(write.body.data.movements[0].id, 'local');
  assert.equal(reloaded.ui.syncMeta().pendingEncryptUpload, false);
  assert.equal(reloaded.ui.syncMeta().e2e, false);
});

test('v248 P0-5 · fusión con edición coincidente: el aviso no dice «sin perder nada»', async () => {
  const local = stateWith('m1');
  local.movements[0].amountCents = 1500;
  local.movements[0].updatedAt = CLOUD_MS - 5000;
  const cloud = stateWith('m1');
  cloud.movements[0].amountCents = 1800;
  cloud.movements[0].updatedAt = CLOUD_MS - 4000;
  const made = makeSync({
    meta: { userId: 'u1', lastSyncedAt: CLOUD_MS - 10000, dirty: true,
      localUpdatedAt: CLOUD_MS - 5000 },
    cloudData: cloud, local,
  });
  await made.ui.runSync('manual');
  assert.equal(made.getState().movements[0].amountCents, 1800,
    'manda la edición más reciente');
  assert.equal(made.writes().length, 1, 'la fusión se sube');
  const toast = made.toasts.join(' ');
  assert.match(toast, /mandó la edición más reciente/);
  assert.doesNotMatch(toast, /sin perder nada/);
});
