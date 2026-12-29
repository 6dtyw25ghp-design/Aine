// v250 · Tanda P2 (13-24) de la auditoría externa sobre v246.
// Conductual: vistas pintadas, hojas capturadas y acciones con stubs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const M = await import('../model.js');
const { createViewHoy } = await import('../view-hoy.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const { createViewCalendario } = await import('../view-calendario.js');
const { createViewAjustes } = await import('../view-ajustes.js');
const { createSheetsDinero } = await import('../sheets-dinero.js');
const { createActions } = await import('../actions.js');
const syncUi = await import('../sync-ui.js');
const withFolds = v => v.renderFinanzas() + (v.renderInformes?.() || '') + ['ingresos-mes','mes-a-mes','chart','categorias'].map(k => v.renderFinanzasFold(k)).join(''); // v293: plegables perezosos, como al abrirlos
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-22';
const header = (t, o = {}) => `<header>${o.dateLine ? `<p>${o.dateLine}</p>` : ''}<h1>${t}</h1></header>`;
const fmtSignedEUR = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);
const dias = n => `${n} ${n === 1 ? 'día' : 'días'}`;

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-10-01'; a.openingCents = 100000; });
  return st;
}
const hoyHtml = st => createViewHoy({ getState: () => st, save: () => true, render: () => {},
  toast: () => {}, openSheet: () => {}, closeSheet: () => {}, header, holidayName: () => null,
  today: () => TODAY, fmtSignedEUR, prefs: {}, corrupt: {}, safeGet: () => String(Date.now()),
  setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
  syncClient: { session: null }, swipeRow: i => i, syncAlertState: () => ({}) }).renderHoy();

function calendario(st, { calView = 'mes', calWeek = '' } = {}) {
  return createViewCalendario({ getState: () => st, render: () => {}, openSheet: () => {},
    closeSheet: () => {}, field: (l, c) => `<label>${l}${c}</label>`, header,
    holidaysForYear: () => [], vacMode: () => 'naturales', vacUsedCount: () => 0,
    today: () => TODAY, clampPeriod: p => p, dias, getCalMonth: () => '2026-12',
    setCalMonth: () => {}, getHoraShow: () => 12, getChartSel: () => null,
    setMonthSlide: () => {}, shiftPeriod: (p, d) => M.addPeriods(p, d),
    dayCell: d => `<span>${d}</span>`, getSubView: () => null,
    prefs: { calView }, holidayName: () => null, getCalWeek: () => calWeek });
}
const finanzasHtml = (st, monthNav) => withFolds(createViewFinanzas({ getState: () => st, header,
  categorySummaryRows: () => [], freqLabel: () => 'Cada mes', today: () => TODAY,
  fmtSignedEUR, dias, getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
  monthNav, getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null }));
const ajustesHtml = (st, sub) => createViewAjustes({ getState: () => st, prefs: {}, header,
  vacMode: () => 'naturales', today: () => TODAY, dias, corrupt: {}, safeGet: () => null,
  syncStatusText: () => '', syncClient: { session: null }, localHolidayEntries: () => [],
  readHistory: () => [], readErrorLog: () => [], gesturesOff: () => false,
  autoBackupInfo: () => ({ rows: [], warning: '' }), e2eState: () => 'off',
  ledgerObservationText: () => 'Ledger: observación.', hasLegacyCopy: () => true,
  getSubView: () => sub }).renderAjustes();

// Captura las hojas de dinero sin DOM: html + opts de openSheet.
function dineroSheets(st, prefs = {}) {
  const sheets = [];
  const api = createSheetsDinero({ getState: () => st, toast: () => {},
    dispatch: () => true, openSheet: (html, cb, opts) => sheets.push({ html, cb, opts }),
    closeSheet: () => {}, openSheetAfterClose: fn => fn(),
    amountKeypadHTML: (p, o = {}) => `<div data-keypad="${p}" data-part="${o.part || 'all'}"></div>`,
    bindAmountKeypad: () => ({ cents: () => 100, entered: () => true, setSource: () => {} }),
    field: (l, c) => `<label>${l}${c}</label>`,
    signField: (l, id) => `<label>${l}<input id="${id}"></label>`,
    accountOptions: sel => st.accounts.map(a =>
      `<option value="${a.id}"${a.id === sel ? ' selected' : ''}>${a.name}</option>`).join(''),
    categoryOptions: (sel, kind) => M.categoriesFor(st, kind).map(c =>
      `<option${c === sel ? ' selected' : ''}>${c}</option>`).join(''),
    renameCategoryEverywhere: () => {}, deleteCategoryReassignEverywhere: () => {},
    recurringStart: () => '2026-12', today: () => TODAY, getFinMonth: () => '2026-12',
    openBoteSheet: () => {}, openContextMenu: (t, items) => sheets.push({ menu: items }),
    prefs, savePrefs: () => {} });
  return { api, sheets };
}

