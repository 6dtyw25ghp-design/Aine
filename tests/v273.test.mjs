// v273: revisión exhaustiva, tanda datos — borrar pago suelta enlaces,
// bolsa sin futuro, media anual transcurrida, Lo que viene programado,
// freeDaysTarget conservado, CSV coma decimal, nómina como palabra y
// reimport del CSV propio con cuenta/categoría/transferencia.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import * as I from '../import-csv.js';
import { homeModel } from '../home-model.js';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v273-1 · borrar un pago suelta el enlace y Puedes gastar no cambia al recargar', () => {
  const st = M.emptyState();
  st.accounts.push({ id: 'excluida', name: 'Ahorro', type: 'otra', openingCents: 50000,
    openingDate: null, openingBaselineCents: 0, confirmed: true, excludeFromSpendable: true });
  M.adjustAccount(st, 'banco', 50000, '2026-12-01');
  st.scheduled.push({ id: 's1', name: 'Taller', amountCents: 12113, date: '2026-12-20',
    kind: 'gasto', accountId: 'excluida', category: 'Transporte', paidMovementId: null });
  M.payScheduled(st, 's1'); // apuntado por adelantado en cuenta excluida
  assert.equal(M.forecast(st, '2026-12-12').puedesGastar, 50000 - 12113);
  M.deletePayment(st, 'scheduled', 's1');
  assert.equal(st.scheduled.length, 0);
  assert.equal(st.movements.length, 1); // el movimiento se queda
  assert.equal(st.movements[0].link, null); // sin enlace a pago inexistente
  const enSesion = M.forecast(st, '2026-12-12').puedesGastar;
  const recargado = M.importBackup(M.exportBackup(st));
  assert.equal(enSesion, 50000);
  assert.equal(M.forecast(recargado, '2026-12-12').puedesGastar, enSesion);
  // Recurrente igual: meses apuntados quedan sueltos, no colgando.
  st.recurring.push({ id: 'r1', name: 'Coche', amountCents: 32735, day: 5, kind: 'gasto',
    accountId: 'banco', category: 'Transporte', createdAt: '2026-12-01', endDate: null, paidPeriods: {} });
  M.payRecurring(st, 'r1', '2026-12');
  M.deletePayment(st, 'recurring', 'r1');
  assert.equal(st.movements.filter(m => m.link).length, 0);
  assert.match(src('sheets-dinero.js'), /M\.deletePayment\(getState\(\), type, id\)/);
});

test('v273-2 · la bolsa de horas no suma turnos trabajados futuros', () => {
  const st = M.emptyState();
  st.shifts.push(
    { id: 'a', date: '2026-12-11', type: 'trabajado', start: '09:00', end: '19:00' },
    { id: 'b', date: '2026-12-12', type: 'trabajado', start: '09:00', end: '19:00' },
    { id: 'c', date: '2027-01-10', type: 'trabajado', start: '09:00', end: '19:00' });
  // Pasado y hoy cuentan (+120 cada uno); el futuro aún no.
  assert.equal(M.hoursBankMinutes(st, '2026-12-12'), 240);
  assert.equal(M.hoursBankMinutes(st, '2027-01-10'), 360);
  // La hoja de un día futuro nace «previsto» y repetir no confirma futuro.
  const dia = src('sheets-dia.js');
  assert.match(dia, /sh\?\.type \|\| \(date > today\(\) \? 'previsto' : 'trabajado'\)/);
  assert.match(dia, /rd > today\(\) && type === 'trabajado' \? 'previsto' : type/);
});

test('v273-3 · media anual sobre lo transcurrido; v304 totales solo hasta hoy', () => {
  const st = M.emptyState();
  st.movements.push(
    { id: 'm1', date: '2026-01-05', kind: 'ingreso', amountCents: 140000, accountId: 'banco', category: 'Nómina', note: 'Nómina', link: null },
    { id: 'm2', date: '2026-02-05', kind: 'ingreso', amountCents: 140000, accountId: 'banco', category: 'Nómina', note: 'Nómina', link: null },
    { id: 'm3', date: '2026-02-06', kind: 'gasto', amountCents: 50000, accountId: 'banco', category: 'Casa', note: '', link: null });
  const y = M.financialYearSummary(st, 2026, '2026-01-15');
  assert.equal(y.incomeCents, 140000); // v304: febrero aún no ha ocurrido
  assert.equal(y.expenseCents, 0);
  assert.equal(y.avgIncomeCents, 140000); // no 280000/1
  assert.equal(y.avgExpenseCents, 0);
  assert.equal(y.avgNetCents, 140000);
  const cerrado = M.financialYearSummary(st, 2026, '2027-01-15');
  assert.equal(cerrado.avgIncomeCents, Math.round(280000 / 12));
});

test('v273-4 · Lo que viene incluye el gasto programado que resta de Puedes gastar', () => {
  const st = M.emptyState();
  st.onboarded = true;
  M.adjustAccount(st, 'banco', 100000, '2026-12-01');
  st.movements.push({ id: 'p1', date: '2026-12-20', kind: 'gasto', amountCents: 12113,
    accountId: 'banco', category: 'Transporte', note: 'Taller programado', link: null });
  st.scheduled.push({ id: 's1', name: 'Dentista', amountCents: 13177, date: '2026-12-25',
    kind: 'gasto', accountId: 'banco', category: 'Salud', paidMovementId: null });
  const hm = homeModel(st, new Date('2026-12-12T10:00:00'));
  const prog = hm.coming.all.filter(x => x.group === 'programado');
  assert.equal(prog.length, 1);
  assert.equal(prog[0].name, 'Taller programado');
  assert.equal(prog[0].amountCents, 12113);
  assert.equal(prog[0].date, '2026-12-20');
  // Orden por fecha entre pago y programado; el siguiente es el programado.
  const fechas = hm.coming.all.filter(x => ['pago', 'programado'].includes(x.group)).map(x => x.date);
  assert.deepEqual(fechas, [...fechas].sort());
  assert.equal(hm.coming.nextPayment.date, '2026-12-20');
  assert.equal(hm.hero.puedesGastar, 100000 - 12113 - 13177);
});

