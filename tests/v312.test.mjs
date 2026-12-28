import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as M from '../model.js';

const src = f => readFile(new URL('../' + f, import.meta.url), 'utf8');

test('v312 media desde primer mes con datos, intermedios vacíos cuentan', () => {
  const st = M.emptyState();
  st.movements.push(
    { id:'a', date:'2026-03-05', kind:'ingreso', amountCents:90000, accountId:'banco', category:'Nómina', note:'Nómina' },
    { id:'b', date:'2026-06-05', kind:'gasto', amountCents:30000, accountId:'banco', category:'Casa' },
  );
  const y = M.financialYearSummary(st, 2026, '2026-06-15');
  assert.equal(y.avgMonths, 4); // mar, abr vacío, may vacío, jun
  assert.equal(y.firstDataPeriod, '2026-03');
  assert.equal(y.avgIncomeCents, 22500);
  assert.equal(y.avgExpenseCents, 7500);
  assert.equal(y.avgNetCents, 15000);
  const empty = M.financialYearSummary(M.emptyState(), 2026, '2026-06-15');
  assert.equal(empty.avgMonths, 0);
  assert.equal(empty.avgIncomeCents, null);
});

test('v312 pago anterior al alta se nombra y no entra en forecast', () => {
  const st = M.emptyState(); st.onboarded = true;
  M.adjustAccount(st, 'banco', 100000, '2026-12-01');
  st.recurring.push({ id:'coche', name:'Coche', kind:'gasto', amountCents:32735, day:5,
    accountId:'banco', category:'Transporte', everyMonths:1, createdAt:'2026-12-10', paidPeriods:{} });
  const p = M.allPaymentsForMonth(st, '2026-12', '2026-12-28')[0];
  assert.equal(p.status, 'anterior-alta');
  const f=M.forecast(st,'2026-12-28'); assert.equal(f.reservedPayments.some(x=>x.date==='2026-12-05'),false); assert.equal(f.puedesGastar,67265); // enero sí reserva
});

test('v312 textos Pagos y desglose Puedes gastar', async () => {
  const [fin, hoy, actions] = await Promise.all([src('view-finanzas.js'), src('view-hoy.js'), src('actions.js')]);
  assert.match(fin, /Anterior al alta, no cuenta/);
  assert.match(fin, /Pagos con fecha exacta sin apuntar, incl\. vencidos y futuros/);
  assert.doesNotMatch(fin, /Todas las cuotas pendientes/);
  assert.match(hoy, /data-action="spend-breakdown"/);
  assert.match(hoy, /data-action="goto" data-tab="finanzas" data-scroll="fin-cuentas"/); // Mi dinero sigue
  assert.match(fin, /data-action="spend-breakdown"/);
  assert.match(actions, /'spend-breakdown'/);
  assert.match(actions, /M\.forecast\(getState\(\), today\(\)\)/);
  assert.match(actions, /Saldo que cuenta/);
  assert.match(actions, /reservedPayments/);
});

test('v312 forecast expone reservados que cuadran con Puedes gastar', () => {
  const st = M.emptyState(); st.onboarded = true;
  M.adjustAccount(st, 'banco', 100000, '2026-12-01');
  st.scheduled.push({ id:'s', name:'Dentista', date:'2026-12-30', amountCents:13177,
    kind:'gasto', accountId:'banco', category:'Salud', paidMovementId:null });
  st.movements.push({ id:'p', date:'2027-01-03', kind:'gasto', amountCents:12113,
    accountId:'banco', category:'Transporte', note:'Taller programado' });
  const f = M.forecast(st, '2026-12-28');
  assert.deepEqual(f.reservedPayments.map(x => [x.name, x.date, x.amountCents]),
    [['Dentista','2026-12-30',13177],['Taller programado','2027-01-03',12113]]);
  assert.equal(f.spendable - f.reservedPayments.reduce((s,x)=>s+x.amountCents,0), f.puedesGastar);
});
