// v284 · sombra sobre la fecha de Hoy + resumen mensual del año.
// Test en rojo primero (Adri, 2026-12-26).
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

test('v284 Hoy · la fecha nace bajo la sombra del borde y la barra compacta no la tapa al volver arriba', () => {
  const ios = src('ios.css'), css = src('styles.css'), app = src('render-restore.js');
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
  const ios = src('ios.css');
  assert.match(ios, /\.year-month-amount\{[^}]*font-size:max\(12px,min\(1\.0625rem,5\.2vw\)\)[^}]*white-space:nowrap/,
    '€ entero a texto grande en 320');
});
