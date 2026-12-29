// Áine v11 Fase 4: una página por pestaña, sin sub-vistas de navegación.
// Comportamiento: se pintan las vistas reales con seed fijo y se comprueba
// orden, acciones únicas y jerarquía en el HTML resultante.
// Reloj fijo: homeModel usa la hora real y el orden de Hoy cambia al acabar el turno.
import { mock } from 'node:test';
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) });
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { css, html as indexHtml, sw, projectFileExists } from './sources.mjs';

const plano = projectFileExists('app.js');
const imp = name => import(plano ? `../${name}` : `../js/${name}`);
const M = await imp('model.js');
const { createViewHoy } = await imp('view-hoy.js');
const { createViewFinanzas } = await imp('view-finanzas.js');
const { createViewCalendario } = await imp('view-calendario.js');
const { createViewAjustes } = await imp('view-ajustes.js');
const { createSheetsDia } = await imp('sheets-dia.js');

const TODAY = '2026-12-11';
function seed() {
  const st = M.emptyState();
  st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  st.movements = [
    { id: 'm1', date: '2026-12-02', kind: 'gasto', category: 'Comida', accountId: 'banco', amountCents: 4230, note: 'Mercado', link: null },
    { id: 'm2', date: '2026-12-02', kind: 'ingreso', category: 'Nómina', accountId: 'banco', amountCents: 145000, note: 'Nómina', link: null },
  ];
  st.bote = [{ id: 'b1', date: '2026-12-10', amountCents: 5860, status: 'cobrado', method: 'efectivo' }];
  st.shifts = [
    { id: 's1', date: '2026-12-10', type: 'trabajado', start: '09:00', end: '17:00' },
    { id: 's2', date: '2026-12-12', type: 'previsto', start: '09:00', end: '17:00' },
  ];
  st.recurring = [{ id: 'r1', name: 'Coche', day: 5, amountCents: 32735, kind: 'gasto',
    accountId: 'banco', category: 'Transporte', paidPeriods: {}, createdAt: '2026-01-01' }];
  st.scheduled = [{ id: 'p1', name: 'Dentista', date: '2026-12-20', amountCents: 13177,
    kind: 'gasto', accountId: 'banco', category: 'Salud', paidMovementId: null }];
  st.settings.budgets = { gasto: { Comida: 30000 }, ingreso: {} };
  return st;
}
const header = (title, opts = {}) =>
  `<header>${opts.dateLine || ''}<h1>${title}</h1></header>`;
