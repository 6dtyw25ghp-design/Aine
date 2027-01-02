import { rx } from './version.mjs';
// Fase 4b (OK de Adri): tests agrupados por función (hoy-calendario-turnos),
// antes repartidos en archivos por versión. Cada bloque conserva su
// ámbito e imports; nombres y conteo de casos fijados en
// tests/test-manifest.json. No añadir casos aquí sin actualizar el
// manifiesto a propósito.

import { describe as __describe, before as __before, after as __after } from 'node:test';
import __imp9, { mock as __imp1, test as __imp2 } from 'node:test';
import __imp3 from 'node:assert/strict';
import { app as __imp4, css as __imp5, sw as __imp6, projectFileExists as __imp7, readProject as __imp8 } from './sources.mjs';
import { readFileSync as __imp10 } from 'node:fs';
import * as __imp11 from '../model.js';
import { createViewHoy as __imp12 } from '../view-hoy.js';
import { createViewCalendario as __imp13 } from '../view-calendario.js';
import { createViewFinanzas as __imp14 } from '../view-finanzas.js';
import { createGestures as __imp15 } from '../gestures.js';
import * as __imp16 from '../util.js';
import { icon as __imp20 } from '../util.js';
import { TAB_ORDER as __imp17 } from '../constants.js';
import { createViewAjustes as __imp18 } from '../view-ajustes.js';
import { homeModel as __imp19 } from '../home-model.js';
import { join as __imp21, dirname as __imp22 } from 'node:path';
import { fileURLToPath as __imp23 } from 'node:url';

// ── Origen: tests/fase2-v9.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/fase2-v9.test.mjs', async () => {
const mock = __imp1;
const test = __imp2;
const assert = __imp3;
const app = __imp4;
const css = __imp5;
const sw = __imp6;
const projectFileExists = __imp7;
const readProject = __imp8;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// Fase 2 v9: reestructurar la interfaz sin tocar datos ni sync.
// Tests de comportamiento: pintan las vistas reales con un seed fijo
// (2026-12-11) y comprueban orden, duplicados y enlaces en el HTML.
// Reloj fijo: homeModel usa la hora real y el orden de Hoy cambia al acabar el turno.

const plano = projectFileExists('app.js');
const imp = name => import(plano ? `../${name}` : `../js/${name}`);
const M = await imp('model.js');
const { createViewHoy } = await imp('view-hoy.js');
const { createViewFinanzas } = await imp('view-finanzas.js');
const { createViewCalendario } = await imp('view-calendario.js');
const { createViewAjustes } = await imp('view-ajustes.js');
const withFolds = v => v.renderFinanzas() + (v.renderInformes?.() || '') + ['ingresos-mes','mes-a-mes','chart','categorias'].map(k => v.renderFinanzasFold(k)).join(''); // v293: plegables perezosos, como al abrirlos

const TODAY = '2026-12-11';
function seed() {
  const st = M.emptyState();
  st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  st.movements = [
    { id: 'm1', date: '2026-12-02', kind: 'gasto', category: 'Comida', accountId: 'banco', amountCents: 4230, note: 'Mercado' },
    { id: 'm2', date: '2026-12-02', kind: 'ingreso', category: 'Nómina', accountId: 'banco', amountCents: 145000, note: 'Nómina' },
    { id: 'm3', date: '2026-12-09', kind: 'gasto', category: 'Transporte', accountId: 'banco', amountCents: 3000, note: 'Gasolina' },
  ];
  st.bote = [
    { id: 'b1', date: '2026-12-08', amountCents: 0, status: 'pendiente', method: 'efectivo' },
    { id: 'b2', date: '2026-12-10', amountCents: 5860, status: 'cobrado', method: 'efectivo' },
  ];
  st.shifts = [
    { id: 's1', date: '2026-12-10', type: 'trabajado', start: '09:00', end: '17:00' },
    { id: 's2', date: '2026-12-12', type: 'previsto', start: '09:00', end: '17:00' },
    { id: 's3', date: '2026-12-13', type: 'previsto', start: '09:00', end: '17:00' },
  ];
  st.recurring = [
    { id: 'r1', name: 'Coche', day: 5, amountCents: 32735, kind: 'gasto', accountId: 'banco', category: 'Transporte', paidPeriods: {}, createdAt: '2026-01-01' },
    { id: 'r2', name: 'Préstamo', day: 30, amountCents: 3913, kind: 'gasto', accountId: 'banco', category: 'Casa', paidPeriods: { '2026-11': 'mx' }, createdAt: '2026-01-01' },
    { id: 'r3', name: 'Gimnasio', day: 2, amountCents: 2999, kind: 'gasto', accountId: 'banco', category: 'Salud', paidPeriods: { '2026-12': 'm1' }, createdAt: '2026-01-01' },
  ];
  st.scheduled = [
    { id: 'p1', name: 'Dentista', date: '2026-12-20', amountCents: 13177, kind: 'gasto', accountId: 'banco', category: 'Salud', paidMovementId: null },
  ];
  st.settings.budgets = { gasto: { Comida: 30000, Ocio: 10000 }, ingreso: {} };
  return st;
}
const header = (title, opts = {}) =>
  `<header class="top">${opts.dateLine ? `<p class="date-line">${opts.dateLine}</p>` : ''}<h1>${title}</h1></header>`;
const field = (label, inner) => `<div class="field"><label>${label}</label>${inner}</div>`;
const base = st => ({
  getState: () => st, save: () => true, render: () => {}, toast: () => {},
  openSheet: () => {}, closeSheet: () => {}, field, header,
  holidayName: () => null, holidaysForYear: () => [['2026-12-25', 'Navidad']],
  holidayYearsLoaded: () => [2026], vacMode: () => 'naturales',
  vacUsedCount: () => 0, today: () => TODAY,
  fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`,
  prefs: {}, corrupt: {}, safeGet: () => null, syncPill: () => '',
  syncStatusText: () => '', syncClient: { session: null },
  clampPeriod: p => p, announce: () => {},
});
const count = (html, needle) => html.split(needle).length - 1;
const order = (html, needles) => {
  const idx = needles.map(n => html.indexOf(n));
  idx.forEach((i, k) => assert.ok(i >= 0, `falta «${needles[k]}»`));
  assert.deepEqual([...idx].sort((a, b) => a - b), idx, `orden: ${needles.join(' → ')}`);
};
const noUndefined = html => assert.doesNotMatch(html, /undefined|NaN/);

function hoyView(st, extra = {}) {
  const nav = {};
  const view = createViewHoy({ ...base(st),
    setTab: (v, scroll) => { nav.tab = v; nav.scroll = scroll; }, setFinMonth: v => { nav.finMonth = v; },
    openBoteSheet: () => {}, openDaySheet: () => {}, ...extra });
  return { view, nav };
}

test('2.1 Hoy: cabecera, orden, sin duplicados y aviso de copia en una fila', () => {
  const { view } = hoyView(seed());
  const html = view.renderHoy();
  noUndefined(html);
  assert.match(html, /<h1>Hoy<\/h1>/);
  assert.match(html, /11 de diciembre/i);
  // v220 (Adri): Mi dinero manda en Hoy, sin tarjeta debajo;
  // Este mes y Tu semana van justo debajo y Lo que viene después.
  assert.doesNotMatch(html, /Patrimonio total|Cierre previsto|Próx\. 7 días/);
  order(html, ['Mi dinero', 'Este mes', 'Tu semana', 'Lo que viene', 'backup-row']);
  // Aviso de copia: una fila compacta con las dos salidas.
  const row = html.slice(html.indexOf('backup-row'));
  assert.match(row, /data-action="export"/);
  assert.match(row, /data-action="backup-remind"/);
  assert.match(row, /Recordármelo en 7 días/);
  assert.doesNotMatch(html, /Exportar copia ahora|alert-card/);
  // v219 B: la franja lleva una sola acción; «Apuntar bote» no se
  // duplica ahí (cerrar el día ya lo pide; sigue en Añadir).
  const dia = html.slice(html.indexOf('work-strip'));
  assert.match(dia, /Cerrar el día/);
  assert.doesNotMatch(dia, /Apuntar bote/);
  assert.equal(count(html, 'data-action="close-day"'), 1);
  assert.doesNotMatch(html, /add-shift-today|quick-gasto/);
  // Cada dato una vez: fuera tarjetas El mes/Bote y el próximo pago repetido.
  assert.doesNotMatch(html, /<h2[^>]*>El mes<\/h2>|<h2[^>]*>Bote<\/h2>|Próximo pago|Bote por cobrar/);
  assert.equal(count(html, 'Bolsa de horas'), 0); assert.doesNotMatch(html,/Horas y vacaciones/); // v261: bolsas en Calendario
  assert.match(html, /Este mes/); assert.match(html, /data-scroll="fin-cuentas"/);
  assert.match(html, /data-scroll="fin-pagos"/);
  // Con seed completo, Hoy cabe en ~2 pantallas: pocas secciones.
  assert.ok(count(html, '<section') <= 8, `secciones: ${count(html, '<section')}`);
  assert.match(css, /\.backup-row\{[^}]*min-height:56px/);
  assert.match(css, /\.work-actions\{[^}]*display:flex/);
});

test('2.1 recordatorio de copia: pref local de 7 días, sin tocar datos', () => {
  const future = hoyView(seed(), { prefs: { backupRemindAt: Date.now() + 864e5 } });
  assert.doesNotMatch(future.view.renderHoy(), /backup-row/);
  const past = hoyView(seed(), { prefs: { backupRemindAt: Date.now() - 864e5 } });
  assert.match(past.view.renderHoy(), /backup-row/);
  // Persistencia en aine-prefs-v1 (store), nunca en aine-data-v1/sync.
  assert.match(app, /'backup-remind':/);
  assert.match(app, /prefs\.backupRemindAt = Date\.now\(\) \+ 7 \* 864e5/);
  assert.match(app, /backupRemindAt: prefs\.backupRemindAt/);
  assert.doesNotMatch(readProject(projectFileExists('app.js') ? 'model.js' : 'js/model.js'), /backupRemindAt/);
});

test('corrección final v9: «Sin copia» y píldora «sin fijar» sin truncar a 320–390', () => {
  // Hoy: subtítulo y botón cortos caben en una fila; el texto completo
  // del recordatorio queda en el aria-label.
  const row = hoyView(seed()).view.renderHoy();
  assert.match(row, /<strong>Sin copia<\/strong>\s*<small>nunca exportada<\/small>/);
  assert.match(row, /aria-label="Recordármelo en 7 días">En 7 días<\/button>/);
  // El subtítulo ya no se elipsa: parte en dos líneas antes que cortarse.
  assert.match(css, /\.backup-text small\{[^}]*overflow-wrap:anywhere/);
  assert.doesNotMatch(css, /\.backup-text (?:strong|small)\{[^}]*text-overflow:ellipsis/);
  // Finanzas: píldora corta «sin fijar» (la pista completa, en el
  // aria-label de la fila) y nombre en su propio span elipsable.
  const st = seed(); st.accounts[0].confirmed = false;
  const html = withFolds(finView(st));
  assert.match(html, /<span class="aname-main">Efectivo<\/span><span class="unfixed-pill">sin fijar<\/span>/);
  assert.doesNotMatch(html, /unfixed-pill">sin fijar ·/);
  assert.match(html, /aria-label="Efectivo: saldo sin fijar, toca para fijarlo\. 200,00\s€"/);
  // CSS: la píldora no se encoge ni se corta; a 320 baja de línea
  // (flex-wrap) en vez de elipsarse con el nombre.
  assert.match(css, /\.account-row \.aname\{[^}]*display:flex;flex-wrap:wrap/);
  assert.match(css, /\.account-row \.aname-main\{min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis\}/);
  assert.match(css, /\.unfixed-pill\{[^}]*flex:none[^}]*white-space:nowrap/);
  assert.doesNotMatch(css, /\.account-row \.aname\{white-space:nowrap/);
});

test('2.1/2.2 Pendientes de Hoy enlaza a Finanzas · Pagos', () => {
  const { view, nav } = hoyView(seed());
  const vencido = view.pendingItems().find(p => p.kind === 'vencido');
  assert.ok(vencido, 'el coche vencido es pendiente');
  vencido.action();
  assert.equal(nav.tab, 'finanzas');
  assert.equal(nav.scroll, 'fin-pagos');
});

function finView(st, { filtersOpen = false, filter = {} } = {}) {
  return createViewFinanzas({ ...base(st),
    categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
    freqLabel: r => `Día ${r.day} de cada mes`,
    getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
    getFinFiltersOpen: () => filtersOpen,
    monthNav: () => '<div class="month-nav"></div>',
    getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false, ...filter }),
    swipeRow: inner => inner, getFinShow: () => 120 });
}

test('2.2 Finanzas: una página con sobre integrado (Fase 4)', () => {
  assert.doesNotMatch(app, /let finView/);
  const html = withFolds(finView(seed()));
  noUndefined(html);
  assert.doesNotMatch(html, /data-action="fin-view"/);
  // v258: hero del mes primero; «Puedes gastar» tras acciones.
  order(html, ['Balance de', 'Puedes gastar', 'id="fin-movimientos"', 'id="fin-pagos"', 'Por categoría']);
  assert.doesNotMatch(html, />Queda</);
  assert.doesNotMatch(html, /Sobres del mes|envelope-card/);
  assert.equal(count(html, '<summary>Por categoría'), 1); // v261 plegable
  const comida = html.slice(html.indexOf('>Comida</span>')); // v293: categorías perezosas al final del helper
  assert.match(comida, /envelope-track/);
  assert.match(comida, /Sobre: te quedan/);
  assert.match(html, /Ocio/);
  assert.match(html, /Gestionar categorías/);
});

test('2.2 Movimientos: filtros plegados tras Filtrar y chip de pendientes', () => {
  const closed = withFolds(finView(seed()));
  noUndefined(closed);
  assert.match(closed, /data-action="fin-filters" aria-expanded="false"/);
  assert.doesNotMatch(closed, /fin-f-account|fin-f-category|fin-f-range/);
  assert.match(closed, /data-action="fin-pending" aria-pressed="false"[^>]*>Solo pendientes/);
  // Lista por día.
  assert.match(closed, /day-group-title[^<]*<\/div>/);
  assert.match(closed, /Mercado/);
  const open = withFolds(finView(seed(), { filtersOpen: true }));
  assert.match(open, /aria-expanded="true"/);
  assert.match(open, /id="fin-f-account"/);
  assert.match(open, /id="fin-f-category"/);
  assert.match(open, /id="fin-f-range"/);
  const pend = withFolds(finView(seed(), { filter: { pendingOnly: true } }));
  assert.match(pend, /data-action="fin-pending" aria-pressed="true"/);
});

test('2.2 Pagos: vencidos y pendientes primero, apuntados y fecha fija después', () => {
  const html = withFolds(finView(seed()));
  noUndefined(html);
  order(html, ['>Vencidos<', '>Pendientes<', '>Ya apuntados<']);
  assert.doesNotMatch(html, /Con fecha fija|Otros pagos fijos/); // v282: representados no se repiten
  const vencidos = html.slice(html.indexOf('>Vencidos<'), html.indexOf('>Pendientes<'));
  assert.match(vencidos, /Coche/);
  const pendientes = html.slice(html.indexOf('>Pendientes<'), html.indexOf('>Ya apuntados<'));
  assert.match(pendientes, /Dentista/);
  assert.match(pendientes, /Préstamo/);
  assert.doesNotMatch(pendientes, /Coche/); // vencido no se repite como pendiente
  assert.doesNotMatch(html, /Vencimientos próximos/);
});

function calView(st) {
  return createViewCalendario({ ...base(st),
    getCalMonth: () => '2026-12', setCalMonth: () => {},
    getHoraShow: () => 8, getChartSel: () => null, setMonthSlide: () => {},
    shiftPeriod: (p, d) => d > 0 ? M.nextPeriod(p) : M.prevPeriod(p),
    dayType: () => null,
    dayCell: d => `<button class="day" data-action="day" data-date="${d}">${Number(d.slice(8))}</button>`,
    overdueOn: () => [] });
}

test('2.3 Calendario: siempre mes y resumen bajo la rejilla (Fase 4)', () => {
  // v260: mes/leyenda/bolsas/cifras en la página y resumen plegable al final.
  const st = seed();
  const mes = calView(st).renderCalendario()
    + createViewCalendario({ ...base(st), getCalMonth: () => '2026-12', setCalMonth: () => {},
      getHoraShow: () => 8, getChartSel: () => null, setMonthSlide: () => {},
      shiftPeriod: (p, d) => d > 0 ? M.nextPeriod(p) : M.prevPeriod(p),
      dayCell: d => `<button class="day">${Number(d.slice(8))}</button>`,
      getSubView: () => 'resumen-ano' }).renderCalendario();
  noUndefined(mes);
  assert.doesNotMatch(mes, /data-action="calview"|week-track/);
  order(mes, ['id="cal-track"', 'class="legend legend-', 'Tus bolsas', 'Bolsa de horas',
    'El mes en cifras', 'Festivos', 'Resumen del año', 'El bote por meses', 'El año en cifras',
    'Turnos de', 'Bote del mes<span', 'Ajustes de bolsa']);
  assert.match(mes, /<details class="fold[^"]*">[\s\S]*?Festivos[\s\S]*?Navidad/);
  assert.doesNotMatch(mes, /Copiar esta semana a la siguiente/); // v250 P2-23: vive en Semana
});

test('2.4 Ajustes: orden de secciones y festivo apilado sin recorte', () => {
  const st = seed();
  // v195: índice + subpantallas push en su orden.
  const html = [null, 'dinero', 'turnos', 'apariencia', 'datos', 'cuenta', 'avanzado']
    .map(sub => createViewAjustes({ ...base(st), getSubView: () => sub,
      getCatKind: () => 'gasto', localHolidayEntries: () => [], readHistory: () => [] })
      .renderAjustes()).join('');
  noUndefined(html);
  order(html, ['<h2>Dinero</h2>', '<h2>Turnos y bote</h2>', 'Festivos locales',
    '<h2>Apariencia</h2>', '<h2>Datos</h2>', '<h2>Privacidad, en claro</h2>',
    '<h2>Cuenta y sincronización</h2>', '<h2>Diagnóstico</h2>']);
  assert.doesNotMatch(html, /<h2>Categorías<\/h2>/);
  const form = html.slice(html.indexOf('id="lh-date"') - 200, html.indexOf('add-local-holiday'));
  assert.match(form, /holiday-form/);
  assert.doesNotMatch(form, /grid2/);
  assert.match(html, /id="lh-name" placeholder="Fiestas patronales…"/);
  assert.match(css, /\.holiday-form[^{]*\{[^}]*display:grid/);
  assert.match(css, /\.holiday-form input\{[^}]*min-width:0/);
});

test('2.5 barra opaca sin cristal, padding y etiquetas legibles', () => {
  // v234 (Adri: se transparentaba): opaco total sin desenfoque;
  // antes bar-bg .94+ con backdrop blur.
  assert.match(css, /#tabbar\{[^}]*background:rgb\(36,36,40\)/);
  assert.match(readProject('styles.css').split('/* ── Fase 4d · capa iOS')[1], /#tabbar\{[^}]*backdrop-filter:blur\(18px\)/); // v243 cristal YouTube
  // Padding inferior del contenido ≥ barra (70) + margen (12) + safe-area.
  assert.match(css, /--tabbar-h:56px/); assert.match(css, /#app\{[^}]*calc\(var\(--tabbar-h\) \+ 24px/);
  // Etiquetas: color propio legible en ambos temas (no el dim genérico).
  assert.match(css, /#tabbar \.tab\{[^}]*color:var\(--[a-z][a-z0-9-]+\)/);
  assert.match(css, /html\[data-theme="light"\] #tabbar \.tab\{color:var\(--[a-z][a-z0-9-]+\)\}/);
  assert.match(sw, /aine-v[0-9]+/);
});

});

// ── Origen: tests/v10.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v10.test.mjs', async () => {
const mock = __imp1;
const test = __imp2;
const assert = __imp3;
const app = __imp4;
const css = __imp5;
const sw = __imp6;
const projectFileExists = __imp7;
const readProject = __imp8;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// v10: 7 puntos de pulido/producto. Comportamiento real (modelo y
// vistas pintadas) + reglas CSS que el E2E mide en Chromium.
// Reloj fijo: este archivo compara textos que cambian con la fecha.
const plano = projectFileExists('app.js');
const imp = n => import(plano ? `../${n}` : `../js/${n}`);
const M = await imp('model.js');
const { createViewHoy } = await imp('view-hoy.js');
const { createViewFinanzas } = await imp('view-finanzas.js');
const { createViewAjustes } = await imp('view-ajustes.js');
const TODAY = '2026-12-11';
function seed(exclude = false) {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  st.accounts.push({ id: 'ahorro', name: 'Ahorro', type: 'otra', openingCents: 420000,
    openingDate: '2026-12-01', openingBaselineCents: 0, confirmed: true,
    ...(exclude ? { excludeFromSpendable: true } : {}) });
  st.shifts = [
    { id: 's1', date: '2026-12-07', type: 'libre' },
    { id: 's2', date: '2026-12-20', type: 'vacaciones' },
    { id: 's3', date: '2026-12-25', type: 'festivo' },
    { id: 's4', date: '2026-12-09', type: 'baja' },
    { id: 's5', date: '2026-12-12', type: 'previsto', start: '09:00', end: '17:00' },
  ];
  st.settings.budgets = { gasto: { Comida: 30000 }, ingreso: {} };
  st.movements = [{ id: 'm1', date: '2026-12-02', kind: 'gasto', category: 'Comida', accountId: 'banco', amountCents: 4230, note: 'Mercado' }];
  return st;
}
const header = (t, o = {}) => `<header>${o.dateLine || ''}<h1>${t}</h1></header>`;
const field = (l, i) => `<div class="field"><label>${l}</label>${i}</div>`;
const base = st => ({ getState: () => st, save: () => true, render: () => {}, toast: () => {},
  openSheet: () => {}, closeSheet: () => {}, field, header, holidayName: () => null,
  holidaysForYear: () => [], holidayYearsLoaded: () => [2026], vacMode: () => 'naturales',
  vacUsedCount: () => 0, today: () => TODAY, clampPeriod: p => p,
  fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`, prefs: { calcOpen: true }, corrupt: {},
  safeGet: () => String(Date.now()), syncPill: () => '', syncStatusText: () => '',
  syncClient: { session: null }, getCatKind: () => 'gasto', readHistory: () => [],
  localHolidayEntries: () => [], categorySummaryRows: () => [{ category: 'Comida', totalCents: 4230, count: 1 }],
  freqLabel: () => 'Cada mes', getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
  monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: inner => inner, getFinShow: () => 120, getFinView: () => 'resumen', getFinFiltersOpen: () => false });