test('v250 P2-13 · Gasto/Ingreso/Transferencia: un solo guardar (abajo)', () => {
  const st = seed(); const { api, sheets } = dineroSheets(st);
  api.openMovementSheet(null, 'gasto'); api.openMovementSheet(null, 'ingreso');
  api.openTransferSheet();
  for (const s of sheets) {
    assert.notEqual(s.opts?.nav, 'cancel-save', 'sin Guardar arriba');
    assert.equal((s.html.match(/id="(m|t)-save"/g) || []).length, 1);
  }
  // El hueco bajo el teclado se cierra empujando el teclado al pie.
  assert.match(src('ios.css'), /\.movement-sheet \.keypad\{[^}]*margin-top:auto/);
});

test('v250 P2-14 · teclado propio en pago fijo, fecha exacta, apuntar y sobre', () => {
  const st = seed();
  st.recurring.push({ id: 'r1', name: 'Coche', kind: 'gasto', amountCents: 32735, day: 5,
    accountId: 'banco', category: 'Transporte', everyMonths: 1, createdAt: '2026-10-01', paidPeriods: {} });
  const { api, sheets } = dineroSheets(st);
  api.openRecurringSheet(); api.openScheduledSheet(); api.openPaySheet('recurring', 'r1', '2026-12');
  api.openCategoryMenu('gasto', 'Comida');
  sheets.at(-1).menu[0].fn(); // hoja del sobre
  const htmls = sheets.filter(s => s.html).map(s => s.html);
  assert.equal(htmls.length, 4);
  for (const h of htmls) {
    assert.match(h, /data-keypad=/, 'teclado propio');
    assert.doesNotMatch(h, /inputmode="decimal"/, 'sin teclado del sistema para el importe');
  }
});

test('v250 P2-15 · recuerda última categoría/cuenta y hay importes rápidos', () => {
  const st = seed();
  const prefs = { lastMovement: { gasto: { category: 'Comida', accountId: 'efectivo' } } };
  const { api, sheets } = dineroSheets(st, prefs);
  api.openMovementSheet(null, 'gasto');
  assert.match(sheets[0].html, /<option selected>Comida<\/option>/);
  assert.match(sheets[0].html, /<option value="efectivo" selected>/);
  assert.match(sheets[0].html, /data-part="quick"/, 'rápidos visibles');
  // Sin pref guardada se sigue naciendo en Otros/Banco.
  const fresh = dineroSheets(st, {});
  fresh.api.openMovementSheet(null, 'gasto');
  assert.match(fresh.sheets[0].html, /<option selected>Otros<\/option>/);
});

