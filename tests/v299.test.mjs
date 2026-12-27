// v299 · Tombstones por entrada: borrar presupuesto/categoría/festivo/
// omisión no resucita al sincronizar con un aparato viejo.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';

const clone = x => JSON.parse(JSON.stringify(x));
function baseState() {
  const st = M.emptyState();
  st.onboarded = true;
  st.settings.localHolidays = { '2027-01-06': 'Reyes', '2027-05-01': 'Trabajo' };
  st.settings.budgets = { gasto: { Comida: 30000, Ocio: 10000 }, ingreso: {} };
  st.categories.gasto = [...st.categories.gasto, 'Mascota'];
  st.recurring.push({ id: 'r1', name: 'Alquiler', kind: 'gasto',
    amountCents: 20000, day: 5, accountId: 'banco', category: 'Casa',
    everyMonths: 1, createdAt: '2026-10-01', paidPeriods: {},
    skippedPeriods: ['2026-11'] });
  M.stampStateChanges(M.emptyState(), st, 1000);
  return st;
}
const device = (base, at, edit) => {
  const st = clone(base);
  edit(st);
  M.stampStateChanges(base, st, at);
  return st;
};
const merge = (a, b) => M.mergeStates(clone(a), clone(b), 10000, { baseAt: 1500 });

test('v299 · A borra entradas y B viejo sincroniza: no resucitan', () => {
  const base = baseState();
  const a = device(base, 2000, st => {
    delete st.settings.localHolidays['2027-01-06'];
    delete st.settings.budgets.gasto.Comida;
    st.categories.gasto = st.categories.gasto.filter(c => c !== 'Mascota');
    M.unskipRecurring(st, 'r1', '2026-11');
  });
  for (const r of [merge(a, base), merge(base, a)]) {
    assert.deepEqual(r.conflicts, []);
    assert.equal(r.state.settings.localHolidays['2027-01-06'], undefined);
    assert.equal(r.state.settings.localHolidays['2027-05-01'], 'Trabajo');
    assert.equal(r.state.settings.budgets.gasto.Comida, undefined);
    assert.equal(r.state.settings.budgets.gasto.Ocio, 10000);
    assert.ok(!r.state.categories.gasto.includes('Mascota'));
    assert.ok(!(r.state.recurring[0].skippedPeriods || []).includes('2026-11'));
    assert.deepEqual(M.assertInvariants(r.state), []);
  }
  // La copia exportada conserva marcas y tombstones de entrada.
  const round = M.importBackup(M.exportBackup(a));
  assert.ok(round.entryTombstones.some(t => t.c === 'budgets'));
  assert.ok(round.entryTombstones.some(t => t.c === 'categories'));
  assert.ok(round.entryTombstones.some(t => t.c === 'localHolidays'));
  assert.ok(round.entryTombstones.some(t => t.c === 'skippedPeriods'));
  assert.ok(round.entryUpdatedAt);
});

test('v299 · B edita otra entrada: no resucita la borrada por A', () => {
  const base = baseState();
  const a = device(base, 2000, st => {
    delete st.settings.budgets.gasto.Comida;
    delete st.settings.localHolidays['2027-01-06'];
    st.categories.gasto = st.categories.gasto.filter(c => c !== 'Mascota');
    M.unskipRecurring(st, 'r1', '2026-11');
  });
  const b = device(base, 3000, st => {
    st.settings.budgets.gasto.Ocio = 12000;
    st.settings.localHolidays['2027-05-01'] = 'Día del Trabajo';
    st.categories.gasto = [...st.categories.gasto, 'Deporte'];
    st.recurring[0].name = 'Alquiler revisado';
  });
  const r = merge(a, b);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.state.settings.budgets.gasto.Comida, undefined);
  assert.equal(r.state.settings.budgets.gasto.Ocio, 12000);
  assert.equal(r.state.settings.localHolidays['2027-01-06'], undefined);
  assert.equal(r.state.settings.localHolidays['2027-05-01'], 'Día del Trabajo');
  assert.ok(!r.state.categories.gasto.includes('Mascota'));
  assert.ok(r.state.categories.gasto.includes('Deporte'));
  assert.equal(r.state.recurring[0].name, 'Alquiler revisado');
  assert.ok(!(r.state.recurring[0].skippedPeriods || []).includes('2026-11'));
});

test('v299 · B edita/recrea la misma entrada tras el borrado: manda la edición', () => {
  const base = baseState();
  const a = device(base, 2000, st => {
    delete st.settings.budgets.gasto.Comida;
    delete st.settings.localHolidays['2027-01-06'];
    st.categories.gasto = st.categories.gasto.filter(c => c !== 'Mascota');
    M.unskipRecurring(st, 'r1', '2026-11');
  });
  const b0 = device(base, 2500, st => M.unskipRecurring(st, 'r1', '2026-11'));
  const b = device(b0, 3000, st => {
    st.settings.budgets.gasto.Comida = 35000;
    st.settings.localHolidays['2027-01-06'] = 'Epifanía';
    st.categories.gasto = st.categories.gasto.map(c => c === 'Mascota' ? 'MASCOTA' : c);
    M.skipRecurring(st, 'r1', '2026-11');
    M.skipRecurring(st, 'r1', '2026-12');
  });
  const r = merge(a, b);
  assert.deepEqual(r.conflicts, []);
  assert.equal(r.state.settings.budgets.gasto.Comida, 35000);
  assert.equal(r.state.settings.localHolidays['2027-01-06'], 'Epifanía');
  assert.ok(r.state.categories.gasto.some(c => M.normalizeText(c) === 'mascota'));
  assert.ok(r.state.recurring[0].skippedPeriods.includes('2026-11'));
  assert.ok(r.state.recurring[0].skippedPeriods.includes('2026-12'));
});