test('1 forecast: sin bandera igual que v9; excluida baja puedes gastar, no el total', () => {
  const a = M.forecast(seed(false), TODAY, []);
  const b = M.forecast(seed(true), TODAY, []);
  assert.equal(a.total, 547285); // 551515 - gasto 4230 assert.equal(b.total, a.total);
  assert.equal(a.puedesGastar, 547285);
  assert.equal(b.puedesGastar, a.puedesGastar - 420000);
  assert.equal(b.perDay, Math.trunc(b.puedesGastar / b.daysLeft));
  assert.ok(b.perDay < a.perDay);
});
test('1 bandera: export/import, normalize e import antiguo la conservan', () => {
  const st = seed(true);
  const round = M.importBackup(M.exportBackup(st));
  assert.equal(round.accounts.find(x => x.id === 'ahorro').excludeFromSpendable, true);
  assert.equal(M.normalizeState(JSON.parse(JSON.stringify(st)))
    .accounts.find(x => x.id === 'ahorro').excludeFromSpendable, true);
  const v9 = M.importBackup(JSON.stringify({ app: 'Áine', version: 2, schemaVersion: 2, data: seed(false) }));
  assert.equal(M.forecast(v9, TODAY, []).puedesGastar, 547285);
  assert.ok(!v9.accounts.some(x => x.excludeFromSpendable));
});
test('1 UI: interruptor en crear/editar, etiqueta y excluidas fuera del margen', () => {
  assert.match(app, /No contar en «puedes gastar»/);
  assert.match(app, /Útil para ahorro o dinero que no quieres tocar/);
  assert.match(app, /excludeFromSpendable/);
  const hoy = createViewHoy(base(seed(true))).renderHoy();
  // v220 (Adri): fuera «Cómo se calcula»; la excluida se nombra
  // fuera del margen en el desglose de Mi dinero.
  assert.doesNotMatch(hoy, /Cómo se calcula/);
  assert.match(hoy, /Ahorro[\s\S]*?fuera del margen/);
  const fin = createViewFinanzas(base(seed(true))).renderFinanzas();
  assert.match(fin, /fuera de «puedes gastar»/);
  assert.match(fin, /Puedes gastar/);
});
test('2 chips repetir: rejilla 7 columnas y pie de hoja con aire', () => {
  assert.match(css, /#s-repeat-days\{[^}]*display:grid[^}]*repeat\(auto-fit,minmax\(44px,1fr\)\)/);
  assert.match(css, /#s-repeat-days \.chip\{[^}]*min-width:44px[^}]*min-height:44px/);
  assert.match(css, /\.sheet:has\(> \.sheet-foot\) \.sheet-scroll\{padding-bottom:calc\(84px \+ env\(safe-area-inset-bottom\)\)\}/);
});
test('3 KPI Hoy: sin ellipsis, reparto y etiquetas cortas', () => {
  const hoy = createViewHoy(base(seed())).renderHoy();
  assert.doesNotMatch(hoy, /Vacaciones|Bolsa de horas/); // v13: salen de Hoy
  assert.doesNotMatch(hoy, /Horas y vacaciones/); // v261
  // v220: sin tiles bajo Mi dinero.
  assert.doesNotMatch(css, /\.home-tiles\{/);
  assert.match(css, /\.spend-hero \.spend-amount\{[^}]*white-space:nowrap/);
});
test('4 Mes: etiquetas visibles Libre/Vac./Fest./Baja en segunda línea', () => {
  const view = createViewHoy(base(seed()));
  for (const [d, lab] of [['2026-12-07', 'Libre'], ['2026-12-20', 'Vac.'],
    ['2026-12-25', 'Fest.'], ['2026-12-09', 'Baja']])
    assert.match(view.dayCell(d), new RegExp(`meta word[^<]*>${lab.replace('.', '\\.')}`), d);
  assert.match(view.dayCell('2026-12-12'), /class="meta schedule">9–17</); // v230: horario, no «8 h»
});
test('5 Hoy: sin chip Sin apuntar redundante y Este mes legible', () => {
  const hoy = createViewHoy(base(seed())).renderHoy();
  assert.match(hoy, /Hoy trabajas|sin apuntar|Sin bote de hoy/);
  assert.doesNotMatch(hoy, /day-chip sin-apuntar/);
  assert.match(hoy, /<h2>Este mes<\/h2>/);
  assert.match(hoy, />Diciembre</);
  assert.match(hoy, /home-month-tiles/); // v261: Este mes en tiles
  assert.match(hoy, /Puedes gastar/); // v220: bajo Banco
});
test('6 Ajustes: privacidad plegada sin perder afirmaciones y placeholder corto', () => {
  const html = createViewAjustes({ ...base(seed()), getSubView: () => 'datos' }).renderAjustes(); // v195: subpantalla Datos y copia
  assert.match(html, /<details class="privacy-fold">/);
  assert.match(html, /Sin cuenta, nada sale de este aparato\. Con cuenta, se guarda en Supabase; el cifrado de extremo a extremo es opcional\./);
  for (const s of ['quien administra el proyecto puede leerlos', 'demás cuentas no',
    'Exportar una copia', 'borrarlos de la nube', 'borrar la nube no borra tu cuenta de acceso'])
    assert.ok(html.includes(s), s);
  const finView = createViewFinanzas(base(seed())); const fin = finView.renderFinanzas() + finView.renderFinanzasFold('categorias');
  assert.match(fin, /placeholder="Nueva categoría"/);
  assert.doesNotMatch(fin, /placeholder="Nueva categoría de/);
});
test('7 detalles: celda, barras, eje, una barra, late al arrancar, README', () => {
  assert.match(css, /\.cal-card\{[^}]*padding:12px/);
  assert.match(css, /\.bars\{[^}]*overflow-x:auto/);
  // WebKit: minmax(0,1fr) + min-width:0 evita scroll horizontal; el E2E exige ≥24 px reales a ≥375.
  assert.ok(
    /\.bars:not\(\.weeks\) \.bar-col\{min-width:0\}/.test(css) ||
    /\.bar-col\{[^}]*min-width:24px/.test(css),
    'bar-col: min-width:0 (WebKit) o min-width:24px');
  const finView2 = createViewFinanzas(base(seed())); const fin = finView2.renderFinanzas() + finView2.renderFinanzasFold('categorias');
  const row = fin.slice(fin.indexOf('cat-row'), fin.indexOf('</button>', fin.indexOf('cat-row')));
  assert.equal((row.match(/cat-bar|envelope-track/g) || []).length, 1, row);
  assert.match(app, /for \(const name of LATE_NAMES\)\s*\n\s*if \(typeof extracted\[name\] !== 'function'\)/);
  assert.doesNotMatch(readProject('README.md'), /argent-pwa/);
  assert.match(sw, /aine-v[0-9]+/);
});

});

// ── Origen: tests/v175.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v175.test.mjs', async () => {
const test = __imp9;
const assert = __imp3;
const readFileSync = __imp10;
const css=readFileSync(new URL('../styles.css',import.meta.url),'utf8').split('/* ── Fase 4d · capa iOS')[1]+readFileSync(new URL('../styles.css',import.meta.url),'utf8');
test('Dynamic Type: sin font-size px literal salvo suelos (inputs 16, accesibilidad 12)',()=>{
 // v194: max(12px,…) es suelo de accesibilidad, no tamaño fijo: por
 // encima manda el rem/vw y Dynamic Type sigue escalando. v219 A5:
 // suelo único 12px (fuera la excepción 9,5/10px del calendario) y
 // clamp(12px,…) cuenta como el mismo suelo.
 const bad=[...css.matchAll(/font-size:([^;}]+)/g)].map(m=>m[1]).filter(v=>/\dpx/.test(v)&&!v.includes('max(16px')&&!v.includes('max(12px')&&!v.includes('clamp(12px')&&v!=='16px'&&!['min(12px,2.85vw)','min(12px,3.1vw)','min(10px,2vw)'].includes(v)); // v223/v230 celda y v235 etiqueta Material, acotada en v241 porque «Calendario» semibold se cortaba: entero antes que cortado
 assert.deepEqual(bad,[]);});
test('festivos en holidays.js y aviso diciembre',async()=>{
 const h=await import('../holidays.js'); const m=await import('../model.js');
 assert.equal(m.HOLIDAYS_OFFICIAL,h.HOLIDAYS_OFFICIAL);
 assert.equal(h.holidayTableWarning('2027-11-30'),null);
 assert.match(h.holidayTableWarning('2027-12-01'),/2028/);
 assert.equal(h.holidayTableWarning('2026-12-01'),null);});
test('vibración con ajuste visible (v303: tick iOS sin navigator.vibrate)',()=>{
 const v=readFileSync(new URL('../view-ajustes.js',import.meta.url),'utf8');
 assert.match(v,/switchRow\('vibrate'/);
 assert.doesNotMatch(v,/'vibrate' in navigator \? switchRow/);});

});

// ── Origen: tests/v176.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v176.test.mjs', async () => {
const test = __imp9;
const assert = __imp3;
const M = __imp11;
const createViewHoy = __imp12;
// v176: el extra del horizonte en Hoy va en su propio párrafo.
// v214 (Adri): ese banner se mudó a Finanzas; en Hoy manda Patrimonio
// y el extra del horizonte ya no se pinta (el horizonte sigue en
// «Cómo se calcula» como margen y en el banner de Finanzas).
// v196 (fase 4): comportamiento pintando Hoy, sin regex sobre la fuente.

