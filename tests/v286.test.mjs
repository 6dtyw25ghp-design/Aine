import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import { homeModel } from '../home-model.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v286 · barra de estado default también en app.js (oscuro)', () => {
  assert.doesNotMatch(read('app.js'), /black-translucent/);
  assert.doesNotMatch(read('theme-boot.js'), /content = dark \? 'black-translucent'/);
});

test('v286 · Añadir en madrugada usa work.date, no today()', () => {
  const src = read('sheets-misc.js');
  assert.match(src, /workDate/);
  assert.doesNotMatch(src, /'close-day': \(\) => openCloseDay\(today\(\)\)/);
  assert.match(read('app.js'), /openBoteToday: \(\) => openBoteSheet\(workDate\(\)\)/);
});

test('v286 · yearStats no cuenta bote futuro como cobrado hasta hoy', () => {
  const st = M.emptyState();
  st.bote = [
    { id: '1', date: '2026-12-26', amountCents: 5000, status: 'cobrado' },
    { id: '2', date: '2026-12-31', amountCents: 9900, status: 'cobrado' },
  ];
  const y = M.yearStats(st, 2026, '2026-12-27');
  assert.equal(y.totalCents, 5000);
  assert.equal(y.months[11].days, 1);
});

test('v286 · único Banco no se puede borrar', () => {
  const st = M.emptyState();
  assert.match(M.accountDeleteBlocker(st, 'banco') || '', /Banco/);
});

test('v286 · bolsa de horas por defecto usa fecha efectiva', () => {
  const st = M.emptyState();
  st.settings.dayCutoffHour = 4;
  const now = new Date(); // solo comprueba que acepta fecha explícita efectiva
  assert.equal(typeof M.hoursBankMinutes(st, M.effectiveToday(now, 4)), 'number');
  assert.match(read('model.js'), /hoursBankMinutes\(st, today = null\)/);
});

test('v286 · Lo que viene no duplica el turno nocturno de ayer', () => {
  const st = M.emptyState();
  st.shifts = [{ id: 'n', date: '2026-12-31', type: 'previsto', start: '19:00', end: '03:00' }];
  const hm = homeModel(st, new Date(2027, 0, 1, 3, 30), {});
  assert.equal(hm.work.date, '2026-12-31');
  assert.ok(!hm.coming.all.some(x => x.date === '2026-12-31' && (x.group === 'previsto' || x.group === 'bote-falta')),
    JSON.stringify(hm.coming.all));
});

test('v286 · búsqueda por importe con signo y pago fijo con fin anterior', () => {
  assert.match(read('sheets-misc.js'), /cents !== 0 && cents !== null/);
  assert.match(read('sheets-dinero.js'), /Último pago.*anterior|anterior.*primer/i);
});

test('v286 · turno con bote no cambia tipo en silencio', () => {
  const src = read('sheets-dia.js');
  assert.doesNotMatch(src, /queda marcado como trabajado\.', null, \{ kind: 'error' \}\); type = 'trabajado'/);
});

test('v286 · acciones de cuenta cierran solo su hoja', () => {
  const src = read('sync-ui.js');
  assert.match(src, /closeSheetIfCurrent/);
});

test('v286 · aviso festivos según región y primera fila mensual sin línea', () => {
  assert.match(read('view-calendario.js'), /solo nacionales/);
  assert.match(read('ios.css'), /\.chart-head \+ \.year-month-row\{border-top:0\}/);
});

test('v286 · pago heredado sin ancla no pierde vencidos al cambiar de año', () => {
  const raw = M.emptyState();
  raw.recurring = [{ id: 'r', name: 'Coche', amountCents: 32735, day: 5, kind: 'gasto',
    accountId: 'banco', createdAt: null, anchorPeriod: null, paidPeriods: {} }];
  const st = M.normalizeState(raw);
  assert.ok(st.recurring[0].anchorPeriod, 'anchorPeriod materializado');
  const start1 = M.recurringStartPeriod(st.recurring[0], '2026-12-31');
  const start2 = M.recurringStartPeriod(st.recurring[0], '2027-01-01');
  assert.equal(start1, start2);
});