test('v299 · recrear en A y deshacer el borrado ganan al tombstone', () => {
  const base = baseState();
  const deleted = device(base, 2000, st => {
    delete st.settings.budgets.gasto.Comida;
  });
  const recreated = device(deleted, 3000, st => {
    st.settings.budgets.gasto.Comida = 30000;
  });
  assert.equal(merge(recreated, base).state.settings.budgets.gasto.Comida, 30000);
  // Deshacer restaura la foto previa y guardar sella contra el estado
  // borrado: la entrada recreada lleva marca posterior al tombstone.
  const undone = clone(base);
  M.stampStateChanges(deleted, undone, 4000);
  assert.equal(merge(undone, deleted).state.settings.budgets.gasto.Comida, 30000);
});

test('v299 · importar copia antigua no gana a un borrado posterior', () => {
  const base = baseState();
  const deleted = device(base, 2000, st => {
    delete st.settings.budgets.gasto.Comida;
    st.categories.gasto = st.categories.gasto.filter(c => c !== 'Mascota');
  });
  // Copia anterior a v299: sin entryUpdatedAt ni tombstones de entrada.
  const old = clone(base);
  delete old.entryUpdatedAt;
  old.tombstones = (old.tombstones || []).filter(t =>
    ['accounts','movements','bote','shifts','recurring','scheduled','hora'].includes(t.c));
  const imported = M.importBackup(JSON.stringify(old));
  const r = merge(deleted, imported);
  assert.equal(r.state.settings.budgets.gasto.Comida, undefined);
  assert.ok(!r.state.categories.gasto.includes('Mascota'));
});

test('v299 · renombrar categoría no resucita nombre ni sobre antiguos', () => {
  const base = baseState();
  const a = device(base, 2000, st => {
    M.renameCategory(st, 'gasto', 'Comida', 'Alimentación');
  });
  const r = merge(a, base);
  assert.deepEqual(r.conflicts, []);
  assert.ok(r.state.categories.gasto.includes('Alimentación'));
  assert.ok(!r.state.categories.gasto.includes('Comida'));
  assert.equal(r.state.settings.budgets.gasto.Comida, undefined);
  assert.equal(r.state.settings.budgets.gasto['Alimentación'], 30000);
});

test('v299 · desapuntar recurrente/programado no resucita el enlace', () => {
  let a = baseState();
  a.scheduled.push({ id: 'p1', name: 'Taller', kind: 'gasto', amountCents: 5000, date: '2026-12-10', accountId: 'banco', category: 'Casa', paidMovementId: null });
  M.payRecurring(a, 'r1', '2026-12');
  M.payScheduled(a, 'p1');
  M.stampStateChanges(M.emptyState(), a, 1000);
  const bOld = clone(a);
  M.unpayRecurring(a, 'r1', '2026-12');
  M.unpayScheduled(a, 'p1');
  M.stampStateChanges(bOld, a, 2000);
  const merged = M.mergeStates(a, bOld, 3000).state;
  assert.equal(merged.recurring[0].paidPeriods['2026-12'], undefined);
  assert.equal(merged.scheduled[0].paidMovementId, null);
  assert.equal(merged.movements.length, 0);
});

test('v299 · ajuste escalar borrado no resucita desde B viejo', () => {
  let a = baseState();
  a.scheduled.push({ id: 'p1', name: 'Taller', kind: 'gasto', amountCents: 5000, date: '2026-12-10', accountId: 'banco', category: 'Casa', paidMovementId: null }); a.settings.salaryCents = 145000; M.stampStateChanges(M.emptyState(), a, 1000);
  const bOld = clone(a);
  delete a.settings.salaryCents; M.stampStateChanges(bOld, a, 2000);
  const merged = M.mergeStates(a, bOld, 3000).state;
  assert.equal(merged.settings.salaryCents ?? null, null);
});

test('v299 · export/import conserva marcas; aparato viejo las pierde sin dañar', () => {
  let a = baseState();
  a.scheduled.push({ id: 'p1', name: 'Taller', kind: 'gasto', amountCents: 5000, date: '2026-12-10', accountId: 'banco', category: 'Casa', paidMovementId: null }); M.stampStateChanges(M.emptyState(), a, 1000);
  const bOld = clone(a);
  M.setBudget(a, 'gasto', 'Comida', null);
  M.stampStateChanges(bOld, a, 2000);
  const round = M.importBackup(M.exportBackup(a));
  assert.ok(round.entryTombstones.some(t => t.c === 'budgets'));
  assert.ok(round.entryUpdatedAt['categories:gasto:comida']);
  // Simulación v298: reconstruir sin campos nuevos no bloquea ni
  // inventa datos; al volver a un aparato nuevo con tombstone, el
  // borrado se reaplica (la convergencia exige actualizar aparatos).
  const oldDevice = clone(bOld);
  delete oldDevice.entryTombstones; delete oldDevice.entryUpdatedAt;
  const merged = M.mergeStates(a, oldDevice, 3000).state;
  assert.equal(merged.settings.budgets.gasto.Comida, undefined);
});
