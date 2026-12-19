// Fase 1 de la auditoría v192 (aine-v193): correcciones rápidas.
// Comportamiento donde se puede pintar la vista real; texto solo para
// lo que no tiene superficie pintable sin DOM (onboarding, dead code).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import * as util from '../util.js';
import { createViewCalendario } from '../view-calendario.js';
import { createViewFinanzas } from '../view-finanzas.js';
import { createViewHoy } from '../view-hoy.js';
import { TAB_ORDER } from '../constants.js';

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
  assert.match(html, /Vacaciones en 2026: 0 de 1 día natural usado\./);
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
  assert.match(html, /Vacaciones en 2026: 0 de 49 días naturales usados\./);
  assert.doesNotMatch(html, /Vacaciones en 2027:/);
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
  // Fuente: design.js es huérfano no servido; sin superficie pintable.
  for (const f of ['view-finanzas.js', 'sheets-dinero.js', 'design.js']) {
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
  assert.match(read('constants.js'), /VERSION = 'aine-v196'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v196'/);
});