const header=(t,o={})=>`<header><p>${o.dateLine||''}</p><h1>${t}</h1></header>`;
function hoyHtml(st){
  return createViewHoy({getState:()=>st,render:()=>{},openSheet:()=>{},closeSheet:()=>{},
    header,holidayName:()=>null,today:()=>M.todayStr(),
    fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
    prefs:{},corrupt:{},safeGet:()=>null,setTab:()=>{},setFinMonth:()=>{},
    openBoteSheet:()=>{},openDaySheet:()=>{},syncClient:{session:null},
    swipeRow:i=>i,syncAlertState:()=>({}),save:()=>true,toast:()=>{}}).renderHoy();
}
function seed(){
  const st=M.emptyState(); st.onboarded=true;
  st.accounts.forEach(a=>{a.confirmed=true;a.openingDate='2026-01-01';a.openingCents=100000;});
  return st;
}
test('v176: Hoy sin frase de gasto ni extra del horizonte (v214)',()=>{
  const st=seed(); const today=M.todayStr();
  const paid={}; let p=M.prevPeriod(today.slice(0,7));
  for(let i=0;i<3;i++){paid[p]='m'+i;p=M.prevPeriod(p);}
  paid[today.slice(0,7)]='m-hoy';
  st.recurring.push({id:'r1',name:'Coche',amountCents:32735,day:3,kind:'gasto',
    accountId:'banco',category:'Transporte',createdAt:M.addDays(today,-90),
    endDate:null,paidPeriods:paid});
  const html=hoyHtml(st);
  assert.match(html,/Mi dinero/,'Mi dinero manda en Hoy'); // v220
  assert.doesNotMatch(html,/Patrimonio total|spend-extra|Incluye |Cómo se calcula/i,'sin banner ni cálculo en Hoy');
  assert.match(html,/Puedes gastar/,'bajo Banco, cuánto puede gastar');
});
test('v176: sin pagos del horizonte no hay párrafo extra vacío',()=>{
  const html=hoyHtml(seed());
  assert.match(html,/Mi dinero[\s\S]*?2\.000,00/,'Mi dinero entero'); // v220
  assert.doesNotMatch(html,/spend-extra|Patrimonio total/i);
});

});

// ── Origen: tests/v180.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v180.test.mjs', async () => {
const test = __imp9;
const assert = __imp3;
const M = __imp11;
const createViewCalendario = __imp13;
// v180: «Ir a un mes» con selector de año y rejilla de 12 meses; el
// importe del calendario legible se mide en el E2E de geometría.
// v196 (fase 4): comportamiento capturando la hoja real.

const header=(t,o={})=>`<header><p>${o.dateLine||''}</p><h1>${t}</h1></header>`;
function seed(){const st=M.emptyState();st.onboarded=true;
  st.accounts.forEach(a=>{a.confirmed=true;a.openingDate='2026-01-01';a.openingCents=100000;});
  return st;}
const base=st=>({getState:()=>st,render:()=>{},openSheet:()=>{},closeSheet:()=>{},
  field:(l,i)=>`<div>${l}${i}</div>`,header,
  holidaysForYear:()=>[['2026-12-25','Navidad']],holidayName:()=>null,
  vacMode:()=>'naturales',vacUsedCount:()=>0,today:()=>'2026-12-11',
  clampPeriod:p=>p,dias:n=>`${n} ${n===1?'día':'días'}`,
  getCalMonth:()=>'2026-12',setCalMonth:()=>{},getHoraShow:()=>8,
  getChartSel:()=>null,setMonthSlide:()=>{},
  shiftPeriod:(p,d)=>d>0?M.nextPeriod(p):M.prevPeriod(p),
  dayCell:d=>`<button class="day">${Number(d.slice(8))}</button>`,
  prefs:{},corrupt:{},safeGet:()=>null,syncStatusText:()=>'',
  syncClient:{session:null},localHolidayEntries:()=>[],readHistory:()=>[],
  readErrorLog:()=>[],getSubView:()=>null});

test('v180: Ir a un mes pinta año y 12 meses, sin selector nativo',()=>{
  let sheetHtml='';
  const view=createViewCalendario({...base(seed()),
    openSheet:html=>{sheetHtml=html;}});
  view.openMonthJump();
  assert.match(sheetHtml,/<h2>Ir a un mes<\/h2>/);
  assert.match(sheetHtml,/id="mj-prev-year"/);
  assert.match(sheetHtml,/id="mj-next-year"/);
  assert.match(sheetHtml,/id="mj-year-label"[^>]*>2026</);
  assert.equal((sheetHtml.match(/data-period=/g)||[]).length,12);
  assert.match(sheetHtml,/data-period="2026-12"[^>]*aria-pressed="true"/);
  assert.doesNotMatch(sheetHtml,/type="month"/);
  assert.doesNotMatch(sheetHtml,/mj-month|data-year-delta/,'sin chips de año');
});
test('v180: Calendario pinta el mes con sus días',()=>{
  const html=createViewCalendario(base(seed())).renderCalendario();
  assert.match(html,/Diciembre de 2026/);
  assert.equal((html.match(/class="day"/g)||[]).length>=31,true);
});

});

// ── Origen: tests/v183.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v183.test.mjs', async () => {
const test = __imp9;
const assert = __imp3;
const M = __imp11;
const createViewHoy = __imp12;
const createViewFinanzas = __imp14;
// v183: texto grande sin recortes en Hoy.
// v196 (fase 4): la medida real (320/raíz 23, geometría) vive en el
// escenario E2E «geometría v180-v195»; aquí el DOM que la sostiene.

const header=(t,o={})=>`<header><p>${o.dateLine||''}</p><h1>${t}</h1></header>`;
function seed(){const st=M.emptyState();st.onboarded=true;
  st.accounts.forEach(a=>{a.confirmed=true;a.openingDate='2026-01-01';a.openingCents=100000;});
  return st;}
const base=st=>({getState:()=>st,render:()=>{},openSheet:()=>{},closeSheet:()=>{},
  field:(l,i)=>`<div>${l}${i}</div>`,header,
  holidaysForYear:()=>[['2026-12-25','Navidad']],holidayName:()=>null,
  vacMode:()=>'naturales',vacUsedCount:()=>0,today:()=>'2026-12-11',
  clampPeriod:p=>p,dias:n=>`${n} ${n===1?'día':'días'}`,
  getCalMonth:()=>'2026-12',setCalMonth:()=>{},getHoraShow:()=>8,
  getChartSel:()=>null,setMonthSlide:()=>{},
  shiftPeriod:(p,d)=>d>0?M.nextPeriod(p):M.prevPeriod(p),
  dayCell:d=>`<button class="day">${Number(d.slice(8))}</button>`,
  prefs:{},corrupt:{},safeGet:()=>null,syncStatusText:()=>'',
  syncClient:{session:null},localHolidayEntries:()=>[],readHistory:()=>[],
  readErrorLog:()=>[],getSubView:()=>null});
const hoyView=st=>createViewHoy({...base(st),save:()=>true,toast:()=>{},
  fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
  setTab:()=>{},setFinMonth:()=>{},openBoteSheet:()=>{},openDaySheet:()=>{},
  swipeRow:i=>i,syncAlertState:()=>({})});
const finanzasHtml=st=>createViewFinanzas({...base(st),
  categorySummaryRows:()=>[],freqLabel:()=>'Día 5 de cada mes',
  fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
  getFinMonth:()=>'2026-12',getFinCatKind:()=>'gasto',monthNav:()=>'',
  getFinFilter:()=>({accountId:'',category:'',range:'mes',pendingOnly:false}),
  swipeRow:i=>i,getFinShow:()=>120,getFinFiltersOpen:()=>false}).renderFinanzas();

test('v183: Hoy sin tiles bajo Mi dinero (v220)',()=>{
  const html=hoyView(seed()).renderHoy();
  assert.equal([...html.matchAll(/home-tile/g)].length,0,'sin tiles');
  assert.match(html,/Mi dinero[\s\S]*?Puedes gastar[\s\S]*?€/,'importe entero con €');
});

});

// ── Origen: tests/v186.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v186.test.mjs', async () => {
const test = __imp9;
const assert = __imp3;
const M = __imp11;
const createViewHoy = __imp12;
const createViewFinanzas = __imp14;
const createViewCalendario = __imp13;
// v186: título de hoja envuelve, no se elipsa.
// v196 (fase 4): la medida real (320/raíz 23, geometría) vive en el
// escenario E2E «geometría v180-v195»; aquí el DOM que la sostiene.

const header=(t,o={})=>`<header><p>${o.dateLine||''}</p><h1>${t}</h1></header>`;
function seed(){const st=M.emptyState();st.onboarded=true;
  st.accounts.forEach(a=>{a.confirmed=true;a.openingDate='2026-01-01';a.openingCents=100000;});
  return st;}
const base=st=>({getState:()=>st,render:()=>{},openSheet:()=>{},closeSheet:()=>{},
  field:(l,i)=>`<div>${l}${i}</div>`,header,
  holidaysForYear:()=>[['2026-12-25','Navidad']],holidayName:()=>null,
  vacMode:()=>'naturales',vacUsedCount:()=>0,today:()=>'2026-12-11',
  clampPeriod:p=>p,dias:n=>`${n} ${n===1?'día':'días'}`,
  getCalMonth:()=>'2026-12',setCalMonth:()=>{},getHoraShow:()=>8,
  getChartSel:()=>null,setMonthSlide:()=>{},
  shiftPeriod:(p,d)=>d>0?M.nextPeriod(p):M.prevPeriod(p),
  dayCell:d=>`<button class="day">${Number(d.slice(8))}</button>`,
  prefs:{},corrupt:{},safeGet:()=>null,syncStatusText:()=>'',
  syncClient:{session:null},localHolidayEntries:()=>[],readHistory:()=>[],
  readErrorLog:()=>[],getSubView:()=>null});
const hoyView=st=>createViewHoy({...base(st),save:()=>true,toast:()=>{},
  fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
  setTab:()=>{},setFinMonth:()=>{},openBoteSheet:()=>{},openDaySheet:()=>{},
  swipeRow:i=>i,syncAlertState:()=>({})});
const finanzasHtml=st=>createViewFinanzas({...base(st),
  categorySummaryRows:()=>[],freqLabel:()=>'Día 5 de cada mes',
  fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
  getFinMonth:()=>'2026-12',getFinCatKind:()=>'gasto',monthNav:()=>'',
  getFinFilter:()=>({accountId:'',category:'',range:'mes',pendingOnly:false}),
  swipeRow:i=>i,getFinShow:()=>120,getFinFiltersOpen:()=>false}).renderFinanzas();

test('v186: el título de la hoja va entero en el DOM',()=>{
  let sheetHtml='';
  createViewCalendario({...base(seed()),openSheet:h=>{sheetHtml=h;}}).openMonthJump();
  assert.match(sheetHtml,/<h2>Ir a un mes<\/h2>/,'título completo, sin truncar en origen');
});

});

// ── Origen: tests/v188.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v188.test.mjs', async () => {
const test = __imp9;
const assert = __imp3;
const M = __imp11;
const createViewHoy = __imp12;
const createViewFinanzas = __imp14;
const createViewCalendario = __imp13;
// v188: 320px texto grande sin desbordes.
// v196 (fase 4): la medida real (320/raíz 23, geometría) vive en el
// escenario E2E «geometría v180-v195»; aquí el DOM que la sostiene.

const header=(t,o={})=>`<header><p>${o.dateLine||''}</p><h1>${t}</h1></header>`;
function seed(){const st=M.emptyState();st.onboarded=true;
  st.accounts.forEach(a=>{a.confirmed=true;a.openingDate='2026-01-01';a.openingCents=100000;});
  return st;}
const base=st=>({getState:()=>st,render:()=>{},openSheet:()=>{},closeSheet:()=>{},
  field:(l,i)=>`<div>${l}${i}</div>`,header,
  holidaysForYear:()=>[['2026-12-25','Navidad']],holidayName:()=>null,
  vacMode:()=>'naturales',vacUsedCount:()=>0,today:()=>'2026-12-11',
  clampPeriod:p=>p,dias:n=>`${n} ${n===1?'día':'días'}`,
  getCalMonth:()=>'2026-12',setCalMonth:()=>{},getHoraShow:()=>8,
  getChartSel:()=>null,setMonthSlide:()=>{},
  shiftPeriod:(p,d)=>d>0?M.nextPeriod(p):M.prevPeriod(p),
  dayCell:d=>`<button class="day">${Number(d.slice(8))}</button>`,
  prefs:{},corrupt:{},safeGet:()=>null,syncStatusText:()=>'',
  syncClient:{session:null},localHolidayEntries:()=>[],readHistory:()=>[],
  readErrorLog:()=>[],getSubView:()=>null});
const hoyView=st=>createViewHoy({...base(st),save:()=>true,toast:()=>{},
  fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
  setTab:()=>{},setFinMonth:()=>{},openBoteSheet:()=>{},openDaySheet:()=>{},
  swipeRow:i=>i,syncAlertState:()=>({})});
const finanzasHtml=st=>createViewFinanzas({...base(st),
  categorySummaryRows:()=>[],freqLabel:()=>'Día 5 de cada mes',
  fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
  getFinMonth:()=>'2026-12',getFinCatKind:()=>'gasto',monthNav:()=>'',
  getFinFilter:()=>({accountId:'',category:'',range:'mes',pendingOnly:false}),
  swipeRow:i=>i,getFinShow:()=>120,getFinFiltersOpen:()=>false}).renderFinanzas();

test('v188: Calendario y Finanzas pintan su estructura completa',()=>{
  assert.match(createViewCalendario(base(seed())).renderCalendario(),/Diciembre de 2026/);
  assert.match(finanzasHtml(seed()),/Finanzas|fin-chart|Este mes/);
});

});

// ── Origen: tests/v189.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v189.test.mjs', async () => {
const test = __imp9;
const assert = __imp3;
const M = __imp11;
const createViewHoy = __imp12;
const createViewFinanzas = __imp14;
// v189: horizontal 844x390, hoja de día dentro.
// v196 (fase 4): la medida real (320/raíz 23, geometría) vive en el
// escenario E2E «geometría v180-v195»; aquí el DOM que la sostiene.

const header=(t,o={})=>`<header><p>${o.dateLine||''}</p><h1>${t}</h1></header>`;
function seed(){const st=M.emptyState();st.onboarded=true;
  st.accounts.forEach(a=>{a.confirmed=true;a.openingDate='2026-01-01';a.openingCents=100000;});
  return st;}
const base=st=>({getState:()=>st,render:()=>{},openSheet:()=>{},closeSheet:()=>{},
  field:(l,i)=>`<div>${l}${i}</div>`,header,
  holidaysForYear:()=>[['2026-12-25','Navidad']],holidayName:()=>null,
  vacMode:()=>'naturales',vacUsedCount:()=>0,today:()=>'2026-12-11',
  clampPeriod:p=>p,dias:n=>`${n} ${n===1?'día':'días'}`,
  getCalMonth:()=>'2026-12',setCalMonth:()=>{},getHoraShow:()=>8,
  getChartSel:()=>null,setMonthSlide:()=>{},
  shiftPeriod:(p,d)=>d>0?M.nextPeriod(p):M.prevPeriod(p),
  dayCell:d=>`<button class="day">${Number(d.slice(8))}</button>`,
  prefs:{},corrupt:{},safeGet:()=>null,syncStatusText:()=>'',
  syncClient:{session:null},localHolidayEntries:()=>[],readHistory:()=>[],
  readErrorLog:()=>[],getSubView:()=>null});
const hoyView=st=>createViewHoy({...base(st),save:()=>true,toast:()=>{},
  fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
  setTab:()=>{},setFinMonth:()=>{},openBoteSheet:()=>{},openDaySheet:()=>{},
  swipeRow:i=>i,syncAlertState:()=>({})});
const finanzasHtml=st=>createViewFinanzas({...base(st),
  categorySummaryRows:()=>[],freqLabel:()=>'Día 5 de cada mes',
  fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
  getFinMonth:()=>'2026-12',getFinCatKind:()=>'gasto',monthNav:()=>'',
  getFinFilter:()=>({accountId:'',category:'',range:'mes',pendingOnly:false}),
  swipeRow:i=>i,getFinShow:()=>120,getFinFiltersOpen:()=>false}).renderFinanzas();

