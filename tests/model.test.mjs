import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  emptyState, upsertBote, deleteBote, accountBalance, cashAccount, payRecurring,
  payScheduled, exportBackup, importBackup, forecast, hoursBankMinutes, adjustAccount,
} from '../model.js';

test('el bote cobrado entra en Efectivo una sola vez y marca trabajado', () => {
  const st = emptyState();
  upsertBote(st, { date: '2026-12-12', amountCents: 4500 });
  upsertBote(st, { date: '2026-12-12', amountCents: 5000 }); // editar no duplica
  assert.equal(accountBalance(st, cashAccount(st)), 5000);
  assert.equal(st.movements.length, 1);
  assert.equal(st.shifts.find(s => s.date === '2026-12-12').type, 'trabajado');
  deleteBote(st, '2026-12-12');
  assert.equal(accountBalance(st, cashAccount(st)), 0);
});

test('editar bote histórico no crea dinero fantasma; cobrar pendiente sí', () => {
  const st = emptyState();
  st.bote.push({ id: 'h1', date: '2026-02-08', amountCents: 12700, status: 'cobrado', note: '', movementId: null });
  upsertBote(st, { date: '2026-02-08', amountCents: 13000 }, { historical: true });
  assert.equal(accountBalance(st, cashAccount(st)), 0);
  upsertBote(st, { date: '2026-12-08', amountCents: 0, status: 'pendiente' });
  upsertBote(st, { date: '2026-12-08', amountCents: 6000, status: 'cobrado' }, { historical: true });
  assert.equal(accountBalance(st, cashAccount(st)), 6000);
});

test('pago recurrente no se duplica y vence hoy descuenta de puedes gastar', () => {
  const st = emptyState();
  adjustAccount(st, 'banco', 111515, '2026-12-10');
  st.recurring.push({ id: 'r1', name: 'Dentista', amountCents: 13177, day: 20, kind: 'gasto', accountId: 'banco', category: 'Salud', createdAt: '2026-12-10', endDate: null, paidPeriods: {} });
  const f = forecast(st, '2026-12-20');
  assert.equal(f.puedesGastar, 111515 - 13177);
  payRecurring(st, 'r1', '2026-12');
  assert.throws(() => payRecurring(st, 'r1', '2026-12'), /ya está apuntado/);
});

test('pago con fecha exacta no se duplica', () => {
  const st = emptyState();
  st.scheduled.push({ id: 's1', name: 'Taller', amountCents: 12113, date: '2026-12-31', kind: 'gasto', accountId: 'banco', category: 'Transporte', paidMovementId: null });
  payScheduled(st, 's1');
  assert.throws(() => payScheduled(st, 's1'), /ya está apuntado/);
});

test('previsto no mueve la bolsa hasta confirmarse', () => {
  const st = emptyState();
  st.shifts.push({ id: 'p1', date: '2026-12-12', type: 'previsto', start: '09:00', end: '17:00', note: '' });
  assert.equal(hoursBankMinutes(st), 0);
  upsertBote(st, { date: '2026-12-12', amountCents: 4500 });
  assert.equal(st.shifts[0].type, 'trabajado');
  assert.equal(hoursBankMinutes(st), 0); // jornada de 8 h = referencia
});

test('copia ida y vuelta conserva cifras', () => {
  const st = emptyState();
  adjustAccount(st, 'banco', 111515, '2026-12-10');
  upsertBote(st, { date: '2026-12-12', amountCents: 4500 });
  st.recurring.push({ id: 'r1', name: 'Coche', amountCents: 32735, day: 5, kind: 'gasto', accountId: 'banco', category: 'Transporte', createdAt: '2026-12-10', endDate: null, paidPeriods: {} });
  payRecurring(st, 'r1', '2026-12');
  const restored = importBackup(exportBackup(st));
  assert.equal(restored.bote.length, 1);
  assert.equal(restored.recurring[0].paidPeriods['2026-12'] !== undefined, true);
  assert.equal(accountBalance(restored, cashAccount(restored)), 4500);
});

test('importa formato tipo Muse (snake_case y céntimos)', () => {
  const json = JSON.stringify({
    accounts: [{ id: 1, name: 'Efectivo', opening_cents: 0 }, { id: 2, name: 'Banco', opening_cents: 111515, opening_date: '2026-12-10' }],
    bote_entries: [{ date: '2026-02-08', amount_cents: 12700 }],
    shifts: [{ date: '2026-12-12', type: 'previsto', start: '09:00', end: '17:00' }],
    recurring_payments: [{ id: 1, name: 'Coche', amount_cents: 32735, day_of_month: 5, account_id: 2 }],
    scheduled_payments: [{ id: 1, name: 'Taller', amount_cents: 12113, date: '2026-12-31', account_id: 2 }],
    settings: { workday_minutes: 480, vacation_days: 49 },
  });
  const st = importBackup(json);
  assert.equal(st.bote[0].amountCents, 12700);
  assert.equal(st.shifts.find(s => s.date === '2026-02-08').type, 'trabajado');
  assert.equal(st.recurring[0].day, 5);
  assert.equal(st.scheduled[0].amountCents, 12113);
});

import { parseEUR, fmtEURCell, pendingPayments, overduePaymentsByDate, monthSummary, shiftMinutes, sameSpanComparison, normalizeState } from '../model.js';

test('fijar saldo hoy no se come el dinero apuntado después ese día', () => {
  const st = emptyState();
  adjustAccount(st, 'efectivo', 10000, '2026-12-10');
  upsertBote(st, { date: '2026-12-10', amountCents: 4500 });
  assert.equal(accountBalance(st, cashAccount(st)), 14500);
});

test('importar JSON irreconocible se rechaza sin vaciar', () => {
  for (const bad of ['{}', '[]', '{"foo":1}', '{"data":{}}']) assert.throws(() => importBackup(bad));
});

test('importación snake_case enlaza bote y pagos sin doble conteo', () => {
  const st = importBackup(JSON.stringify({
    accounts: [{ id: 1, name: 'Efectivo' }, { id: 2, name: 'Banco' }],
    money_movements: [{ id: 9, date: '2026-02-08', kind: 'ingreso', amount_cents: 12700, account_id: 1, category: 'Bote' }],
    bote_entries: [{ id: 5, date: '2026-02-08', amount_cents: 12700, movement_id: 9 }],
    recurring_payments: [{ id: 1, name: 'Coche', amount_cents: 32735, day_of_month: 5, account_id: 2, paid_periods: { '2026-12': 9 } }],
    hora_movements: [{ date: '2026-12-08', minutos: -60 }],
  }));
  assert.equal(st.bote[0].movementId, '9');
  assert.equal(monthSummary(st, '2026-02').entra, 12700);
  // El mismo movimiento no puede ser pata del bote y pago del coche a la
  // vez: lo reclama el bote y el coche vuelve a pendiente (antes quedaba
  // «apuntado» con un ingreso de bote y desapuntarlo borraba el bote).
  assert.deepEqual(st.recurring[0].paidPeriods, {});
  assert.equal(hoursBankMinutes(st), -60);
});

test('parseEUR es-ES estricto y fmtEURCell compacto', () => {
  assert.equal(parseEUR('1.115'), 111500);
  assert.equal(parseEUR('1.115,15'), 111515);
  assert.equal(parseEUR('12,5'), 1250);
  assert.equal(parseEUR('1e3'), null);
  assert.equal(parseEUR('0x10'), null);
  assert.equal(fmtEURCell(123456), '1,2\u00A0k\u00A0€'); // compacto desde 1.000 €
});

test('vencidos de varios meses no se olvidan y crear no inventa vencido', () => {
  const st = emptyState();
  st.recurring.push({ id: 'r', name: 'Coche', amountCents: 100, day: 5, kind: 'gasto', accountId: 'banco', createdAt: '2026-10-01', paidPeriods: {} });
  assert.equal(pendingPayments(st, '2027-01-20').length, 4);
  const st2 = emptyState();
  st2.recurring.push({ id: 'r', name: 'Coche', amountCents: 100, day: 5, kind: 'gasto', accountId: 'banco', createdAt: '2026-12-10', paidPeriods: {} });
  assert.equal(pendingPayments(st2, '2026-12-10').length, 0);
});

test('vencidos por fecha para el calendario: solo pasados sin apuntar', () => {
  const st = emptyState();
  st.recurring.push({ id: 'r', name: 'Coche', amountCents: 32735, day: 5, kind: 'gasto', accountId: 'banco', createdAt: '2026-11-01', paidPeriods: { '2026-11': 'm1' } });
  st.scheduled.push({ id: 's1', name: 'Taller', amountCents: 12113, date: '2026-12-05', kind: 'gasto', accountId: 'banco', paidMovementId: null });
  st.scheduled.push({ id: 's2', name: 'Futuro', amountCents: 100, date: '2026-12-31', kind: 'gasto', accountId: 'banco', paidMovementId: null });
  st.scheduled.push({ id: 's3', name: 'Hoy', amountCents: 100, date: '2026-12-11', kind: 'gasto', accountId: 'banco', paidMovementId: null });
  st.scheduled.push({ id: 's4', name: 'Pagado', amountCents: 100, date: '2026-12-02', kind: 'gasto', accountId: 'banco', paidMovementId: 'm9' });
  const byDate = overduePaymentsByDate(st, '2026-12-11');
  // 5 dic: coche vencido + taller, agrupados; noviembre pagado no marca;
  // hoy, futuro y pagado no son vencidos.
  assert.deepEqual([...byDate.keys()], ['2026-12-05']);
  assert.deepEqual(byDate.get('2026-12-05').map(p => p.name).sort(), ['Coche', 'Taller']);
});

test('turno igual inicio/fin no son 24 h; comparación mismo tramo justa', () => {
  assert.equal(shiftMinutes({ start: '09:00', end: '09:00' }), 0);
  assert.equal(shiftMinutes({ start: '25:99', end: '17:00' }), 0);
  const st = emptyState();
  for (let d = 1; d <= 28; d++) upsertBote(st, { date: `2026-02-${String(d).padStart(2, '0')}`, amountCents: 1000 }, { historical: true });
  for (let d = 1; d <= 31; d++) upsertBote(st, { date: `2026-03-${String(d).padStart(2, '0')}`, amountCents: 1000 }, { historical: true });
  assert.equal(sameSpanComparison(st, '2026-03-31').pct, 0);
});

test('normalizeState sobrevive a estado parcial y conserva sin fijar', () => {
  const st = normalizeState({ accounts: [{ id: 'banco', name: 'Banco', confirmed: false }], onboarded: true });
  assert.equal(st.onboarded, true);
  assert.equal(st.accounts.find(a => a.id === 'banco').confirmed, false);
  assert.ok(st.accounts.some(a => a.type === 'efectivo'));
  assert.deepEqual(normalizeState(null).movements, []);
});

import { bankAccount, normalizeCategories, categoriesFor, repeatShiftWeeks } from '../model.js';

