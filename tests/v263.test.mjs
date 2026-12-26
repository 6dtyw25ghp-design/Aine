// v263 (Adri «Rediseña y arregla todo», punto 2): Ajustes índice iOS
// limpio — estado sync/copia arriba y tocable, grupos claros, push
// conservadas, todo ajuste accesible una vez, versión al pie.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import { createViewAjustes } from '../view-ajustes.js';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = () => createViewAjustes({
  getState: () => M.emptyState(), holidayYearsLoaded: () => [2026],
  prefs: {}, header: t => `<header><h1>${t}</h1></header>`, vacMode: () => 'naturales',
  today: () => '2026-12-26', dias: n => `${n} días`, corrupt: {},
  safeGet: () => null, syncStatusText: () => 'Sincronizado',
  syncClient: { session: null }, localHolidayEntries: () => [],
  readHistory: () => [], readErrorLog: () => [], gesturesOff: () => false,
  autoBackupInfo: () => ({ rows: [], warning: '' }), e2eState: () => 'off',
  ledgerObservationText: () => '', hasLegacyCopy: () => false,
  getSubView: () => null,
}).renderAjustes();

test('v263-1 · índice agrupado con estado arriba y versión al pie', () => {
  const h = html();
  const marks = ['settings-status', 'Cuenta', 'Tu dinero y tu trabajo', 'La app', 'ajustes-version'];
  const at = marks.map(m => h.indexOf(m));
  assert.ok(at.every(i => i >= 0), `faltan: ${marks.filter((_, i) => at[i] < 0)}`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.match(h, /ajustes-version[^>]*>Áine aine-v272</);
});

test('v263-2 · estado tocable y las seis subpáginas una sola vez', () => {
  const h = html();
  for (const v of ['cuenta', 'datos', 'dinero', 'turnos', 'apariencia', 'avanzado'])
    assert.equal((h.match(new RegExp(`data-action="push-view" data-v="${v}"`, 'g')) || []).length,
      v === 'cuenta' || v === 'datos' ? 2 : 1, v); // estado + índice
  assert.match(h, /settings-status-row[^>]*data-action="push-view" data-v="cuenta"/);
  assert.match(h, /settings-status-row[^>]*data-action="push-view" data-v="datos"/);
});

test('v263-3 · versión aine-v272', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v272'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v272$/m);
});
