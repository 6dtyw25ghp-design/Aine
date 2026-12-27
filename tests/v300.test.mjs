// v300 · Enlaces/ancla tras tombstones: el dinero vivo queda suelto,
// no podado; el ancla borrada no resucita desde el perdedor.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
const clone = x => JSON.parse(JSON.stringify(x));
function base() {
  const st = M.emptyState(); st.onboarded = true;
  st.recurring.push({ id: 'r1', name: 'Alquiler', kind: 'gasto', amountCents: 20000,
    day: 5, accountId: 'banco', category: 'Casa', everyMonths: 1,
    createdAt: '2026-10-01', anchorPeriod: '2026-10', paidPeriods: {} });
  M.payRecurring(st, 'r1', '2026-12');
  M.stampStateChanges(M.emptyState(), st, 1000);
  return st;
}
const device = (b, at, edit) => { const st = clone(b); edit(st);
  M.stampStateChanges(b, st, at); return st; };

test('v300 · borrar pago contra editar su movimiento: dinero suelto', () => {
  const b = base();
  const a = device(b, 2000, st => M.deletePayment(st, 'recurring', 'r1'));
  const c = device(b, 3000, st => { st.movements[0].note = 'editado'; });
  const r = M.mergeStates(clone(a), clone(c), 10000, { baseAt: 1500 });
  assert.equal(r.state.recurring.length, 0);
  assert.equal(r.state.movements.length, 1);
  assert.equal(r.state.movements[0].amountCents, 20000);
  assert.equal(r.state.movements[0].link, null);
});

test('v300 · desapuntar contra editar movimiento: dinero suelto', () => {
  const b = base();
  const a = device(b, 2000, st => M.unpayRecurring(st, 'r1', '2026-12'));
  const c = device(b, 3000, st => { st.movements[0].note = 'editado'; });
  const r = M.mergeStates(clone(a), clone(c), 10000, { baseAt: 1500 });
  assert.equal(r.state.recurring[0].paidPeriods['2026-12'], undefined);
  assert.equal(r.state.movements.length, 1);
  assert.equal(r.state.movements[0].link, null);
});

test('v300 · ancla borrada no resucita desde aparato viejo', () => {
  const b = base();
  const a = device(b, 2000, st => { st.recurring[0].anchorPeriod = null; });
  for (const r of [M.mergeStates(clone(a), clone(b), 10000),
                   M.mergeStates(clone(b), clone(a), 10000)])
    assert.ok(!r.state.recurring[0].anchorPeriod);
});