test('categorías Gasto e Ingreso separadas, con migración de la lista única', () => {
  const st = emptyState();
  assert.ok(categoriesFor(st, 'gasto').includes('Comida'));
  assert.ok(!categoriesFor(st, 'gasto').includes('Nómina'));
  assert.ok(categoriesFor(st, 'ingreso').includes('Nómina'));
  const mig = normalizeCategories(['Nómina', 'Bote', 'Comida', 'Otros']);
  assert.deepEqual(mig.ingreso, ['Nómina', 'Bote', 'Otros']);
  assert.deepEqual(mig.gasto, ['Comida', 'Otros']);
  const restored = importBackup(exportBackup(st));
  assert.deepEqual(restored.categories, st.categories);
});

test('bote por método: tarjeta a Banco, mixto reparte y editar no duplica', () => {
  const st = emptyState();
  upsertBote(st, { date: '2026-12-12', amountCents: 6000, method: 'tarjeta', note: 'Sábado' });
  assert.equal(accountBalance(st, bankAccount(st)), 6000);
  assert.equal(accountBalance(st, cashAccount(st)), 0);
  upsertBote(st, { date: '2026-12-12', amountCents: 6000, method: 'mixto', cashCents: 2500 });
  assert.equal(accountBalance(st, cashAccount(st)), 2500);
  assert.equal(accountBalance(st, bankAccount(st)), 3500);
  assert.equal(st.movements.filter(m => m.link?.type === 'bote').length, 2);
  upsertBote(st, { date: '2026-12-12', amountCents: 5000, method: 'efectivo' });
  assert.equal(accountBalance(st, cashAccount(st)), 5000);
  assert.equal(accountBalance(st, bankAccount(st)), 0);
  const restored = importBackup(exportBackup(st));
  assert.equal(restored.bote[0].method, 'efectivo');
  assert.equal(accountBalance(restored, cashAccount(restored)), 5000);
  deleteBote(st, '2026-12-12');
  assert.equal(st.movements.length, 0);
});

test('turno partido con descanso y repetir semana sin pisar días', () => {
  const st = emptyState();
  const sh = { id: 's1', date: '2026-12-12', type: 'previsto', start: '09:00', end: '13:00',
    shiftMode: 'partido', start2: '19:00', end2: '23:30', breakMinutes: 30, note: '' };
  st.shifts.push(sh);
  st.shifts.push({ id: 'x', date: '2026-12-19', type: 'libre', start: null, end: null, note: '' });
  assert.equal(shiftMinutes(sh), 240 + 270 - 30);
  const created = repeatShiftWeeks(st, sh, 3);
  assert.equal(created.length, 2); // 19 ya apuntado, se salta
  assert.deepEqual(created.map(c => c.date), ['2026-12-26', '2027-01-02']);
  assert.equal(hoursBankMinutes(st), 0); // previstos no mueven la bolsa
  const restored = importBackup(exportBackup(st));
  assert.equal(restored.shifts.find(s => s.date === '2026-12-26').shiftMode, 'partido');
  assert.equal(restored.shifts.find(s => s.date === '2026-12-26').breakMinutes, 30);
});

import { forecast as fc2, payRecurring as payR2 } from '../model.js';
test('auditoría: pendiente histórico cobra, vacaciones se restauran, importación reconcilia', () => {
  const st = emptyState();
  upsertBote(st, { date: '2026-12-08', amountCents: 0, status: 'pendiente' }, { historical: true });
  upsertBote(st, { date: '2026-12-08', amountCents: 6000, status: 'cobrado' });
  assert.equal(accountBalance(st, cashAccount(st)), 6000);
  const st2 = emptyState();
  st2.shifts.push({ id: 'v', date: '2027-01-05', type: 'vacaciones', start: null, end: null, note: '' });
  upsertBote(st2, { date: '2027-01-05', amountCents: 1000 });
  assert.equal(st2.shifts[0].type, 'trabajado');
  deleteBote(st2, '2027-01-05');
  assert.equal(st2.shifts[0].type, 'vacaciones');
  const imp = importBackup(JSON.stringify({
    accounts: [{ id: 1, name: 'Efectivo' }, { id: 2, name: 'Banco' }],
    money_movements: [
      { id: 9, date: '2026-12-05', kind: 'gasto', amount_cents: 32735, account_id: 2, link: { type: 'recurring', id: '1', period: '2026-12' } },
      { id: 10, date: '2026-12-05', kind: 'gasto', amount_cents: 32735, account_id: 2, link: { type: 'recurring', id: '1', period: '2026-12' } },
    ],
    recurring_payments: [{ id: 1, name: 'Coche', amount_cents: 32735, day_of_month: 5, account_id: 2, paid_periods: { '2026-11': 'borrado' } }],
    settings: { salary_cents: 145000 },
  }));
  assert.equal(imp.movements.length, 1);
  assert.equal(imp.recurring[0].paidPeriods['2026-11'], undefined);
  assert.equal(imp.settings.salaryCents, 145000);
  assert.throws(() => payR2(imp, imp.recurring[0].id, '2027-13'));
  const before = fc2(imp, '2026-12-10').puedesGastar;
  imp.shifts.push({ id: 'p', date: '2026-12-12', type: 'previsto', start: '09:00', end: '17:00', note: '' });
  assert.equal(fc2(imp, '2026-12-10').puedesGastar, before);
});

test('rápidos aprendidos: frecuencia y recencia, con relleno de partida', async () => {
  const { quickAmountsFor } = await import('../model.js');
  const st = emptyState();
  st.bote = [
    { date: '2026-12-01', amountCents: 4750 }, { date: '2026-12-02', amountCents: 4750 },
    { date: '2026-12-03', amountCents: 4750 }, { date: '2026-12-04', amountCents: 6200 },
    { date: '2026-12-05', amountCents: 6200 }, { date: '2026-12-06', amountCents: 9999 },
  ];
  const q = quickAmountsFor(st, 'bote');
  assert.equal(q[0], 4750); assert.equal(q[1], 6200);
  assert.equal(q.length, 6); assert.ok(!q.includes(9999)); // una sola vez no se aprende
  st.movements = [
    { kind: 'gasto', amountCents: 1250, date: '2026-12-01', link: null },
    { kind: 'gasto', amountCents: 1250, date: '2026-12-02', link: null },
    { kind: 'ingreso', amountCents: 1250, date: '2026-12-02', link: null },
    { kind: 'gasto', amountCents: 3000, date: '2026-12-02', link: { type: 'transfer', id: 'x' } },
    { kind: 'gasto', amountCents: 3000, date: '2026-12-03', link: { type: 'transfer', id: 'y' } },
  ];
  assert.equal(quickAmountsFor(st, 'gasto')[0], 1250);
  assert.ok(!quickAmountsFor(st, 'gasto').slice(0, 1).includes(3000));
  assert.notEqual(quickAmountsFor(st, 'ingreso')[0], 1250);
});

test('cuenta Tarjeta/Otra: tipo sobrevive a normalizar y borrado seguro', async () => {
  const { normalizeState, deleteAccount, accountDeleteBlocker } = await import('../model.js');
  const st = emptyState(); st.onboarded = true;
  st.accounts.push({ id: 't1', name: 'Mi tarjeta', type: 'tarjeta', openingCents: 1000, openingDate: '2026-12-01', confirmed: true });
  st.accounts.push({ id: 'o1', name: 'Hucha', type: 'otra', openingCents: 0, openingDate: null, confirmed: false });
  const norm = normalizeState(JSON.parse(JSON.stringify(st)));
  assert.equal(norm.accounts.find(a => a.id === 't1').type, 'tarjeta');
  assert.equal(norm.accounts.find(a => a.id === 'o1').type, 'otra');
  assert.match(accountDeleteBlocker(norm, 'efectivo'), /Efectivo/);
  norm.movements.push({ id: 'm1', date: '2026-12-02', kind: 'gasto', amountCents: 500, accountId: 't1', category: 'Otros', note: '', link: null });
  assert.match(accountDeleteBlocker(norm, 't1'), /movimientos/);
  assert.throws(() => deleteAccount(norm, 't1'));
  deleteAccount(norm, 'o1');
  assert.ok(!norm.accounts.some(a => a.id === 'o1'));
  // copia de seguridad de la cuenta borrada sigue restaurable
  assert.ok(importBackup(exportBackup(norm)).accounts.length >= 2);
});

import { shiftImpact, unpayRecurring, recurringDueDate } from '../model.js';

test('auditoría modelo: partido solapado une tramos y seguido ignora segundo tramo', () => {
  assert.equal(shiftMinutes({ start: '09:00', end: '13:00', shiftMode: 'partido', start2: '12:00', end2: '17:00' }), 480);
  assert.equal(shiftMinutes({ start: '09:00', end: '17:00', shiftMode: 'seguido', start2: '19:00', end2: '23:00' }), 480);
  const st = emptyState();
  // Primer tramo nulo pero segundo válido: la bolsa sí se mueve.
  assert.equal(shiftImpact(st, { type: 'trabajado', start: '09:00', end: '09:00', shiftMode: 'partido', start2: '19:00', end2: '23:00' }), -240);
  assert.equal(shiftMinutes({ start: '22:00', end: '02:00', shiftMode: 'partido', start2: '01:00', end2: '06:00' }), 480);
});

test('auditoría modelo: vencidos antiguos no pierden el mes actual ni inventan sin createdAt', () => {
  const st = emptyState();
  st.recurring.push({ id: 'r', name: 'X', amountCents: 100, day: 5, kind: 'gasto', accountId: 'banco', createdAt: '2010-01-01', paidPeriods: {} });
  const pp = pendingPayments(st, '2026-12-20');
  assert.ok(pp.some(p => p.date === '2026-12-05'));
  assert.equal(pp[pp.length - 1].date, '2026-12-05');
  const imp = importBackup(JSON.stringify({
    accounts: [{ id: 1, name: 'Efectivo' }, { id: 2, name: 'Banco' }],
    money_movements: [{ id: 'm1', date: '2026-08-05', kind: 'gasto', amount_cents: 100, account_id: 2 }],
    recurring_payments: [{ id: 1, name: 'Coche', amount_cents: 100, day_of_month: 5, account_id: 2, paid_periods: { '2026-08': 'm1' } }],
  }));
  assert.deepEqual(pendingPayments(imp, '2026-12-20').map(p => p.date),
    ['2026-09-05', '2026-10-05', '2026-11-05', '2026-12-05']);
  // Alta a mitad de mes: no vencido ni descuenta, pero se puede apuntar a mano.
  const st2 = emptyState();
  st2.recurring.push({ id: 'r', name: 'Coche', amountCents: 32735, day: 5, kind: 'gasto', accountId: 'banco', createdAt: '2026-12-10', paidPeriods: {} });
  assert.equal(pendingPayments(st2, '2026-12-20').length, 0);
  payRecurring(st2, 'r', '2026-12');
  assert.equal(st2.movements[0].date, '2026-12-05');
  assert.throws(() => payRecurring(st2, 'r', '2026-11'), /anterior a la creación/);
  assert.equal(recurringDueDate({ day: 0 }, '2026-12'), '2026-12-01');
  assert.throws(() => payRecurring(st2, 'r', '0000-01'), /Periodo no válido/);
});

