// v252 · Punto 2 de la auditoría externa sobre v246, decidido por Adri:
// los movimientos con fecha futura no cuentan hoy; se ven como
// «Programado». Un gasto programado dentro del horizonte sí resta en
// «Puedes gastar» (apuntar por adelantado un pago fijo no infla la cifra).
import { test } from 'node:test';
import assert from 'node:assert/strict';

const M = await import('../model.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const { spendEvolution } = await import('../home-model.js');
const TODAY = '2026-12-22';
const header = t => `<header><h1>${t}</h1></header>`;
const fmtSignedEUR = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-12-01'; a.openingCents = 100000; });
  return st;
}
const mov = (id, date, kind, amountCents, extra = {}) => ({ id, date, kind, amountCents,
  accountId: 'banco', category: kind === 'ingreso' ? 'Nómina' : 'Casa', note: id, link: null, ...extra });
const finanzasHtml = st => createViewFinanzas({ getState: () => st, header,
  categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
  freqLabel: () => 'Cada mes', today: () => TODAY, fmtSignedEUR,
  dias: n => `${n} días`, getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
  monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null }).renderFinanzas();

test('v252 P0-2 · ingreso futuro no sube hoy saldo, total ni Puedes gastar', () => {
  const st = seed();
  st.movements.push(mov('hoy', TODAY, 'ingreso', 10000),
    mov('marzo', '2027-03-01', 'ingreso', 500000));
  const banco = st.accounts.find(a => a.id === 'banco');
  assert.equal(M.accountBalance(st, banco, TODAY), 110000);
  assert.equal(M.totalBalance(st, TODAY), 210000);
  assert.equal(M.spendableBalance(st, TODAY), 210000);
  const f = M.forecast(st, TODAY);
  assert.equal(f.total, 210000);
  assert.equal(f.puedesGastar, 210000);
  assert.equal(f.cierre, 210000, 'marzo tampoco entra en el cierre de diciembre');
  // Al llegar su fecha sí cuenta, sin tocar el dato.
  assert.equal(M.accountBalance(st, banco, '2027-03-01'), 610000);
  assert.deepEqual(M.programmedMovements(st, TODAY).map(m => m.id), ['marzo']);
  assert.equal(M.accountProgrammedCents(st, banco, TODAY), 500000);
});

test('v252 P0-2 · gasto futuro en el horizonte resta Puedes gastar, no el saldo de hoy', () => {
  const st = seed();
  st.movements.push(mov('alquiler-enero', '2027-01-05', 'gasto', 60000),
    mov('gasto-marzo', '2027-03-01', 'gasto', 70000),
    mov('ingreso-enero', '2027-01-03', 'ingreso', 90000));
  const f = M.forecast(st, TODAY);
  assert.equal(f.spendable, 200000, 'hoy aún no ha salido');
  assert.equal(f.horizonDate, '2027-01-07');
  assert.equal(f.programmedPendingCents, 60000);
  assert.equal(f.horizonPendingCents, 60000);
  assert.equal(f.puedesGastar, 140000,
    'el gasto del horizonte resta; el ingreso futuro no suma y marzo queda fuera');
  assert.equal(f.cierre, 200000, 'enero no entra en el cierre de diciembre');
  const steps = spendEvolution(st, TODAY, f);
  assert.equal(steps.at(-1).cents, f.puedesGastar);
  assert.equal(steps.reduce((s, x) => s + x.deltaCents, 0), -f.horizonPendingCents);
});

test('v252 P0-2 · pago fijo apuntado por adelantado no infla ni se descuenta dos veces', () => {
  const st = seed();
  st.recurring.push({ id: 'r-coche', name: 'Coche', kind: 'gasto', amountCents: 32735,
    day: 5, accountId: 'banco', category: 'Transporte', everyMonths: 1,
    createdAt: '2026-12-01', paidPeriods: { '2026-12': 'm-dic' } });
  st.movements.push(mov('m-dic', '2026-12-05', 'gasto', 32735,
    { category: 'Transporte', link: { type: 'recurring', id: 'r-coche', period: '2026-12' } }));
  const before = M.forecast(st, TODAY);
  assert.equal(before.puedesGastar, 200000 - 32735 - 32735,
    'diciembre ya salió y enero pendiente resta en el horizonte');
  M.payRecurring(st, 'r-coche', '2027-01');
  assert.equal(st.movements.at(-1).date, '2027-01-05');
  const after = M.forecast(st, TODAY);
  assert.equal(after.spendable, before.spendable, 'apuntarlo no mueve el saldo de hoy');
  assert.equal(after.puedesGastar, before.puedesGastar,
    'pasa de pendiente a programado: resta una sola vez');
  assert.equal(after.programmedPendingCents, 32735);
  assert.ok(!after.pending.some(p => p.id === 'r-coche'));
});

test('v252 P0-2 · programados del mes entran en el cierre, no en Puedes gastar si son ingreso', () => {
  const st = seed();
  st.movements.push(mov('nomina-28', '2026-12-28', 'ingreso', 145000),
    mov('seguro-29', '2026-12-29', 'gasto', 20000));
  const f = M.forecast(st, TODAY);
  assert.equal(f.spendable, 200000);
  assert.equal(f.puedesGastar, 180000);
  assert.equal(f.cierre, 325000);
  assert.equal(f.programmedMonthCents, 125000);
});

test('v252 P0-2 · transferencia futura interna no castiga Puedes gastar', () => {
  const st = seed();
  st.movements.push(
    mov('t-out', '2026-12-28', 'gasto', 30000, { accountId: 'banco', category: 'Transferencia', link: { type: 'transfer', id: 't1' } }),
    mov('t-in', '2026-12-28', 'ingreso', 30000, { accountId: 'efectivo', category: 'Transferencia', link: { type: 'transfer', id: 't1' } }));
  const f = M.forecast(st, TODAY);
  assert.equal(f.puedesGastar, 200000);
  assert.equal(f.cierre, 200000);
});

test('v252 P0-2 · Finanzas enseña el futuro como Programado y el saldo de hoy', () => {
  const st = seed();
  st.movements.push(mov('Seguro futuro', '2026-12-29', 'gasto', 20000));
  const html = finanzasHtml(st);
  assert.match(html, /Seguro futuro/);
  assert.match(html, /Programado/);
  assert.match(html, /Programado −200,00/, 'la cuenta nombra su programado');
  assert.doesNotMatch(html, /<span class="abal">800,00/,
    'el gasto futuro no baja el saldo pintado de Banco');
});
