// v271: revisión exhaustiva, tanda datos — bote pendiente sin doble
// conteo en cierre/previsión, marcas de ajustes en IndexedDB, texto de
// error de sync honesto y limpieza de código muerto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const M = await import('../model.js');

const base = () => {
  const st = M.emptyState();
  M.adjustAccount(st, 'banco', 100000, '2026-12-01');
  // Media de bote 50 €: 5 días cobrados de 50 € en el mes.
  for (let d = 1; d <= 5; d++)
    st.bote.push({ id: 'b' + d, date: `2026-12-0${d}`, amountCents: 5000, status: 'cobrado', method: 'efectivo' });
  return st;
};

test('v271-1 · cierre: turno previsto hoy con bote pendiente no suma media encima', () => {
  const st = base();
  st.shifts.push({ id: 's1', date: '2026-12-10', type: 'previsto', start: '09:00', end: '17:00' });
  st.bote.push({ id: 'bp', date: '2026-12-10', amountCents: 6000, status: 'pendiente', method: 'efectivo' });
  const f = M.forecast(st, '2026-12-10');
  assert.equal(f.pendingBoteCents, 6000);
  assert.equal(f.projectedBote, 0);
  assert.equal(f.cierre, 106000);
});

test('v271-2 · forecastBote: pendiente conocido suma, previsto sin bote proyecta media', () => {
  const st = base();
  st.bote.push({ id: 'bp', date: '2026-12-10', amountCents: 6000, status: 'pendiente', method: 'efectivo' });
  st.shifts.push({ id: 's1', date: '2026-12-10', type: 'previsto', start: '09:00', end: '17:00' });
  st.shifts.push({ id: 's2', date: '2026-12-11', type: 'previsto', start: '09:00', end: '17:00' });
  // cobrado 250 + pendiente 60 + media 50 × 1 previsto sin bote
  assert.equal(M.forecastBote(st, '2026-12', '2026-12-10'), 36000);
});

test('v271-3 · maxStamp cuenta las marcas de ajustes por clave', () => {
  const store = src('store.js');
  assert.match(store, /Object\.values\(st\?\.settingsUpdatedAt \|\| \{\}\)/);
  assert.doesNotMatch(store, /Number\(st\?\.settingsUpdatedAt\)/);
});

test('v271-4 · error de sync permanente no promete reintento', () => {
  const ui = src('sync-ui.js');
  assert.match(ui, /lastSyncRetry/);
  assert.match(ui, /syncStatus === 'error' \? \(lastSyncRetry/);
});

test('v271-5 · sin texto ni acciones muertas de vacaciones/pago', () => {
  const actions = src('actions.js');
  assert.doesNotMatch(actions, /se cambia en Ajustes/);
  assert.doesNotMatch(actions, /'vac-mode':/);
  assert.match(actions, /'pay-other':/); // lo emite el menú del pago
  const model = src('model.js');
  assert.doesNotMatch(model, /export const scrubMovementRefs/);
  assert.doesNotMatch(model, /export const ensureWorkedMark/);
});

test('v271-6 · vacUsedCount no cuenta vacaciones con bote (como la bolsa)', () => {
  const st = M.emptyState();
  st.shifts.push({ id: 'v1', date: '2027-01-05', type: 'vacaciones', start: null, end: null });
  st.shifts.push({ id: 'v2', date: '2027-01-06', type: 'vacaciones', start: null, end: null });
  st.bote.push({ id: 'b1', date: '2027-01-05', amountCents: 1000, status: 'cobrado', method: 'efectivo' });
  assert.equal(M.vacUsedCount(st, 2027), 1);
  assert.equal(M.workYearSummary(st, 2027, '2027-01-01').vacation.total, 1);
});

test('v271-7 · versión aine-v281', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v281'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v281$/m);
});