test('v250 P2-16 · degradado bajo la barra sin cambiar su forma ni opacarla', () => {
  const ios = src('ios.css');
  assert.match(ios, /body::after\{[^}]*linear-gradient\(transparent/);
  assert.match(ios, /#tabbar\{[^}]*bottom:max\(32px/); // forma/posición intactas
  assert.match(ios, /background:rgba\(15,15,15,\.48\)/); // translúcida como YouTube
});

test('v250 P2-17 · Finanzas no repite el mes en cabecera y selector', () => {
  const st = seed();
  const html = finanzasHtml(st, calendario(st).monthNav).split('<h1>Informes</h1>')[0];
  assert.equal((html.match(/>Diciembre de 2026/g) || []).length, 1, html.slice(0, 400));
});

test('v250 P2-18 · leyenda solo con lo presente en el mes, en rejilla', () => {
  const st = seed();
  st.shifts.push({ id: 's1', date: '2026-12-21', type: 'trabajado' },
    { id: 's2', date: '2026-12-22', type: 'libre' });
  const html = calendario(st).renderCalendario();
  const legend = html.match(/<div class="legend legend-\d+"[\s\S]*?<\/div>/)?.[0] || '';
  assert.match(legend, /Trabajado/); assert.match(legend, /Libre/);
  assert.doesNotMatch(legend, /Vacaciones|Baja|Festivo|Previsto|Vencido/);
  assert.match(src('styles.css') + src('ios.css'), /\.legend\{display:grid/);
});

test('v250 P2-19 · «Este mes»: la media del bote sale desde 2 días', () => {
  const st = seed();
  st.bote.push({ id: 'b1', date: '2026-12-21', amountCents: 5860, status: 'cobrado', method: 'efectivo' });
  const one = hoyHtml(st);
  assert.match(one, /58,60/);
  assert.doesNotMatch(one, /media 58,60/);
  st.bote.push({ id: 'b2', date: '2026-12-22', amountCents: 4140, status: 'cobrado', method: 'efectivo' });
  assert.match(hoyHtml(st), /Media por día con bote[\s\S]*?50,00/);
});

test('v250 P2-20 · jerga tras modo diagnóstico; Gestos en Apariencia', () => {
  const st = seed();
  assert.match(ajustesHtml(st, 'apariencia'), /Gestos avanzados/);
  const adv = ajustesHtml(st, 'avanzado');
  assert.doesNotMatch(adv, /Gestos avanzados/);
  const foldAt = adv.indexOf('Modo diagnóstico');
  assert.ok(foldAt >= 0 && foldAt < adv.indexOf('Tombstones'));
  assert.ok(!adv.includes('Sincronización ledger'), 'v314: fila ledger retirada');
  assert.ok(foldAt < adv.indexOf('Borrar copia antigua de Argent'));
  assert.doesNotMatch(ajustesHtml(st, 'datos'), /Borrar copia antigua de Argent/);
});

test('v250 P2-21 · resumen de cada lado: fecha, movimientos y saldo', () => {
  const st = seed();
  st.movements.push({ id: 'm1', date: '2026-12-20', kind: 'gasto', amountCents: 1000,
    accountId: 'banco', category: 'Comida', note: '', link: null });
  const s = syncUi.syncChoiceSummary(st, Date.UTC(2026, 11, 21, 10, 30));
  assert.match(s, /1 movimiento/);
  assert.match(s, /saldo/);
  assert.match(s, /21/); // día de la fecha
  assert.match(src('sync-ui.js'), /syncChoiceSummary\(cloud/);
  assert.match(src('sync-ui.js'), /syncChoiceSummary\(getState\(\)/);
});

test('v250 P2-22 · cerrar sesión en todos los aparatos pide confirmación', async () => {
  let signOuts = 0; let sheet = null;
  const ctx = new Proxy({}, { get: (_, k) => ({
    getState: seed, today: () => TODAY, nav: {}, prefs: {},
    openSheet: (html, cb) => { sheet = { html, cb }; },
    closeSheet: () => {}, render: () => {}, toast: () => {},
    syncClient: { signOut: async () => { signOuts++; } },
    setSyncStatus: () => {}, bumpSyncGeneration: () => {},
  })[k] || (() => {}) });
  const { actions } = createActions(ctx);
  await actions['sync-logout-global']();
  assert.equal(signOuts, 0, 'no cierra sin confirmar');
  assert.ok(sheet && /todos los aparatos/.test(sheet.html));
  const btns = {};
  sheet.cb({ querySelector: sel => btns[sel] ||= { onclick: null } });
  await btns['#logout-global-yes'].onclick();
  assert.equal(signOuts, 1);
});

test('v250 P2-23 · copiar semana vive en Semana y copia la visible', () => {
  const st = seed();
  const week = calendario(st, { calView: 'semana', calWeek: '2026-12-14' }).renderCalendario();
  assert.match(week, /data-action="copy-week" data-base="2026-12-14"/);
  const month = calendario(st).renderCalendario();
  assert.doesNotMatch(month, /data-action="copy-week"/);
});

test('v250 P2-24 · leyenda del gráfico clara: Ingresos / Gastos', () => {
  const html = finanzasHtml(seed(), calendario(seed()).monthNav);
  assert.match(html, /fin-chart-legend"><span>Ingresos<\/span><span>Gastos<\/span>/);
  assert.doesNotMatch(html, /Gastos \(punta\)/);
});