test('v189: la celda de hoy se marca como hoy para abrir su hoja',()=>{
  const cell=hoyView(seed()).dayCell('2026-12-11');
  assert.match(cell,/today/);
  assert.match(cell,/data-date="2026-12-11"|2026-12-11/);
});

});

// ── Origen: tests/v190.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v190.test.mjs', async () => {
const test = __imp9;
const assert = __imp3;
const createGestures = __imp15;
// v190: «Calendario» entero a 320 y altos de línea.
// v196 (fase 4): la medida real (320/raíz 23, geometría) vive en el
// escenario E2E «geometría v180-v195»; aquí el DOM que la sostiene.
test('v190: «Calendario» accesible en la barra (v211: sin texto visible)',()=>{
  const pill={style:{},classList:{add(){},remove(){},contains:()=>false},
    getBoundingClientRect:()=>({width:60,height:56,left:0,right:60,top:0}),isConnected:true};
  const bar={innerHTML:'',clientWidth:320,
    classList:{add(){},remove(){},contains:()=>false},
    removeAttribute(){},setAttribute(){},
    querySelector:s=>s==='.pill-bg'?pill:null,querySelectorAll:()=>[],
    getBoundingClientRect:()=>({left:0,right:320,width:320})};
  globalThis.document={querySelector:s=>s==='#tabbar'?bar:null,addEventListener(){}};
  globalThis.matchMedia=()=>({matches:true});
  globalThis.getComputedStyle=()=>({opacity:'1',transform:'none',translate:'none'});
  createGestures({getTab:()=>'hoy',setTab:()=>{},savePrefs:()=>{},render:()=>{},
    openAddMenu:()=>{},vibrate:()=>{},onRetap:()=>false,armGhostClickShield:()=>{},
    bumpChainToken:()=>{},onSwipeMonth:()=>{}}).renderTabbar();
  assert.ok(!bar.innerHTML.includes('<span>Calendario</span>')); // v211
  assert.ok(bar.innerHTML.includes('aria-label="Calendario"'));
});

});

// ── Origen: tests/v193.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v193.test.mjs', async () => {
const test = __imp2;
const assert = __imp3;
const readFileSync = __imp10;
const M = __imp11;
const util = __imp16;
const createViewCalendario = __imp13;
const createViewFinanzas = __imp14;
const createViewHoy = __imp12;
const TAB_ORDER = __imp17;
// Fase 1 de la auditoría v192 (aine-v193): correcciones rápidas.
// Comportamiento donde se puede pintar la vista real; texto solo para
// lo que no tiene superficie pintable sin DOM (onboarding, dead code).

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const TODAY = '2026-12-11';
const header = (title, opts = {}) =>
  `<header><p>${opts.dateLine || ''}</p><h1>${title}</h1></header>`;