test('auditoría modelo: importación con duplicados no crea ni borra dinero ajeno', () => {
  const dupDate = importBackup(JSON.stringify({
    accounts: [{ id: 'efectivo', name: 'Efectivo' }, { id: 'banco', name: 'Banco' }],
    movements: [
      { id: 'm1', date: '2026-12-01', kind: 'ingreso', amountCents: 4500, accountId: 'efectivo', category: 'Bote', link: { type: 'bote', id: 'b1' } },
      { id: 'm2', date: '2026-12-01', kind: 'ingreso', amountCents: 6000, accountId: 'efectivo', category: 'Bote', link: { type: 'bote', id: 'b2' } },
    ],
    bote: [
      { id: 'b1', date: '2026-12-01', amountCents: 4500, movementIds: ['m1'] },
      { id: 'b2', date: '2026-12-01', amountCents: 6000, movementIds: ['m2'] },
    ],
  }));
  assert.equal(accountBalance(dupDate, cashAccount(dupDate)), 4500);
  assert.equal(monthSummary(dupDate, '2026-12').entra, 4500);
  const dupId = importBackup(JSON.stringify({
    accounts: [{ id: 'efectivo', name: 'Efectivo' }, { id: 'banco', name: 'Banco' }],
    movements: [
      { id: '9', date: '2026-12-01', kind: 'gasto', amountCents: 1000, accountId: 'efectivo', category: 'Comida' },
      { id: '9', date: '2026-12-01', kind: 'ingreso', amountCents: 4500, accountId: 'efectivo', category: 'Bote', link: { type: 'bote', id: 'b1' } },
    ],
    bote: [{ id: 'b1', date: '2026-12-01', amountCents: 4500, movementId: '9' }],
  }));
  deleteBote(dupId, '2026-12-01');
  assert.deepEqual(dupId.movements.map(m => [m.kind, m.amountCents]), [['gasto', 1000]]);
  const dupTransfer = importBackup(JSON.stringify({ movements: [
    { id: 'a', date: '2026-12-01', kind: 'gasto', amountCents: 1000, accountId: 'banco', link: { type: 'transfer', id: 't1' } },
    { id: 'b', date: '2026-12-01', kind: 'ingreso', amountCents: 1000, accountId: 'efectivo', link: { type: 'transfer', id: 't1' } },
    { id: 'c', date: '2026-12-01', kind: 'gasto', amountCents: 1000, accountId: 'banco', link: { type: 'transfer', id: 't1' } },
    { id: 'd', date: '2026-12-01', kind: 'ingreso', amountCents: 1000, accountId: 'efectivo', link: { type: 'transfer', id: 't1' } },
  ] }));
  assert.equal(dupTransfer.movements.length, 2);
});

test('auditoría modelo: enlaces compartidos no quedan colgando al borrar o desapuntar', () => {
  const st = importBackup(JSON.stringify({
    accounts: [{ id: 1, name: 'Efectivo' }, { id: 2, name: 'Banco' }],
    money_movements: [{ id: 9, date: '2026-12-05', kind: 'gasto', amount_cents: 1000, account_id: 2, link: { type: 'bote', id: 'b1' } }],
    bote: [{ id: 'b1', date: '2026-12-05', amountCents: 1000, movementId: '9' }],
    recurring: [{ id: 'r1', name: 'X', amountCents: 1000, day: 5, accountId: '2', createdAt: '2026-12-01', paidPeriods: { '2026-12': '9' } }],
  }));
  // Un gasto no puede ser pata del bote: la referencia se suelta al
  // importar, el gasto sigue apuntando el pago fijo y borrar el bote
  // (histórico, sin patas) no toca ese dinero.
  assert.equal(st.bote[0].movementId, null);
  assert.equal(st.bote[0].historical, true);
  deleteBote(st, '2026-12-05');
  assert.deepEqual(st.recurring[0].paidPeriods, { '2026-12': '9' });
  assert.equal(st.movements.length, 1);
  unpayRecurring(st, 'r1', '2026-12');
  assert.equal(st.movements.length, 0);
});

test('auditoría modelo: límites, mixto coherente, versión futura y aliases de Argent', () => {
  const st = importBackup(JSON.stringify({
    accounts: [{ id: 1, name: 'Cash', type: 'cash' }, { id: 2, name: 'Bank', type: 'bank' }],
    movements: [{ id: 'm', date: '2026-12-01', kind: 'ingreso', amountCents: 1e20, accountId: 2 }],
    bote: [{ date: '2026-12-01', amount_cents: 6000, status: 'pending', method: 'mixed', cash_cents: 99999, card_cents: -5 }],
    hora: [{ date: '2026-12-01', minutes: 999999999 }],
  }));
  assert.equal(st.accounts[0].type, 'efectivo');
  assert.equal(st.movements[0].amountCents, 99999999999);
  assert.equal(st.bote[0].status, 'pendiente');
  assert.equal(st.bote[0].cashCents + st.bote[0].cardCents, 6000);
  assert.ok(Math.abs(st.hora[0].minutes) <= 5270400);
  assert.throws(() => importBackup(JSON.stringify({ app: 'Áine', version: 99, data: { movements: [{ date: '2026-12-01', amountCents: 100 }] } })), /versión más nueva/);
  assert.throws(() => upsertBote(emptyState(), { date: '2026-12-01', amountCents: 100000000000 }), /Importe no válido/);
});

test('auditoría modelo: histórico marcado, bote a cero cobra al editar, categorías vacías', () => {
  const imp = importBackup(JSON.stringify({ bote: [{ date: '2026-02-08', amountCents: 12700 }] }));
  assert.equal(imp.bote[0].historical, true);
  upsertBote(imp, { date: '2026-02-08', amountCents: 13000 }, { historical: imp.bote[0].historical });
  assert.equal(accountBalance(imp, cashAccount(imp)), 0);
  const st = emptyState();
  upsertBote(st, { date: '2026-12-12', amountCents: 0 });
  upsertBote(st, { date: '2026-12-12', amountCents: 4500 }, { historical: !!st.bote[0].historical });
  assert.equal(accountBalance(st, cashAccount(st)), 4500);
  const off = emptyState(); off.settings.boteIncome = false;
  upsertBote(off, { date: '2026-12-12', amountCents: 4500 });
  assert.equal(off.bote[0].historical, true);
  assert.deepEqual(normalizeCategories({ gasto: [], ingreso: ['Nómina'] }).gasto, []);
  assert.deepEqual(categoriesFor({ categories: { gasto: [], ingreso: [] } }, 'gasto'), ['Otros']);
  const onlySettings = normalizeState({ onboarded: true, settings: { theme: 'light', workdayMinutes: 420 }, categories: { gasto: ['X'], ingreso: ['Y'] } });
  assert.equal(onlySettings.onboarded, true);
  assert.equal(onlySettings.settings.theme, 'light');
  assert.deepEqual(onlySettings.categories.gasto, ['X']);
});

test('auditoría 2: saldo fijado, editar/borrar/desapuntar lo ya incluido cuadra', () => {
  const st = emptyState();
  upsertBote(st, { date: '2026-12-10', amountCents: 4500 });
  adjustAccount(st, 'efectivo', 14500, '2026-12-10'); // el real ya incluye el bote
  upsertBote(st, { date: '2026-12-10', amountCents: 5000 });
  assert.equal(accountBalance(st, cashAccount(st)), 15000); // solo +5, no +50
  upsertBote(st, { date: '2026-12-10', amountCents: 5000, method: 'tarjeta' });
  assert.equal(accountBalance(st, cashAccount(st)), 10000);
  assert.equal(accountBalance(st, bankAccount(st)), 5000);
  deleteBote(st, '2026-12-10');
  assert.equal(accountBalance(st, bankAccount(st)), 0);
  // Pago apuntado antes de fijar: desapuntar devuelve, reapuntar no resta dos veces.
  const st2 = emptyState();
  st2.recurring.push({ id: 'r', name: 'Coche', amountCents: 10000, day: 10, kind: 'gasto', accountId: 'banco', createdAt: '2026-12-01', paidPeriods: {} });
  payRecurring(st2, 'r', '2026-12');
  adjustAccount(st2, 'banco', 90000, '2026-12-10');
  unpayRecurring(st2, 'r', '2026-12');
  assert.equal(accountBalance(st2, bankAccount(st2)), 100000);
  payRecurring(st2, 'r', '2026-12');
  assert.equal(accountBalance(st2, bankAccount(st2)), 90000);
  // Editar importe o mover de fecha un movimiento anterior al corte.
  const st3 = emptyState();
  st3.movements.push({ id: 'm', date: '2026-12-09', kind: 'gasto', amountCents: 1000, accountId: 'banco', category: 'Otros', note: '', link: null });
  adjustAccount(st3, 'banco', 90000, '2026-12-10');
  st3.movements[0].amountCents = 1500;
  assert.equal(accountBalance(st3, bankAccount(st3)), 89500);
  st3.movements[0].date = '2026-12-11'; // mover de fecha no mueve el total
  assert.equal(accountBalance(st3, bankAccount(st3)), 89500);
  // Apuntar hoy un gasto de ayer sí baja el saldo.
  st3.movements.push({ id: 'm2', date: '2026-12-09', kind: 'gasto', amountCents: 500, accountId: 'banco', category: 'Otros', note: '', link: null });
  assert.equal(accountBalance(st3, bankAccount(st3)), 89000);
  // Copia antigua sin base: se sintetiza y el saldo no se mueve al importar.
  const old = importBackup(JSON.stringify({
    accounts: [{ id: 'banco', name: 'Banco', openingCents: 90000, openingDate: '2026-12-10' }],
    movements: [
      { id: 'a', date: '2026-12-09', kind: 'gasto', amountCents: 1000, accountId: 'banco' },
      { id: 'b', date: '2026-12-10', kind: 'ingreso', amountCents: 2000, accountId: 'banco' },
      { id: 'c', date: '2026-12-11', kind: 'gasto', amountCents: 3000, accountId: 'banco' },
    ],
  }));
  assert.equal(accountBalance(old, bankAccount(old)), 87000);
  const restored = importBackup(exportBackup(st3));
  assert.equal(accountBalance(restored, bankAccount(restored)), 89000);
});