const field = (label, inner) => `<div class="field"><label>${label}</label>${inner}</div>`;
const base = st => ({
  getState: () => st, save: () => true, render: () => {}, toast: () => {},
  openSheet: () => {}, closeSheet: () => {}, chainSheet: fn => fn(), field, header,
  holidayName: () => null, holidaysForYear: () => [['2026-12-25', 'Navidad']],
  holidayYearsLoaded: () => [2026], vacMode: () => 'naturales', vacUsedCount: () => 0,
  today: () => TODAY, fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`, prefs: {}, corrupt: {},
  safeGet: () => null, syncPill: () => '', syncStatusText: () => '',
  syncClient: { session: null }, clampPeriod: p => p, announce: () => {},
  setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
});
const order = (html, needles) => {
  const idx = needles.map(n => html.indexOf(n));
  idx.forEach((i, k) => assert.ok(i >= 0, `falta «${needles[k]}»`));
  assert.deepEqual([...idx].sort((a, b) => a - b), idx, `orden ${needles.join(' → ')}`);
};
const count = (html, needle) => html.split(needle).length - 1;

function fin(st) {
  const v = createViewFinanzas({ ...base(st),
    categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
    freqLabel: r => `Día ${r.day} de cada mes`, getFinMonth: () => '2026-12',
    getFinCatKind: () => 'gasto', getFinFiltersOpen: () => false,
    monthNav: () => '<div class="month-nav"></div>',
    getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
    swipeRow: (inner, actions) => `<div class="swipe"><div class="actions" aria-hidden="true">${actions.replace(/<button/g, '<button tabindex="-1" aria-hidden="true"')}</div><div class="content">${inner}</div></div>`,
    getFinShow: () => 120 }); return v.renderFinanzas() + (v.renderInformes?.() || '') + v.renderFinanzasFold('categorias');
}

test('4.1 Finanzas: una página, orden mes→cuentas→pagos→categorías→movimientos (v258)', () => {
  const html = fin(seed());
  assert.doesNotMatch(html, /fin-view|Vista de finanzas/);
  // v258: hero del mes, acciones, cuentas.
  order(html, ['Balance de', 'Puedes gastar', 'id="fin-movimientos"', 'id="fin-pagos"', 'Por categoría']);
  assert.match(html, /data-action="fin-filters" aria-expanded="false"/);
  assert.match(html, /Gestionar categorías/);
  assert.match(html, /id="new-category"/);
});

test('4.2 Calendario: nace en Mes, resumen bajo la rejilla; Semana pref v217', () => {
  const st = seed();
  const hoy = createViewHoy(base(st));
  const calCtx = { ...base(st), getCalMonth: () => '2026-12',
    setCalMonth: () => {}, getCalWeekBase: () => null, setCalWeekBase: () => {},
    getHoraShow: () => 8, getChartSel: () => null, setMonthSlide: () => {},
    shiftPeriod: (p, d) => d > 0 ? M.nextPeriod(p) : M.prevPeriod(p),
    dayType: hoy.dayType, dayCell: hoy.dayCell, overdueOn: () => [] };
  // v260: bolsas en la página y resumen del año plegable al final.
  const html = createViewCalendario(calCtx).renderCalendario()
    + createViewCalendario({ ...calCtx, getSubView: () => 'resumen-ano' }).renderCalendario();
  assert.match(html, /Vista del calendario/); assert.match(html, /data-v="semana"/); // v217 S4
  assert.doesNotMatch(html, /Copiar semana a la siguiente/);
  order(html, ['id="cal-track"', 'class="legend legend-', 'Bolsa de horas', 'El bote por meses']);
});

test('4.3 Hoy: Mi dinero principal y Este mes/Tu semana debajo', () => {
  // v220 (Adri): Mi dinero manda, sin tarjeta debajo; Este mes y
  // Tu semana justo debajo, Lo que viene después.
  const html = createViewHoy(base(seed())).renderHoy();
  assert.doesNotMatch(html, /Patrimonio total|Cierre previsto|Cómo se calcula/);
  order(html, ['Mi dinero', 'Este mes', 'Tu semana', 'Lo que viene']);
  assert.match(html, /class="card spend-hero patrimonio-hero"/);
  assert.equal(count(html, 'estimación'), 0);
  assert.doesNotMatch(html, /split-bar|balance-row/);
  assert.match(html, /data-action="goto"[^>]*data-scroll="fin-cuentas"[\s\S]*?Mi dinero/); // v302 UI6
  assert.match(html, /data-scroll="fin-pagos"/);
});

test('4.4 Cerrar el día: bote y método visibles, resto en Más detalles', () => {
  let sheetHtml = '';
  const st = seed();
  const sheets = createSheetsDia({ ...base(st), dispatch: () => {},
    openSheet: html => { sheetHtml = html; },
    amountKeypadHTML: () => '<div data-keypad="bote"></div>',
    bindAmountKeypad: () => ({ cents: () => 0, entered: () => false }),
    signField: () => '', accountOptions: () => '', categoryOptions: () => '',
    vibrate: () => {}, dayType: () => null });
  sheets.openCloseDay(TODAY);
  const fold = sheetHtml.indexOf('Más detalles');
  assert.ok(fold > 0);
  assert.ok(sheetHtml.indexOf('data-keypad="bote"') < fold);
  assert.ok(sheetHtml.indexOf('Método del bote') < fold);
  assert.ok(sheetHtml.indexOf('id="c-start"') > fold);
  assert.ok(sheetHtml.indexOf('id="c-expense"') > fold);
  assert.match(sheetHtml, /<details class="close-details">/);
});

test('4.5 filas: una acción principal visible y ⋯ sin gesto, swipe oculto a AT', () => {
  const html = fin(seed());
  assert.match(html, /data-action="movement-menu"[^>]*aria-label="Más acciones de Mercado"/);
  assert.match(html, /data-action="payment-menu"[^>]*aria-label="Más acciones de Coche"/);
  // La acción principal de pago aparece una vez fuera del swipe oculto.
  const swipeActions = [...html.matchAll(/<div class="actions" aria-hidden="true">([\s\S]*?)<\/div><div class="content">/g)]
    .map(m => m[1]).join('');
  assert.doesNotMatch(swipeActions, /data-action="pay"|data-action="unpay"/);
  const visible = html.replace(/<div class="actions" aria-hidden="true">[\s\S]*?<\/div><div class="content">/g, '<div class="content">');
  assert.doesNotMatch(visible, /data-action="delete-movement"|data-action="delete-payment"/);
});

test('4.6 Ajustes agrupados, copias en lista y diagnóstico; categorías fuera', () => {
  const stA = seed();
  const html = [null, 'dinero', 'turnos', 'apariencia', 'datos', 'cuenta', 'avanzado']
    .map(sub => createViewAjustes({ ...base(stA), getSubView: () => sub, getCatKind: () => 'gasto',
      localHolidayEntries: () => [], readHistory: () => [{ at: '2026-12-11T10:00:00', label: 'Bote apuntado' }],
      autoBackupInfo: () => ({ rows: [{ at: Date.parse('2026-12-10T10:00:00') }], warning: '' }),
      e2eState: () => 'off' }).renderAjustes()).join(''); // v195: índice + subpantallas
  order(html, ['<h2>Dinero</h2>', '<h2>Turnos y bote</h2>', '<h2>Apariencia</h2>',
    '<h2>Datos</h2>', '<h2>Privacidad, en claro</h2>', '<h2>Cuenta y sincronización</h2>',
    '<h2>Diagnóstico</h2>']);
  assert.doesNotMatch(html, /<h2>Categorías<\/h2>|id="new-category"/);
  assert.match(html, /class="auto-backup-row"[\s\S]*?Restaurar/);
  assert.match(html, /Versión aine-v[0-9]+/);
  assert.match(html, /Festivos locales/);
});

test('4.7 tipografía rem/clamp, suelo 12px y contraste AA de temas', () => {
  assert.match(css, /--fs-xs:max\(13px/);
  assert.doesNotMatch(css, /font-size:(?:[0-9]|1[01](?:\.\d+)?)px/);
  assert.match(css, /@media \(prefers-contrast:more\)/);
  assert.match(css, /:focus-visible\{[^}]*outline:/);
  // Contraste calculado desde variables: texto y atenuado sobre superficie.
  const vars = block => Object.fromEntries([...block.matchAll(/(--[\w-]+):(#[0-9a-f]{6})/gi)]
    .map(m => [m[1], m[2]]));
  const lum = hex => {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const dark = vars(css.slice(css.indexOf(':root{'), css.indexOf('html[data-theme="light"]')));
  const lightBlock = css.slice(css.indexOf('html[data-theme="light"]{'));
  const light = vars(lightBlock.slice(0, lightBlock.indexOf('\n}')));
  for (const v of [dark, light]) {
    assert.ok(ratio(v['--text'], v['--surface']) >= 4.5);
    assert.ok(ratio(v['--dim'], v['--surface']) >= 4.5, `dim ${ratio(v['--dim'], v['--surface'])}`);
    assert.ok(ratio(v['--silver'], v['--surface']) >= 3);
  }
});

test('4.8 sin style inline en plantillas ni unsafe-inline en style-src', () => {
  const html = fin(seed()) + createViewHoy(base(seed())).renderHoy();
  assert.doesNotMatch(html, /\sstyle="/);
  assert.doesNotMatch(indexHtml, /style-src[^;]*unsafe-inline/);
  assert.match(sw, /aine-v[0-9]+/);
});
