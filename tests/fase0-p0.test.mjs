// Fase 0 P0 (v8→v9): regresiones de undefined/tipos, formateador compacto
// del calendario y sync que no pisa la nube. Sin navegador: DOM mínimo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const plano = existsSync(new URL('app.js', root));
const base = plano ? '../' : '../js/';
const read = rel => readFileSync(new URL(rel, root), 'utf8');
const appSrc = read(plano ? 'app.js' : 'js/app.js');
const css = read(plano ? 'styles.css' : 'css/styles.css').split('/* ── Fase 4d · capa iOS')[0]; // v317: sección base
const M = await import(base + 'model.js');
const { hasData, decideSync } = await import(base + 'sync.js');
const NBSP = '\u00A0';
const BAD = /\bundefined\b|\bNaN\b|\[object|\bInfinity\b/;

// ---------- 0.1 undefined/tipos ----------
test('0.1 constants.js: TYPE_LABEL y LEGEND importables, 6 tipos', async () => {
  const C = await import(base + 'constants.js');
  assert.deepEqual(Object.keys(C.TYPE_LABEL),
    ['trabajado', 'libre', 'vacaciones', 'baja', 'festivo', 'previsto']);
  assert.equal(C.TYPE_LABEL.previsto, 'Previsto');
  assert.equal(C.LEGEND.length, 6);
  assert.deepEqual([...C.LEGEND.map(([k]) => k)].sort(), Object.keys(C.TYPE_LABEL).sort());
});

test('0.1 late(): solo funciones, error claro si el destino no lo es', () => {
  const list = appSrc.match(/const LATE_NAMES = \[([\s\S]*?)\];/);
  assert.ok(list, 'lista late() en app.js');
  const names = [...list[1].matchAll(/'([A-Za-z]+)'/g)].map(m => m[1]);
  assert.ok(names.length > 20);
  assert.ok(!names.includes('TYPE_LABEL') && !names.includes('LEGEND'),
    'las constantes no pasan por late()');
  // Cada entrada es una función definida en algún módulo de interfaz.
  const ui = ['view-hoy.js', 'view-calendario.js', 'view-finanzas.js', 'view-ajustes.js',
    'sheets-dia.js', 'sheets-dinero.js', 'sheets-misc.js']
    .map(f => read((plano ? '' : 'js/') + f)).join('\n');
  for (const name of names)
    assert.match(ui, new RegExp(`function ${name}\\(|const ${name} =`),
      `${name} debe ser función`);
  assert.match(appSrc, /typeof extracted\[name\] !== 'function'/);
  assert.match(appSrc, /throw new Error\(`late\(/);
  // Las vistas/hojas importan las constantes, no las reciben por ctx.
  for (const f of ['view-hoy.js', 'view-calendario.js', 'sheets-dia.js', 'sheets-misc.js']) {
    const src = read((plano ? '' : 'js/') + f);
    assert.match(src, /from '\.\/constants\.js'/, `${f} importa constants.js`);
    assert.doesNotMatch(src, /TYPE_LABEL[,\s}]*\} = ctx|LEGEND[,\s}]*\} = ctx/,
      `${f} no saca constantes de ctx`);
  }
});

// Contexto mínimo compartido; TYPE_LABEL llega como lo envolvía late()
// (una función) para reproducir el cableado que producía undefined.
const brokenLate = () => (...args) => ({});
function hoyCtx(state) {
  return {
    getState: () => state, save: () => true, render: () => {}, toast: () => {},
    openSheet: () => {}, closeSheet: () => {}, field: (l, i) => i,
    header: t => `<h1>${t}</h1>`, holidayName: () => null,
    vacUsedCount: () => 0, today: () => '2026-12-11',
    fmtSignedEUR: c => M.fmtEUR(c), dias: n => `${n} días`,
    prefs: {}, corrupt: { decisionPending: false }, safeGet: () => null,
    syncPill: () => '', setTab: () => {}, setFinMonth: () => {},
    openBoteSheet: () => {}, openDaySheet: () => {}, syncClient: { session: null },
    TYPE_LABEL: brokenLate(),
  };
}
function stateWithDays() {
  const st = M.emptyState();
  st.onboarded = true;
  const types = ['trabajado', 'libre', 'vacaciones', 'baja', 'festivo', 'previsto'];
  types.forEach((type, i) => st.shifts.push({
    id: 's' + i, date: `2026-12-${String(7 + i).padStart(2, '0')}`, type,
    start: type === 'trabajado' || type === 'previsto' ? '09:00' : null,
    end: type === 'trabajado' || type === 'previsto' ? '17:00' : null,
  }));
  st.bote.push({ id: 'b1', date: '2026-12-07', amountCents: 5890, status: 'cobrado', method: 'efectivo' });
  return st;
}

test('0.1 render Hoy/Calendario (mes y semana) sin undefined/NaN', async () => {
  const { createViewHoy } = await import(base + 'view-hoy.js');
  const { createViewCalendario } = await import(base + 'view-calendario.js');
  const st = stateWithDays();
  const hoy = createViewHoy(hoyCtx(st));
  const htmlHoy = hoy.renderHoy();
  assert.doesNotMatch(htmlHoy, BAD);
  let calView = 'mes';
  const cal = createViewCalendario({
    getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
    field: (l, i) => i, header: t => `<h1>${t}</h1>`, holidayName: () => null,
    holidaysForYear: () => [], holidayYearsLoaded: () => [2026],
    vacMode: () => 'naturales', vacUsedCount: () => 0, today: () => '2026-12-11',
    clampPeriod: p => p, dias: n => `${n} días`, getCalView: () => calView,
    getCalMonth: () => '2026-12', setCalMonth: () => {},
    getCalWeekBase: () => '2026-12-07', setCalWeekBase: () => {},
    getHoraShow: () => 8, getChartSel: () => null, setMonthSlide: () => {},
    shiftPeriod: (p, d) => d > 0 ? '2027-01' : '2026-11',
    dayType: hoy.dayType, dayCell: hoy.dayCell, overdueOn: hoy.overdueOn,
    TYPE_LABEL: brokenLate(), LEGEND: brokenLate(),
  });
  const mes = cal.renderCalendario();
  assert.doesNotMatch(mes, BAD);
  assert.match(mes, /Trabajado/); assert.match(mes, /Previsto/);
  calView = 'semana';
  const semana = cal.renderCalendario();
  assert.doesNotMatch(semana, BAD);
  assert.match(semana, /Libre/); assert.match(semana, /Baja/);
});

const fakeEl = (dataset = {}) => ({
  dataset, hidden: false, value: '', textContent: '',
  classList: { toggle() {}, add() {}, contains: () => false },
  setAttribute() {},
});
function fakeSheet(html) {
  const byId = new Map();
  const types = [...html.matchAll(/data-type="([a-z]+)"/g)].map(m => fakeEl({ type: m[1] }));
  return {
    types,
    querySelector(sel) {
      if (!byId.has(sel)) byId.set(sel, fakeEl());
      return byId.get(sel);
    },
    querySelectorAll(sel) {
      if (sel === '[data-type]') return types;
      if (sel === '[data-mode]') return [fakeEl({ mode: 'seguido' }), fakeEl({ mode: 'partido' })];
      return [];
    },
  };
}

test('0.1 editor de turno: 6 tipos y previsto→libre/baja guarda el cambio', async () => {
  const { createSheetsDia } = await import(base + 'sheets-dia.js');
  for (const target of ['libre', 'baja']) {
    const st = stateWithDays();
    let sheetHtml = '', binder = null;
    const sheets = createSheetsDia({
      getState: () => st, toast: () => {},
      dispatch: ({ mutate }) => mutate(),
      openSheet: (html, fn) => { sheetHtml = html; binder = fn; },
      closeSheet: () => {}, chainSheet: fn => fn(),
      amountKeypadHTML: () => '', bindAmountKeypad: () => ({}),
      field: (l, i) => i, signField: (l, i) => i,
      accountOptions: () => '', categoryOptions: () => '',
      holidayName: () => null, vibrate: () => {}, today: () => '2026-12-11',
      dayType: d => st.shifts.find(s => s.date === d)?.type || null,
      TYPE_LABEL: brokenLate(),
    });
    sheets.openShiftSheet('2026-12-12'); // previsto
    assert.doesNotMatch(sheetHtml, BAD);
    const sheet = fakeSheet(sheetHtml);
    assert.equal(sheet.types.length, 6, 'selector con los 6 tipos');
    binder(sheet);
    sheet.querySelector('#s-date').value = '2026-12-12';
    sheet.querySelector('#s-break').value = '0';
    sheet.types.find(b => b.dataset.type === target).onclick();
    sheet.querySelector('#s-save').onclick();
    const sh = st.shifts.find(s => s.date === '2026-12-12');
    assert.equal(sh.type, target);
    assert.equal(sh.start, null);
    // Hoja del día sin undefined con el nuevo tipo.
    sheets.openDaySheet('2026-12-12');
    assert.doesNotMatch(sheetHtml, BAD);
    assert.match(sheetHtml, target === 'libre' ? /Libre/ : /Baja/);
  }
});

// ---------- 0.2 formateador compacto ----------
test('0.2 fmtEURCell compacto único, céntimos enteros y NBSP', () => {
  const cases = [
    [2500, `25${NBSP}€`], [5890, `58,9${NBSP}€`], [5895, `58,95${NBSP}€`],
    [25000, `250${NBSP}€`], [123450, `1,2${NBSP}k${NBSP}€`],
    [1234500, `12,3${NBSP}k${NBSP}€`],
    [0, `0${NBSP}€`], [-0, `0${NBSP}€`], [1250, `12,5${NBSP}€`],
    [1205, `12,05${NBSP}€`], [99999, `999,99${NBSP}€`],
    [100000, `1${NBSP}k${NBSP}€`], [-5890, `-58,9${NBSP}€`],
    [NaN, `0${NBSP}€`], [Infinity, `0${NBSP}€`],
  ];
  for (const [cents, expected] of cases)
    assert.equal(M.fmtEURCell(cents), expected, `${cents} céntimos`);
  // La celda usa ese formateador, no un regex sobre fmtEUR (NBSP lo rompía).
  const hoy = read((plano ? '' : 'js/') + 'view-hoy.js');
  assert.match(hoy, /fmtEUR\(bote\.amountCents\)/);
  assert.doesNotMatch(hoy, /replace\(\/,\(\[0-9\]\)0/);
});

test('0.2 celda de mes: día+color+un dato, sin barrita, letra ≥11px', async () => {
  const { createViewHoy } = await import(base + 'view-hoy.js');
  const st = stateWithDays();
  const hoy = createViewHoy(hoyCtx(st));
  const conBote = hoy.dayCell('2026-12-07'); // trabajado 9–17 y bote 58,90
  assert.match(conBote, new RegExp(`58,90${NBSP}€`));
  assert.doesNotMatch(conBote, /8 h/, 'con bote no se pintan también las horas');
  assert.equal((conBote.match(/class="meta/g) || []).length, 1, 'un solo dato');
  const previsto = hoy.dayCell('2026-12-12'); // v230: sin bote, el horario (antes «8 h»)
  assert.match(previsto, /class="meta schedule">9–17</);
  assert.doesNotMatch(previsto, /8 h/);
  assert.equal((previsto.match(/class="meta/g) || []).length, 1);
  const libre = hoy.dayCell('2026-12-08'); // v10: etiqueta visible, no solo color
  assert.match(libre, /class="meta word">Libre</);
  assert.doesNotMatch(conBote + previsto + libre, /state-bar/);
  assert.doesNotMatch(css, /\.day \.state-bar/);
  // Ningún texto de celda por debajo de 11px.
  for (const m of css.matchAll(/([^{}]*\.day[^{}]*)\{([^{}]*)\}/g)) {
    const size = m[2].match(/font-size:([0-9.]+)px/);
    if (size) assert.ok(Number(size[1]) >= 11, `${m[1].trim()} → ${size[1]}px`);
  }
  assert.doesNotMatch(css, /amt-(long|xl|xxl)|\.day\.both/);
});

// ---------- 0.3 sync no pisa la nube ----------
test('0.3 hasData: onboarded solo no cuenta; cuenta cada tipo de dato', () => {
  const empty = M.emptyState();
  assert.equal(hasData(empty), false);
  assert.equal(hasData({ ...M.emptyState(), onboarded: true }), false,
    'onboarding vacío no es dato');
  const withOne = patch => { const st = M.emptyState(); patch(st); return hasData(st); };
  assert.equal(withOne(st => st.movements.push({ id: 'm' })), true, 'movimiento');
  assert.equal(withOne(st => st.shifts.push({ id: 's' })), true, 'turno');
  assert.equal(withOne(st => st.bote.push({ id: 'b' })), true, 'bote');
  assert.equal(withOne(st => st.recurring.push({ id: 'r' })), true, 'pago fijo');
  assert.equal(withOne(st => st.scheduled.push({ id: 'p' })), true, 'pago a plazos');
  assert.equal(withOne(st => st.hora.push({ id: 'h' })), true, 'ajuste de bolsa');
  assert.equal(withOne(st => { st.accounts[1].openingCents = 100; }), true, 'saldo ≠ 0');
  assert.equal(withOne(st => { st.accounts[1].confirmed = true; }), true,
    'ajuste de saldo fijado aunque sea 0');
  assert.equal(withOne(st => { st.accounts[1].openingCents = 500; st.accounts[1].openingBaselineCents = 500; }),
    false, 'apertura compensada por la base no es saldo');
  assert.equal(withOne(st => st.accounts.push({ id: 'x', openingCents: 0 })), true, 'cuenta extra');
  assert.equal(withOne(st => { st.settings.vacationDays = 30; }), true, 'ajuste distinto del perfil');
  assert.equal(withOne(st => { st.categories.gasto = ['Mía']; }), true, 'categoría propia');
  assert.equal(hasData(null), false);
  // sync.js no duplica perfil ni categorías: los importa del modelo.
  const sync = read((plano ? '' : 'js/') + 'sync.js');
  // v205 (C1): el import suma emptyState, la referencia de partida
  // contra la que hasData compara ajustes y cuentas; sigue sin
  // duplicar perfil ni categorías en sync.js.
  assert.match(sync, /import \{ PROFILE, DEFAULT_CATEGORIES, emptyState \} from '\.\/model\.js'/);
  assert.doesNotMatch(sync, /'Comida','Transporte'/);
});

test('0.3 decideSync: sin base común pide decisión; con base, regla actual', () => {
  const onboardedEmpty = { ...M.emptyState(), onboarded: true };
  // Onboarding vacío frente a nube con datos: baja, nunca sube el vacío.
  assert.equal(decideSync({ localHasData: hasData(onboardedEmpty), cloudHasData: true,
    localUpdatedAt: 9999, cloudUpdatedAt: 100, lastSyncedAt: 0, dirty: true }), 'download');
  // Ambos con datos y sin base común: decisión, sea quien sea más nuevo.
  for (const [localUpdatedAt, cloudUpdatedAt, dirty] of
    [[2000, 1000, true], [1000, 2000, false], [1000, 1000, false], [0, 2000, false]])
    assert.equal(decideSync({ localHasData: true, cloudHasData: true,
      localUpdatedAt, cloudUpdatedAt, lastSyncedAt: 0, dirty }), 'needs-decision');
  // Con base común: v12 Fase 1.2, un solo 'conflict' si la nube se
  // movió desde la base y hay dirty (antes conflict-upload/download
  // según el reloj local, que ya no decide).
  assert.equal(decideSync({ localHasData: true, cloudHasData: true, dirty: true,
    cloudUpdatedAt: 1000, lastSyncedAt: 500 }), 'conflict');
  assert.equal(decideSync({ localHasData: true, cloudHasData: true, dirty: true,
    cloudUpdatedAt: 2000, lastSyncedAt: 500 }), 'conflict');
  assert.equal(decideSync({ localHasData: true, cloudHasData: true, dirty: true,
    localUpdatedAt: 2000, cloudUpdatedAt: 1000, lastSyncedAt: 1000 }), 'upload');
  assert.equal(decideSync({ localHasData: true, cloudHasData: false, lastSyncedAt: 0 }), 'upload');
  assert.equal(decideSync({ localHasData: false, cloudHasData: false, lastSyncedAt: 0 }), 'none');
});

test('0.3 rotación de copias: ≥3 con sello y sin pisar la anterior sin confirmar', async () => {
  const { createStore } = await import(base + 'store.js');
  const mem = new Map();
  let failValue = null;
  globalThis.localStorage = {
    getItem: k => mem.get(k) ?? null,
    setItem: (k, v) => { if (v === failValue) throw new Error('sin sitio'); mem.set(k, String(v)); },
    removeItem: k => mem.delete(k),
    key: i => [...mem.keys()][i] ?? null,
    get length() { return mem.size; },
  };
  const store = createStore({ onLocalChange: () => {}, notify: () => {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  for (const t of ['uno', 'dos', 'tres', 'cuatro']) await store.saveAutoBackup(t);
  assert.equal(mem.get('aine-auto-backup'), 'cuatro');
  assert.equal(mem.get('aine-auto-backup-prev'), 'tres');
  assert.equal(mem.get('aine-auto-backup-prev2'), 'dos');
  const meta = JSON.parse(mem.get('aine-auto-backup-meta'));
  assert.equal(meta.length, 3);
  assert.ok(meta.every(e => e.at && !Number.isNaN(Date.parse(e.at))), 'copias con sello');
  assert.ok(![...mem.keys()].some(k => k.includes('tmp')), 'sin temporales');
  // Si la copia nueva no se puede confirmar, las anteriores quedan intactas.
  failValue = 'cinco';
  await assert.rejects(() => store.saveAutoBackup('cinco'));
  assert.equal(mem.get('aine-auto-backup'), 'cuatro');
  assert.equal(mem.get('aine-auto-backup-prev'), 'tres');
  assert.equal(mem.get('aine-auto-backup-prev2'), 'dos');
});

test('0.3 hoja de decisión: cancelar no toca nada; usar aparato respalda la nube antes de subir', async () => {
  const { createSyncUI } = await import(base + 'sync-ui.js');
  const mem = new Map();
  globalThis.localStorage = {
    getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)),
    removeItem: k => mem.delete(k), key: i => [...mem.keys()][i] ?? null,
    get length() { return mem.size; },
  };
  mem.set('aine-supabase-session-v1', JSON.stringify({
    access_token: 'tok', refresh_token: 'ref', expires_at: Date.now() + 3600e3,
    user: { id: 'u1', email: 'a@b.es' } }));
  globalThis.document = { activeElement: null, querySelector: () => null };
  const cloudState = M.emptyState();
  cloudState.onboarded = true;
  cloudState.bote.push({ id: 'b', date: '2026-12-01', amountCents: 100, status: 'cobrado' });
  const localState = M.emptyState();
  localState.onboarded = true;
  localState.movements.push({ id: 'm', date: '2026-12-02', kind: 'gasto', amountCents: 50, accountId: 'banco', category: 'Otros' });
  const calls = [];
  globalThis.fetch = async (url, opts = {}) => {
    calls.push(`${opts.method || 'GET'} ${url.includes('aine_data') ? 'aine_data' : url}`);
    const body = (opts.method || 'GET') === 'GET'
      ? [{ data: cloudState, updated_at: '2026-12-11T10:00:00.000Z' }] : [{ updated_at: 'x' }];
    return { ok: true, status: 200, text: async () => JSON.stringify(body) };
  };
  let sheetHtml = '', binder = null, state = localState;
  const backups = [];
  const ui = createSyncUI({
    getState: () => state, setState: next => { state = next; },
    save: () => true, ensureStateShape: st => st,
    saveAutoBackup: text => { backups.push(text); calls.push('BACKUP'); },
    isCorruptDecisionPending: () => false, getTab: () => 'hoy',
    render: () => {}, toast: () => {}, field: (l, i) => i,
    openSheet: (html, fn) => { sheetHtml = html; binder = fn; },
    closeSheet: () => {}, clearUndo: () => {}, setSkipTypedOnce: () => {},
  });
  await ui.runSync('manual');
  assert.match(sheetHtml, /Usar la nube/);
  assert.match(sheetHtml, /Usar este aparato/);
  assert.match(sheetHtml, /Cancelar/);
  assert.doesNotMatch(sheetHtml, BAD);
  assert.deepEqual(calls.filter(c => !c.startsWith('GET')), [], 'sin escribir antes de decidir');
  const sheet1 = fakeSheet(sheetHtml);
  binder(sheet1);
  await sheet1.querySelector('#sync-choose-cancel').onclick();
  assert.deepEqual(calls.filter(c => !c.startsWith('GET')), [], 'cancelar no sube ni baja');
  assert.equal(state, localState);
  // Segunda vez (manual): usar este aparato → copia de la nube y luego subida.
  await ui.runSync('manual');
  const sheet2 = fakeSheet(sheetHtml);
  binder(sheet2);
  await sheet2.querySelector('#sync-choose-device').onclick();
  const writes = calls.filter(c => !c.startsWith('GET'));
  assert.equal(writes[0], 'BACKUP', 'copia previa antes de pisar la nube');
  assert.match(writes[1], /PATCH aine_data/);
  assert.match(backups[0], /2026-12-01/, 'la copia guardada es la de la nube');
});
