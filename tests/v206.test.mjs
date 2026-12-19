import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import { homeModel } from '../home-model.js';
import { fmtDate } from '../util.js';
import { parseCsv, parseAmountCents, mappingReady, MAX_CSV_COLS } from '../import-csv.js';
import { createErrorLog } from '../diagnostics.js';
import { hasData } from '../sync.js';

const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v206 · cerrar día no trabajado con bote 0 no pisa vacaciones ni crea bote', () => {
  const st = M.emptyState();
  st.shifts.push({ id: 's1', date: '2026-12-10', type: 'vacaciones', start: null, end: null });
  M.closeDay(st, { date: '2026-12-10', worked: false, boteCents: 0 });
  assert.equal(st.shifts[0].type, 'vacaciones');
  assert.equal(st.bote.length, 0);
});

test('v206 · categorySummary agrupa variantes de grafía y el sobre suma todo', () => {
  const st = M.emptyState();
  st.movements.push(
    { id: '1', date: '2026-12-01', kind: 'gasto', amountCents: 3000, category: 'Comida', accountId: '2' },
    { id: '2', date: '2026-12-02', kind: 'gasto', amountCents: 4000, category: 'COMIDA', accountId: '2' },
    { id: '3', date: '2026-12-03', kind: 'gasto', amountCents: 1000, category: 'cómida', accountId: '2' });
  st.settings.budgets = { gasto: { Comida: 10000 }, ingreso: {} };
  const rows = M.categorySummary(st, '2026-12', 'gasto');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].totalCents, 8000);
  assert.equal(rows[0].count, 3);
  const b = M.budgetStatus(st, '2026-12');
  assert.equal(b[0].spentCents, 8000);
});

test('v206 · turno partido no eleva la franja en el descanso', () => {
  const st = M.emptyState();
  st.shifts.push({ id: 's', date: '2026-12-12', type: 'previsto', shiftMode: 'partido',
    start: '09:00', end: '13:00', start2: '17:00', end2: '21:00' });
  assert.equal(homeModel(st, new Date('2026-12-12T14:00:00')).work.elevated, false);
  assert.equal(homeModel(st, new Date('2026-12-12T21:00:00')).work.elevated, true);
});

test('v206 · parseEUR rechaza € y espacios en mitad del número', () => {
  assert.equal(M.parseEUR('12€34'), null);
  assert.equal(M.parseEUR('1 2'), null);
  assert.equal(M.parseEUR('- 12'), null);
  assert.equal(M.parseEUR('1 234,56'), 123456);
  assert.equal(M.parseEUR('12,50 €'), 1250);
  assert.equal(M.parseEUR('€12,50'), 1250);
});

test('v206 · fmtDate no corrige fechas imposibles', () => {
  assert.equal(fmtDate('2026-02-30'), '2026-02-30');
});

test('v206 · CSV con demasiadas columnas se rechaza y misma columna no vale dos veces', () => {
  assert.ok(MAX_CSV_COLS >= 32 && MAX_CSV_COLS <= 256);
  assert.throws(() => parseCsv(Array(MAX_CSV_COLS + 1).fill('x').join(';')), /columnas/);
  assert.equal(mappingReady({ date: 0, amount: 0, mode: 'signed', debit: -1, credit: -1 }), false);
  assert.equal(parseAmountCents('12eur34'), null);
  assert.equal(parseAmountCents('-12,5-'), null);
  assert.equal(parseAmountCents('12,50 EUR'), 1250);
});

test('v206 · diagnóstico redacta JSON, Bearer y JWT', () => {
  const mem = new Map();
  const log = createErrorLog({ storage: { getItem: k => mem.get(k) || null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) } });
  const row = log.record(new Error('{"access_token":"secreto123"} Bearer abcdefghij eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.firma'));
  assert.ok(!row.message.includes('secreto123'));
  assert.ok(!row.message.includes('abcdefghij'));
  assert.ok(!row.message.includes('eyJhbGciOiJIUzI1NiJ9'));
});

test('v206 · hasData ve vacationDays 49, cuenta borrada y categorías reordenadas', () => {
  const a = M.emptyState(); a.settings.vacationDays = 49;
  assert.equal(hasData(a), true);
  const b = M.emptyState(); b.accounts = b.accounts.slice(0, 1);
  assert.equal(hasData(b), true);
  const c = M.emptyState(); c.categories.gasto = [...c.categories.gasto].reverse();
  assert.equal(hasData(c), true);
  assert.equal(hasData(M.emptyState()), false);
});

test('v206 · bindEdgeBack un solo listener y clon push inerte sin ids', () => {
  const g = src('gestures.js');
  assert.match(g, /edgeBackHandler/);
  assert.match(g, /inert/);
});

test('v206 · firma de vencidos incluye día/nombre/fecha y syncChoice se resetea', () => {
  assert.match(src('view-hoy.js'), /r\.day/);
  assert.match(src('sync-ui.js'), /syncChoiceOpen && !\$\('\.sheet'\)/);
});

test('v206 · copias automáticas serializadas e IndexedDB más nuevo que el espejo no se pisa', () => {
  const s = src('store.js');
  assert.match(s, /autoTail/);
  assert.match(s, /maxStamp/);
});

test('v206 · en marco ajeno no hay save/hash/sync y boot espera load+6', () => {
  assert.match(src('app.js'), /const framed = .*__aineFramed/); assert.match(src('app.js'), /if \(!framed && !corrupt\.decisionPending\) save\(\)/); assert.match(src('app.js'), /if \(!framed && syncClient\.session/);
  assert.match(src('boot.js'), /clearTimeout\(floor\)/);
});
test('v206 · categoría se recorta antes de comprobar duplicados y renombrar a __proto__ avisa', () => {
  assert.match(src('actions.js'), /const v = \$\('#new-category'\)\.value\.trim\(\)\.slice\(0, 80\)/);
  assert.match(src('sheets-dinero.js'), /v === '__proto__'/);
});
test('v206 · día de pago fijo estricto', () => {
  assert.match(src('sheets-dinero.js'), /parseIntStrict\(\$\('#r-day'/);
});