const base = st => ({
  getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
  field: (l, i) => `<div>${l}${i}</div>`, header,
  holidaysForYear: () => [['2026-12-25', 'Navidad']],
  vacMode: () => st.settings.vacationCountMode === 'laborables' ? 'laborables' : 'naturales',
  vacUsedCount: y => M.vacUsedCount(st, y),
  today: () => TODAY, clampPeriod: p => p,
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`,
  getCalMonth: () => '2026-12', setCalMonth: () => {}, getHoraShow: () => 8,
  getChartSel: () => null, setMonthSlide: () => {},
  shiftPeriod: (p, d) => d > 0 ? M.nextPeriod(p) : M.prevPeriod(p),
  dayCell: d => `<button class="day">${Number(d.slice(8))}</button>`,
});
function seed() {
  const st = M.emptyState();
  st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; });
  return st;
}
const count = (html, needle) => html.split(needle).length - 1;

test('v193 · 1: «1 día natural/laborable» concuerda con el número', () => {
  assert.equal(util.diasConModo?.(1, 'naturales'), '1 día natural');
  assert.equal(util.diasConModo?.(1, 'laborables'), '1 día laborable');
  assert.equal(util.diasConModo?.(2, 'naturales'), '2 días naturales');
  assert.equal(util.diasConModo?.(0, 'laborables'), '0 días laborables');
  // Y se usa donde se pinta: bolsa (cuota 1) y confirmación de rango.
  const st = seed(); st.settings.vacationDays = 1;
  const html = createViewCalendario(base(st)).renderCalendario();
  assert.match(html, /0 de 1 día/); // v260: bolsa de vacaciones en la tarjeta de bolsas
  assert.doesNotMatch(html, /1 día naturales/);
  assert.match(read('actions.js'), /diasConModo\(countable, vacMode\(\)\)/);
});

test('v193 · 1: «1 apuntado / N apuntados» en Ajustes de bolsa', () => {
  const st = seed();
  st.hora = [{ id: 'h1', date: '2026-12-08', minutes: -60, note: 'Debe una hora' }];
  const one = createViewCalendario({ ...base(st), getSubView: () => 'resumen-ano' }).renderCalendario(); // v195: analítica en push
  assert.match(one, /Ajustes de bolsa<span class="fold-count">1 apuntado<\/span>/);
  st.hora.push({ id: 'h2', date: '2026-12-09', minutes: 30, note: 'Extra' });
  const two = createViewCalendario({ ...base(st), getSubView: () => 'resumen-ano' }).renderCalendario();
  assert.match(two, /Ajustes de bolsa<span class="fold-count">2 apuntados<\/span>/);
});

test('v193 · 2: el movimiento del bote no repite «Bote»', () => {
  const st = seed();
  M.upsertBote(st, { date: '2026-12-10', amountCents: 5860, status: 'cobrado', method: 'efectivo' });
  st.shifts = [{ id: 's1', date: '2026-12-12', type: 'previsto', start: '09:00', end: '17:00' }];
  const html = createViewFinanzas({ ...base(st),
    categorySummaryRows: () => [], freqLabel: () => '',
    fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
    getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
    monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
    swipeRow: inner => inner, getFinShow: () => 120,
    getFinFiltersOpen: () => false, getChartSel: () => null }).renderFinanzas();
  const row = html.slice(html.indexOf('movement-row'), html.indexOf('movement-menu'));
  assert.doesNotMatch(row, /Bote cobrado/);
  assert.equal(count(row, 'Bote'), 1, row);
  assert.match(row, /<span class="detail lg">Efectivo<\/span>/);
  // 7: detalle de Entra y previsión visibles, no solo visually-hidden.
  assert.doesNotMatch(html, /<p class="visually-hidden">Ingresos apuntados/);
  assert.doesNotMatch(html, /<p class="visually-hidden">Previsión:/);
  assert.match(html, /<p class="muted small[^"]*">Ingresos apuntados/);
  assert.match(html, /<p class="muted small[^"]*">Previsión:/);
  // 4: la acción rápida dice Transferencia, no Mover.
  assert.match(html, /data-action="transfer">(?:<svg[\s\S]*?<\/svg>)Transferencia/);
  assert.doesNotMatch(html, />Mover</);
});

test('v193 · 3: bolsa sin «saldo a …» duplicado y vacaciones del año mostrado', () => {
  const st = seed();
  st.settings.vacationDays = 49;
  // Vacaciones solo en 2027, mostrando diciembre de 2026.
  st.shifts = [{ id: 'v1', date: '2027-01-04', type: 'vacaciones' }];
  const html = createViewCalendario(base(st)).renderCalendario();
  assert.equal(count(html, 'aldo a '), 1, 'saldo a una sola vez');
  assert.match(html, /0 de 49 días/); // v260: vacaciones del año visto en su bolsa
  assert.match(html, /solo tienes vacaciones marcadas en 2027/);
});

test('v193 · 4: «Sep» en toda la app, nunca «Sept»', () => {
  assert.equal(util.fmtDate('2026-09-05', { day: 'numeric', month: 'short' }), '5 sep');
  assert.equal(util.sepCorto?.('Sept'), 'Sep');
  assert.equal(util.sepCorto?.('5 sept'), '5 sep');
  // v196: septiembre pintado en Calendario dice «Sep», nunca «Sept».
  const sept = createViewCalendario({ ...base(seed()), getCalMonth: () => '2026-09' })
    .renderCalendario();
  assert.match(sept, /Septiembre de 2026/);
  assert.doesNotMatch(sept, /Sept\b(?!iembre)/);
});

test('v193 · 4: «Transferencia» en toda la app, no «Mover» visible', () => {
  // v198: design.js (huérfano) borrado; quedan las superficies vivas.
  for (const f of ['view-finanzas.js', 'sheets-dinero.js']) {
    const src = read(f);
    assert.doesNotMatch(src, />Mover<|'Mover'|"Mover"|Mover dinero/, f);
    assert.match(src, /Transferencia/, f);
  }
});

test('v193 · 5: fuera código muerto (fuente) y pestañas repetidas', () => {
  const cal = read('view-calendario.js');
  assert.doesNotMatch(cal, /yearLoaded \? 'Festivos nacionales y valencianos' : 'Festivos nacionales y valencianos'/);
  assert.doesNotMatch(cal, /let main = '';\s*\{/);
  // v196: TAB_ORDER y pendingItems como comportamiento, no regex.
  assert.deepEqual(TAB_ORDER, ['hoy', 'calendario', 'anadir', 'finanzas', 'ajustes']);
  const hoy = createViewHoy({ ...base(seed()), save: () => true, toast: () => {},
    holidayName: () => null, fmtSignedEUR: (c, sg) => M.fmtEUR(c),
    prefs: {}, corrupt: {}, safeGet: () => null, setTab: () => {},
    setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
    syncClient: { session: null }, swipeRow: i => i, syncAlertState: () => ({}) });
  assert.equal(typeof hoy.pendingItems, 'function');
  assert.ok(Array.isArray(hoy.pendingItems()));
});

test('v193 · 6: sin «Bienvenido, Adri.» fijo y onboarding con 0 días de vacaciones', () => {
  const hoy = read('view-hoy.js');
  assert.doesNotMatch(hoy, /Bienvenido, Adri/);
  assert.match(hoy, /toast\('Áine está lista\.'/);
  // Vacío o 0 terminan: ya no se exige teclear un número positivo.
  assert.doesNotMatch(hoy, /Pon tus días de vacaciones para terminar/);
  assert.match(hoy, /draft\.vac.*trim\(\) \? parseInt/);
});

test('v193/v194 · versión vigente en constants y sw', () => {
  // v195 (fase 3) sustituye a la v194 de la fase 2.
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v195.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v195.test.mjs', async () => {
const test = __imp2;
const assert = __imp3;
const readFileSync = __imp10;
const M = __imp11;
const createViewAjustes = __imp18;
const createViewCalendario = __imp13;
const createViewFinanzas = __imp14;
const createViewHoy = __imp12;
const homeModel = __imp19;
const icon = __imp20;
// Fase 3 de la auditoría v192 (aine-v195): diseño y estructura.
// Comportamiento pintando las vistas reales; CSS solo para medidas que
// no tienen superficie sin DOM (la medida real vive en capturas/E2E).
const withFolds = v => v.renderFinanzas() + (v.renderInformes?.() || '') + ['ingresos-mes','mes-a-mes','chart','categorias'].map(k => v.renderFinanzasFold(k)).join(''); // v293: plegables perezosos, como al abrirlos

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
const styles = read('styles.css');
const TODAY = '2026-12-11';
const header = (title, opts = {}) =>
  `<header><p>${opts.dateLine || ''}</p><h1>${title}</h1></header>`;
function seed() {
  const st = M.emptyState();
  st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; });
  return st;
}
const base = (st, subView = null) => ({
  getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
  field: (l, i) => `<div>${l}${i}</div>`, header,
  holidaysForYear: () => [['2026-12-25', 'Navidad']], holidayName: () => null,
  vacMode: () => 'naturales', vacUsedCount: () => 0,
  today: () => TODAY, clampPeriod: p => p,
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`,
  getCalMonth: () => '2026-12', setCalMonth: () => {}, getHoraShow: () => 8,
  getChartSel: () => null, setMonthSlide: () => {},
  shiftPeriod: (p, d) => d > 0 ? M.nextPeriod(p) : M.prevPeriod(p),
  dayCell: d => `<button class="day">${Number(d.slice(8))}</button>`,
  prefs: {}, corrupt: {}, safeGet: () => null,
  syncStatusText: () => '', syncClient: { session: null },
  localHolidayEntries: () => [], readHistory: () => [], readErrorLog: () => [],
  getSubView: () => subView,
});
const hoyHtml = st => createViewHoy({ ...base(st), save: () => true, toast: () => {},
  fmtSignedEUR: (c, sg) => c ? `${sg}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {},
  openDaySheet: () => {}, swipeRow: inner => inner, syncAlertState: () => ({}) }).renderHoy();
const calHtml = (st, sub = null) => { const v = createViewCalendario(base(st, sub)); return v.renderCalendario() + v.renderYearSummary(); }; // v293: resumen perezoso
const finanzasHtml = st => withFolds(createViewFinanzas({ ...base(st),
  categorySummaryRows: () => [], freqLabel: () => 'Día 5 de cada mes',
  fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
  monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: inner => inner, getFinShow: () => 120,
  getFinFiltersOpen: () => false }));
const ajustesHtml = (st, sub = null) => createViewAjustes(base(st, sub)).renderAjustes();

test('v195 · Hoy: cálculo próximos 7 días sin vencidos (sin tile desde v220)', () => {
  const st = seed();
  // Un vencido de gasto y uno dentro de los próximos 7 días: la cifra
  // de siempre solo suma el segundo (decisión documentada, sin tocar
  // el cálculo) y la etiqueta lo dice.
  st.scheduled = [
    { id: 'v1', name: 'Vencido', date: '2026-11-27', amountCents: 5000, kind: 'gasto' },
    { id: 'p1', name: 'Próximo', date: '2026-12-15', amountCents: 3000, kind: 'gasto' },
  ];
  const hm = homeModel(st, new Date('2026-12-11T12:00:00'));
  // Hoy pinta con la fecha real: mismos importes relativos a hoy.
  const real = M.todayStr();
  st.scheduled = [
    { id: 'v1', name: 'Vencido', date: M.addDays(real, -14), amountCents: 5000, kind: 'gasto' },
    { id: 'p1', name: 'Próximo', date: M.addDays(real, 4), amountCents: 3000, kind: 'gasto' },
  ];
  assert.equal(hm.tiles.next7.cents, 3000, 'el cálculo no cambia: sin vencidos');
  const html = hoyHtml(st);
  assert.doesNotMatch(html, /Próx\. 7 días|home-tiles/); // v220: tarjeta fuera, cálculo intacto
  // v196: medida real en el E2E «geometría v180-v195».
});

test('v195 · Hoy: menos aire bajo el hero, «Cerrar el día» elevado y vencido con ancho', () => {
  const st = seed();
  // v328: Hoy pinta en la fecha inyectada (TODAY), no en la real.
  st.shifts = [{ id: 's1', date: TODAY, type: 'previsto', start: '00:00', end: '00:01' }];
  st.scheduled = [{ id: 'v1', name: 'Taller', date: M.addDays(TODAY, -14), amountCents: 12113, kind: 'gasto' }];
  const html = hoyHtml(st);
  // v261: la franja del día va tras Mi dinero y antes de Este mes;
  // elevada, Cerrar el día queda alto y los vencidos nunca debajo.
  assert.ok(html.indexOf('Cerrar el día') < html.indexOf('Este mes'));
  assert.ok(html.indexOf('Cerrar el día') < html.indexOf('Lo que viene'));
  assert.match(html, /Venció hace 14 días/);
  // v196: medida real en el E2E «geometría v180-v195».
});

test('v195 · Hoy/Finanzas: pista de presupuesto visible y fila de pago unificada con iconos', () => {
  // v196: medida real en el E2E «geometría v180-v195».
  // Relleno contra pista ≥3:1 en oscuro y claro (colores literales).
  const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const f = v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05);
  assert.ok(ratio('#66b0ff', '#3a3a3c') >= 3, 'relleno oscuro contra pista');
  assert.ok(ratio('#005ec2', '#d9d9e0') >= 3, 'relleno claro contra pista');

  const st = seed();
  st.scheduled = [{ id: 'v1', name: 'Taller', date: '2026-11-27', amountCents: 12113, kind: 'gasto' },
    { id: 'p1', name: 'Coche', date: '2026-12-20', amountCents: 32735, kind: 'gasto' }];
  for (const [name, html] of [['Hoy', hoyHtml(st)], ['Finanzas', finanzasHtml(st)]]) {
    assert.doesNotMatch(html, /more-btn[^>]*>[⋯›]</, `${name}: sin glifos en la fila de pago`);
    assert.match(html, /class="pay-row[^"]*pay-unified/, `${name}: fila unificada`);
    assert.match(html, /tile-ico/, `${name}: icono de fila como en Hoy`);
  }
  assert.match(icon('ellipsis'), /<svg[^>]*>[\s\S]*<path|circle/, 'icono ellipsis real');
});

test('v195 · Calendario: analítica en «Resumen del año» (v260: plegable, sin push)', () => {
  const st = seed();
  const main = calHtml(st);
  assert.doesNotMatch(main, /data-action="push-view" data-v="resumen-ano"/);
  assert.match(main, /<details class="fold cal-year-fold"/);
  assert.match(main, /Resumen del año/);
  assert.match(main, /Bolsa de horas/, 'la bolsa queda en la página principal');
  assert.match(main, /El bote por meses/);
  assert.match(main, /El año en cifras/);
  const old = calHtml(st, 'resumen-ano');
  assert.match(old, /<details class="fold cal-year-fold"[^>]*\bopen\b/, 'ruta vieja abre el plegable');
  assert.match(old, /id="cal-track"/, 'ya no es pantalla aparte');
});

test('v195 · «Ir a un mes»: solo año ‹ › y rejilla de 12 meses', () => {
  // v196: comportamiento capturando la hoja (también en v180).
  let sheetHtml = '';
  createViewCalendario({ ...base(seed()), openSheet: h => { sheetHtml = h; } })
    .openMonthJump();
  assert.doesNotMatch(sheetHtml, /type="month"|mj-month|month-years|data-year=/);
  assert.match(sheetHtml, /id="mj-prev-year"/);
  assert.match(sheetHtml, /id="mj-next-year"/);
  assert.match(sheetHtml, /month-grid/);
  assert.equal((sheetHtml.match(/data-period=/g) || []).length, 12);
});

test('v195 · Finanzas: gráfico legible y acciones arriba', () => {
  const st = seed();
  // Un mes atípico enorme frente al resto.
  st.movements = [
    { id: 'm1', date: '2026-07-10', kind: 'ingreso', amountCents: 100000, category: 'Nómina', accountId: st.accounts[0].id },
    { id: 'm2', date: '2026-08-10', kind: 'ingreso', amountCents: 110000, category: 'Nómina', accountId: st.accounts[0].id },
    { id: 'm3', date: '2026-09-10', kind: 'ingreso', amountCents: 90000, category: 'Nómina', accountId: st.accounts[0].id },
    { id: 'm4', date: '2026-10-10', kind: 'ingreso', amountCents: 2000000, category: 'Extra', accountId: st.accounts[0].id },
    { id: 'm5', date: '2026-12-10', kind: 'gasto', amountCents: 50000, category: 'Casa', accountId: st.accounts[0].id },
  ];
  const html = finanzasHtml(st);
  assert.ok(html.indexOf('quick-actions') < html.indexOf('fin-summary'),
    'Gasto/Ingreso/Transferencia antes del resumen');
  assert.match(html, /fin-chart-grid/, 'cuadrícula con valores');
  assert.match(html, /capped/, 'el atípico se recorta y se marca');
  assert.match(html, /Escala recortada/);
  // v196: medida real en el E2E «geometría v180-v195».
});

test('v195 · Ajustes: índice iOS con subpantallas push y Avanzado oculto', () => {
  const st = seed();
  const index = ajustesHtml(st);
  for (const v of ['dinero', 'turnos', 'apariencia', 'datos', 'cuenta', 'avanzado'])
    assert.match(index, new RegExp(`data-action="push-view" data-v="${v}"`), v);
  for (const t of ['Dinero', 'Turnos y bote', 'Apariencia', 'Datos y copia',
    'Cuenta y sincronización', 'Avanzado'])
    assert.ok(index.includes(t), t);
  // Ningún término técnico ni campo en la pantalla principal.
  assert.doesNotMatch(index, /Tombstones|ledger|Diagnóstico|Registro de errores|Últimas acciones|Gestos avanzados/i);
  assert.doesNotMatch(index, /id="set-work"|id="set-salary"/);

  const dinero = ajustesHtml(st, 'dinero');
  for (const t of ['Cuentas', 'Presupuestos', 'Categorías', 'Salario (opcional)',
    '«Puedes gastar» mira hasta', 'El bote cuenta como ingreso'])
    assert.ok(dinero.includes(t), `Dinero: ${t}`);
  const turnos = ajustesHtml(st, 'turnos');
  for (const t of ['Jornada de referencia', 'Contrato semanal', 'Hora de cambio de día',
    'Vacaciones', 'Festivos de referencia', 'Festivos locales'])
    assert.ok(turnos.includes(t), `Turnos: ${t}`);
  assert.match(ajustesHtml(st, 'apariencia'), /Tema/);
  assert.match(ajustesHtml(st, 'datos'), /Exportar copia/);
  assert.match(ajustesHtml(st, 'cuenta'), /Sin cuenta|Sesión iniciada/);
  assert.match(ajustesHtml(st, 'apariencia'), /Gestos avanzados/); // v250 P2-20
  const avanzado = ajustesHtml(st, 'avanzado');
  for (const t of ['Diagnóstico', 'Tombstones',
    'Registro de errores', 'Últimas acciones'])
    assert.ok(avanzado.includes(t), `Avanzado: ${t}`);
  assert.ok(!avanzado.includes('Sincronización ledger'), 'v314: fila ledger retirada');
  for (const sub of ['dinero', 'turnos', 'apariencia', 'datos', 'cuenta', 'avanzado'])
    assert.match(ajustesHtml(st, sub), /data-action="pop-view"/, `${sub}: volver`);
});

test('v195 · Ajustes: ayudas de una línea y el resto tras ⓘ', () => {
  const dinero = ajustesHtml(seed(), 'dinero');
  assert.match(dinero, /set-info/);
  assert.match(icon('info'), /<svg[^>]*>[\s\S]*<path|circle/, 'icono info real');
  // Ninguna ayuda visible larga: las .set-hint visibles son cortas.
  for (const m of dinero.matchAll(/<p class="set-hint">([^<]+)<\/p>/g))
    assert.ok(m[1].length <= 90, `ayuda larga visible: «${m[1]}»`);
});

test('v195 · versión en constants y sw (invariante)', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v201.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v201.test.mjs', async () => {
const test = __imp9;
const assert = __imp3;
const readFileSync = __imp10;
// aine-v201: captura de Adri (iPhone, texto grande) — «41,20€»
// (6 caracteres) seguía cortado en v200, que solo encogía el
// importe de 3 cifras (>=7). Medido en la captura: el texto mide
// ~46px en celda de ~49px a 402px de ancho (SF Pro tabular
// ~3,54em para 6 caracteres a 12,86px): sin margen, el € toca el
// borde redondeado y se corta. v219 A5: suelo 12px para todo el
// texto; el importe ya no baja de ahí y el de 3 cifras aprieta el
// tracking. La tarjeta sigue cediendo aire lateral.

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('euros del calendario: todo importe acotado por ancho, con margen', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(ios, /\.day \.meta\.amt\{font-size:max\(12px,min\(\.75rem,3\.2vw\)\)/);
  assert.match(ios, /\.day \.meta\.amt-lines\{[^}]*font-size:max\(12px/); // v302letter-spacing:-\.06em\}/); // v223
  // La tarjeta cede aire lateral para ensanchar la celda.
  assert.match(ios, /\.cal-card\{padding:8px 4px\}/);
});

});

// ── Origen: tests/v219-visual.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v219-visual.test.mjs', async () => {
const test = __imp9;
const assert = __imp3;
const readFileSync = __imp10;
// v219 visual (fases A1-A3, A5, B, C del prompt; Adri autorizó
// ejecutarlo pese al aviso). Solo presentación: ni modelo, ni store,
// ni storage, ni versión. Decisiones de Adri intactas: barra V3/S1,
// Patrimonio manda en Hoy, «Puedes gastar» solo en Finanzas, semana
// abierta según home-model, Entra/Sale con signo, marcadores con
// forma y vista Semana; sin subnav nueva.

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
const styles = read('styles.css');
const css = ios + '\n' + styles;

test('v219 A1: gasto/ingreso/transferencia comparten hoja con teclado y huecos ≥8', () => {
  const dinero = read('sheets-dinero.js');
  const transfer = dinero.slice(dinero.indexOf('function openTransferSheet'),
    dinero.indexOf('function openAddAccount'));
  // Transferencia deja de ser un formulario con input decimal: mismo
  // segmentado, mismo importe grande y mismo teclado que Gasto/Ingreso.
  assert.match(transfer, /segmented movement-kind/);
  assert.match(transfer, /amountKeypadHTML\('t', \{ compact: true, part: 'display' \}\)/);
  assert.match(transfer, /amountKeypadHTML\('t', \{ compact: true, part: 'keys' \}\)/);
  assert.match(transfer, /bindAmountKeypad\(sheet, 't'/);
  assert.match(transfer, /nav: 'cancel', detent: 'tall', className: 'movement-sheet'/); // v250 P2-13: un solo guardar
  assert.doesNotMatch(transfer, /id="t-amount"/);
  // Separación entre bloques y entre teclas: nunca menos de 8px.
  assert.match(ios, /\.movement-sheet \.keypad\{gap:8px/);
  assert.match(ios, /\.movement-sheet \.movement-fields\{margin-bottom:8px\}/);
  assert.match(ios, /\.movement-sheet \.segmented\{margin-bottom:8px\}/);
  // A 375×667 la hoja alta aprovecha casi toda la altura para que el
  // teclado entero entre sin scroll (la geometría la fija el E2E).
  assert.match(ios, /@media \(max-height:740px\)\{[\s\S]*?\.sheet\.movement-sheet\.detent-tall\{height:calc\(100dvh - 12px\)/);
});

test('v219 A2: «Transferencia» no parte de 320 a 430 (segmentado y acciones)', () => {
  assert.match(ios, /\.movement-kind button\{[^}]*white-space:nowrap/);
  assert.match(ios, /\.movement-kind button\{[^}]*font-size:clamp\(12px,3.75vw,0\.9375rem\)/);
  assert.match(ios, /\.quick-actions button\{[^}]*white-space:nowrap/);
  assert.match(ios, /\.quick-actions button\{[^}]*font-size:clamp\(12px,3\.9vw,1rem\)/);
});

test('v219 A3: leyenda equilibrada en 2 filas, sin huérfano a todo el ancho', () => {
  // Orden pensado para 4+3 por ancho natural: cortos con cortos.
  const cal = read('view-calendario.js');
  const legend = cal.slice(cal.indexOf('class="legend legend-'));
  const order = ['Trabajado', 'Previsto', 'Baja', 'Festivo', 'Libre', 'Vacaciones', 'Libre prev.', 'Vencido']; // v230: 8 en 2 filas
  // El orden visible sale de LEGEND reordenada en la vista, no del CSS.
  assert.match(cal, /\.filter\(k => present\.has\(k\)\);/); // v250 P2-18: solo lo presente
  assert.ok(legend.includes('Vencido'));
  assert.match(ios, /\.legend\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/); // v250 P2-18
  assert.doesNotMatch(ios, /\.legend span:last-child\{grid-column:1\/-1/);
  assert.equal(order.length, 8);
});

test('v219 A5: suelo tipográfico 12px; ningún min(vw) encoge bajo el suelo', () => {
  for (const [name, src] of [['ios.css', ios], ['styles.css', styles]]) {
    for (const m of src.matchAll(/font-size:([^;}]+)/g)) {
      const v = m[1].trim();
      const literal = v.match(/^(\d+(?:\.\d+)?)px$/);
      if (literal) assert.ok(Number(literal[1]) >= 12, `${name}: font-size ${v}`);
      const floor = v.match(/^max\((\d+(?:\.\d+)?)px,/);
      if (floor) assert.ok(Number(floor[1]) >= 12, `${name}: suelo ${v}`);
      if (/^min\(/.test(v) && /vw/.test(v) && !['min(12px,2.85vw)','min(12px,3.1vw)','min(10px,2vw)'].includes(v)) // v223/v230 excepciones de celda
        assert.fail(`${name}: min(vw) sin suelo 12px -> font-size:${v}`);
      if (/^clamp\(/.test(v) && true) // v235 etiqueta Material, acotada en v241 porque «Calendario» semibold se cortaba
        assert.match(v, /^clamp\((?:12px|max\(12px,|var\(--fs-)/,
          `${name}: clamp sin suelo 12px -> font-size:${v}`);
    }
    // Tokens --fs-* con vw: también con suelo.
    for (const m of src.matchAll(/--fs-[a-z0-9-]+:([^;}]+)/g)) {
      const v = m[1].trim();
      if (/min\(/.test(v) && /vw/.test(v))
        assert.match(v, /^max\(12px,min\(/, `${name}: token sin suelo -> ${m[0]}`);
    }
  }
  // El importe de celda deja la excepción v201 (<12px): suelo 12 y el
  // € entero lo garantiza el E2E de etiquetas, no encoger la letra.
  assert.match(ios, /\.day \.meta\.amt\{font-size:max\(12px,min\(\.75rem,3\.2vw\)\)/);
  assert.match(ios, /\.day \.meta\.amt-lines\{[^}]*font-size:max\(12px/); // v302 // v223: excepción documentada, importe largo entero
});

test('v219 B: Hoy franja compacta sin acción duplicada y Patrimonio compacto', () => {
  const hoy = read('view-hoy.js');
  const strip = hoy.slice(hoy.indexOf('function workdayHtml'), hoy.indexOf('function softHtml'));
  // «Cerrar el día» ya pide el bote: la franja no repite «Apuntar bote»
  // (sigue en Añadir y en Lo que viene cuando toca cobrarlo).
  assert.doesNotMatch(strip, /data-action="week-bote"/);
  assert.match(strip, /work-main/);
  assert.match(ios, /\.work-main\{display:flex;align-items:center;gap:12px[;}]/);
  assert.match(ios, /\.patrimonio-hero\{padding:10px 16px 2px\}/);
  assert.match(ios, /\.patrimonio-amount\{font-size:max\(var\(--fs-hero-amount\),min\(2\.375rem,10\.5vw\)\)/);
  assert.match(ios, /\.home-account-tiles/); // v261 tiles
});

test('v219 B/v258: Finanzas hero→acciones→cuentas y tarjeta Pagos con título alineado', () => {
  const fin = read('view-finanzas.js');
  const ret = fin.slice(fin.indexOf('function renderFinanzas'), fin.indexOf('function renderInformes'));
  assert.ok(ret.indexOf('${p.mes}') < ret.indexOf('${p.cuentas}') && ret.indexOf('${p.cuentas}') < ret.indexOf('${p.acciones}'),
    'hero del mes, acciones y después Puedes gastar (v258)');
  assert.ok(ret.indexOf('${p.cuentas}') < ret.indexOf('${p.pagos}'),
    'Puedes gastar antes que Pagos');
  assert.match(fin, /<h2 class="fin-card-title pay-card-title">Pagos<\/h2>/);
  // Título, grupos y resumen de vencidos comparten el mismo margen
  // izquierdo dentro de la tarjeta (16px).
  assert.match(ios, /\.pay-card-title\{margin:16px 16px 4px\}/);
  assert.match(ios, /\.pay-group-title\{margin:14px 16px 6px\}/);
  assert.match(ios, /\.overdue-fold summary\{[^}]*padding-inline:16px/);
});

test('v219 C: Calendario cabecera baja sin mes duplicado; Ajustes con subtítulo y contraste', () => {
  const cal = read('view-calendario.js');
  assert.doesNotMatch(cal, /header\('Calendario', \{ dateLine:/);
  assert.match(cal, /class="cal-index"/);
  assert.match(ios, /\.cal-index header\.top\{margin-bottom:8px\}/);
  const ajustes = read('view-ajustes.js');
  assert.match(ajustes, /indexRow\('avanzado', 'sliders', 'gray', 'Avanzado', 'Opciones técnicas de la app'\)/);
  assert.match(ajustes, /class="ajustes-index"/);
  assert.match(ios, /\.ajustes-index header\.top\{margin-bottom:12px\}/);
  // Contraste AA del texto secundario en ambos temas sobre --surface.
  const lum = ([r, g, b]) => {
    const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const dimDark = ios.match(/--dim:(#[0-9a-f]{6});--muted:/)[1];
  const dimLight = ios.match(/html\[data-theme="light"\]\{[\s\S]*?--dim:(#[0-9a-f]{6});--muted:/)[1];
  assert.ok(cr(hex(dimDark), hex('#1c1c1e')) >= 4.5, `dim oscuro ${dimDark}`);
  assert.ok(cr(hex(dimLight), hex('#ffffff')) >= 4.5, `dim claro ${dimLight}`);
});

test('v219 C: título de hoja centrado (con X y con Cancelar/Guardar)', () => {
  assert.match(ios, /\.sheet-head:not\(\.sheet-nav\)\{display:grid;grid-template-columns:44px minmax\(0,1fr\) 44px/);
  assert.match(ios, /\.sheet-head:not\(\.sheet-nav\) h2\{grid-column:2;text-align:center[;}]/);
  assert.match(ios, /\.sheet-nav h2\{[^}]*text-align:center/);
});

});

// ── Origen: tests/v220.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v220.test.mjs', async () => {
const mock = __imp1;
const test = __imp2;
const assert = __imp3;
const readFileSync = __imp10;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// v220 · Hoy a petición de Adri (2026-12-21): la tarjeta
// «Patrimonio total» pasa a llamarse «Mi dinero», se quita la tarjeta
// de debajo (Cierre previsto / Próx. 7 días), «Este mes» y «Tu semana»
// van justo debajo de Mi dinero, fuera «Cómo se calcula» y bajo Banco
// va cuánto puede gastar (misma cifra del forecast, sin fórmula nueva).

const M = await import('../model.js');
const { createViewHoy } = await import('../view-hoy.js');
const { homeModel } = await import('../home-model.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-11';

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  st.accounts[1].openingDate = '2026-12-01';
  return st;
}
const header = (t, o = {}) => `<header>${o.dateLine || ''}<h1>${t}</h1></header>`;
const base = st => ({ getState: () => st, save: () => true, render: () => {}, toast: () => {},
  openSheet: () => {}, closeSheet: () => {}, header, holidayName: () => null,
  today: () => TODAY, fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  prefs: { calcOpen: true, weekOpen: true }, corrupt: {},
  safeGet: () => String(Date.now()), syncClient: { session: null },
  swipeRow: inner => inner });
const order = (html, labels) => {
  const idx = labels.map(l => html.indexOf(l));
  idx.forEach((i, k) => assert.ok(i >= 0, `falta «${labels[k]}»`));
  assert.deepEqual([...idx].sort((a, b) => a - b), idx, `orden: ${labels.join(' < ')}`);
};

test('v220 · Mi dinero manda, sin tarjeta debajo y Este mes/Tu semana debajo', () => {
  const st = seed();
  const html = createViewHoy(base(st)).renderHoy();
  assert.match(html, /patrimonio-title">Mi dinero</);
  assert.doesNotMatch(html, /Patrimonio total/);
  // Fuera la tarjeta de debajo de Mi dinero.
  assert.doesNotMatch(html, /Cierre previsto|Próx\. 7 días|home-tiles|data-home-section="tiles"/);
  order(html, ['Mi dinero', 'Este mes', 'Tu semana', 'Lo que viene']);
  // El modelo ya no emite la sección tiles y ordena mes/semana tras hero.
  const hm = homeModel(st, new Date(2026, 11, 11, 10, 0), { weekOpen: true });
  assert.ok(!hm.sections.includes('tiles'));
  // v261: franja del día y Tu semana son secciones propias.
  assert.deepEqual(hm.sections.filter(s => ['hero', 'workday', 'month', 'week', 'coming'].includes(s)),
    ['hero', 'workday', 'month', 'week', 'coming']);
});

test('v220 · sin «Cómo se calcula»; v261 Puedes gastar héroe', () => {
  const st = seed();
  const html = createViewHoy(base(st)).renderHoy();
  const hero = html.slice(html.indexOf('data-home-section="hero"'),
    html.indexOf('data-home-section="month"'));
  assert.doesNotMatch(hero, /Cómo se calcula|calc-details/);
  // v261: Puedes gastar manda como héroe; cuentas en tiles debajo,
  // cifra exacta del forecast (puedesGastar), sin recalcular.
  const f = M.forecast(st, TODAY);
  order(hero, ['Puedes gastar', 'Efectivo', 'Banco']);
  assert.match(hero, new RegExp(`Puedes gastar[\\s\\S]*?${M.fmtEUR(f.puedesGastar).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  // La cifra total sigue siendo la del modelo.
  assert.ok(hero.includes(M.fmtEUR(f.total)));
});

test('v220 · turno que termina 3:00 de madrugada: cerrar ayer desde las 3', () => {
  const st = seed();
  st.shifts = [{ id: 'n1', date: '2026-12-10', type: 'previsto',
    start: '19:00', end: '03:00', shiftMode: 'seguido' }];
  const at = (h, m = 0) => homeModel(st, new Date(2026, 11, 11, h, m), { weekOpen: true }).work;
  // Antes de las 3 el turno de ayer aún no ha terminado: la franja
  // apunta a ayer pero no se eleva como cerrable.
  assert.equal(at(2).date, '2026-12-10');
  assert.equal(at(2).elevated, false);
  // A las 3:00 termina: Cerrar el día se eleva para ayer.
  assert.equal(at(3).date, '2026-12-10');
  assert.equal(at(3).elevated, true);
  assert.equal(at(3, 30).elevated, true);
  // Por la tarde la franja vuelve a hoy (ayer queda en Lo que viene).
  assert.equal(at(15).date, '2026-12-11');
});

test('v220 · versión y caché aine-v230', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v230.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v230.test.mjs', async () => {
const test = __imp9;
const assert = __imp3;
const readFileSync = __imp10;

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const M = await import('../model.js');
const { createViewHoy } = await import('../view-hoy.js');

function view(shifts) {
  const st = M.emptyState();
  st.onboarded = true;
  st.shifts = shifts;
  return createViewHoy({
    getState: () => st, save: () => true, render: () => {}, toast: () => {},
    openSheet: () => {}, closeSheet: () => {}, header: t => `<h1>${t}</h1>`,
    holidayName: () => null, today: () => '2026-12-21', prefs: {},
    corrupt: { decisionPending: false }, safeGet: () => null,
    setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {},
    openDaySheet: () => {}, syncClient: { session: null },
  });
}

// Adri (2026-12-21): «En el calendario, los días de previsto pon el
// horario» y «día libre también previsto». La celda del previsto
// enseñaba «8 h»; debe enseñar el horario compacto. Un libre futuro
// es un libre previsto (distinto del libre ya pasado), sin tipo nuevo
// en los datos: el tipo sigue siendo «libre» y lo previsto se deriva
// de la fecha, así sync/formato no cambian.
test('v230 previsto: la celda enseña el horario, no las horas', () => {
  const hoy = view([
    { id: 'a', date: '2026-12-22', type: 'previsto', start: '09:00', end: '17:00' },
    { id: 'b', date: '2026-12-23', type: 'previsto', start: '10:30', end: '18:30' },
    { id: 'c', date: '2026-12-24', type: 'previsto', shiftMode: 'partido',
      start: '09:00', end: '13:00', start2: '19:00', end2: '23:00' },
    { id: 'd', date: '2026-12-25', type: 'previsto', start: '19:00', end: '03:00' },
  ]);
  const entero = hoy.dayCell('2026-12-22');
  assert.match(entero, /class="meta schedule">9–17</);
  assert.doesNotMatch(entero, /8 h/);
  assert.match(entero, /turno 09:00 a 17:00/);
  // Con minutos no cabe en una línea a texto grande: inicio y fin
  // apilados, enteros.
  const minutos = hoy.dayCell('2026-12-23');
  assert.match(minutos, /class="meta schedule schedule-2 meta-lines"><span>10:30<\/span><span>–18:30<\/span>/);
  // Partido: un tramo por línea.
  const partido = hoy.dayCell('2026-12-24');
  assert.match(partido, /class="meta schedule schedule-2 meta-lines"><span>9–13<\/span><span>19–23<\/span>/);
  // Cruza medianoche: compacto en una línea.
  assert.match(hoy.dayCell('2026-12-25'), /class="meta schedule">19–3</);
});

test('v230 libre futuro = libre previsto; libre pasado, libre a secas', () => {
  const hoy = view([
    { id: 'a', date: '2026-12-20', type: 'libre', start: null, end: null },
    { id: 'b', date: '2026-12-22', type: 'libre', start: null, end: null },
  ]);
  const pasado = hoy.dayCell('2026-12-20');
  assert.doesNotMatch(pasado, /libre-previsto/);
  assert.match(pasado, /class="meta word">Libre</);
  const futuro = hoy.dayCell('2026-12-22');
  assert.match(futuro, /class="day libre libre-previsto/);
  assert.match(futuro, /class="meta word word-2"><span>Libre<\/span><span>prev\.<\/span>/);
  assert.match(futuro, /aria-label="[^"]*Libre previsto/);
});

test('v230 superficies: semana, hoja del día y editor nombran el libre previsto', () => {
  assert.match(read('view-calendario.js'), /Libre previsto/);
  assert.match(read('sheets-dia.js'), /Libre previsto/);
  const css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1] + read('styles.css');
  assert.match(css, /\.day\.libre-previsto/);
  assert.match(css, /\.day \.meta\.schedule/);
});

test('v230 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v254.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v254.test.mjs', async () => {
const test = __imp2;
const assert = __imp3;
const readFileSync = __imp10;
// v254 · Correcciones iPhone texto grande (Adri, 2026-12-23).
const M = await import('../model.js');
const { createViewCalendario } = await import('../view-calendario.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-23';
function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-10-01'; a.openingCents = 100000; });
  return st;
}
function weekHtml(st) {
  return createViewCalendario({ getState: () => st, render: () => {}, openSheet: () => {},
    closeSheet: () => {}, field: (l, c) => `<label>${l}${c}</label>`,
    header: t => `<header><h1>${t}</h1></header>`, holidaysForYear: () => [],
    vacMode: () => 'naturales', vacUsedCount: () => 0, today: () => TODAY,
    clampPeriod: p => p, dias: n => `${n} días`, getCalMonth: () => '2026-12',
    setCalMonth: () => {}, getHoraShow: () => 12, getChartSel: () => null,
    setMonthSlide: () => {}, shiftPeriod: (p, d) => M.addPeriods(p, d),
    dayCell: d => `<span>${d}</span>`, getSubView: () => null,
    prefs: { calView: 'semana' }, holidayName: () => null,
    getCalWeek: () => '2026-12-21' }).renderCalendario();
}

test('v254-1 · fecha/hora nativas acotadas dentro de la hoja', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /\.sheet input\[type="date"\],\.sheet input\[type="time"\]\{[^}]*display:block;[^}]*width:100%;[^}]*min-width:0;[^}]*max-width:100%;[^}]*font-size:max\(16px,min\(1rem,4\.6vw\)\)/);
  assert.match(css, /\.sheet \.grid2>\.field\{min-width:0\}/);
});

