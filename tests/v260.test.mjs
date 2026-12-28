// v260 · Calendario rediseñado (Adri aprobó la propuesta): cabecera
// con Hoy+buscador, mes protagonista con un dato por celda y marca
// por forma, tres bolsas bajo el calendario, mes en cifras en tiles
// y resumen del año plegable en la misma página (fuera el push).
import { mock } from 'node:test';
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 26, 10, 0) });
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  const css = src('ios.css');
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
  const css = src('ios.css');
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
  assert.match(src('constants.js'), /VERSION = 'aine-v308'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v308'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v301$/m);
});