test('auditoría 2: boteIncome apagado no destruye patas; previousType no se hereda', () => {
  const st = emptyState();
  upsertBote(st, { date: '2026-12-10', amountCents: 4500 });
  st.settings.boteIncome = false;
  upsertBote(st, { date: '2026-12-10', amountCents: 5000 });
  assert.equal(accountBalance(st, cashAccount(st)), 5000);
  assert.equal(st.movements.length, 1);
  st.settings.boteIncome = true;
  upsertBote(st, { date: '2026-12-10', amountCents: 5000 });
  assert.equal(accountBalance(st, cashAccount(st)), 5000);
  assert.equal(monthSummary(st, '2026-12').entra, 5000);
  // Repetir semana no hereda el «antes era vacaciones» del día origen.
  const st2 = emptyState();
  st2.shifts.push({ id: 'v', date: '2026-12-12', type: 'vacaciones', start: null, end: null, note: '' });
  upsertBote(st2, { date: '2026-12-12', amountCents: 1000 });
  repeatShiftWeeks(st2, st2.shifts[0], 1);
  upsertBote(st2, { date: '2026-12-19', amountCents: 1000 });
  deleteBote(st2, '2026-12-19');
  // v174: repetir crea previsto (no trabajado); sin bote vuelve a previsto.
  assert.equal(st2.shifts.find(s => s.date === '2026-12-19').type, 'previsto');
  deleteBote(st2, '2026-12-12');
  assert.equal(st2.shifts.find(s => s.date === '2026-12-12').type, 'vacaciones');
  // previousType rancio en copia corrupta no resucita vacaciones.
  const imp = importBackup(JSON.stringify({
    shifts: [{ id: 's', date: '2026-12-12', type: 'libre', previousType: 'vacaciones' }],
    bote: [{ date: '2026-12-20', amountCents: 100 }],
  }));
  upsertBote(imp, { date: '2026-12-12', amountCents: 1000 });
  deleteBote(imp, '2026-12-12');
  assert.equal(imp.shifts.find(s => s.date === '2026-12-12').type, 'libre');
});

test('auditoría 2: último pago día 31, previsión con ingreso conocido y fechas límite', () => {
  const st = emptyState();
  st.recurring.push({ id: 'r', name: 'X', amountCents: 100, day: 31, kind: 'gasto', accountId: 'banco', createdAt: '2027-01-01', endDate: '2027-03-30', paidPeriods: {} });
  assert.deepEqual(pendingPayments(st, '2027-03-31').map(p => p.date),
    ['2027-01-31', '2027-02-28', '2027-03-30']);
  payRecurring(st, 'r', '2027-03');
  assert.equal(st.movements[0].date, '2027-03-30');
  const st2 = emptyState();
  adjustAccount(st2, 'banco', 100000, '2026-12-01');
  st2.scheduled.push({ id: 's', name: 'Extra', amountCents: 50000, date: '2026-12-20', kind: 'ingreso', accountId: 'banco', paidMovementId: null });
  const f = forecast(st2, '2026-12-10');
  assert.equal(f.puedesGastar, 100000); // hoy aún no ha entrado
  assert.equal(f.cierre, 150000); // a fin de mes sí cuenta
  // Repetir semana cruzando el año 9999 no crea días que se pierdan al recargar.
  const st3 = emptyState();
  assert.equal(repeatShiftWeeks(st3, { id: 'x', date: '9999-12-25', type: 'previsto', start: '09:00', end: '17:00' }, 2).length, 0);
  assert.equal(prevPeriod('0001-01'), '0000-12');
});

test('auditoría 2: importación suelta referencias corruptas sin tocar el dinero', () => {
  const st = importBackup(JSON.stringify({
    accounts: [{ id: 'banco', name: 'Banco' }],
    movements: [
      { id: 'm1', date: '2026-12-01', kind: 'ingreso', amountCents: 100, accountId: 'banco' },
      { id: 'm2', date: '2026-12-01', kind: 'gasto', amountCents: 100, accountId: 'banco', link: { type: 'recurring', id: 'r', period: '2026-13' } },
    ],
    scheduled: [{ id: 's', name: 'X', amountCents: 999, date: '2026-12-01', kind: 'gasto', accountId: 'banco', paidMovementId: 'm1' }],
    recurring: [{ id: 'r', name: 'Y', amountCents: 100, day: 1, kind: 'gasto', accountId: 'banco' }],
  }));
  assert.equal(st.scheduled[0].paidMovementId, null); // gasto no se apunta con un ingreso
  assert.deepEqual(st.recurring[0].paidPeriods, {}); // periodo 2026-13 no existe
  assert.equal(st.movements.length, 2); // el dinero se queda
  // Sin tipo en la copia, el tipo se aprende del movimiento enlazado.
  const imp2 = importBackup(JSON.stringify({
    accounts: [{ id: 'banco', name: 'Banco' }],
    movements: [{ id: 'm', date: '2026-12-01', kind: 'ingreso', amountCents: 100, accountId: 'banco' }],
    scheduled: [{ id: 's', name: 'Extra', amountCents: 100, date: '2026-12-01', accountId: 'banco', paidMovementId: 'm' }],
  }));
  assert.equal(imp2.scheduled[0].paidMovementId, 'm');
  assert.equal(imp2.scheduled[0].kind, 'ingreso');
  // Cuenta con saldo no se borra perdiendo el dinero.
  const st2 = emptyState();
  st2.accounts.push({ id: 'h', name: 'Hucha', type: 'otra', openingCents: 50000, openingDate: '2026-12-01', openingBaselineCents: 0, confirmed: true });
  assert.match(accountDeleteBlocker(st2, 'h'), /saldo/);
});

import { accountDeleteBlocker, unpayRecurring as unpayR2, prevPeriod } from '../model.js';

import { parseEUR as parseEUR3, fmtEUR, deleteAccount as deleteAccount3, daysInMonth } from '../model.js';

test('auditoría 3: mixto con una sola cuenta no pierde una pata al recargar', () => {
  const st = emptyState();
  st.accounts = st.accounts.filter(a => a.id === 'efectivo'); // borró Banco a cero
  upsertBote(st, { date: '2026-12-12', amountCents: 6000, method: 'mixto', cashCents: 2500 });
  assert.equal(accountBalance(st, cashAccount(st)), 6000);
  assert.equal(st.movements.length, 1);
  const restored = importBackup(exportBackup(st));
  assert.equal(accountBalance(restored, cashAccount(restored)), 6000);
  const norm = normalizeState(JSON.parse(JSON.stringify(st)));
  assert.equal(accountBalance(norm, cashAccount(norm)), 6000);
  // Copia antigua con las dos patas en la misma cuenta tampoco pierde dinero.
  const old = importBackup(JSON.stringify({
    accounts: [{ id: 'efectivo', name: 'Efectivo', type: 'efectivo' }],
    movements: [
      { id: 'm1', date: '2026-12-12', kind: 'ingreso', amountCents: 3000, accountId: 'efectivo', category: 'Bote', note: 'Bote · Efectivo', link: { type: 'bote', id: 'b1' } },
      { id: 'm2', date: '2026-12-12', kind: 'ingreso', amountCents: 3000, accountId: 'efectivo', category: 'Bote', note: 'Bote · Tarjeta', link: { type: 'bote', id: 'b1' } },
    ],
    bote: [{ id: 'b1', date: '2026-12-12', amountCents: 6000, method: 'mixto', cashCents: 3000, movementIds: ['m1', 'm2'] }],
  }));
  assert.equal(accountBalance(old, cashAccount(old)), 6000);
});

test('auditoría 3: pendiente movido de día y cobrado entra; pendiente nunca histórico', () => {
  const st = emptyState();
  upsertBote(st, { date: '2026-12-08', amountCents: 0, status: 'pendiente' }, { historical: true });
  assert.equal(st.bote[0].historical, false);
  const existing = st.bote[0];
  const historical = existing.status !== 'pendiente' && !!existing.historical;
  deleteBote(st, '2026-12-08');
  upsertBote(st, { date: '2026-12-09', amountCents: 6000, status: 'cobrado' }, { historical });
  assert.equal(accountBalance(st, cashAccount(st)), 6000);
  // Cobrado -> pendiente -> cobrado en cadena larga tampoco duplica.
  upsertBote(st, { date: '2026-12-09', amountCents: 6000, status: 'pendiente' });
  assert.equal(accountBalance(st, cashAccount(st)), 0);
  upsertBote(st, { date: '2026-12-09', amountCents: 6500, status: 'cobrado', method: 'mixto', cashCents: 2000 });
  assert.equal(accountBalance(st, cashAccount(st)), 2000);
  assert.equal(accountBalance(st, bankAccount(st)), 4500);
  deleteBote(st, '2026-12-09');
  assert.equal(st.movements.length, 0);
});

test('auditoría 3: importación con todo inválido se rechaza; formatos de Argent se leen', () => {
  for (const bad of ['{"accounts":[null]}', '{"movements":[{"date":"mal"}]}',
    '{"bote":[{"date":"2026-13-01"}]}', '{"shifts":[42]}',
    '{"version":99,"data":{"movements":[{"date":"2026-12-01","amountCents":100}]}}'])
    assert.throws(() => importBackup(bad));
  const st = importBackup(JSON.stringify({
    accounts: [{ id: 1, name: 'Efectivo' }, { id: 2, name: 'Banco' }],
    movements: [
      { id: 'a', date: '2026-12-01T10:00:00', kind: 'ingreso', amountCents: '4500', accountId: 1 },
      { id: 'b', date: '2026-12-02', kind: 'gasto', amount: '12,50', accountId: 2 },
    ],
    recurring: [{ id: 'r', name: 'X', amountCents: 100, day: '5', accountId: 2, createdAt: '2026-12-01T00:00:00' }],
    shifts: [{ date: '2026-12-03', type: 'descanso', start: '09:00', end: '17:00' }],
    bote: [{ date: '2026-12-04', amountCents: 1000, status: 'sin cobrar' }],
    hora: [{ date: '2026-12-01', minutes: '-60' }],
  }));
  assert.deepEqual(st.movements.map(m => m.amountCents), [4500, 1250]);
  assert.equal(st.recurring[0].day, 5);
  assert.equal(st.recurring[0].createdAt, '2026-12-01');
  assert.equal(st.shifts.find(s => s.date === '2026-12-03').type, 'libre');
  assert.equal(st.shifts.find(s => s.date === '2026-12-03').start, null); // libre sin horario
  assert.equal(st.bote[0].status, 'pendiente');
  assert.equal(hoursBankMinutes(st), -60);
  // Fecha de bote duplicada: el cobrado gana al pendiente vacío.
  const dup = importBackup(JSON.stringify({
    accounts: [{ id: 'efectivo', name: 'Efectivo' }],
    movements: [{ id: 'm2', date: '2026-12-01', kind: 'ingreso', amountCents: 6000, accountId: 'efectivo', link: { type: 'bote', id: 'b2' } }],
    bote: [{ id: 'b1', date: '2026-12-01', amountCents: 0, status: 'pendiente' },
           { id: 'b2', date: '2026-12-01', amountCents: 6000, status: 'cobrado', movementIds: ['m2'] }],
  }));
  assert.equal(accountBalance(dup, cashAccount(dup)), 6000);
});

