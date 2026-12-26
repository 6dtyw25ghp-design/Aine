// v257 · Finanzas: resumen financiero completo y bolsa de días libres (Adri).
import { mock } from 'node:test';
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 26, 10, 0) });
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const M = await import('../model.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-26';
const fmtSignedEUR = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);
function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.settings.vacationDays = 49;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; });
  const mv = (id, date, kind, amountCents, category, note = '', extra = {}) =>
    st.movements.push({ id, date, kind, amountCents, category, note,
      accountId: st.accounts[1].id, ...extra });
  mv('n1', '2026-11-30', 'ingreso', 143238, 'Nómina', 'Nómina');
  mv('n2', '2026-12-24', 'ingreso', 145000, 'Nómina', 'Nómina');
  mv('o1', '2026-12-10', 'ingreso', 2000, 'Otros', 'Reintegro lotería');
  mv('g1', '2026-11-05', 'gasto', 60000, 'Alquiler');
  mv('g2', '2026-12-05', 'gasto', 32735, 'Coche');
  mv('t1', '2026-12-10', 'ingreso', 50000, 'Transferencia', '', { link: { type: 'transfer', id: 'x' } });
  mv('t2', '2026-12-10', 'gasto', 50000, 'Transferencia', '', { link: { type: 'transfer', id: 'x' } });
  st.bote.push(
    { id: 'b1', date: '2026-11-15', amountCents: 5000, status: 'cobrado' },
    { id: 'b2', date: '2026-12-05', amountCents: 2500, status: 'cobrado' },
    { id: 'b3', date: '2026-12-20', amountCents: 3000, status: 'pendiente' });
  const sh = (date, type, start = null, end = null) =>
    st.shifts.push({ id: `sh-${date}-${type}`, date, type, start, end, note: '', auto: false });
  sh('2026-12-01', 'libre'); sh('2026-12-26', 'libre'); sh('2026-12-27', 'libre');
  sh('2026-12-02', 'vacaciones'); sh('2026-12-28', 'vacaciones');
  sh('2026-12-03', 'trabajado', '09:00', '17:00');
  sh('2026-12-29', 'trabajado', '09:00', '17:00');
  st.hora.push({ id: 'h1', date: '2026-12-08', minutes: -60, note: 'Debe una hora' });
  return st;
}
const finHtml = st => createViewFinanzas({ getState: () => st,
  header: t => `<header><h1>${t}</h1></header>`,
  categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
  freqLabel: () => 'Cada mes', today: () => TODAY, fmtSignedEUR,
  dias: n => `${n} días`, getFinMonth: () => '2026-12',
  getFinCatKind: () => 'gasto', monthNav: () => '',
  getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null }).renderFinanzas();

