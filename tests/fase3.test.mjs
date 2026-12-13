// Fase 3 (producto): sobres, filtros, último día, vencimientos y CSV.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';

const base = () => {
  const st = M.emptyState();
  st.onboarded = true;
  st.movements.push(
    { id: 'm1', date: '2026-12-05', kind: 'gasto', amountCents: 17000, accountId: 'banco', category: 'Comida', note: 'Súper; "grande"' },
    { id: 'm2', date: '2026-12-06', kind: 'gasto', amountCents: 5000, accountId: 'efectivo', category: 'Ocio', note: 'Cine' },
    { id: 'm3', date: '2026-11-20', kind: 'ingreso', amountCents: 145238, accountId: 'banco', category: 'Nómina', note: 'Nómina' },
  );
  st.bote.push({ id: 'b1', date: '2026-12-08', amountCents: 0, status: 'pendiente', note: '', movementId: null },
    { id: 'b2', date: '2026-12-07', amountCents: 5890, status: 'cobrado', note: '', method: 'efectivo', movementId: null });
  st.recurring.push({ id: 'r1', name: 'Alquiler', amountCents: 60000, day: 1, lastDay: true,
    kind: 'gasto', accountId: 'banco', category: 'Casa', createdAt: '2026-12-01', endDate: null,
    everyMonths: 1, anchorPeriod: '2026-12', paidPeriods: {} });
  st.scheduled.push({ id: 's1', name: 'Taller', amountCents: 12113, date: '2026-12-31',
    kind: 'gasto', accountId: 'banco', category: 'Transporte', paidMovementId: null });
  return st;
};

test('Fase 3: sobres con aviso al acercarse y al pasarse; renombrar lo mueve', () => {
  const st = base();
  M.setBudget(st, 'gasto', 'Comida', 20000);
  M.setBudget(st, 'gasto', 'Ocio', 4000);
  const rows = M.budgetStatus(st, '2026-12');
  assert.equal(rows.find(r => r.category === 'Comida').level, 'near'); // 85 %
  assert.equal(rows.find(r => r.category === 'Comida').remainingCents, 3000);
  assert.equal(rows.find(r => r.category === 'Ocio').level, 'over');
  M.renameCategory(st, 'gasto', 'Comida', 'Alimentación');
  assert.equal(M.budgetsFor(st).gasto['Alimentación'], 20000);
  M.setBudget(st, 'gasto', 'Alimentación', null);
  assert.equal(M.budgetsFor(st).gasto['Alimentación'], undefined);
  assert.throws(() => M.setBudget(st, 'gasto', 'Ocio', -1), /no válido/);
});

test('Fase 3: migración retrocompatible — copia anterior sin budgets y con budgets', () => {
  const old = base();
  delete old.settings.budgets;
  const migrated = M.importBackup(JSON.stringify({ app: 'Áine', version: 2, data: old }));
  assert.deepEqual(migrated.settings.budgets, { gasto: {}, ingreso: {} });
  assert.equal(migrated.movements.length, 3);
  const withBudgets = base();
  M.setBudget(withBudgets, 'gasto', 'Comida', 20000);
  const round = M.importBackup(M.exportBackup(withBudgets));
  assert.equal(round.settings.budgets.gasto.Comida, 20000);
  assert.equal(round.recurring[0].lastDay, true);
  assert.deepEqual(M.assertInvariants(round), []);
  // normalizeState (carga local) también migra sin vaciar.
  const loaded = M.normalizeState(JSON.parse(JSON.stringify(old)));
  assert.deepEqual(loaded.settings.budgets, { gasto: {}, ingreso: {} });
  // Budgets dañados se sanean, no rompen la importación.
  const dirty = base();
  dirty.settings.budgets = { gasto: { Comida: -5, Ocio: '4000', Casa: 0 }, ingreso: 'no' };
  assert.deepEqual(M.importBackup(M.exportBackup(dirty)).settings.budgets,
    { gasto: { Ocio: 4000 }, ingreso: {} });
});

test('Fase 3: último día del mes y calendario de vencimientos con estados', () => {
  const st = base();
  assert.equal(M.recurringDueDate(st.recurring[0], '2027-02'), '2027-02-28');
  assert.equal(M.recurringDueDate(st.recurring[0], '2028-02'), '2028-02-29');
  assert.equal(M.recurringDueDate(st.recurring[0], '2026-12'), '2026-12-31');
  assert.equal(M.recurringStatus(st, st.recurring[0], '2026-12', '2026-12-31'), 'hoy');
  const cal = M.paymentCalendar(st, '2026-12-11', '2027-01-31', '2026-12-11');
  assert.deepEqual(cal.map(p => [p.date, p.name, p.status]), [
    ['2026-12-31', 'Alquiler', 'pendiente'],
    ['2026-12-31', 'Taller', 'pendiente'],
    ['2027-01-31', 'Alquiler', 'pendiente'],
  ]);
  M.payRecurring(st, 'r1', '2026-12');
  assert.equal(M.paymentCalendar(st, '2026-12-01', '2026-12-31', '2026-12-11')
    .find(p => p.name === 'Alquiler').status, 'pagado');
});

test('Fase 3: filtros rápidos por cuenta, categoría, rango y solo pendientes', () => {
  const st = base();
  assert.deepEqual(M.filterMovements(st, { period: '2026-12' }).movements.map(m => m.id), ['m2', 'm1']);
  assert.deepEqual(M.filterMovements(st, { period: '2026-12', accountId: 'banco' }).movements.map(m => m.id), ['m1']);
  assert.deepEqual(M.filterMovements(st, { category: 'comida' }).movements.map(m => m.id), ['m1']);
  assert.deepEqual(M.filterMovements(st, { from: '2026-11-01', to: '2026-11-30' }).movements.map(m => m.id), ['m3']);
  const pend = M.filterMovements(st, { period: '2026-12', pendingOnly: true, today: '2026-12-11' });
  assert.equal(pend.movements.length, 0);
  assert.deepEqual(pend.pending.map(p => p.name).sort(),
    ['Alquiler', 'Bote pendiente de cobrar', 'Taller']);
  const pendCasa = M.filterMovements(st, { period: '2026-12', pendingOnly: true, category: 'Casa', today: '2026-12-11' });
  assert.deepEqual(pendCasa.pending.map(p => p.name), ['Alquiler']);
  // Febrero (28 días) y meses de 30: el fin de mes real, no un -31 inexistente.
  const feb = M.filterMovements(st, { period: '2027-02', pendingOnly: true, today: '2027-02-10' });
  assert.ok(feb.pending.some(p => p.name === 'Alquiler'));
  // «Todo» incluye vencidos y no lista un año de futuro.
  const todo = M.filterMovements(st, { pendingOnly: true, today: '2027-02-10' });
  assert.ok(todo.pending.some(p => p.status === 'vencido'));
  assert.ok(todo.pending.every(p => p.date <= '2027-02-28'));
});

test('Fase 3: export CSV de movimientos y bote, es-ES y escapado', () => {
  const st = base();
  const csv = M.movementsCSV(st);
  assert.ok(csv.startsWith('\uFEFFFecha;Tipo;Categoría;Cuenta;Nota;Importe (€)'));
  assert.match(csv, /2026-12-05;Gasto;Comida;Banco;"Súper; ""grande""";-170,00/);
  assert.match(csv, /2026-11-20;Ingreso;Nómina;Banco;Nómina;1452,38/);
  const bote = M.boteCSV(st);
  assert.match(bote, /2026-12-07;58,90;Cobrado;efectivo/);
  assert.match(bote, /2026-12-08;0,00;Pendiente/);
});
