// Fase 4b (OK de Adri): tests agrupados por función (pagos-prevision),
// antes repartidos en archivos por versión. Cada bloque conserva su
// ámbito e imports; nombres y conteo de casos fijados en
// tests/test-manifest.json. No añadir casos aquí sin actualizar el
// manifiesto a propósito.

import { describe as __describe, before as __before, after as __after } from 'node:test';
import __imp1 from 'node:test';
import __imp2 from 'node:assert/strict';
import * as __imp3 from '../model.js';
import { hasData as __imp4 } from '../sync.js';
import { app as __imp5 } from './sources.mjs';
import { readFile as __imp6 } from 'node:fs/promises';

// ── Origen: tests/v11-fase6.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v11-fase6.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const M = __imp3;
const hasData = __imp4;
const readSourcesText = __imp5;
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

});

// ── Origen: tests/v312.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v312.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFile = __imp6;
const M = __imp3;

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

});
