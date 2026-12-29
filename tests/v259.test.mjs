// v259 · € cortado en tiles de Finanzas (captura de Adri) y vacaciones
// 2027 33/49 pese a tener 49 días naturales marcados.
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
  const css = src('ios.css');
  assert.match(css, /\.fin-tile\{[^}]*container-type:inline-size/);
  const value = [...css.matchAll(/\.fin-tile-value\{([^}]*)\}/g)].map(m => m[1]).find(r => r.includes('cqw') && r.includes('min-width')); // regla v259
  assert.match(value, /cqw/, 'tamaño relativo al ancho del tile, no solo vw/rem');
  assert.doesNotMatch(value, /overflow:hidden/);
  assert.match(value, /white-space:nowrap/);
  assert.match(value, /min-width:0/);
});

test('v259-2 · barrido: hero, Puedes gastar y tile ancho también acotados', () => {
  const css = src('ios.css');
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
  assert.match(src('constants.js'), /VERSION = 'aine-v314'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v314'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v314$/m);
});
