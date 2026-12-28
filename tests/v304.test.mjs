// v304 · decisión de Adri (2026-12-28): los resúmenes del mes y del
// año cuentan solo lo ocurrido hasta la fecha efectiva; un movimiento
// o bote futuro del mismo mes/año es «Programado» y no entra.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const M = await import('../model.js');
const TODAY = '2026-12-28';

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  const mov = (id, date, kind, amountCents, category) => ({ id, date, kind,
    amountCents, accountId: 'banco', category, note: id, link: null });
  st.movements.push(
    mov('nomina-dic', '2026-12-05', 'ingreso', 140000, 'Nómina'),
    mov('gasto-dic', '2026-12-10', 'gasto', 20000, 'Casa'),
    mov('nomina-futura', '2026-12-31', 'ingreso', 150000, 'Nómina'),
    mov('gasto-futuro', '2026-12-30', 'gasto', 30000, 'Casa'),
    mov('ingreso-2027', '2027-01-05', 'ingreso', 90000, 'Otros'));
  st.bote.push(
    { id: 'b-hoy', date: TODAY, amountCents: 5000, status: 'cobrado' },
    { id: 'b-futuro', date: '2026-12-31', amountCents: 7000, status: 'cobrado' });
  return st;
}

test('v304 · resumen del mes solo hasta la fecha efectiva', () => {
  const st = seed();
  const ms = M.monthSummary(st, '2026-12', TODAY);
  assert.equal(ms.entra, 145000);
  assert.equal(ms.sale, 20000);
  assert.equal(ms.bote.totalCents, 5000);
  assert.equal(ms.bote.days, 1);
  const det = M.monthEntraDetail(st, '2026-12', TODAY);
  assert.equal(det.boteCobrado, 5000);
  assert.equal(det.ingresosApuntados, 140000);
  const inc = M.incomeBreakdown(st, '2026-12', TODAY);
  assert.equal(inc.nominaCents, 140000);
  assert.equal(inc.boteCents, 5000);
  assert.equal(inc.totalCents, 145000);
  const cats = M.categorySummary(st, '2026-12', 'gasto', TODAY);
  assert.equal(cats.find(c => c.category === 'Casa').totalCents, 20000);
});

test('v304 · resumen anual y mes a mes excluyen futuros', () => {
  const st = seed();
  const y = M.financialYearSummary(st, 2026, TODAY);
  assert.equal(y.incomeCents, 145000);
  assert.equal(y.expenseCents, 20000);
  assert.equal(y.months[11].incomeCents, 145000);
  assert.equal(y.months[11].expenseCents, 20000);
  const y27 = M.financialYearSummary(st, 2027, TODAY);
  assert.equal(y27.incomeCents, 0);
  assert.equal(y27.expenseCents, 0);
});

test('v304 · al llegar la fecha, el futuro entra sin tocar el dato', () => {
  const st = seed();
  const ms = M.monthSummary(st, '2026-12', '2026-12-31');
  assert.equal(ms.entra, 140000 + 150000 + 5000 + 7000);
  assert.equal(ms.sale, 50000);
});