test('auditoría 3: años límite, extremos y bote pendiente en el cierre', () => {
  assert.equal(prevPeriod('0000-01'), '-0001-12');
  assert.equal(daysInMonth(2028, 2), 29);
  assert.equal(daysInMonth(2100, 2), 28);
  assert.equal(daysInMonth(2000, 2), 29);
  assert.equal(parseEUR3(1e21), null);
  assert.equal(fmtEUR(Infinity), fmtEUR(0));
  const st = emptyState();
  adjustAccount(st, 'banco', 100000, '2026-12-01');
  upsertBote(st, { date: '2026-12-10', amountCents: 9000, status: 'pendiente' });
  const f = forecast(st, '2026-12-10');
  assert.equal(f.puedesGastar, 100000); // aún no ha entrado
  assert.equal(f.pendingBoteCents, 9000);
  assert.equal(f.cierre, 109000); // a fin de mes sí cuenta
  // Restaurar vacaciones al borrar el bote no hereda el horario del turno.
  const st2 = emptyState();
  st2.shifts.push({ id: 'v', date: '2027-01-05', type: 'vacaciones', start: null, end: null, note: '' });
  upsertBote(st2, { date: '2027-01-05', amountCents: 1000 });
  Object.assign(st2.shifts[0], { start: '09:00', end: '17:00', shiftMode: 'partido', start2: '19:00', end2: '23:00', breakMinutes: 30 });
  deleteBote(st2, '2027-01-05');
  assert.equal(st2.shifts[0].type, 'vacaciones');
  assert.equal(st2.shifts[0].start, null);
  assert.equal(st2.shifts[0].shiftMode, 'seguido');
  // Dos cuentas Efectivo: la segunda sí se puede borrar si está a cero.
  const st3 = importBackup(JSON.stringify({
    accounts: [{ id: 'e1', name: 'Efectivo', type: 'efectivo' }, { id: 'e2', name: 'Caja', type: 'cash' }, { id: 'b', name: 'Banco' }],
    movements: [{ id: 'm', date: '2026-12-01', kind: 'ingreso', amountCents: 100, accountId: 'b' }],
  }));
  deleteAccount3(st3, 'e2');
  assert.ok(!st3.accounts.some(a => a.id === 'e2'));
  assert.throws(() => deleteAccount3(st3, 'e1'), /Efectivo/);
});

import {
  PROFILE, LIMITS, SCHEMA_VERSION, uid, HOLIDAYS, HOLIDAYS_2027, HOLIDAY_YEARS_LOADED,
  holidayName, holidaysForYear, assertInvariants, setBoteIncome, recurringStartPeriod,
  isRecurringPeriod, allPaymentsForMonth, vacUsedCount, categorySummary,
  renameCategory, deleteCategoryReassign,
} from '../model.js';

test('perfil, límites, esquema y uid con crypto', () => {
  assert.equal(PROFILE.vacationDays, 49);
  assert.equal(LIMITS.MAX_CENTS, 99999999999);
  assert.equal(SCHEMA_VERSION, 2);
  const st = emptyState();
  assert.equal(st.schemaVersion, 2);
  assert.equal(st.settings.vacationDays, 0);
  assert.equal(st.settings.vacationCountMode, 'naturales');
  assert.equal(st.settings.municipality, '');
  assert.deepEqual(st.settings.localHolidays, {});
  assert.match(uid(), /^[0-9a-f-]{36}$/);
  assert.notEqual(uid(), uid());
});

test('festivos por reglas 2026-2030, sin locales hardcodeados', () => {
  assert.deepEqual([...HOLIDAY_YEARS_LOADED], [2026, 2027, 2028, 2029, 2030]);
  assert.equal(HOLIDAYS_2027, HOLIDAYS[2027]);
  assert.equal(holidayName('2026-06-24'), 'San Juan'); // 2026 sí
  assert.equal(holidayName('2027-06-24'), null); // 2027 no
  assert.equal(holidayName('2027-11-15'), null); // Benidorm ya no va hardcodeado
  assert.equal(holidayName('2027-03-19'), 'San José');
  assert.equal(holidayName('2027-03-26'), 'Viernes Santo');
  assert.equal(holidayName('2027-03-29'), 'Lunes de Pascua');
  assert.equal(holidayName('2027-10-09'), 'Día de la Comunidad Valenciana');
  assert.equal(holidayName('2028-04-14'), 'Viernes Santo');
  assert.equal(holidayName('2030-04-22'), 'Lunes de Pascua');
  for (const y of HOLIDAY_YEARS_LOADED) assert.equal(Object.keys(HOLIDAYS[y]).length, 12);
  const settings = { localHolidays: { '2027-11-15': 'Fiestas de Benidorm', '2027-03-19': '' } };
  assert.equal(holidayName('2027-11-15', settings), 'Fiestas de Benidorm');
  assert.equal(holidayName('2027-03-19', settings), null); // local vacío suprime
  const y2027 = holidaysForYear(2027, settings);
  assert.equal(y2027['2027-11-15'], 'Fiestas de Benidorm');
  assert.equal(y2027['2027-03-19'], undefined);
  assert.equal(holidayName('no-es-fecha'), null);
});

test('bote incomeOff: no cuenta en el mes y setBoteIncome crea/quita patas', () => {
  const st = emptyState();
  st.settings.boteIncome = false;
  upsertBote(st, { date: '2026-12-12', amountCents: 4500 });
  assert.equal(st.bote[0].incomeOff, true);
  assert.equal(accountBalance(st, cashAccount(st)), 0);
  st.settings.boteIncome = true; // encender a secas no lo convierte en ingreso
  assert.equal(monthSummary(st, '2026-12').entra, 0);
  // Histórico importado: cuenta como ingreso del mes, nunca recibe patas.
  const imp = importBackup(JSON.stringify({ bote: [{ date: '2026-02-08', amountCents: 12700 }] }));
  assert.equal(imp.bote[0].incomeOff, false);
  assert.equal(monthSummary(imp, '2026-02').entra, 12700);
  assert.equal(setBoteIncome(imp, true, true).created, 0);
  assert.equal(accountBalance(imp, cashAccount(imp)), 0);
  // Aplicar a los existentes crea las patas una sola vez.
  assert.deepEqual(setBoteIncome(st, true, true), { enabled: true, created: 1, removed: 0 });
  assert.equal(accountBalance(st, cashAccount(st)), 4500);
  assert.equal(monthSummary(st, '2026-12').entra, 4500);
  assert.equal(setBoteIncome(st, true, true).created, 0); // sin duplicar
  assert.equal(st.movements.length, 1);
  // Apagar aplicando quita las patas y vuelve a incomeOff.
  assert.deepEqual(setBoteIncome(st, false, true), { enabled: false, created: 0, removed: 1 });
  assert.equal(accountBalance(st, cashAccount(st)), 0);
  assert.equal(st.bote[0].incomeOff, true);
  assert.equal(monthSummary(st, '2026-12').entra, 0);
  // Sin applyExisting no se toca lo apuntado.
  setBoteIncome(st, true, true);
  setBoteIncome(st, false, false);
  assert.equal(accountBalance(st, cashAccount(st)), 4500);
  // Ida y vuelta de copia conserva incomeOff.
  setBoteIncome(st, false, true);
  const restored = importBackup(exportBackup(st));
  assert.equal(restored.bote[0].incomeOff, true);
  assert.equal(monthSummary(restored, '2026-12').entra, 0);
  assert.deepEqual(assertInvariants(restored), []);
});

test('pagos cada N meses: ancla, pendientes, previsión y mes completo', () => {
  const st = emptyState();
  st.recurring.push({ id: 'seg', name: 'Seguro', amountCents: 30000, day: 10, kind: 'gasto',
    accountId: 'banco', category: 'Transporte', createdAt: '2026-10-01', endDate: null,
    everyMonths: 3, anchorPeriod: '2026-10', paidPeriods: {} });
  assert.equal(recurringStartPeriod(st.recurring[0], '2027-05-20'), '2026-10');
  assert.equal(isRecurringPeriod(st.recurring[0], '2027-01'), true);
  assert.equal(isRecurringPeriod(st.recurring[0], '2027-02'), false);
  assert.deepEqual(pendingPayments(st, '2027-05-20').map(p => p.period),
    ['2026-10', '2027-01', '2027-04']);
  assert.equal(allPaymentsForMonth(st, '2026-11', '2026-11-01').length, 0);
  assert.equal(allPaymentsForMonth(st, '2027-01', '2026-12-01')[0].status, 'pendiente');
  // La previsión solo descuenta los meses que tocan.
  adjustAccount(st, 'banco', 100000, '2026-10-01');
  assert.equal(forecast(st, '2026-11-20').pendingCents, 30000); // solo octubre vencido
  // Apuntar fuera de ciclo se rechaza; con importe distinto, ese mes manda.
  assert.throws(() => payRecurring(st, 'seg', '2026-11'), /no toca/);
  payRecurring(st, 'seg', '2026-10', 31500);
  assert.equal(st.movements[0].amountCents, 31500);
  assert.equal(allPaymentsForMonth(st, '2026-10', '2026-11-01')[0].amountCents, 31500);
  assert.throws(() => payRecurring(st, 'seg', '2027-01', -1), /Importe/);
  assert.throws(() => payRecurring(st, 'seg', '2027-01', 1.5), /Importe/);
  // everyMonths y ancla sobreviven a la copia; valores raros caen a mensual.
  const restored = importBackup(exportBackup(st));
  assert.equal(restored.recurring[0].everyMonths, 3);
  assert.equal(restored.recurring[0].anchorPeriod, '2026-10');
  const raro = importBackup(JSON.stringify({ recurring: [
    { id: 'x', name: 'X', amountCents: 100, day: 1, accountId: 'banco', every_months: 4 }] }));
  assert.equal(raro.recurring[0].everyMonths, 1);
  assert.deepEqual(assertInvariants(st), []);
});

