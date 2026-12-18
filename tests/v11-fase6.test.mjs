import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import { hasData } from '../sync.js';
import { app as readSourcesText } from './sources.mjs';
const readSources = () => readSourcesText;

test('6.1 tablas oficiales DOGV 2026/2027 y heurística estimada después', () => {
  assert.deepEqual(Object.keys(M.HOLIDAYS_OFFICIAL[2026]), [
    '2026-01-01','2026-01-06','2026-03-19','2026-04-03','2026-04-06','2026-05-01',
    '2026-06-24','2026-08-15','2026-10-09','2026-10-12','2026-12-08','2026-12-25']);
  assert.deepEqual(Object.keys(M.HOLIDAYS_OFFICIAL[2027]), [
    '2027-01-01','2027-01-06','2027-03-19','2027-03-26','2027-03-29','2027-05-01',
    '2027-10-09','2027-10-12','2027-11-01','2027-12-06','2027-12-08','2027-12-25']);
  assert.equal(M.holidayName('2026-06-24'), 'San Juan');
  assert.equal(M.holidayName('2027-06-24'), null);
  assert.equal(M.isHolidayYearOfficial(2026), true);
  assert.equal(M.isHolidayYearOfficial(2027), true);
  assert.equal(M.isHolidayYearOfficial(2028), false);
  assert.equal(Object.keys(M.holidaysForYear(2028)).length, 12);
});

test('6.2 region opcional: ausente Comunitat Valenciana y solo nacionales', () => {
  assert.equal(M.holidayRegion({}), 'comunitat-valenciana');
  assert.equal(M.holidayName('2027-10-09', {}), 'Día de la Comunidad Valenciana');
  const national = { region: 'nacionales' };
  assert.equal(M.holidayRegion(national), 'nacionales');
  assert.equal(M.holidayName('2027-10-09', national), null);
  assert.equal(M.holidayName('2027-03-19', national), null);
  assert.equal(M.holidayName('2027-03-29', national), null);
  assert.equal(M.holidayName('2027-12-25', national), 'Natividad del Señor');
  assert.equal(M.isHolidayYearOfficial(2027, national), false);
  const imported = M.normalizeState({ settings: { region: 'nacionales', vacationDays: 30 } });
  assert.equal(imported.settings.region, 'nacionales');
  assert.equal(M.normalizeState({ settings: { region: 'inventada' } }).settings.region, undefined);
  const src = readSources();
  assert.match(src, /Festivos de referencia/);
  assert.match(src, /Solo nacionales/);
  assert.match(src, /data-action="holiday-region"/);
});

test('6.3 instalación nueva no precarga 49 y existentes intactos', () => {
  assert.equal(M.emptyState().settings.vacationDays, 0);
  assert.equal(hasData(M.emptyState()), false);
  assert.equal(hasData(M.normalizeState({ settings: { region: 'nacionales' } })), true);
  assert.equal(M.normalizeState({ settings: { vacationDays: 49 } }).settings.vacationDays, 49);
  assert.equal(M.normalizeState({ settings: {} }).settings.vacationDays, 49);
  const src = readSources();
  assert.match(src, /vac: getState\(\)\.settings\.vacationDays \? String\(getState\(\)\.settings\.vacationDays\) : ''/);
  assert.match(src, /Pon tus días de vacaciones/);
});

test('6.4 apuntar con otro importe en el menú del pago fijo', () => {
  const src = readSources();
  assert.match(src, /Apuntar con otro importe/);
  assert.match(src, /label: type === 'recurring' \? 'Apuntar con otro importe'/);
  assert.match(src, /'pay-other': el => openPaySheet/);
});