test('v273-5 · freeDaysTarget sobrevive a normalizar/importar; defecto 95 intacto', () => {
  const json = JSON.stringify({ accounts: [{ id: 'banco', name: 'Banco' }], movements: [], settings: { freeDaysTarget: 100 } });
  assert.equal(M.importBackup(json).settings.freeDaysTarget, 100);
  const st = M.emptyState(); st.settings.freeDaysTarget = 100;
  assert.equal(M.importBackup(M.exportBackup(st)).settings.freeDaysTarget, 100);
  assert.equal(M.workYearSummary(M.importBackup(json), 2026, '2026-12-12').free.target, 100);
  for (const bad of [0, -5, 'abc', null]) {
    const s2 = M.importBackup(JSON.stringify({ accounts: [{ id: 'banco', name: 'Banco' }], settings: { freeDaysTarget: bad } }));
    assert.equal(s2.settings.freeDaysTarget, undefined, String(bad));
    assert.equal(M.workYearSummary(s2, 2026, '2026-12-12').free.target, 95);
  }
  assert.equal(M.importBackup(JSON.stringify({ accounts: [{ id: 'banco', name: 'Banco' }], settings: { freeDaysTarget: 9999 } }))
    .settings.freeDaysTarget, 366);
});

test('v273-6 · CSV: coma con 3 dígitos es decimal es-ES, no miles', () => {
  assert.equal(I.parseAmountCents('1,234'), null);
  assert.equal(I.parseAmountCents('0,005'), null);
  assert.equal(I.parseAmountCents('1.234'), 123400); // punto miles sigue válido
  assert.equal(I.parseAmountCents('1,234.56'), 123456);
  assert.equal(I.parseAmountCents('1.234,56'), 123456);
  assert.equal(I.parseAmountCents('12,34'), 1234);
});

test('v273-7 · nómina como palabra, no subcadena', () => {
  const st = M.emptyState();
  st.movements.push(
    { id: 'a', date: '2026-12-05', kind: 'ingreso', amountCents: 10000, accountId: 'banco', category: 'Otros ingresos', note: 'Nominación premio', link: null },
    { id: 'b', date: '2026-12-06', kind: 'ingreso', amountCents: 140000, accountId: 'banco', category: 'Otros ingresos', note: 'Nomina enero', link: null },
    { id: 'c', date: '2026-12-07', kind: 'ingreso', amountCents: 5000, accountId: 'banco', category: 'Nómina', note: '', link: null });
  const inc = M.incomeBreakdown(st, '2026-12');
  assert.equal(inc.nominaCents, 145000);
  assert.equal(inc.otrosCents, 10000);
  assert.equal(inc.totalCents, 155000);
});

test('v273-8 · reimport del CSV propio conserva cuenta, categoría y transferencia', () => {
  const st = M.emptyState();
  const csv = M.movementsCSV(Object.assign(M.emptyState(), {
    movements: [
      { id: 'x1', date: '2026-12-01', kind: 'gasto', amountCents: 2500, accountId: 'efectivo', category: 'Comida', note: 'Mercado', link: null },
      { id: 'x2', date: '2026-12-02', kind: 'gasto', amountCents: 10000, accountId: 'banco', category: 'Transferencia', note: 'Transferencia a Efectivo', link: { type: 'transfer', id: 't1' } },
      { id: 'x3', date: '2026-12-02', kind: 'ingreso', amountCents: 10000, accountId: 'efectivo', category: 'Transferencia', note: 'Transferencia de Banco', link: { type: 'transfer', id: 't1' } },
      { id: 'x4', date: '2026-12-05', kind: 'ingreso', amountCents: 140000, accountId: 'banco', category: 'Nómina', note: 'Nómina', link: null },
    ] }));
  const rows = I.parseCsv(csv);
  const { mapping } = I.guessMapping(rows);
  assert.ok(mapping.category >= 0 && mapping.account >= 0 && mapping.type >= 0);
  const prep = I.prepareImport(rows, mapping, st, 'banco', { positive: 'ingreso' });
  const res = I.applyImport(st, prep.items, 'banco', { keepBalance: false });
  assert.equal(res.added, 4);
  const comida = st.movements.find(m => m.note === 'Mercado');
  assert.equal(comida.accountId, 'efectivo');
  assert.equal(comida.category, 'Comida');
  const legs = st.movements.filter(m => m.link?.type === 'transfer');
  assert.equal(legs.length, 2);
  assert.equal(legs[0].link.id, legs[1].link.id);
  const ms = M.monthSummary(st, '2026-12');
  assert.equal(ms.entra, 140000); // la transferencia no infla Entra
  assert.equal(ms.sale, 2500); // ni Sale
  // Extracto de banco sin esas cabeceras: mapeo de siempre, sin roles nuevos.
  const bank = I.guessMapping(I.parseCsv('Fecha;Concepto;Importe\n01/12/2026;Mercado;-25,00'));
  assert.equal(bank.mapping.category, -1);
  assert.equal(bank.mapping.account, -1);
});

test('v273-9 · versión aine-v301', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v311'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v311$/m);
});