test('vacaciones siempre naturales (v259) y categorías del mes', () => {
  const st = emptyState();
  // 2027-01-01 viernes festivo, 02 sábado, 03 domingo, 04 lunes, 05 martes.
  for (const d of ['2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05'])
    st.shifts.push({ id: d, date: d, type: 'vacaciones', start: null, end: null, note: '' });
  assert.equal(vacUsedCount(st, 2027), 5);
  st.settings.vacationCountMode = 'laborables'; // ajuste viejo: ya no manda
  assert.equal(vacUsedCount(st, 2027), 5);
  st.settings.localHolidays = { '2027-01-04': 'Fiesta local' };
  assert.equal(vacUsedCount(st, 2027), 5); // finde y festivos cuentan
  st.movements.push(
    { id: 'a', date: '2026-12-03', kind: 'gasto', amountCents: 3000, accountId: 'banco', category: 'Comida', link: null },
    { id: 'b', date: '2026-12-04', kind: 'gasto', amountCents: 1000, accountId: 'banco', category: 'Comida', link: null },
    { id: 'c', date: '2026-12-05', kind: 'gasto', amountCents: 5000, accountId: 'banco', category: 'Ocio', link: null },
    { id: 'd', date: '2026-12-06', kind: 'ingreso', amountCents: 100000, accountId: 'banco', category: 'Nómina', link: null });
  st.recurring.push({ id: 'r', name: 'Cine', amountCents: 1200, day: 9, kind: 'gasto',
    accountId: 'banco', category: 'Ocio', createdAt: '2026-12-01', paidPeriods: {} });
  assert.deepEqual(categorySummary(st, '2026-12', 'gasto').map(r => [r.category, r.totalCents, r.count]),
    [['Ocio', 5000, 1], ['Comida', 4000, 2]]);
  const ren = renameCategory(st, 'gasto', 'Comida', 'Restaurantes');
  assert.equal(ren.renamed, 2);
  assert.ok(st.categories.gasto.includes('Restaurantes'));
  assert.equal(categorySummary(st, '2026-12', 'gasto')[0].category, 'Ocio');
  // Renombrar a una existente fusiona también el pago fijo.
  const merged = renameCategory(st, 'gasto', 'Ocio', 'Restaurantes');
  assert.equal(merged.merged, true);
  assert.equal(st.recurring[0].category, 'Restaurantes');
  assert.equal(categorySummary(st, '2026-12', 'gasto')[0].totalCents, 9000);
  // Borrar reasigna al destino, nunca deja huérfanos.
  const del = deleteCategoryReassign(st, 'gasto', 'Restaurantes');
  assert.equal(del.target, 'Otros');
  assert.ok(st.movements.filter(m => m.kind === 'gasto').every(m => m.category === 'Otros'));
  assert.ok(!st.categories.gasto.includes('Restaurantes'));
  assert.throws(() => deleteCategoryReassign(st, 'gasto', 'Otros'), /destino/);
});

test('migración v1/Argent, futuro rechazado y ajustes nuevos preservados', () => {
  const old = importBackup(JSON.stringify({ app: 'Áine', version: 1, data: {
    accounts: [{ id: 'banco', name: 'Banco' }],
    shifts: [{ id: 'h', date: '2027-11-15', type: 'holiday' }],
    settings: { vacationDays: 49, municipality: 'Benidorm',
      localHolidays: { '2027-11-15': 'Fiestas de Benidorm', 'mal': 'X' },
      vacationCountMode: 'laborables' },
  } }));
  assert.equal(old.schemaVersion, 2);
  assert.equal(old.shifts[0].type, 'festivo'); // holiday no son vacaciones
  assert.equal(old.settings.municipality, 'Benidorm');
  assert.deepEqual(old.settings.localHolidays, { '2027-11-15': 'Fiestas de Benidorm' });
  assert.equal(old.settings.vacationCountMode, 'laborables');
  assert.equal(old.settings.vacationDays, 49);
  assert.throws(() => importBackup(JSON.stringify({ app: 'Áine', version: 3,
    data: { movements: [{ date: '2026-12-01', amountCents: 100 }] } })), /versión más nueva/);
  assert.throws(() => importBackup(JSON.stringify({ schemaVersion: 3,
    movements: [{ date: '2026-12-01', amountCents: 100 }] })), /versión más nueva/);
  const future = { schemaVersion: 99, movements: [{ id: 'x' }] };
  assert.equal(normalizeState(future), future); // cargar no vacía datos futuros
  const norm = normalizeState({ onboarded: true, settings: { municipality: 'Alicante' },
    accounts: [{ id: 'banco', name: 'Banco' }] });
  assert.equal(norm.settings.municipality, 'Alicante');
  assert.equal(norm.schemaVersion, 2);
});

test('assertInvariants no lanza y caza incoherencias; formatos finos', () => {
  assert.deepEqual(assertInvariants(emptyState()), []);
  assert.ok(assertInvariants(null).length);
  assert.ok(assertInvariants({}).length);
  const st = emptyState();
  upsertBote(st, { date: '2026-12-12', amountCents: 4500 });
  assert.deepEqual(assertInvariants(st), []);
  st.bote[0].amountCents = 9999; // patas ya no suman
  assert.ok(assertInvariants(st).some(p => /patas suman/.test(p)));
  st.movements.push({ id: st.movements[0].id, date: 'mal', kind: 'gasto',
    amountCents: -1, accountId: 'nadie', category: 'Otros' });
  const problems = assertInvariants(st);
  assert.ok(problems.some(p => /duplicado/.test(p)));
  assert.ok(problems.some(p => /cuenta desconocida/.test(p)));
  assert.equal(fmtEURCell(1250), '12,5\u00A0€'); // un decimal si el segundo es cero
  assert.equal(fmtEURCell(1200), '12\u00A0€');
  assert.equal(fmtEURCell(1205), '12,05\u00A0€');
  assert.equal(parseEUR(1.005), 101); // por texto, no por binario
  assert.equal(parseEUR(-1.005), -101);
  assert.equal(parseEUR(2.675), 268);
  assert.equal(parseEUR(0.004), 0);
  assert.equal(parseEUR(0.005), 1);
});

import { recurringStartPeriod as rsp2, totalBalance, yearStats, addDays } from '../model.js';

test('auditoría 4: patas descuadradas, compartidas y transferencia huérfana se reconcilian sin tocar el saldo', () => {
  // Patas que suman menos que el bote: manda el dinero en cuentas.
  const mismatch = importBackup(JSON.stringify({
    movements: [{ id: 'm1', date: '2026-01-05', kind: 'ingreso', amountCents: 3000, accountId: 'efectivo', category: 'Bote', link: { type: 'bote', id: 'b1' } }],
    bote: [{ id: 'b1', date: '2026-01-05', amountCents: 5000, status: 'cobrado', method: 'efectivo', movementIds: ['m1'] }],
  }));
  assert.equal(mismatch.bote[0].amountCents, 3000);
  assert.equal(totalBalance(mismatch), 3000);
  assert.equal(monthSummary(mismatch, '2026-01').entra, 3000);
  assert.deepEqual(assertInvariants(mismatch), []);
  // Bote a cero con pata: la pata queda como ingreso normal, no desaparece.
  const zero = importBackup(JSON.stringify({
    movements: [{ id: 'm1', date: '2026-01-05', kind: 'ingreso', amountCents: 5000, accountId: 'efectivo', category: 'Bote', link: { type: 'bote', id: 'b1' } }],
    bote: [{ id: 'b1', date: '2026-01-05', amountCents: 0, status: 'cobrado', movementIds: ['m1'] }],
  }));
  assert.equal(totalBalance(zero), 5000);
  assert.equal(zero.movements[0].link, null);
  assert.deepEqual(assertInvariants(zero), []);
  // Gasto enlazado como pata y de otro día: se suelta, el bote es histórico.
  const alien = importBackup(JSON.stringify({
    movements: [{ id: 'm1', date: '2026-02-05', kind: 'gasto', amountCents: 5000, accountId: 'banco', category: 'Bote', link: { type: 'bote', id: 'b1' } }],
    bote: [{ id: 'b1', date: '2026-01-05', amountCents: 5000, status: 'cobrado', method: 'efectivo', movementIds: ['m1'] }],
  }));
  assert.equal(alien.bote[0].historical, true);
  assert.equal(totalBalance(alien), -5000);
  assert.equal(monthSummary(alien, '2026-01').entra, 5000);
  assert.equal(monthSummary(alien, '2026-02').sale, 5000);
  // Un movimiento apuntando dos pagos: el segundo vuelve a pendiente y
  // desapuntar el primero ya no desapunta los dos.
  const shared = importBackup(JSON.stringify({
    movements: [{ id: 'm1', date: '2026-01-05', kind: 'gasto', amountCents: 1000, accountId: 'banco' }],
    recurring: [
      { id: 'r1', name: 'A', amountCents: 1000, day: 5, kind: 'gasto', accountId: 'banco', paidPeriods: { '2026-01': 'm1' } },
      { id: 'r2', name: 'B', amountCents: 1000, day: 5, kind: 'gasto', accountId: 'banco', paidPeriods: { '2026-01': 'm1' } },
    ],
    scheduled: [{ id: 's1', name: 'C', amountCents: 1000, date: '2026-01-05', kind: 'gasto', accountId: 'banco', paidMovementId: 'm1' }],
  }));
  assert.deepEqual(shared.recurring[0].paidPeriods, { '2026-01': 'm1' });
  assert.deepEqual(shared.recurring[1].paidPeriods, {});
  assert.equal(shared.scheduled[0].paidMovementId, null);
  assert.deepEqual(assertInvariants(shared), []);
  // Transferencia huérfana o descuadrada: cuenta en el mes, no se borra en pareja.
  const orphan = importBackup(JSON.stringify({ movements: [
    { id: 'm1', date: '2026-01-05', kind: 'gasto', amountCents: 5000, accountId: 'banco', category: 'Transferencia', link: { type: 'transfer', id: 't1' } },
  ] }));
  assert.equal(orphan.movements[0].link, null);
  assert.equal(monthSummary(orphan, '2026-01').sale, 5000);
  const uneven = importBackup(JSON.stringify({ movements: [
    { id: 'm1', date: '2026-01-05', kind: 'gasto', amountCents: 5000, accountId: 'banco', link: { type: 'transfer', id: 't1' } },
    { id: 'm2', date: '2026-01-05', kind: 'ingreso', amountCents: 3000, accountId: 'efectivo', link: { type: 'transfer', id: 't1' } },
  ] }));
  assert.ok(uneven.movements.every(m => m.link === null));
  assert.equal(totalBalance(uneven), -2000);
  assert.deepEqual(assertInvariants(uneven), []);
});

test('auditoría 4: años límite sin bucle, BOM y céntimos con decimales en texto', () => {
  const st = emptyState();
  st.recurring.push({ id: 'r', name: 'X', amountCents: 100, day: 31, kind: 'gasto',
    accountId: 'banco', createdAt: '9999-12-01', anchorPeriod: '9999-12', everyMonths: 1, paidPeriods: {} });
  // Antes: '10000-01' <= '9999-12' como texto y pendingPayments no terminaba.
  assert.deepEqual(pendingPayments(st, '9999-12-15').map(p => p.period), ['9999-12']);
  const st2 = emptyState();
  st2.recurring.push({ id: 'r', name: 'X', amountCents: 100, day: 5, kind: 'gasto',
    accountId: 'banco', everyMonths: 1, paidPeriods: {} });
  assert.equal(rsp2(st2.recurring[0], '0001-01-15'), '0001-01'); // nada del año 0000
  assert.deepEqual(allPaymentsForMonth(st2, '2026-13'), []);
  assert.equal(monthSummary(st2, '2026-13').entra, 0);
  const bom = importBackup('\uFEFF' + JSON.stringify({
    movements: [{ date: '2026-01-01', kind: 'gasto', amountCents: '1250.5', accountId: 'banco' }],
  }));
  assert.equal(bom.movements[0].amountCents, 1251);
  // Categorías con tope: una copia con 100.000 no llena el almacenamiento.
  const cats = importBackup(JSON.stringify({
    categories: { gasto: Array.from({ length: 5000 }, (_, i) => 'Cat ' + i), ingreso: [] },
    movements: [{ date: '2026-01-01', amountCents: 1 }],
  }));
  assert.ok(cats.categories.gasto.length <= 200);
});