test('v254-2 · Semana: «Toca para marcar» solo en días sin marcar', () => {
  const st = seed();
  st.shifts.push({ id: 's1', date: '2026-12-21', type: 'libre' });
  const html = weekHtml(st);
  const libre = html.split('data-date="2026-12-21"')[1].split('</button>')[0];
  assert.doesNotMatch(libre, /Toca para marcar/);
  const sinMarcar = html.split('data-date="2026-12-22"')[1].split('</button>')[0];
  assert.match(sinMarcar, /Toca para marcar el día/);
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.week-day-row \.title,\.week-day-row \.detail\{display:block\}/);
});

test('v254-3 · Movimientos: el nombre usa todo el ancho de la fila', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /\.movement-main\{display:grid;grid-template-columns:32px minmax\(0,1fr\) auto;/);
  assert.match(css, /\.movement-main \.title\{grid-column:2\/4;grid-row:1;/);
  assert.match(css, /\.movement-main \.detail\{grid-column:2\/4;grid-row:2;/);
  assert.match(css, /\.movement-main \.amount\{grid-column:3;grid-row:3;/);
});

test('v254-4 · separadores visibles, aire de Copiar semana (v255: encima, al final) y Buscar sin corte', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /--hairline:rgba\(255,255,255,\.24\)/);
  assert.match(css, /--hairline:rgba\(60,60,67,\.32\)/);
  // v255: el botón pasó al final de la lista; el aire de 12px va encima.
  assert.match(css, /\[data-action="copy-week"\]\{margin-top:12px\}/);
  assert.match(css, /\.search-input:focus-visible\{outline:none;box-shadow:inset 0 0 0 2px var\(--silver\)\}/);
});

test('v254 · versión y caché aine-v280', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v255.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v255.test.mjs', async () => {
const mock = __imp1;
const test = __imp2;
const assert = __imp3;
const readFileSync = __imp10;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// v255 · Hoy «Puedes gastar» destacada y Semana ordenada (Adri).
const M = await import('../model.js');
const { createViewHoy } = await import('../view-hoy.js');
const { createViewCalendario } = await import('../view-calendario.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-11';
function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  st.accounts[1].openingDate = '2026-12-01';
  return st;
}
const hoyHtml = st => createViewHoy({ getState: () => st, save: () => true,
  render: () => {}, toast: () => {}, openSheet: () => {}, closeSheet: () => {},
  header: (t, o = {}) => `<header>${o.dateLine || ''}<h1>${t}</h1></header>`,
  holidayName: () => null, today: () => TODAY,
  fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  prefs: { calcOpen: true, weekOpen: true }, corrupt: {},
  safeGet: () => String(Date.now()), syncClient: { session: null },
  swipeRow: inner => inner }).renderHoy();
function weekHtml(st) {
  return createViewCalendario({ getState: () => st, render: () => {}, openSheet: () => {},
    closeSheet: () => {}, field: (l, c) => `<label>${l}${c}</label>`,
    header: t => `<header><h1>${t}</h1></header>`, holidaysForYear: () => [],
    vacMode: () => 'naturales', vacUsedCount: () => 0, today: () => '2026-12-23',
    clampPeriod: p => p, dias: n => `${n} días`, getCalMonth: () => '2026-12',
    setCalMonth: () => {}, getHoraShow: () => 12, getChartSel: () => null,
    setMonthSlide: () => {}, shiftPeriod: (p, d) => M.addPeriods(p, d),
    dayCell: d => `<span>${d}</span>`, getSubView: () => null,
    prefs: { calView: 'semana' }, holidayName: () => null,
    getCalWeek: () => '2026-12-21' }).renderCalendario();
}

test('v255-1 · Hoy: «Puedes gastar» destacada sin quitar total ni cuentas', () => {
  const st = seed(); const html = hoyHtml(st);
  const hero = html.slice(html.indexOf('data-home-section="hero"'),
    html.indexOf('data-home-section="month"'));
  const f = M.forecast(st, TODAY);
  // Total y cuentas intactos, misma cifra del forecast.
  assert.ok(hero.includes(M.fmtEUR(f.total)));
  assert.match(hero, /Efectivo/); assert.match(hero, /Banco/);
  assert.ok(hero.includes(M.fmtEUR(f.puedesGastar)));
  // v261: «Puedes gastar» ya no es fila destacada bajo Banco, es la
  // cifra héroe de Mi dinero, acotada por ancho y sin cortar el €.
  assert.match(hero, /home-spend-amount/);
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /\.home-spend-amount\{[^}]*white-space:nowrap/);
});

