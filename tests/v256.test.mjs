// v256 · Finanzas: apartado detallado de ingresos mes y año (Adri).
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
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; });
  const mv = (id, date, amountCents, category, note = '', extra = {}) =>
    st.movements.push({ id, date, kind: 'ingreso', amountCents, category, note,
      accountId: st.accounts[1].id, ...extra });
  mv('n1', '2026-11-30', 143238, 'Nómina', 'Nómina');
  mv('n2', '2026-12-24', 145000, 'Nómina', 'Nómina');
  mv('o1', '2026-12-10', 2000, 'Otros', 'Reintegro lotería');
  mv('t1', '2026-12-10', 50000, 'Transferencia', '', { link: { type: 'transfer', id: 'x' } });
  st.bote.push(
    { id: 'b1', date: '2026-11-15', amountCents: 5000, status: 'cobrado' },
    { id: 'b2', date: '2026-12-05', amountCents: 2500, status: 'cobrado' },
    { id: 'b3', date: '2026-12-20', amountCents: 3000, status: 'pendiente' });
  return st;
}
const finHtml = st => { const v = createViewFinanzas({ getState: () => st,
  header: t => `<header><h1>${t}</h1></header>`,
  categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
  freqLabel: () => 'Cada mes', today: () => TODAY, fmtSignedEUR,
  dias: n => `${n} días`, getFinMonth: () => '2026-12',
  getFinCatKind: () => 'gasto', monthNav: () => '',
  getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null  }); return v.renderFinanzas() + v.renderInformes() + ['ingresos-mes','mes-a-mes','categorias'].map(k=>v.renderFinanzasFold(k)).join(''); };

test('v256-1 · desglose mes: nómina + bote + otros = Entra, sin transferencia ni pendiente', () => {
  const st = seed(); const d = M.incomeBreakdown(st, '2026-12');
  assert.equal(d.nominaCents, 145000);
  assert.equal(d.boteCents, 2500);
  assert.equal(d.otrosCents, 2000);
  assert.equal(d.totalCents, M.monthSummary(st, '2026-12').entra);
  assert.equal(d.totalCents, 149500);
  assert.equal(d.botePendienteCents, 3000);
});
test('v256-2 · desglose año: suma los meses y detalla por mes', () => {
  const st = seed(); const y = M.incomeYearBreakdown(st, 2026);
  assert.equal(y.nominaCents, 143238 + 145000);
  assert.equal(y.boteCents, 7500);
  assert.equal(y.otrosCents, 2000);
  assert.equal(y.totalCents, y.nominaCents + y.boteCents + y.otrosCents);
  assert.equal(y.months.length, 12);
  assert.equal(y.months[11].totalCents, 149500);
  assert.equal(y.months[10].totalCents, 143238 + 5000);
});
test('v256-3 · Finanzas pinta apartado Ingresos con mes, año y totales', () => {
  const html = finHtml(seed());
  assert.match(html, /aria-label="Resumen financiero"/);
  assert.match(html, /Resumen financiero/);
  assert.ok(html.includes(M.fmtEUR(149500)), 'total mes');
  assert.ok(html.includes(M.fmtEUR(143238 + 145000 + 7500 + 2000)), 'total año');
  assert.match(html, /Nóminas/); assert.match(html, /Bote cobrado/);
  assert.match(html, /Otros ingresos/); assert.doesNotMatch(html, /Total ingresos 2026/); // v282: el tile Ingresos ya es el total
  assert.match(html, /pendiente de cobrar/);
});
test('v256-4 · versión aine-v301', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v314'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v314'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v314$/m);
});