test('auditoría 4: secuencia larga editar/mover/borrar/deshacer y recargar cuadra', () => {
  let st = emptyState(); st.onboarded = true;
  st.recurring.push({ id: 'r', name: 'Coche', amountCents: 32735, day: 5, kind: 'gasto',
    accountId: 'banco', category: 'Transporte', createdAt: '2026-01-01',
    anchorPeriod: '2026-01', everyMonths: 1, paidPeriods: {} });
  const undo = [];
  const snap = () => undo.push(JSON.stringify(st));
  snap(); upsertBote(st, { date: '2026-01-05', amountCents: 6000, method: 'mixto', cashCents: 2500 });
  snap(); payRecurring(st, 'r', '2026-01', 32000); // importe real distinto
  snap(); adjustAccount(st, 'banco', 111515, '2026-01-10');
  snap(); upsertBote(st, { date: '2026-01-05', amountCents: 6500, method: 'tarjeta' });
  snap(); deleteBote(st, '2026-01-05');
  assert.equal(accountBalance(st, cashAccount(st)), 0);
  st = JSON.parse(undo.pop()); // deshacer el borrado
  assert.equal(st.bote[0].amountCents, 6500);
  assert.deepEqual(assertInvariants(st), []);
  const before = totalBalance(st);
  st = normalizeState(JSON.parse(JSON.stringify(st))); // recargar no mueve un céntimo
  assert.equal(totalBalance(st), before);
  assert.deepEqual(assertInvariants(st), []);
  // Años de datos: total y año en una pasada, cifras exactas.
  const big = emptyState();
  for (let y = 2000; y < 2030; y++) for (let i = 0; i < 365; i++) {
    const d = addDays(y + '-01-01', i);
    big.bote.push({ id: 'b' + d, date: d, amountCents: 5000, status: 'cobrado', historical: true });
    big.movements.push({ id: 'm' + d, date: d, kind: 'ingreso', amountCents: 5000, accountId: 'efectivo', category: 'Bote' });
  }
  assert.equal(totalBalance(big, '2029-12-31'), 30 * 365 * 5000); // v252: a esa fecha, no hoy
  assert.equal(yearStats(big, 2026, '2026-12-31').totalCents, 365 * 5000); // v286: año cerrado explícito
  assert.equal(yearStats(big, 2026, '2026-12-31').months.reduce((s, m) => s + m.totalCents, 0), 365 * 5000);
});

import { fmtHours, MAX_CENTS } from '../model.js';

test('auditoría 5.1: bote pendiente con pata solo en movementId suelta el enlace y conserva el ingreso', () => {
  let st = importBackup(JSON.stringify({
    movements: [{ id: 'm1', date: '2026-12-08', kind: 'ingreso', amountCents: 6000, accountId: 'efectivo', category: 'Bote', link: { type: 'bote', id: 'b1' } }],
    bote: [{ id: 'b1', date: '2026-12-08', amountCents: 6000, status: 'pendiente', movementId: 'm1' }],
  }));
  assert.deepEqual(st.bote[0].movementIds, []);
  assert.equal(st.bote[0].movementId, null);
  assert.equal(st.movements.length, 1); // no se borra: ingreso normal
  assert.equal(st.movements[0].link, null);
  assert.equal(totalBalance(st), 6000);
  assert.equal(monthSummary(st, '2026-12').entra, 6000);
  assert.deepEqual(assertInvariants(st), []);
  // Ida y vuelta estable: el dinero no desaparece al reimportar.
  st = importBackup(exportBackup(st));
  st = importBackup(exportBackup(st));
  assert.equal(totalBalance(st), 6000);
  assert.equal(st.movements.length, 1);
  assert.equal(st.bote[0].status, 'pendiente');
});

test('auditoría 5.2: ids duplicados de bote/pagos/cuentas se desambiguan por fecha e importe', () => {
  const boteDup = importBackup(JSON.stringify({
    movements: [
      { id: 'm1', date: '2026-12-01', kind: 'ingreso', amountCents: 4500, accountId: 'efectivo', category: 'Bote', link: { type: 'bote', id: 'b1' } },
      { id: 'm2', date: '2026-12-02', kind: 'ingreso', amountCents: 6000, accountId: 'efectivo', category: 'Bote', link: { type: 'bote', id: 'b1' } }],
    bote: [{ id: 'b1', date: '2026-12-01', amountCents: 4500, status: 'cobrado' },
           { id: 'b1', date: '2026-12-02', amountCents: 6000, status: 'cobrado' }],
  }));
  assert.equal(totalBalance(boteDup), 10500);
  assert.equal(monthSummary(boteDup, '2026-12').entra, 10500); // entra = saldo, sin doble conteo
  assert.deepEqual(boteDup.bote.map(b => b.movementIds), [['m1'], ['m2']]);
  assert.deepEqual(assertInvariants(boteDup), []);
  assert.equal(totalBalance(importBackup(exportBackup(boteDup))), 10500);

  const recDup = importBackup(JSON.stringify({
    movements: [
      { id: 'm1', date: '2026-12-05', kind: 'gasto', amountCents: 1000, accountId: 'banco', link: { type: 'recurring', id: 'r1', period: '2026-12' } },
      { id: 'm2', date: '2026-12-20', kind: 'gasto', amountCents: 2000, accountId: 'banco', link: { type: 'recurring', id: 'r1', period: '2026-12' } }],
    recurring: [
      { id: 'r1', name: 'A', amountCents: 1000, day: 5, kind: 'gasto', accountId: 'banco', createdAt: '2026-12-01', paidPeriods: { '2026-12': 'm1' } },
      { id: 'r1', name: 'B', amountCents: 2000, day: 20, kind: 'gasto', accountId: 'banco', createdAt: '2026-12-01', paidPeriods: { '2026-12': 'm1' } }],
  }));
  assert.equal(recDup.movements.length, 2);
  assert.deepEqual(recDup.recurring.map(r => r.paidPeriods), [{ '2026-12': 'm1' }, { '2026-12': 'm2' }]);
  assert.deepEqual(pendingPayments(recDup, '2026-12-21'), []); // el pagado no reaparece pendiente
  assert.deepEqual(assertInvariants(recDup), []);

  const schedDup = importBackup(JSON.stringify({
    movements: [
      { id: 'm1', date: '2026-12-05', kind: 'gasto', amountCents: 1000, accountId: 'banco', link: { type: 'scheduled', id: 's1' } },
      { id: 'm2', date: '2026-12-20', kind: 'gasto', amountCents: 2000, accountId: 'banco', link: { type: 'scheduled', id: 's1' } }],
    scheduled: [
      { id: 's1', name: 'A', amountCents: 1000, date: '2026-12-05', kind: 'gasto', accountId: 'banco', paidMovementId: 'm1' },
      { id: 's1', name: 'B', amountCents: 2000, date: '2026-12-20', kind: 'gasto', accountId: 'banco', paidMovementId: 'm1' }],
  }));
  assert.equal(schedDup.movements.length, 2);
  assert.deepEqual(schedDup.scheduled.map(p => p.paidMovementId), ['m1', 'm2']);
  assert.deepEqual(pendingPayments(schedDup, '2026-12-21'), []);
  assert.deepEqual(assertInvariants(schedDup), []);

  const accDup = importBackup(JSON.stringify({
    accounts: [{ id: 'a1', name: 'Efectivo', type: 'efectivo' }, { id: 'a1', name: 'Banco', type: 'banco' }],
    movements: [
      { id: 'm1', date: '2026-12-01', kind: 'ingreso', amountCents: 4500, accountId: 'a1', category: 'Bote', note: 'Bote · Efectivo', link: { type: 'bote', id: 'b1' } },
      { id: 'm2', date: '2026-12-01', kind: 'ingreso', amountCents: 3500, accountId: 'a1', category: 'Bote', note: 'Bote · Tarjeta', link: { type: 'bote', id: 'b1' } }],
    bote: [{ id: 'b1', date: '2026-12-01', amountCents: 8000, status: 'cobrado', method: 'mixto', cashCents: 4500, cardCents: 3500, movementIds: ['m1', 'm2'] }],
  }));
  assert.equal(accountBalance(accDup, cashAccount(accDup)), 4500);
  assert.equal(accountBalance(accDup, bankAccount(accDup)), 3500);
  assert.equal(monthSummary(accDup, '2026-12').entra, totalBalance(accDup));
  assert.deepEqual(assertInvariants(accDup), []);
});

test('auditoría 5.3: normalizeState enorme no vacía y colección no-lista se rechaza al importar', () => {
  const raw = emptyState(); raw.onboarded = true;
  raw.movements = Array.from({ length: 200001 }, (_, i) =>
    ({ id: 'm' + i, date: '2026-12-01', kind: 'gasto', amountCents: 1, accountId: 'banco' }));
  assert.equal(normalizeState(raw), raw); // estado propio intacto, no vacío
  assert.throws(() => importBackup(JSON.stringify(raw)), /demasiado grande/);
  for (const bad of [
    '{"movements":"perdidos","bote":[{"date":"2026-12-01","amountCents":100}]}',
    '{"bote":{},"movements":[{"date":"2026-12-01","amountCents":1}]}',
    '{"hora":42,"movements":[{"date":"2026-12-01","amountCents":1}]}',
    '{"categories":"Comida","movements":[{"date":"2026-12-01","amountCents":1}]}',
  ]) assert.throws(() => importBackup(bad), /no es una lista/);
});

test('auditoría 5.4: {"accounts":[{}]} es irreconocible', () => {
  assert.throws(() => importBackup('{"accounts":[{}]}'), /no parece/);
  assert.throws(() => importBackup('{"accounts":[{"foo":1}]}'), /no parece/);
  assert.throws(() => importBackup('{"accounts":[null,{}]}'), /no parece/);
  assert.ok(importBackup('{"accounts":[{"name":"Banco"}]}').accounts.length >= 2);
});