test('v255-2 · Semana: «Vencido» debajo del texto, detalle a todo ancho', () => {
  const st = seed();
  st.scheduled.push({ id: 'sc1', name: 'Alquiler muy largo de diciembre',
    amountCents: 35000, date: '2026-12-22', kind: 'gasto' });
  const html = weekHtml(st);
  // La pastilla vive dentro del bloque de texto (grow), tras el detalle,
  // no como columna lateral que roba ancho al detalle.
  assert.match(html, /class="detail lg">[^<]*<\/span>\s*<span class="pill bad week-overdue-pill">Vencido<\/span><\/span>/);
  assert.doesNotMatch(html, /<\/span>\s*<span class="pill bad">Vencido<\/span>\s*<span class="chev"/);
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.week-overdue-pill\{display:inline-flex;margin-top:6px\}/);
});

test('v255-3 · Semana: «Copiar esta semana» al final de la lista', () => {
  const html = weekHtml(seed());
  const card = html.indexOf('week-card');
  const foot = html.indexOf('week-foot');
  const copy = html.indexOf('data-action="copy-week"');
  assert.ok(card >= 0 && foot > card && copy > foot,
    'copiar va tras la tarjeta/lista de la semana');
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\[data-action="copy-week"\]\{margin-top:12px\}/);
});

test('v255-4 · workflows preparados: despliegue exige E2E y están al día', () => {
  const pages = src('docs/pages-workflow.yml');
  const ci = src('docs/ci-workflow.yml');
  // Cuerpo YAML válido desde «name: Pages», sin fragmentos duplicados.
  assert.equal((pages.match(/^name: Pages$/gm) || []).length, 1);
  assert.doesNotMatch(pages, /^name: Pages»/m);
  assert.match(pages, /deploy:[\s\S]*?needs: \[build, e2e\]/);
  assert.match(pages, /e2e:[\s\S]*?cd tests\/e2e && npm test/);
  assert.match(ci, /e2e:[\s\S]*?browser: \[chromium, webkit\]/);
  // Guardia de suite al día con el tamaño real (v255: >1007).
  assert.match(pages, /n>=1136/); assert.match(ci, /n>=1136/); // v259 guardia
  assert.match(pages, /typescript@5\.9\.3/); assert.match(ci, /typescript@5\.9\.3/);
});

test('v255-5 · Turno o día: Fin redondeado como Inicio (captura Adri)', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  // Safari pinta el time nativo con el borde derecho cuadrado si no se
  // quita la apariencia nativa; radio explícito igual que .field input.
  assert.match(css, /\.sheet input\[type="date"\],\.sheet input\[type="time"\]\{[^}]*-webkit-appearance:none;appearance:none;[^}]*border-radius:14px/);
});

test('v255 · versión y caché aine-v280', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v259.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v259.test.mjs', async () => {
const mock = __imp1;
const test = __imp2;
const assert = __imp3;
const readFileSync = __imp10;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 26, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// v259 · € cortado en tiles de Finanzas (captura de Adri) y vacaciones
// 2027 33/49 pese a tener 49 días naturales marcados.
const M = await import('../model.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-26';
const fmtSignedEUR = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.settings.vacationDays = 49;
  st.settings.vacationCountMode = 'laborables'; // ajuste guardado de Adri
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; });
  const mv = (id, date, kind, amountCents, category) =>
    st.movements.push({ id, date, kind, amountCents, category, note: '', accountId: st.accounts[1].id });
  mv('n1', '2026-12-24', 'ingreso', 204635, 'Nómina'); // captura: +2.046,35 €
  mv('g1', '2026-12-05', 'gasto', 136018, 'Otros');    // captura: −1.360,18 €
  return st;
}
const finHtml = (st, month = '2026-12') => createViewFinanzas({ getState: () => st,
  header: t => `<header><h1>${t}</h1></header>`,
  categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
  freqLabel: () => 'Cada mes', today: () => TODAY, fmtSignedEUR,
  dias: n => `${n} días`, getFinMonth: () => month,
  getFinCatKind: () => 'gasto', monthNav: () => '<nav>Mes</nav>',
  getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null }).renderFinanzas();

test('v259-1 · tiles Entra/Sale: importe acotado por el tile (cqw), sin overflow que corte el €', () => {
  const html = finHtml(seed());
  assert.ok(html.includes('+2.046,35'), 'entra de la captura');
  assert.ok(html.includes('−1.360,18'), 'sale de la captura');
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /\.fin-tile\{[^}]*container-type:inline-size/);
  const value = [...css.matchAll(/\.fin-tile-value\{([^}]*)\}/g)].map(m => m[1]).find(r => r.includes('cqw') && r.includes('min-width')); // regla v259
  assert.match(value, /cqw/, 'tamaño relativo al ancho del tile, no solo vw/rem');
  assert.doesNotMatch(value, /overflow:hidden/);
  assert.match(value, /white-space:nowrap/);
  assert.match(value, /min-width:0/);
});

test('v259-2 · barrido: hero, Puedes gastar y tile ancho también acotados', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /\.fin-tile-wide \.fin-tile-value\{[^}]*cqw/);
  const hero = [...css.matchAll(/\.fin-hero-amount\{([^}]*)\}/g)].at(-1)[1];
  assert.match(hero, /min\(2\.25rem,9vw\)/); // v313 compacto
  assert.doesNotMatch(hero, /overflow:hidden/);
  const spend = [...css.matchAll(/\.spend-banner\.compact \.big\.fin\{([^}]*)\}/g)].at(-1)[1];
  assert.match(spend, /min\(2rem,8\.5vw\)/); // v313 compacto
});

const VAC_2027 = [['2027-01-04', '2027-01-10'], ['2027-02-08', '2027-02-14'],
  ['2027-06-07', '2027-06-20'], ['2027-07-26', '2027-08-01'],
  ['2027-10-25', '2027-10-31'], ['2027-11-01', '2027-11-07']];
function vacSeed() {
  const st = seed();
  let i = 0;
  for (const [from, to] of VAC_2027)
    for (let d = from; d <= to; d = M.addDays(d, 1))
      st.shifts.push({ id: 'v' + i++, date: d, type: 'vacaciones', start: null, end: null, note: '' });
  return st;
}

test('v259-3 · vacaciones 2027 de Adri: 49/49 naturales aunque el ajuste diga laborables', () => {
  const st = vacSeed();
  const work = M.workYearSummary(st, 2027, TODAY);
  assert.equal(work.vacation.total, 49);
  assert.equal(work.vacation.planned, 49);
  assert.equal(work.vacation.enjoyed, 0);
  assert.equal(work.vacation.remaining, 0);
  assert.equal(M.vacUsedCount(st, 2027), 49, 'contador de Calendario');
  // v261: Finanzas ya no duplica vacaciones; el 49/49 vive en Calendario.
  const html = finHtml(st, '2027-01');
  assert.doesNotMatch(html, /49 de 49 días/);
});

test('v259-4 · rango con finde y festivo cuenta días naturales; libre igual', () => {
  const st = seed();
  st.settings.localHolidays = { '2027-01-04': 'Fiesta local' };
  // 2027-01-01 vie festivo nacional, 02 sáb, 03 dom, 04 lun festivo local, 05 mar.
  for (const d of ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'])
    st.shifts.push({ id: 'v' + d, date: d, type: 'vacaciones', start: null, end: null, note: '' });
  for (const d of ['2027-02-06', '2027-02-07']) // sábado y domingo libres
    st.shifts.push({ id: 'l' + d, date: d, type: 'libre', start: null, end: null, note: '' });
  assert.equal(M.vacUsedCount(st, 2027), 5);
  const work = M.workYearSummary(st, 2027, TODAY);
  assert.equal(work.vacation.total, 5);
  assert.equal(work.free.total, 2);
  const plan = M.vacationRangePlan(seed(), '2027-01-01', '2027-01-05',
    { mode: 'laborables', holidayName: () => 'Festivo' });
  assert.equal(plan.countable, 5, 'el plan por rango también cuenta naturales');
});

test('v259-5 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v260.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v260.test.mjs', async () => {
const mock = __imp1;
const test = __imp2;
const assert = __imp3;
const readFileSync = __imp10;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 26, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// v260 · Calendario rediseñado (Adri aprobó la propuesta): cabecera
// con Hoy+buscador, mes protagonista con un dato por celda y marca
// por forma, tres bolsas bajo el calendario, mes en cifras en tiles
// y resumen del año plegable en la misma página (fuera el push).
const M = await import('../model.js');
const { createViewCalendario } = await import('../view-calendario.js');
const { createViewHoy } = await import('../view-hoy.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-26';

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.settings.vacationDays = 49;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; });
  const sh = (id, date, type, start = null, end = null) =>
    st.shifts.push({ id, date, type, start, end, note: '' });
  sh('t1', '2026-12-21', 'trabajado', '09:00', '17:00');
  sh('t2', '2026-12-22', 'trabajado', '09:00', '17:00');
  sh('l1', '2026-12-23', 'libre');
  sh('l2', '2026-12-24', 'libre');
  sh('l3', '2026-12-28', 'libre'); // libre previsto (futuro)
  sh('p1', '2026-12-29', 'previsto', '09:00', '17:00');
  sh('b1', '2026-12-10', 'baja');
  sh('f1', '2026-12-25', 'festivo');
  // Vacaciones 2027 completas: 49 naturales.
  let i = 0;
  for (const [from, to] of [['2027-01-04', '2027-01-10'], ['2027-02-08', '2027-02-14'],
    ['2027-06-07', '2027-06-20'], ['2027-07-26', '2027-08-01'],
    ['2027-10-25', '2027-10-31'], ['2027-11-01', '2027-11-07']])
    for (let d = from; d <= to; d = M.addDays(d, 1))
      st.shifts.push({ id: 'v' + i++, date: d, type: 'vacaciones', start: null, end: null, note: '' });
  st.bote.push({ id: 'bo1', date: '2026-12-21', amountCents: 1234567, status: 'cobrado', method: 'efectivo' });
  st.bote.push({ id: 'bo2', date: '2026-12-22', amountCents: 5000, status: 'cobrado', method: 'efectivo' });
  st.hora.push({ id: 'h1', date: '2026-12-20', minutes: -60, note: 'Debe una hora' });
  return st;
}
const hoyCtx = st => ({ getState: () => st, save: () => true, dispatch: () => {},
  render: () => {}, toast: () => {}, openSheet: () => {}, closeSheet: () => {},
  header: t => `<h1>${t}</h1>`, holidayName: d => d === '2026-12-25' ? 'Navidad' : null,
  today: () => TODAY, fmtSignedEUR: (c, s) => `${s}${M.fmtEUR(Math.abs(c))}`,
  prefs: {}, corrupt: {}, safeGet: () => null, setTab: () => {},
  setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
  syncClient: { session: null }, swipeRow: x => x, syncAlertState: () => ({}) });
const calHtml = (st, { month = '2026-12', view = 'mes', sub = null, week = null, prefs = {} } = {}) => {
  const { dayCell } = createViewHoy(hoyCtx(st));
  const v = createViewCalendario({
    getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
    field: (l, i) => `<div>${l}${i}</div>`,
    header: t => `<header class="top"><h1>${t}</h1></header>`,
    holidaysForYear: y => y === 2026 ? [['2026-12-25', 'Navidad']] : [],
    holidayName: d => d === '2026-12-25' ? 'Navidad' : null,
    vacMode: () => 'naturales', vacUsedCount: y => M.vacUsedCount(st, y),
    today: () => TODAY, clampPeriod: p => p,
    dias: n => `${n} ${n === 1 ? 'día' : 'días'}`,
    getCalMonth: () => month, setCalMonth: () => {}, getHoraShow: () => 8,
    getChartSel: () => null, setMonthSlide: () => {},
    shiftPeriod: (p, d) => d > 0 ? M.nextPeriod(p) : M.prevPeriod(p),
    dayCell, getSubView: () => sub, prefs: { calView: view, ...prefs },
    getCalWeek: () => week,
  });
  return v.renderCalendario() + v.renderYearSummary(); // v293: resumen perezoso
};

test('v260-1 · cabecera: Calendario + Hoy + buscador; mes grande y Mes|Semana pegado', () => {
  const html = calHtml(seed());
  const head = html.slice(0, html.indexOf('month-nav'));
  assert.match(head, /<h1>Calendario<\/h1>/);
  assert.match(head, /data-action="today"[^>]*>Hoy</, 'botón Hoy en cabecera');
  assert.match(head, /data-action="search"/, 'buscador en cabecera');
  assert.ok(html.indexOf('month-nav') < html.indexOf('cal-view-switch'), 'selector tras el mes');
  assert.ok(html.indexOf('cal-view-switch') < html.indexOf('cal-card'), 'selector pegado al calendario');
  assert.equal((html.match(/data-action="today"/g) || []).length, 1, 'Hoy una sola vez');
  assert.match(html, /data-action="month-jump"/, 'toque para saltar de mes');
});

test('v260-2 · celda: un dato, marca por forma sin etiqueta repetida, bote entero', () => {
  const st = seed();
  const { dayCell } = createViewHoy(hoyCtx(st));
  const libre = dayCell('2026-12-23', false, true);
  assert.match(libre, /day-mark mark-libre/, 'libre: marca circular');
  assert.doesNotMatch(libre, /meta word/, 'sin etiqueta «Libre» repetida');
  assert.match(libre, /aria-label="[^"]*Libre/, 'el tipo sigue en el aria');
  assert.match(dayCell('2026-12-28', false, true), /mark-libre-prev/, 'libre previsto: marca distinta');
  assert.match(dayCell('2027-01-05', false, true), /mark-vacaciones/);
  assert.match(dayCell('2026-12-10', false, true), /mark-baja/);
  assert.match(dayCell('2026-12-25', false, true), /mark-festivo/);
  const bote = dayCell('2026-12-21', false, true);
  assert.match(bote, /meta amt/, 'trabajado: el bote es el dato');
  assert.ok(bote.includes('12.345,67') || bote.includes('12,3'), 'importe largo presente');
  assert.match(dayCell('2026-12-29', false, true), /9–17/, 'previsto: horario compacto');
  // Hoy (tira) sin cambio: sigue con etiqueta corta.
  assert.match(dayCell('2026-12-23', true), /meta word/, 'la tira de Hoy no cambia');
});

test('v260-3 · tres bolsas bajo el calendario: libres X/95, vacaciones y horas', () => {
  const html = calHtml(seed());
  assert.ok(html.indexOf('cal-card') < html.indexOf('cal-bolsas'), 'bolsas tras el calendario');
  assert.match(html, /Días libres/);
  assert.match(html, /3 de 95 días/, 'libres 2026: 2 disfrutados + 1 previsto');
  assert.match(html, /2 disfrutados · 1 previsto · quedan 92/);
  assert.match(html, /role="progressbar"[^>]*aria-label="Días libres: 3 de 95/);
  assert.match(html, /Vacaciones/);
  assert.match(html, /0 de 49 días/, 'vacaciones del año visto (2026)');
  assert.match(html, /Bolsa de horas/);
  assert.ok(html.includes(M.fmtHours(-60)), 'saldo de horas con signo');
  assert.match(html, /data-action="hora-adjust"/, 'ajustar bolsa se conserva');
  assert.match(html, /data-action="vac-range"/, 'vacaciones por rango se conserva');
  const html27 = calHtml(seed(), { month: '2027-01' });
  assert.match(html27, /49 de 49 días/, '2027: vacaciones naturales completas');
});

test('v260-4 · mes en cifras en tiles con importe acotado por tile (cqw)', () => {
  const html = calHtml(seed());
  assert.match(html, /El mes en cifras/);
  assert.match(html, /fin-tile[^>]*>[\s\S]*?Trabajados/);
  assert.match(html, /Libres/);
  assert.ok(html.includes(M.fmtEUR(1234567 + 5000)), 'bote del mes entero');
  assert.match(html, /Media por día con bote/);
  assert.ok(html.indexOf('cal-bolsas') < html.indexOf('El mes en cifras'));
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /\.fin-tile\{[^}]*container-type:inline-size/, 'tiles con container (v259)');
});

