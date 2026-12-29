// Fase 2 v9: reestructurar la interfaz sin tocar datos ni sync.
// Tests de comportamiento: pintan las vistas reales con un seed fijo
// (2026-12-11) y comprueban orden, duplicados y enlaces en el HTML.
// Reloj fijo: homeModel usa la hora real y el orden de Hoy cambia al acabar el turno.
import { mock } from 'node:test';
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) });
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app, css, sw, projectFileExists, readProject } from './sources.mjs';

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
  assert.match(readProject('ios.css'), /#tabbar\{[^}]*backdrop-filter:blur\(18px\)/); // v243 cristal YouTube
  // Padding inferior del contenido ≥ barra (70) + margen (12) + safe-area.
  assert.match(css, /--tabbar-h:56px/); assert.match(css, /#app\{[^}]*calc\(var\(--tabbar-h\) \+ 24px/);
  // Etiquetas: color propio legible en ambos temas (no el dim genérico).
  assert.match(css, /#tabbar \.tab\{[^}]*color:var\(--[a-z][a-z0-9-]+\)/);
  assert.match(css, /html\[data-theme="light"\] #tabbar \.tab\{color:var\(--[a-z][a-z0-9-]+\)\}/);
  assert.match(sw, /aine-v[0-9]+/);
});