test('v257-1 · año financiero: gastos y neto registrados sin transferencias', () => {
  const y = M.financialYearSummary(seed(), 2026, TODAY);
  assert.equal(y.incomeCents, 143238 + 145000 + 7500 + 2000);
  assert.equal(y.expenseCents, 60000 + 32735);
  assert.equal(y.netCents, y.incomeCents - y.expenseCents);
  assert.equal(y.months[11].incomeCents, 149500);
  assert.equal(y.months[11].expenseCents, 32735);
  assert.equal(y.months[11].netCents, 149500 - 32735);
  assert.equal(y.elapsedMonths, 12);
  assert.equal(y.avgIncomeCents, Math.round(y.incomeCents / 12));
  assert.equal(y.avgExpenseCents, Math.round(y.expenseCents / 12));
  assert.equal(y.avgNetCents, Math.round(y.netCents / 12));
  assert.equal(y.savedPct, Math.round(y.netCents / y.incomeCents * 1000) / 10);
});
test('v257-2 · medias: meses transcurridos, año cerrado y año futuro', () => {
  const st = seed();
  assert.equal(M.financialYearSummary(st, 2026, '2026-06-15').elapsedMonths, 6);
  assert.equal(M.financialYearSummary(st, 2025, TODAY).elapsedMonths, 12);
  const future = M.financialYearSummary(st, 2027, TODAY);
  assert.equal(future.elapsedMonths, 0);
  assert.equal(future.avgIncomeCents, null);
  assert.equal(future.avgExpenseCents, null);
  assert.equal(future.avgNetCents, null);
});
test('v257-3 · porcentaje ahorrado solo con ingresos y gastos registrados', () => {
  const st = M.emptyState();
  st.movements.push({ id: 'i', date: '2026-01-01', kind: 'ingreso', amountCents: 10000,
    category: 'Otros', note: '', accountId: st.accounts[0].id });
  assert.equal(M.financialYearSummary(st, 2026, TODAY).savedPct, null);
  st.movements.push({ id: 'g', date: '2026-01-02', kind: 'gasto', amountCents: 12500,
    category: 'Otros', note: '', accountId: st.accounts[0].id });
  assert.equal(M.financialYearSummary(st, 2026, TODAY).savedPct, -25);
});
test('v257-4 · bolsa libre 95: disfrutados, previstos y vacaciones aparte', () => {
  const w = M.workYearSummary(seed(), 2026, TODAY);
  assert.deepEqual(w.free, { target: 95, total: 3, enjoyed: 2, planned: 1,
    remaining: 92, excess: 0, pct: 3 });
  assert.deepEqual(w.vacation, { target: 49, total: 2, enjoyed: 1, planned: 1,
    remaining: 47, excess: 0, pct: 4 });
  assert.equal(w.workedDays, 4); // turno + 3 días con bote (pendiente incluido); futuro fuera
  assert.equal(w.boteDays, 2);
  assert.equal(w.hoursBankMinutes, -60);
});
test('v257-5 · fronteras y bisiesto: solo el año pedido, sin duplicar días', () => {
  const st = M.emptyState(); st.settings.vacationDays = 30;
  const sh = (date, type) => st.shifts.push({ id: `${date}-${type}`, date, type,
    start: null, end: null, note: '', auto: false });
  sh('2027-12-31', 'libre'); sh('2028-01-01', 'libre'); sh('2028-02-29', 'libre');
  sh('2028-02-29', 'libre'); sh('2028-06-15', 'libre'); sh('2028-06-16', 'libre');
  sh('2028-12-31', 'libre'); sh('2029-01-01', 'libre');
  sh('2028-03-01', 'libre'); sh('2028-03-02', 'vacaciones');
  st.bote.push({ id: 'b', date: '2028-03-01', amountCents: 1000, status: 'pendiente' });
  const w = M.workYearSummary(st, 2028, '2028-06-15');
  assert.equal(w.free.total, 5); // 1 ene, 29 feb, 15 jun, 16 jun, 31 dic; 1 mar trabajado
  assert.equal(w.free.enjoyed, 3);
  assert.equal(w.free.planned, 2);
  assert.equal(w.vacation.target, 30);
  assert.equal(w.vacation.total, 1);
  assert.equal(w.workedDays, 1);
});
test('v257-6 · exceso sobre 95 y sobre vacaciones', () => {
  const st = M.emptyState(); st.settings.vacationDays = 2;
  for (let i = 0; i < 97; i++)
    st.shifts.push({ id: `l${i}`, date: M.addDays('2026-01-01', i), type: 'libre',
      start: null, end: null, note: '', auto: false });
  for (let i = 0; i < 3; i++)
    st.shifts.push({ id: `v${i}`, date: M.addDays('2026-06-01', i), type: 'vacaciones',
      start: null, end: null, note: '', auto: false });
  const w = M.workYearSummary(st, 2026, TODAY);
  assert.equal(w.free.remaining, 0); assert.equal(w.free.excess, 2); assert.equal(w.free.pct, 100);
  assert.equal(w.vacation.remaining, 0); assert.equal(w.vacation.excess, 1);
});
test('v257-7 · Finanzas pinta resumen completo con progreso accesible', () => {
  const html = finHtml(seed());
  assert.match(html, /aria-label="Resumen financiero"/);
  assert.match(html, /Resumen financiero/);
  assert.match(html, /Gastos registrados/);
  assert.match(html, /Neto registrado/);
  assert.match(html, /Media mensual/);
  assert.match(html, /ahorrado/);
  assert.match(html, /Bolsa de días libres/);
  assert.match(html, /3 de 95 días/);
  assert.match(html, /2 disfrutados · 1 previsto · quedan 92/);
  assert.match(html, /role="progressbar"[^>]*aria-valuenow="3"[^>]*aria-valuemax="95"/);
  assert.match(html, /Vacaciones/);
  assert.match(html, /2 de 49 días/);
  assert.match(html, /no suman a la bolsa de días libres/);
  assert.match(html, /Días trabajados confirmados/);
  assert.match(html, /Bolsa de horas/);
  assert.ok(html.includes(M.fmtEUR(149500 - 32735)), 'neto del mes');
});
test('v257-8 · versión aine-v258', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v258'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v258'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v258$/m);
});