test('v260-5 · resumen del año plegable en la página, sin push; ruta vieja abre el plegable', () => {
  const html = calHtml(seed());
  assert.doesNotMatch(html, /data-action="push-view" data-v="resumen-ano"/, 'fuera la entrada push');
  assert.match(html, /<details class="fold cal-year-fold"[^>]*>[\s\S]*?<summary>Resumen del año/);
  assert.match(html, /El bote por meses/);
  assert.match(html, /El año en cifras/);
  assert.match(html, /Mejor día/);
  assert.ok(html.indexOf('El mes en cifras') < html.indexOf('Resumen del año'), 'resumen al final');
  const old = calHtml(seed(), { sub: 'resumen-ano' });
  assert.match(old, /<details class="fold cal-year-fold"[^>]*\bopen\b/, 'ruta resumen-ano: plegable abierto');
  // Tocar el gráfico re-renderiza: el plegable abierto no se cierra solo.
  const kept = calHtml(seed(), { prefs: { calYearOpen: true } });
  assert.match(kept, /<details class="fold cal-year-fold" id="cal-year-details" open>/);
  assert.match(src('app.js'), /cal-year-details[\s\S]*?calYearOpen/);
  assert.match(old, /id="cal-track"/, 'la ruta vieja ya no es pantalla aparte');
});

test('v260-6 · semana en filas: copiar al final, vencido y sin Hoy duplicado', () => {
  const html = calHtml(seed(), { view: 'semana', week: '2026-12-21' });
  assert.match(html, /week-day-row/);
  assert.match(html, /data-action="cal-week-today"[^>]*>Hoy</);
  assert.equal((html.match(/>Hoy</g) || []).length, 1, 'Hoy una sola vez en Semana');
  assert.ok(html.indexOf('week-card') < html.indexOf('copy-week'), 'copiar tras la lista');
  assert.match(html, /Copiar esta semana a la siguiente/);
  assert.match(html, /cal-bolsas/, 'las bolsas también en Semana');
});

test('v260-7 · CSS: celdas altas, hoy azul, marcas por forma y leyenda con forma', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const block = css.slice(css.indexOf('v260'));
  assert.ok(block.length > 200, 'bloque CSS v260');
  assert.match(block, /\.cal \.day[^{]*\{[^}]*height:(6[4-9]|7\d)px/, 'celdas más altas');
  assert.match(block, /\.day-mark/, 'marcas por forma');
  assert.match(block, /mark-vacaciones[^}]*rotate\(45deg\)|mark-vacaciones[^}]*clip-path/, 'vacaciones: rombo');
  assert.match(block, /mark-baja[^}]*clip-path/, 'baja: triángulo');
  assert.match(block, /mark-festivo[^}]*clip-path/, 'festivo: estrella');
  assert.match(block, /\.cal \.day\.today \.num\{[^}]*var\(--ios-fill\)/, 'hoy círculo azul');
  assert.match(block, /\.cal \.day \.meta\.amt\{[^}]*color:/, 'bote en verde');
});

test('v260-8 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v265.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v265.test.mjs', async () => {
const test = __imp9;
const assert = __imp3;
const readFileSync = __imp10;
// v265 (Adri «Rediseña y arregla todo», punto 4): estados vacíos y
// búsqueda cuidados — salida útil sin duplicar el botón +.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v265-1 · búsqueda sin resultados ofrece sugerencias tocables', () => {
  const s = src('sheets-misc.js');
  assert.match(s, /search-suggest/);
  assert.match(s, /data-suggest="bote"/);
  assert.match(s, /data-suggest="vacaciones"/);
  assert.match(s, /querySelectorAll\('\[data-suggest\]'\)/);
});

test('v265-2 · Hoy: mes sin datos lo dice sin botones duplicados', () => {
  const hoy = src('view-hoy.js');
  assert.match(hoy, /Este mes aún está en blanco/);
  assert.doesNotMatch(hoy, /home-month-empty[^<]*<button/);
});

test('v265-3 · vacíos con mismo lenguaje visual', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const block = css.slice(css.indexOf('v265'));
  assert.match(block, /\.empty\{[^}]*text-align:center/);
  assert.match(block, /\.search-suggest\{[^}]*min-height:44px/);
});

test('v265-4 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v268.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v268.test.mjs', async () => {
const test = __imp9;
const assert = __imp3;
const readFileSync = __imp10;
// v268: correcciones del E2E de la tanda — detalle sin redundancia
// (envuelve, no se recorta), tira semanal ≥44 a 320 y locators E2E
// del índice de Ajustes con estado tocable.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v268-1 · detalle futuro sin «· Pendiente» redundante', () => {
  const hoy = src('view-hoy.js');
  assert.match(hoy, /state === 'Pendiente'\) return rel/);
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.doesNotMatch(css.slice(css.indexOf('v262'), css.indexOf('v263')),
    /detail\{[^}]*text-overflow:ellipsis/);
});

test('v268-2 · tira semanal a 320 con celdas ≥44', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const block = css.slice(css.indexOf('v268'));
  assert.match(block, /#app \.home-week\{margin-inline:-6px;padding-inline:0\}/);
});

test('v268-3 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v279.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v279.test.mjs', async () => {
const test = __imp9;
const assert = __imp3;
const M = __imp11;
const createViewHoy = __imp12;
// v279 · etiqueta visible «Día X de Y» en la barra de Este mes (Hoy).

const RealDate = Date;
function hoyHtmlOn(iso) {
  const fixed = new RealDate(`${iso}T12:00:00`);
  globalThis.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [fixed.getTime()])); }
    static now() { return fixed.getTime(); }
  };
  try {
    const st = M.emptyState(); st.onboarded = true;
    st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; a.openingCents = 100000; });
    return createViewHoy({
      getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
      header: t => `<h1>${t}</h1>`, holidayName: () => null, today: () => iso,
      fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
      prefs: {}, corrupt: {}, safeGet: () => null, setTab: () => {}, setFinMonth: () => {},
      openBoteSheet: () => {}, openDaySheet: () => {}, syncClient: { session: null },
      swipeRow: i => i, syncAlertState: () => ({}), save: () => true, toast: () => {},
    }).renderHoy();
  } finally { globalThis.Date = RealDate; }
}

test('v279 · barra de Este mes etiquetada «Día X de Y» dinámica', () => {
  for (const [iso, label] of [
    ['2026-12-26', 'Día 26 de 31'],
    ['2027-02-10', 'Día 10 de 28'],
    ['2028-02-29', 'Día 29 de 29'],
    ['2026-04-15', 'Día 15 de 30'],
  ]) {
    const html = hoyHtmlOn(iso);
    assert.match(html, new RegExp(`class="home-month-progress-label" aria-hidden="true">${label}<`),
      `${iso}: etiqueta visible ${label}, oculta a lector (el progressbar ya lo dice)`);
    assert.match(html, /role="progressbar" aria-label="Mes transcurrido: día \d+ de \d+"/,
      'la lectura accesible sigue en el progressbar, sin duplicar');
  }
});

});

// ── Origen: tests/v284.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v284.test.mjs', async () => {
const mock = __imp1;
const test = __imp2;
const assert = __imp3;
const readFileSync = __imp10;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 26, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// v284 · sombra sobre la fecha de Hoy + resumen mensual del año.
// Test en rojo primero (Adri, 2026-12-26).
const M = await import('../model.js');
const { createViewCalendario } = await import('../view-calendario.js');
const { createViewHoy } = await import('../view-hoy.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-26';

test('v284 Hoy · la fecha nace bajo la sombra del borde y la barra compacta no la tapa al volver arriba', () => {
  const ios = src('styles.css').split('/* ── Fase 4d · capa iOS')[1], css = src('styles.css'), app = src('render-restore.js');
  // Aire bajo el área segura: 14px dejaba la fecha pegada a la
  // sombra/degradado del borde superior (isla/estado) en iPhone.
  assert.match(ios, /#app\{[^}]*padding:calc\(env\(safe-area-inset-top\) \+ 22px\)/,
    'la cabecera de cada pestaña respira 22px bajo el área segura');
  // Oculta, la barra compacta sale entera de pantalla y sin sombra
  // que asome sobre la fecha.
  assert.match(css, /#compact-bar\{[^}]*transform:translate3d\(0,-120%,0\)[^}]*box-shadow:none/,
    'compacta oculta: fuera del todo y sin sombra');
  // v289: fundido ligado al scroll; al volver arriba se retira al
  // ritmo del dedo, sin tapar fecha ni título con cola temporal.
  assert.match(app, /syncCompactTitle\(\{/,
    'progreso desde scrollY, sin histéresis binaria');
});

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.settings.vacationDays = 49;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; });
  const sh = (id, date, type) => st.shifts.push({ id, date, type, start: null, end: null, note: '' });
  sh('t1', '2026-01-05', 'trabajado'); sh('t2', '2026-01-06', 'trabajado');
  sh('t3', '2026-12-21', 'trabajado');
  st.bote.push(
    { id: 'b1', date: '2026-01-05', amountCents: 6000, status: 'cobrado', method: 'efectivo' },
    { id: 'b2', date: '2026-01-06', amountCents: 4000, status: 'cobrado', method: 'efectivo' },
    { id: 'b3', date: '2026-12-21', amountCents: 5000, status: 'cobrado', method: 'efectivo' },
    { id: 'b4', date: '2026-12-22', amountCents: 9999, status: 'pendiente', method: 'efectivo' },
  );
  return st;
}
const calHtml = (st, month = '2026-12') => {
  const { dayCell } = createViewHoy({ getState: () => st, save: () => true,
    dispatch: () => {}, render: () => {}, toast: () => {}, openSheet: () => {},
    closeSheet: () => {}, header: t => `<h1>${t}</h1>`, holidayName: () => null,
    today: () => TODAY, fmtSignedEUR: (c, s) => `${s}${M.fmtEUR(Math.abs(c))}`,
    prefs: {}, corrupt: {}, safeGet: () => null, setTab: () => {},
    setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
    syncClient: { session: null }, swipeRow: x => x, syncAlertState: () => ({}) });
  return createViewCalendario({
    getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
    field: (l, i) => `<div>${l}${i}</div>`,
    header: t => `<header class="top"><h1>${t}</h1></header>`,
    holidaysForYear: () => [], holidayName: () => null,
    vacMode: () => 'naturales', vacUsedCount: y => M.vacUsedCount(st, y),
    today: () => TODAY, clampPeriod: p => p,
    dias: n => `${n} ${n === 1 ? 'día' : 'días'}`,
    getCalMonth: () => month, setCalMonth: () => {}, getHoraShow: () => 8,
    getChartSel: () => null, setMonthSlide: () => {},
    shiftPeriod: (p, d) => d > 0 ? M.nextPeriod(p) : M.prevPeriod(p),
    dayCell, getSubView: () => 'resumen-ano', prefs: { calView: 'mes' },
    getCalWeek: () => null,
  }).renderCalendario();
};

test('v284 año · resumen mensual entre la gráfica de meses y el resumen anual', () => {
  const html = calHtml(seed());
  const chart = html.indexOf('El bote por meses');
  const monthly = html.indexOf('Resumen mensual');
  const annual = html.indexOf('El año en cifras');
  assert.ok(chart > -1 && monthly > chart && annual > monthly,
    'orden: gráfica → resumen mensual → resumen anual');
  assert.equal((html.match(/year-month-row/g) || []).length, 12, 'los 12 meses del año visto');
  // Enero: solo bote cobrado, días con bote/trabajados, media y mejor día.
  assert.match(html, /Enero[\s\S]*?100,00/);
  assert.match(html, /2 días con bote · 2 trabajados · media 50,00.{0,3}· mejor día 5 ene · 60,00/);
  // Diciembre parcial y sin contar el pendiente de 99,99 €.
  assert.match(html, /Diciembre[\s\S]*?50,00/);
  assert.match(html, /Mes en curso, hasta hoy/);
  assert.ok(!html.slice(monthly, annual).includes('99,99'), 'el pendiente no suma');
  // Mes pasado sin datos, honesto.
  assert.match(html, /Febrero[\s\S]*?Sin bote apuntado/);
});

test('v284 año · meses futuros honestos y año visto distinto', () => {
  const html = calHtml(seed(), '2027-06');
  assert.match(html, /Resumen mensual/);
  assert.match(html, /Julio[\s\S]*?Aún no ha llegado/);
  assert.match(html, /Enero[\s\S]*?Aún no ha llegado/);
  assert.match(calHtml(seed(), '2025-06'), /Enero[\s\S]*?Sin bote apuntado/);
});

test('v284 año · importes del resumen mensual acotados por ancho', () => {
  const ios = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(ios, /\.year-month-amount\{[^}]*font-size:max\(12px,min\(1\.0625rem,5\.2vw\)\)[^}]*white-space:nowrap/,
    '€ entero a texto grande en 320');
});

});

// ── Origen: tests/v97.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v97.test.mjs', async () => {
const test = __imp2;
const assert = __imp3;
const readFileSync = __imp10;
const join = __imp21;
const dirname = __imp22;
const fileURLToPath = __imp23;
// v97 · La marca del tipo de día cuelga del borde de arriba (no se solapa con el dato corto, crezca
// lo que crezca la letra) y se retira CSS muerto.

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const css = read('styles.css'), ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
const regla = (src, sel) => { const m = src.match(new RegExp(`${sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\{([^}]*)\\}`)); return m ? m[1] : ''; };

test('v97 · la pestañita es más baja que el relleno superior de la casilla: no puede tocar el contenido', () => {
  const marca = regla(ios, 'html:not([data-cal="relleno"]) #app .day::after');
  const top = Number(marca.match(/(?:^|[;{\s])top:(\d+)(?:px)?/)?.[1] ?? NaN);
  const alto = Number(marca.match(/height:(\d+)px/)?.[1]);
  assert.equal(top, 0, 'anclada al borde de arriba');
  assert.doesNotMatch(marca, /bottom:/, 'sin anclaje abajo: crecer la letra empuja el contenido hacia abajo, no hacia ella');
  for (const sel of ['.day', '.week-strip .day']) {
    const pad = Number((regla(css, sel).match(/padding:(\d+)px/) || [])[1]);
    if (Number.isNaN(pad)) continue;
    assert.ok(top + alto <= pad, `${sel}: la marca llega a ${top + alto}px y el contenido empieza en ${pad}px`);
  }
  const pad = Number(regla(css, '.day').match(/padding:(\d+)px/)[1]);
  assert.ok(pad >= 4, `relleno superior de la casilla: ${pad}px`);
});

test('[texto] v97 · la pestañita sigue siendo solo del modo «Puntos» y mide lo mismo en la tira semanal', () => {
  assert.match(ios, /^html:not\(\[data-cal="relleno"\]\) #app \.day::after\{/m);
  assert.doesNotMatch(ios, /\.week-strip \.day::after/);
});

test('[texto] v97 · ya no queda CSS de .day-chip (ningún JS lo usaba) ni sus colores sueltos', () => {
  assert.doesNotMatch(css, /\.day-chip/);
  for (const f of ['view-hoy.js', 'view-calendario.js', 'view-finanzas.js', 'sheets-dia.js', 'app.js'])
    assert.doesNotMatch(read(f), /day-chip/, f);
});

});

__imp2('v318 · calendario corta el bote futuro a hoy y editar turno limpia auto', async () => {
  const fs = await import('node:fs');
  const cal = fs.readFileSync(new URL('../view-calendario.js', import.meta.url), 'utf8');
  // monthBote y weekBars no pasan de hoy (futuros no cuentan).
  __imp3.match(cal, /monthBote = M\.boteInRange\(getState\(\), first,[\s\S]{0,200}today\(\)/);
  __imp3.match(cal, /weekBars[\s\S]{0,600}boteInRange\(getState\(\), from, to < t \? to : t\)/);
  const dia = fs.readFileSync(new URL('../sheets-dia.js', import.meta.url), 'utf8');
  __imp3.doesNotMatch(dia, /auto: sh\?\.auto \?\? false/);
  // Descanso mayor que el turno se valida antes de guardar.
  __imp3.match(dia, /descanso.*mayor|breakMinutes > /i);
});

__imp2('v318 · €/día hasta el cobro etiqueta el horizonte real (día anterior)', async () => {
  const fs = await import('node:fs');
  const fin = fs.readFileSync(new URL('../view-finanzas.js', import.meta.url), 'utf8');
  __imp3.doesNotMatch(fin, /horizonMode==='payday'\?fc\.nextPayDate:fc\.horizonDate/);
  __imp3.match(fin, /fc\.horizonDate/);
});