test('auditoría 5.5: numéricos en texto se parsean en la unidad de su campo', () => {
  const st = importBackup(JSON.stringify({
    accounts: [
      { id: 'efectivo', name: 'Efectivo', type: 'efectivo', openingCents: '10000', openingDate: '2026-12-01', openingBaselineCents: '3000' },
      { id: 'banco', name: 'Banco', type: 'banco' }],
    movements: [{ id: 'm1', date: '2026-12-01', kind: 'ingreso', amountCents: '12,50', accountId: 'banco' }],
    bote: [{ id: 'b1', date: '2026-12-02', amountCents: 6000, status: 'cobrado', method: 'mixto', cashCents: '2500', cardCents: '3500' }],
    hora: [{ date: '2026-12-01', hours: '2' }, { date: '2026-12-02', horas: '1,5' }],
    settings: { salaryCents: '145000' },
  }));
  assert.equal(st.accounts[0].openingBaselineCents, 3000);
  assert.equal(st.movements[0].amountCents, 13); // 12,50 céntimos, mitad alejándose del cero
  assert.deepEqual([st.bote[0].cashCents, st.bote[0].cardCents], [2500, 3500]);
  assert.deepEqual(st.hora.map(h => h.minutes), [120, 90]);
  assert.equal(st.settings.salaryCents, 145000);
});

test('auditoría 5.6: método y reparto reflejan las cuentas reales; editar la nota no mueve dinero', () => {
  const st = importBackup(JSON.stringify({
    accounts: [{ id: 'efectivo', name: 'Efectivo', type: 'efectivo' },
               { id: 'banco', name: 'Banco', type: 'banco' },
               { id: 'tarj', name: 'Mi tarjeta', type: 'tarjeta' }],
    movements: [{ id: 'm1', date: '2026-12-01', kind: 'ingreso', amountCents: 6000, accountId: 'tarj', category: 'Bote', link: { type: 'bote', id: 'b1' } }],
    bote: [{ id: 'b1', date: '2026-12-01', amountCents: 6000, status: 'cobrado', method: 'efectivo', cashCents: 6000, cardCents: 0, movementIds: ['m1'] }],
  }));
  assert.equal(st.bote[0].method, 'tarjeta');
  assert.deepEqual([st.bote[0].cashCents, st.bote[0].cardCents], [0, 6000]);
  const b = st.bote[0];
  upsertBote(st, { date: b.date, amountCents: b.amountCents, status: 'cobrado', note: 'solo nota', method: b.method, cashCents: b.cashCents, cardCents: b.cardCents });
  assert.deepEqual(st.accounts.map(a => accountBalance(st, a)), [0, 0, 6000]); // sigue en Tarjeta
  assert.deepEqual(assertInvariants(st), []);
});

test('auditoría 5.7: categorías duplicadas por mayúsculas/acentos se deduplican', () => {
  assert.deepEqual(
    normalizeCategories({ gasto: ['Comida', 'COMIDA', 'cómoda', 'Comoda', 'Otros', 'otros'], ingreso: ['Nómina', 'nomina'] }),
    { gasto: ['Comida', 'cómoda', 'Otros'], ingreso: ['Nómina'] });
  const st = importBackup(JSON.stringify({
    categories: { gasto: ['Comida', 'COMIDA'], ingreso: ['Nómina', 'nomina'] },
    movements: [
      { id: 'm1', date: '2026-12-01', kind: 'gasto', amountCents: 100, accountId: 'banco', category: 'COMIDA' },
      { id: 'm2', date: '2026-12-02', kind: 'gasto', amountCents: 200, accountId: 'banco', category: 'comida' }],
  }));
  assert.deepEqual(st.categories, { gasto: ['Comida'], ingreso: ['Nómina'] });
  assert.deepEqual(categorySummary(st, '2026-12', 'gasto').map(r => [r.category, r.totalCents]),
    [['Comida', 300]]);
  assert.deepEqual(assertInvariants(st), []);
});

test('auditoría 5.8: tope en payScheduled, tipo inválido en payRecurring y nota del bote a 500', () => {
  const st = emptyState();
  st.scheduled.push({ id: 's', name: 'X', amountCents: MAX_CENTS + 1, date: '2026-12-01', kind: 'gasto', accountId: 'banco', paidMovementId: null });
  assert.throws(() => payScheduled(st, 's'), /Importe del pago no válido/);
  st.scheduled[0].amountCents = MAX_CENTS;
  assert.equal(payScheduled(st, 's').amountCents, MAX_CENTS);
  st.recurring.push({ id: 'r', name: 'Y', amountCents: 100, day: 5, kind: 'banana', accountId: 'banco', createdAt: '2026-12-01', paidPeriods: {} });
  assert.throws(() => payRecurring(st, 'r', '2026-12'), /Tipo de pago no válido/);
  st.recurring[0].kind = ' Ingreso '; // variante conocida: se normaliza
  assert.equal(payRecurring(st, 'r', '2026-12').kind, 'ingreso');
  const b = upsertBote(st, { date: '2026-12-12', amountCents: 100, note: 'x'.repeat(900) });
  assert.equal(b.note.length, 500);
});

test('auditoría 5.9: allPaymentsForMonth y yearStats toleran filas sin fecha', () => {
  const st = emptyState();
  st.scheduled.push({ id: 's', name: 'X', amountCents: 100, kind: 'gasto', accountId: 'banco', paidMovementId: null });
  st.recurring.push({ id: 'r', name: 'R', amountCents: 100, day: 5, kind: 'gasto', accountId: 'banco', createdAt: 123, paidPeriods: {} });
  st.bote.push(null, { id: 'b', amountCents: 100, status: 'cobrado' },
    { id: 'b2', date: '2026-12-01', amountCents: 4500, status: 'cobrado' });
  assert.deepEqual(allPaymentsForMonth(st, '2026-12', '2026-12-10').map(p => [p.type, p.date]),
    [['recurring', '2026-12-05']]);
  assert.equal(yearStats(st, 2026).totalCents, 4500);
});

test('auditoría 5.10: sin cero negativo en importes ni horas', () => {
  assert.equal(fmtEURCell(-0), '0\u00A0€');
  assert.equal(fmtEUR(-0), fmtEUR(0));
  assert.equal(fmtHours(-0.4), '0 h');
  assert.equal(fmtHours(-0.5), '−0:01 h');
  assert.equal(fmtHours(0), '0 h');
});

test('copia real de Argent: settings como tabla de una fila y campos propios', () => {
  const st = importBackup(JSON.stringify({
    version: 2,
    accounts: [
      { id: 1, name: 'Efectivo', kind: 'efectivo', openingCents: 0, openingDate: null },
      { id: 2, name: 'Banco', kind: 'banco', openingCents: 111515, openingDate: '2026-12-10' }],
    movements: [
      { id: 11, date: '2026-11-30', kind: 'ingreso', amountCents: 143238, accountId: 2, toAccountId: null, category: 'Nómina', note: 'Nómina', boteEntryId: null, recurringId: null, recurringPeriod: null },
      { id: 12, date: '2026-12-05', kind: 'gasto', amountCents: 32735, accountId: 2, toAccountId: null, category: 'Transporte', note: 'Coche', boteEntryId: null, recurringId: 1, recurringPeriod: '2026-12' }],
    bote: [{ id: 1, date: '2026-12-07', amountCents: 5890, note: '', method: 'efectivo', status: 'cobrado', movementId: null }],
    horas: [{ id: 1, date: '2026-12-08', minutes: -60, concept: 'Hora debida del martes', note: '' }],
    shifts: [
      { id: 1, date: '2026-12-07', kind: 'seguido', autoFromBote: 0, planned: 0, start1: '17:00', end1: '01:00', start2: '', end2: '', breakMinutes: 0, note: '' },
      { id: 2, date: '2026-12-12', kind: 'seguido', autoFromBote: 0, planned: 1, start1: '09:00', end1: '17:00', start2: '', end2: '', breakMinutes: 0, note: '' },
      { id: 3, date: '2027-01-04', kind: 'vacaciones', autoFromBote: 0, planned: 0, start1: '', end1: '', start2: '', end2: '', breakMinutes: 0, note: 'Vacaciones 2027' }],
    recurring: [{ id: 1, name: 'Coche', amountCents: 32735, kind: 'gasto', dayOfMonth: 5, accountId: 2, category: 'Transporte', endsOn: null, createdAt: 1796908775580 }],
    scheduled: [{ id: 1, name: 'Taller', date: '2026-12-31', amountCents: 12113, kind: 'gasto', accountId: 2, category: '', paidMovementId: null }],
    categories: [{ id: 1, name: 'Transporte', kind: 'gasto' }, { id: 2, name: 'Nómina', kind: 'ingreso' }],
    settings: [{ id: 1, refMinutesPerDay: 480, salaryNetCents: null, boteCountsAsIncome: 1, vacationDaysYear: 49 }],
  }));
  assert.equal(accountBalance(st, bankAccount(st)), 111515);
  assert.equal(st.bote[0].amountCents, 5890);
  assert.equal(hoursBankMinutes(st), -60);
  assert.equal(vacUsedCount(st, 2027), 1);
  assert.equal(st.settings.workdayMinutes, 480);
  assert.equal(st.settings.vacationDays, 49);
  assert.equal(st.settings.boteIncome, true);
  assert.equal(st.settings.salaryCents, null);
  assert.equal(st.shifts.find(s => s.date === '2026-12-12').type, 'previsto');
  assert.deepEqual(st.recurring[0].paidPeriods, { '2026-12': '12' });
  assert.deepEqual(assertInvariants(st), []);
  // La forma tabla no afloja la validación: solo una fila objeto vale.
  for (const settings of [[], [{}, {}], ['x'], [null], 'x', 3])
    assert.throws(() => importBackup(JSON.stringify({
      accounts: [{ name: 'Banco' }], settings })), /«settings» no es un objeto/);
  const off = importBackup(JSON.stringify({
    accounts: [{ name: 'Banco' }],
    settings: [{ refMinutesPerDay: 420, salaryNetCents: 145000, boteCountsAsIncome: 0, vacationDaysYear: 30 }],
  }));
  assert.equal(off.settings.workdayMinutes, 420);
  assert.equal(off.settings.salaryCents, 145000);
  assert.equal(off.settings.boteIncome, false);
  assert.equal(off.settings.vacationDays, 30);
});

test('pasada cuenta/detalle: forecast sin bote-ingreso, colección dañada y enlaces', () => {
  const st = emptyState();
  st.onboarded = true;
  st.settings.boteIncome = false;
  upsertBote(st, { date: '2026-12-10', amountCents: 4000, status: 'pendiente', method: 'efectivo' });
  const f = forecast(st, '2026-12-11');
  assert.equal(f.pendingBoteCents, 0);
  assert.equal(f.projectedBote, 0);
  const salvaged = normalizeState({ onboarded: true,
    accounts: [{ id: 'efectivo', name: 'Efectivo', type: 'efectivo', openingCents: 5000, confirmed: true }],
    movements: 'corrupto', settings: { vacationDays: 30 } });
  assert.equal(salvaged.onboarded, true);
  assert.equal(salvaged.settings.vacationDays, 30);
  assert.equal(salvaged.accounts[0].openingCents, 5000);
});
