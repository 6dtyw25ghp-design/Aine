import { rx } from './version.mjs';
// Fase 4b (OK de Adri): tests agrupados por función (dinero-modelo),
// antes repartidos en archivos por versión. Cada bloque conserva su
// ámbito e imports; nombres y conteo de casos fijados en
// tests/test-manifest.json. No añadir casos aquí sin actualizar el
// manifiesto a propósito.

import { describe as __describe, before as __before, after as __after } from 'node:test';
import __imp8, { test as __imp1, mock as __imp7 } from 'node:test';
import __imp2 from 'node:assert/strict';
import __imp22, { readFileSync as __imp3, readdirSync as __imp13, existsSync as __imp14 } from 'node:fs';
import { projectFileExists as __imp4, css as __imp10, html as __imp11, sw as __imp12 } from './sources.mjs';
import { buildSeed as __imp5, buildPreviewSeed as __imp6 } from './seed.mjs';
import * as __imp9 from '../model.js';
import { emptyState as __imp32 } from '../model.js';
import { createDispatch as __imp15 } from '../dispatch.js';
import { createSyncClient as __imp16, e2eCloudProblem as __imp17, hasData as __imp33, decideSync as __imp37 } from '../sync.js';
import * as __imp48 from '../crypto.js';
import { encryptState as __imp18, unlockState as __imp19, generatePassphrase as __imp20, passphraseStrength as __imp21, PASSPHRASE_WORDS as __imp29, passphraseBits as __imp30 } from '../crypto.js';
import __imp23 from 'node:vm';
import { execFileSync as __imp24 } from 'node:child_process';
import { createErrorNoticeGate as __imp25, createErrorLog as __imp44 } from '../diagnostics.js';
import { createViewHoy as __imp26 } from '../view-hoy.js';
import { parseHoursText as __imp27, parseIntStrict as __imp28, fmtDate as __imp39 } from '../util.js';
import { createActions as __imp31 } from '../actions.js';
import { hasDataPropuesto as __imp34, duplicadosEnEstado as __imp35, informeDuplicados as __imp36 } from '../experimental/bloque-c-propuestas.js';
import { homeModel as __imp38 } from '../home-model.js';
import * as __imp45 from '../import-csv.js';
import { parseCsv as __imp40, parseAmountCents as __imp41, mappingReady as __imp42, MAX_CSV_COLS as __imp43 } from '../import-csv.js';
import { createViewAjustes as __imp46 } from '../view-ajustes.js';
import { createViewFinanzas as __imp47 } from '../view-finanzas.js';
import * as __imp49 from '../scripts/build.mjs';
import * as __imp50 from '../scripts/check-holidays.mjs';
import { join as __imp51, dirname as __imp52 } from 'node:path';
import { fileURLToPath as __imp53 } from 'node:url';

// ── Origen: tests/fase4-v9.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/fase4-v9.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const projectFileExists = __imp4;
const buildSeed = __imp5;
const buildPreviewSeed = __imp6;
// Fase 4 v9 (calidad/mantenimiento): tests de COMPORTAMIENTO, no de texto.
// - Compatibilidad v3→v9: una copia en formato antiguo (fixture-v3.json,
//   schemaVersion 1, sin budgets/movementIds/everyMonths/categorías
//   separadas) entra en la Áine actual sin perder filas ni céntimos.
//   Nota honesta: no se conserva una exportación literal de la época v3 en
//   el workspace; la fixture está reconstruida con ese formato antiguo que
//   importBackup acepta, que es lo que protege la compatibilidad real.
// - Seed desde el modelo (tests/seed.mjs): el mismo que usan E2E y preview.

const plano = projectFileExists('app.js');
const M = await import(plano ? '../model.js' : '../js/model.js');
const withFolds = v => v.renderFinanzas() + (v.renderInformes?.() || '') + ['ingresos-mes','mes-a-mes','chart','categorias'].map(k => v.renderFinanzasFold(k)).join(''); // v293: plegables perezosos, como al abrirlos
const fixtureRaw = readFileSync(new URL('./fixture-v3.json', import.meta.url), 'utf8');

test('4.1 compat v3→v9: saldos, resumen y filas sin pérdidas', () => {
  const st = M.importBackup(fixtureRaw);
  // Saldos a mano: Efectivo 150,00 + bote 45,00; Banco 1.000,00
  // −327,35 +1.450,00 −121,13 −42,30.
  assert.equal(M.accountBalance(st, M.cashAccount(st)), 19500);
  assert.equal(M.accountBalance(st, M.bankAccount(st)), 195922);
  assert.equal(M.totalBalance(st), 215422);
  // Diciembre: entra bote histórico 25,00 + pata 45,00 (una sola vez).
  const dic = M.monthSummary(st, '2026-12');
  assert.deepEqual([dic.entra, dic.sale, dic.queda], [7000, 4230, 2770]);
  assert.deepEqual([dic.bote.totalCents, dic.bote.days], [7000, 2]);
  const nov = M.monthSummary(st, '2026-11');
  assert.deepEqual([nov.entra, nov.sale, nov.queda], [145000, 44848, 100152]);
  // Sin pérdidas: mismas filas que traía la fixture.
  const counts = Object.fromEntries(
    ['accounts', 'movements', 'bote', 'shifts', 'recurring', 'scheduled', 'hora']
      .map(k => [k, st[k].length]));
  assert.deepEqual(counts, { accounts: 2, movements: 5, bote: 3, shifts: 5,
    recurring: 2, scheduled: 2, hora: 1 });
  assert.equal(M.hoursBankMinutes(st), -60);
  // Lo nuevo se rellena sin inventar: sobres vacíos, categorías separadas
  // conservando nombres, bote histórico sin patas y pendiente intacto.
  assert.deepEqual(st.settings.budgets, { gasto: {}, ingreso: {} });
  assert.deepEqual(st.categories.gasto, ['Comida', 'Transporte', 'Salud', 'Otros']);
  assert.deepEqual(st.categories.ingreso, ['Nómina', 'Otros']);
  assert.equal(st.bote.find(b => b.date === '2026-12-05').historical, true);
  assert.equal(st.bote.find(b => b.date === '2026-12-08').status, 'pendiente');
  assert.deepEqual(M.assertInvariants(st), []);
});

test('4.1 compat v3→v9: normalize idempotente e ida y vuelta de copia', () => {
  const st = M.importBackup(fixtureRaw);
  const once = M.normalizeState(JSON.parse(JSON.stringify(st)));
  const twice = M.normalizeState(JSON.parse(JSON.stringify(once)));
  assert.deepEqual(twice, once);
  assert.deepEqual(M.assertInvariants(once), []);
  const restored = M.importBackup(M.exportBackup(st));
  assert.equal(M.totalBalance(restored), 215422);
  assert.deepEqual(M.assertInvariants(restored), []);
  // Normalizar el estado crudo de la fixture (como al cargar aine-data-v1
  // antiguo) da los mismos saldos que importar la copia.
  const raw = JSON.parse(fixtureRaw).data;
  const loaded = M.normalizeState(raw);
  assert.equal(M.totalBalance(loaded), 215422);
  assert.equal(loaded.onboarded, true);
});

test('4.1 seed desde el modelo: invariantes, vencido y pendiente reales', () => {
  const st = buildSeed(M, '2026-12-11');
  assert.deepEqual(M.assertInvariants(st), []);
  const pending = M.pendingPayments(st, '2026-12-11');
  const vencido = pending.find(p => p.id === 'seed-vencido');
  assert.ok(vencido && vencido.status === 'vencido', 'el Taller de ayer consta vencido');
  assert.equal(st.bote.find(b => b.status === 'pendiente').date, '2026-12-07');
  assert.equal(st.shifts.find(s => s.date === '2026-12-12').type, 'previsto');
  // Pagar el vencido mueve el saldo una sola vez (flujo que repite el E2E).
  const before = M.totalBalance(st);
  M.payScheduled(st, 'seed-vencido');
  assert.equal(M.totalBalance(st), before - 12113);
  assert.throws(() => M.payScheduled(st, 'seed-vencido'), /ya está apuntado/);
});

test('4.1 seed de preview: mismas cifras que la preview anterior a la v9', () => {
  const st = buildPreviewSeed(M);
  assert.deepEqual(M.assertInvariants(st), []);
  assert.equal(M.accountBalance(st, M.bankAccount(st)), 111515);
  assert.equal(M.accountBalance(st, M.cashAccount(st)), 0);
  const dic = M.monthSummary(st, '2026-12');
  assert.deepEqual([dic.entra, dic.sale, dic.queda], [21060, 32735, -11675]);
});

test('4.1 Finanzas: categoría con sobre y sin gasto no pinta «−0,00 €»', async () => {
  const { createViewFinanzas } = await import(plano ? '../view-finanzas.js' : '../js/view-finanzas.js');
  const { esc, icon } = await import(plano ? '../util.js' : '../js/util.js');
  const st = buildSeed(M, '2026-12-11'); // sobre de Ocio sin gasto en diciembre
  const view = createViewFinanzas({
    getState: () => st, header: t => `<h1>${t}</h1>`, esc, icon,
    categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
    freqLabel: r => `Día ${r.day} de cada mes`, today: () => '2026-12-11',
    fmtSignedEUR: (c, sign) => c ? `${sign}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
    dias: n => `${n} días`, getFinMonth: () => '2026-12',
    getFinCatKind: () => 'gasto', getFinView: () => 'resumen',
    getFinFiltersOpen: () => false, monthNav: () => '',
    getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
    swipeRow: inner => inner, getFinShow: () => 120,
    capFirst: s2 => s2.charAt(0).toUpperCase() + s2.slice(1),
    monthName: () => 'diciembre',
  });
  const html = withFolds(view);
  assert.match(html, /Ocio/);
  assert.doesNotMatch(html, /[−+]0,00/);
});

});

// ── Origen: tests/v11-fase2.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v11-fase2.test.mjs', async () => {
const mock = __imp7;
const test = __imp8;
const assert = __imp2;
const M = __imp9;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// Áine v11 Fase 2: reglas de dinero.
// Comportamiento, no regex: horizonte, bote proyectado, saldo fijado,
// omitir un mes, cerrar el día en el modelo y bote aleatorio con semilla.
// Reloj fijo: este archivo compara textos que cambian con la fecha.

const rec = (over = {}) => ({ id: 'r1', name: 'Alquiler', amountCents: 60000, day: 1,
  kind: 'gasto', accountId: 'banco', category: 'Casa', createdAt: '2026-12-31',
  endDate: null, paidPeriods: {}, ...over });

test('2.1 horizonte: fin de mes descuenta también los 7 días siguientes', () => {
  const st = M.emptyState(); st.onboarded = true;
  M.adjustAccount(st, 'banco', 30000, '2026-12-31');
  st.recurring.push(rec()); // 600 € el 1 ene; diciembre ya venció antes del alta
  st.scheduled.push({ id: 's7', name: 'Seguro', amountCents: 1000, date: '2027-01-07',
    kind: 'gasto', accountId: 'banco', category: 'Casa', paidMovementId: null });
  st.scheduled.push({ id: 's8', name: 'Tarde', amountCents: 2000, date: '2027-01-08',
    kind: 'gasto', accountId: 'banco', category: 'Casa', paidMovementId: null });
  const f = M.forecast(st, '2026-12-31');
  assert.equal(f.horizonDate, '2027-01-07');
  assert.equal(f.horizonPendingCents, 61000); // 1 ene + 7 ene, no el 8
  assert.equal(f.puedesGastar, 30000 - 61000);
  assert.equal(f.pendingCents, 0); // nada pendiente dentro de diciembre
  assert.equal(f.cierre, 30000); // el cierre de mes no se come enero
  assert.deepEqual(f.horizonExtra.map(p => p.date), ['2027-01-01', '2027-01-07']);
});

test('2.1 horizonte opcional hasta el próximo cobro, con fecha que rueda', () => {
  const st = M.emptyState(); st.onboarded = true;
  M.adjustAccount(st, 'banco', 100000, '2026-12-11');
  st.settings.spendHorizon = 'payday';
  st.settings.nextPayDate = '2026-12-20';
  st.scheduled.push(
    { id: 'a', name: 'Antes', amountCents: 10000, date: '2026-12-19', kind: 'gasto',
      accountId: 'banco', category: 'Casa', paidMovementId: null },
    { id: 'b', name: 'El día del cobro', amountCents: 20000, date: '2026-12-20', kind: 'gasto',
      accountId: 'banco', category: 'Casa', paidMovementId: null },
    { id: 'c', name: 'Después', amountCents: 40000, date: '2026-12-25', kind: 'gasto',
      accountId: 'banco', category: 'Casa', paidMovementId: null });
  const f = M.forecast(st, '2026-12-11');
  assert.equal(f.horizonMode, 'payday');
  assert.equal(f.nextPayDate, '2026-12-20');
  assert.equal(f.horizonDate, '2026-12-19');
  assert.equal(f.puedesGastar, 90000); // solo lo que vence antes de cobrar
  assert.equal(f.daysLeft, 9); // hoy incluido, hasta la víspera del cobro
  assert.equal(f.perDay, Math.trunc(90000 / 9));
  // Fecha ya pasada: rueda al mes siguiente, no se queda caducada.
  const f2 = M.forecast(st, '2026-12-21');
  assert.equal(f2.nextPayDate, '2027-01-20');
  // Ida y vuelta de copia conserva el ajuste; sin ajuste, defecto mes+7.
  const round = M.importBackup(M.exportBackup(st));
  assert.equal(round.settings.spendHorizon, 'payday');
  assert.equal(round.settings.nextPayDate, '2026-12-20');
  const plain = M.importBackup(JSON.stringify({ data: { accounts: st.accounts,
    movements: [], settings: {} } }));
  assert.equal(M.forecast(plain, '2026-12-31').horizonMode, 'month');
});

test('2.2 projectedBote: media de 90 días, el día 1 ya proyecta', () => {
  const st = M.emptyState(); st.onboarded = true;
  // 6 días de bote en diciembre, media 50 €; enero aún sin bote.
  for (const d of ['2026-12-02', '2026-12-05', '2026-12-09', '2026-12-14', '2026-12-19', '2026-12-27'])
    st.bote.push({ id: 'b' + d, date: d, amountCents: 5000, status: 'cobrado',
      historical: true, movementId: null, movementIds: [] });
  st.shifts.push({ id: 'p1', date: '2027-01-03', type: 'previsto', start: '09:00', end: '17:00' },
    { id: 'p2', date: '2027-01-04', type: 'previsto', start: '09:00', end: '17:00' });
  const f = M.forecast(st, '2027-01-01');
  assert.equal(f.projectedBote, 10000); // 2 turnos × 50 € de media de 90 días
  assert.equal(M.boteAveragePerDay(st, '2027-01-01'), 5000);
  // Menos de 5 días en 90: manda la media del mes en curso.
  const st2 = M.emptyState();
  st2.bote.push({ id: 'x', date: '2026-12-10', amountCents: 9000, status: 'cobrado',
    historical: true, movementId: null, movementIds: [] });
  st2.shifts.push({ id: 'p', date: '2026-12-20', type: 'previsto', start: '09:00', end: '17:00' });
  assert.equal(M.forecast(st2, '2026-12-11').projectedBote, 9000);
  // Sin histórico ni mes: 0, no se inventa.
  const st3 = M.emptyState();
  st3.shifts.push({ id: 'p', date: '2026-12-20', type: 'previsto', start: '09:00', end: '17:00' });
  assert.equal(M.forecast(st3, '2026-12-11').projectedBote, 0);
  assert.equal(M.boteAveragePerDay(st3, '2026-12-11'), 0);
  // Pendiente no cuenta para la media; boteIncome apagado, tampoco proyecta.
  const st4 = M.emptyState(); st4.settings.boteIncome = false;
  st4.bote.push({ id: 'y', date: '2026-12-10', amountCents: 9000, status: 'pendiente',
    movementId: null, movementIds: [] });
  st4.shifts.push({ id: 'p', date: '2026-12-20', type: 'previsto', start: '09:00', end: '17:00' });
  assert.equal(M.forecast(st4, '2026-12-11').projectedBote, 0);
});

test('2.3 saldo fijado: aviso sin cambiar el cálculo', () => {
  const st = M.emptyState();
  M.adjustAccount(st, 'banco', 100000, '2026-12-10');
  const warn = M.openingBalanceWarning(st,
    { accountId: 'banco', date: '2026-12-05', kind: 'gasto', amountCents: 5000 });
  assert.equal(warn.openingDate, '2026-12-10');
  assert.equal(warn.deltaCents, -5000);
  assert.match(warn.text, /ya incluía ese día/);
  assert.match(warn.text, /bajará 50,00/);
  // El mismo día del corte también avisa; después, no.
  assert.ok(M.openingBalanceWarning(st,
    { accountId: 'banco', date: '2026-12-10', kind: 'ingreso', amountCents: 5000 }));
  assert.equal(M.openingBalanceWarning(st,
    { accountId: 'banco', date: '2026-12-11', kind: 'gasto', amountCents: 5000 }), null);
  // El cálculo no cambia: apuntarlo baja el saldo, como hasta ahora.
  st.movements.push({ id: 'm', date: '2026-12-05', kind: 'gasto', amountCents: 5000,
    accountId: 'banco', category: 'Otros', note: '' });
  assert.equal(M.accountBalance(st, st.accounts.find(a => a.id === 'banco')), 95000);
});

test('2.4 omitir este mes: estado, pendientes, copia y desomitir', () => {
  const st = M.emptyState(); st.onboarded = true;
  M.adjustAccount(st, 'banco', 100000, '2026-12-01');
  st.recurring.push(rec({ createdAt: '2026-11-01', day: 20, amountCents: 13177, name: 'Dentista' }));
  assert.equal(M.recurringStatus(st, st.recurring[0], '2026-12', '2026-12-25'), 'vencido');
  M.skipRecurring(st, 'r1', '2026-12');
  assert.deepEqual(st.recurring[0].skippedPeriods, ['2026-12']);
  assert.equal(M.recurringStatus(st, st.recurring[0], '2026-12', '2026-12-25'), 'omitido');
  assert.ok(!M.pendingPayments(st, '2026-12-25').some(p => p.period === '2026-12'));
  assert.equal(M.allPaymentsForMonth(st, '2026-12', '2026-12-25')[0].status, 'omitido');
  assert.ok(!M.filterMovements(st, { period: '2026-12', pendingOnly: true, today: '2026-12-25' })
    .pending.some(p => p.period === '2026-12'));
  assert.equal(M.forecast(st, '2026-12-25').pendingCents, 13177); // noviembre sigue vencido
  // Enero sigue tocando: omitir un mes no apaga el pago.
  assert.equal(M.recurringStatus(st, st.recurring[0], '2027-01', '2026-12-25'), 'pendiente');
  // Copia ida y vuelta y normalize conservan skippedPeriods.
  const round = M.importBackup(M.exportBackup(st));
  assert.deepEqual(round.recurring[0].skippedPeriods, ['2026-12']);
  assert.equal(M.recurringStatus(round, round.recurring[0], '2026-12', '2026-12-25'), 'omitido');
  assert.deepEqual(M.normalizeState(JSON.parse(JSON.stringify(st))).recurring[0].skippedPeriods,
    ['2026-12']);
  // Apuntar un mes omitido lo desomite; omitir un mes apuntado se rechaza.
  M.payRecurring(st, 'r1', '2026-12');
  assert.deepEqual(st.recurring[0].skippedPeriods, []);
  assert.throws(() => M.skipRecurring(st, 'r1', '2026-12'), /ya está apuntado/);
  M.unpayRecurring(st, 'r1', '2026-12');
  M.skipRecurring(st, 'r1', '2026-12');
  M.unskipRecurring(st, 'r1', '2026-12');
  assert.equal(M.recurringStatus(st, st.recurring[0], '2026-12', '2026-12-25'), 'vencido');
  assert.deepEqual(M.assertInvariants(st), []);
});

test('2.5 closeDay en el modelo: turno, bote y gasto con origin', () => {
  const st = M.emptyState(); st.onboarded = true;
  // Movimiento manual con la misma nota: no es el gasto del cierre.
  st.movements.push({ id: 'manual', date: '2026-12-11', kind: 'gasto', amountCents: 999,
    accountId: 'efectivo', category: 'Otros', note: 'Gasto del día', link: null });
  const out = M.closeDay(st, { date: '2026-12-11', worked: true, start: '09:00', end: '17:00',
    boteCents: 4500, method: 'efectivo', expenseCents: 1200,
    expenseCategory: 'Comida', expenseAccountId: 'efectivo' });
  assert.equal(out.shift.type, 'trabajado');
  assert.equal(out.expenseMovement.origin, 'cierre-dia');
  assert.equal(st.movements.find(m => m.id === 'manual').amountCents, 999);
  assert.equal(M.accountBalance(st, M.cashAccount(st)), 4500 - 1200 - 999);
  // Cerrar otra vez actualiza el gasto del cierre, no el manual ni duplica.
  M.closeDay(st, { date: '2026-12-11', worked: true, start: '09:00', end: '17:00',
    boteCents: 4500, method: 'efectivo', expenseCents: 1500,
    expenseCategory: 'Comida', expenseAccountId: 'efectivo' });
  assert.equal(st.movements.filter(m => m.origin === 'cierre-dia').length, 1);
  assert.equal(st.movements.find(m => m.id === 'manual').amountCents, 999);
  // Vaciar el gasto borra solo el del cierre.
  M.closeDay(st, { date: '2026-12-11', worked: true, start: '09:00', end: '17:00',
    expenseCents: null, clearExpense: true });
  assert.equal(st.movements.filter(m => m.origin === 'cierre-dia').length, 0);
  assert.ok(st.movements.some(m => m.id === 'manual'));
  assert.deepEqual(M.assertInvariants(st), []);
  // origin sobrevive a la copia; al cargar, la nota antigua sin link se marca.
  M.closeDay(st, { date: '2026-12-12', worked: true, start: '09:00', end: '17:00',
    expenseCents: 700, expenseCategory: 'Otros', expenseAccountId: 'efectivo' });
  const round = M.importBackup(M.exportBackup(st));
  assert.equal(round.movements.find(m => m.date === '2026-12-12').origin, 'cierre-dia');
  const legacy = M.normalizeState({ onboarded: true,
    accounts: st.accounts, movements: [{ id: 'old', date: '2026-12-01', kind: 'gasto',
      amountCents: 500, accountId: 'efectivo', category: 'Otros',
      note: 'Gasto del día', link: null }], settings: {} });
  assert.equal(legacy.movements[0].origin, 'cierre-dia');
  // Sin trabajar y con bote no se cierra a la fuerza.
  assert.throws(() => M.closeDay(st, { date: '2026-12-13', worked: false, boteCents: 1000 }),
    /trabajado/);
});

test('2.6 bote aleatorio con semilla: invariantes y saldo esperado', () => {
  // PRNG con semilla fija: la misma secuencia en cada ejecución.
  const mulberry32 = seed => () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const dates = Array.from({ length: 20 }, (_, i) =>
    `2026-${String(1 + Math.floor(i / 4)).padStart(2, '0')}-${String(2 + (i % 4) * 6).padStart(2, '0')}`);
  let sequences = 0, ops = 0;
  for (let seq = 0; seq < 240; seq++) {
    const rnd = mulberry32(20261211 + seq);
    let st = M.emptyState(); st.onboarded = true;
    st.accounts[0].openingCents = 100000; st.accounts[0].confirmed = true;
    st.accounts[1].openingCents = 200000; st.accounts[1].confirmed = true;
    const opening = 300000;
    // Oráculo independiente: por fecha, importe y si tiene patas en cuentas.
    const oracle = new Map(); // date -> {amount, legs, historical, incomeOff, status}
    const expectedTotal = () => opening +
      [...oracle.values()].reduce((s, o) => s + (o.legs ? o.amount : 0), 0);
    for (let step = 0; step < 14; step++) {
      ops++;
      const roll = rnd();
      const date = dates[Math.floor(rnd() * dates.length)];
      if (roll < 0.55) { // upsertBote
        const amount = [0, 1000, 2550, 4500, 6000, 12345][Math.floor(rnd() * 6)];
        const status = rnd() < 0.25 ? 'pendiente' : 'cobrado';
        const historical = rnd() < 0.2;
        const method = ['efectivo', 'tarjeta', 'mixto'][Math.floor(rnd() * 3)];
        const prev = oracle.get(date);
        M.upsertBote(st, { date, amountCents: amount, status, method,
          cashCents: method === 'mixto' ? Math.floor(amount / 3) : null },
          { historical });
        let legs = false, hist = false, off = false;
        if (status === 'cobrado' && amount > 0) {
          if (prev?.legs) legs = true;
          else if (st.settings.boteIncome !== false &&
              (prev?.status === 'pendiente' || (!prev?.historical && !historical))) legs = true;
          else { hist = true;
            // Histórico importado nunca es incomeOff; un incomeOff editado
            // lo sigue siendo aunque la UI pase historical; nuevo con el
            // ajuste apagado nace incomeOff; nuevo histórico, no.
            off = prev?.historical && !prev?.incomeOff ? false
              : prev?.incomeOff ? true : !historical; }
        }
        if (status === 'cobrado' && amount === 0) { hist = !!prev?.historical; off = !!prev?.incomeOff; }
        oracle.set(date, { amount, legs, historical: hist, incomeOff: off, status });
      } else if (roll < 0.7) { // deleteBote
        M.deleteBote(st, date);
        oracle.delete(date);
      } else if (roll < 0.85) { // setBoteIncome
        const enabled = rnd() < 0.5;
        const apply = rnd() < 0.7;
        M.setBoteIncome(st, enabled, apply);
        if (apply && enabled)
          for (const o of oracle.values())
            if (o.status !== 'pendiente' && o.amount > 0 && o.incomeOff) {
              o.legs = true; o.incomeOff = false; o.historical = false; }
        if (apply && !enabled)
          for (const o of oracle.values())
            if (o.status !== 'pendiente' && o.amount > 0 && o.legs) {
              o.legs = false; o.incomeOff = true; o.historical = true; }
      } else { // exportar/importar: ni un céntimo se mueve
        const before = M.totalBalance(st);
        st = M.importBackup(M.exportBackup(st));
        assert.equal(M.totalBalance(st), before, `seq ${seq} paso ${step}: copia mueve dinero`);
      }
      assert.deepEqual(M.assertInvariants(st), [],
        `seq ${seq} paso ${step}: invariantes`);
      assert.equal(M.totalBalance(st), expectedTotal(),
        `seq ${seq} paso ${step}: saldo esperado`);
    }
    sequences++;
  }
  assert.ok(sequences >= 200 && ops >= 200 * 14);
});

test('2.1/2.4 UI: Hoy dice el horizonte, Ajustes lo ofrece y Finanzas omite', async () => {
  const { projectFileExists } = await import('./sources.mjs');
  const plano = projectFileExists('app.js');
  const imp = n => import(plano ? `../${n}` : `../js/${n}`);
  const { createViewHoy } = await imp('view-hoy.js');
  const { createViewFinanzas } = await imp('view-finanzas.js');
  const { createViewAjustes } = await imp('view-ajustes.js');
  const st = M.emptyState(); st.onboarded = true;
  M.adjustAccount(st, 'banco', 30000, '2026-12-31');
  st.recurring.push(rec());
  const ctx = { getState: () => st, save: () => true, render: () => {}, toast: () => {},
    openSheet: () => {}, closeSheet: () => {},
    field: (l, i) => `<div class="field"><label>${l}</label>${i}</div>`,
    header: t => `<header><h1>${t}</h1></header>`, holidayName: () => null,
    holidaysForYear: () => [], holidayYearsLoaded: () => [2026], vacMode: () => 'naturales',
    vacUsedCount: () => 0, today: () => '2026-12-31', clampPeriod: p => p,
    fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
    dias: n => `${n} días`, prefs: { calcOpen: true }, corrupt: {},
    safeGet: () => String(Date.now()), syncPill: () => '', syncStatusText: () => '',
    syncClient: { session: null }, getCatKind: () => 'gasto', readHistory: () => [],
    localHolidayEntries: () => [], categorySummaryRows: () => [],
    freqLabel: () => 'Cada mes', getFinMonth: () => '2027-01', getFinCatKind: () => 'gasto',
    monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
    swipeRow: (inner, actions) => inner + actions, getFinShow: () => 120,
    getFinView: () => 'pagos', getFinFiltersOpen: () => false,
    autoBackupInfo: () => ({ rows: [], warning: '' }), getSubView: () => 'dinero' }; // v195: en su subpantalla push
  const hoy = createViewHoy(ctx).renderHoy();
  // v214 (Adri): Hoy manda Patrimonio (300,00) y «Puedes gastar»
  // (−300,00, con su horizonte) vive en Finanzas; el extra del
  // horizonte ya no se pinta en Hoy.
  // v261: héroe = Puedes gastar (−300,00); total 300,00 secundario.
  assert.match(hoy, /Mi dinero[\s\S]*?home-spend-amount[^>]*>−300<span class=\"hero-cents\">,00/);
  assert.match(hoy, /Total 300,00/);
  assert.doesNotMatch(hoy, /Patrimonio total|Incluye 600,00/i);
  // v249 (P1-9): el banner es cifra de hoy, solo en el mes en curso;
  // en enero (mes visto futuro) no se enseña bajo su cabecera.
  assert.doesNotMatch(createViewFinanzas(ctx).renderFinanzas(), /spend-banner/);
  const finBanner = createViewFinanzas({ ...ctx, getFinMonth: () => '2026-12' }).renderFinanzas();
  assert.match(finBanner, /Puedes gastar[\s\S]*?−300,00/);
  const ajustes = createViewAjustes(ctx).renderAjustes();
  assert.match(ajustes, /Fin de mes \+ 7 días/);
  assert.match(ajustes, /Tu próximo cobro/);
  st.settings.spendHorizon = 'payday'; st.settings.nextPayDate = '2027-01-15';
  assert.match(createViewAjustes(ctx).renderAjustes(), /id="set-next-pay" value="2027-01-15"/);
  delete st.settings.spendHorizon; delete st.settings.nextPayDate;
  const fin = createViewFinanzas(ctx).renderFinanzas();
  assert.match(fin, /Omitir este mes/);
  M.skipRecurring(st, 'r1', '2027-01');
  const fin2 = createViewFinanzas(ctx).renderFinanzas();
  assert.match(fin2, /Omitidos este mes/);
  assert.match(fin2, /Volver a contar/);
});

});

// ── Origen: tests/v11-fase4.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v11-fase4.test.mjs', async () => {
const mock = __imp7;
const test = __imp1;
const assert = __imp2;
const css = __imp10;
const indexHtml = __imp11;
const sw = __imp12;
const projectFileExists = __imp4;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// Áine v11 Fase 4: una página por pestaña, sin sub-vistas de navegación.
// Comportamiento: se pintan las vistas reales con seed fijo y se comprueba
// orden, acciones únicas y jerarquía en el HTML resultante.
// Reloj fijo: homeModel usa la hora real y el orden de Hoy cambia al acabar el turno.

const plano = projectFileExists('app.js');
const imp = name => import(plano ? `../${name}` : `../js/${name}`);
const M = await imp('model.js');
const { createViewHoy } = await imp('view-hoy.js');
const { createViewFinanzas } = await imp('view-finanzas.js');
const { createViewCalendario } = await imp('view-calendario.js');
const { createViewAjustes } = await imp('view-ajustes.js');
const { createSheetsDia } = await imp('sheets-dia.js');

const TODAY = '2026-12-11';
function seed() {
  const st = M.emptyState();
  st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  st.movements = [
    { id: 'm1', date: '2026-12-02', kind: 'gasto', category: 'Comida', accountId: 'banco', amountCents: 4230, note: 'Mercado', link: null },
    { id: 'm2', date: '2026-12-02', kind: 'ingreso', category: 'Nómina', accountId: 'banco', amountCents: 145000, note: 'Nómina', link: null },
  ];
  st.bote = [{ id: 'b1', date: '2026-12-10', amountCents: 5860, status: 'cobrado', method: 'efectivo' }];
  st.shifts = [
    { id: 's1', date: '2026-12-10', type: 'trabajado', start: '09:00', end: '17:00' },
    { id: 's2', date: '2026-12-12', type: 'previsto', start: '09:00', end: '17:00' },
  ];
  st.recurring = [{ id: 'r1', name: 'Coche', day: 5, amountCents: 32735, kind: 'gasto',
    accountId: 'banco', category: 'Transporte', paidPeriods: {}, createdAt: '2026-01-01' }];
  st.scheduled = [{ id: 'p1', name: 'Dentista', date: '2026-12-20', amountCents: 13177,
    kind: 'gasto', accountId: 'banco', category: 'Salud', paidMovementId: null }];
  st.settings.budgets = { gasto: { Comida: 30000 }, ingreso: {} };
  return st;
}
const header = (title, opts = {}) =>
  `<header>${opts.dateLine || ''}<h1>${title}</h1></header>`;
const field = (label, inner) => `<div class="field"><label>${label}</label>${inner}</div>`;
const base = st => ({
  getState: () => st, save: () => true, render: () => {}, toast: () => {},
  openSheet: () => {}, closeSheet: () => {}, chainSheet: fn => fn(), field, header,
  holidayName: () => null, holidaysForYear: () => [['2026-12-25', 'Navidad']],
  holidayYearsLoaded: () => [2026], vacMode: () => 'naturales', vacUsedCount: () => 0,
  today: () => TODAY, fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`, prefs: {}, corrupt: {},
  safeGet: () => null, syncPill: () => '', syncStatusText: () => '',
  syncClient: { session: null }, clampPeriod: p => p, announce: () => {},
  setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
});
const order = (html, needles) => {
  const idx = needles.map(n => html.indexOf(n));
  idx.forEach((i, k) => assert.ok(i >= 0, `falta «${needles[k]}»`));
  assert.deepEqual([...idx].sort((a, b) => a - b), idx, `orden ${needles.join(' → ')}`);
};
const count = (html, needle) => html.split(needle).length - 1;

function fin(st) {
  const v = createViewFinanzas({ ...base(st),
    categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
    freqLabel: r => `Día ${r.day} de cada mes`, getFinMonth: () => '2026-12',
    getFinCatKind: () => 'gasto', getFinFiltersOpen: () => false,
    monthNav: () => '<div class="month-nav"></div>',
    getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
    swipeRow: (inner, actions) => `<div class="swipe"><div class="actions" aria-hidden="true">${actions.replace(/<button/g, '<button tabindex="-1" aria-hidden="true"')}</div><div class="content">${inner}</div></div>`,
    getFinShow: () => 120 }); return v.renderFinanzas() + (v.renderInformes?.() || '') + v.renderFinanzasFold('categorias');
}

test('4.1 Finanzas: una página, orden mes→cuentas→pagos→categorías→movimientos (v258)', () => {
  const html = fin(seed());
  assert.doesNotMatch(html, /fin-view|Vista de finanzas/);
  // v258: hero del mes, acciones, cuentas.
  order(html, ['Balance de', 'Puedes gastar', 'id="fin-movimientos"', 'id="fin-pagos"', 'Por categoría']);
  assert.match(html, /data-action="fin-filters" aria-expanded="false"/);
  assert.match(html, /Gestionar categorías/);
  assert.match(html, /id="new-category"/);
});

test('4.2 Calendario: nace en Mes, resumen bajo la rejilla; Semana pref v217', () => {
  const st = seed();
  const hoy = createViewHoy(base(st));
  const calCtx = { ...base(st), getCalMonth: () => '2026-12',
    setCalMonth: () => {}, getCalWeekBase: () => null, setCalWeekBase: () => {},
    getHoraShow: () => 8, getChartSel: () => null, setMonthSlide: () => {},
    shiftPeriod: (p, d) => d > 0 ? M.nextPeriod(p) : M.prevPeriod(p),
    dayType: hoy.dayType, dayCell: hoy.dayCell, overdueOn: () => [] };
  // v260: bolsas en la página y resumen del año plegable al final.
  const html = createViewCalendario(calCtx).renderCalendario()
    + createViewCalendario({ ...calCtx, getSubView: () => 'resumen-ano' }).renderCalendario();
  assert.match(html, /Vista del calendario/); assert.match(html, /data-v="semana"/); // v217 S4
  assert.doesNotMatch(html, /Copiar semana a la siguiente/);
  order(html, ['id="cal-track"', 'class="legend legend-', 'Bolsa de horas', 'El bote por meses']);
});

test('4.3 Hoy: Mi dinero principal y Este mes/Tu semana debajo', () => {
  // v220 (Adri): Mi dinero manda, sin tarjeta debajo; Este mes y
  // Tu semana justo debajo, Lo que viene después.
  const html = createViewHoy(base(seed())).renderHoy();
  assert.doesNotMatch(html, /Patrimonio total|Cierre previsto|Cómo se calcula/);
  order(html, ['Mi dinero', 'Este mes', 'Tu semana', 'Lo que viene']);
  assert.match(html, /class="card spend-hero patrimonio-hero"/);
  assert.equal(count(html, 'estimación'), 0);
  assert.doesNotMatch(html, /split-bar|balance-row/);
  assert.match(html, /data-action="goto"[^>]*data-scroll="fin-cuentas"[\s\S]*?Mi dinero/); // v302 UI6
  assert.match(html, /data-scroll="fin-pagos"/);
});

test('4.4 Cerrar el día: bote y método visibles, resto en Más detalles', () => {
  let sheetHtml = '';
  const st = seed();
  const sheets = createSheetsDia({ ...base(st), dispatch: () => {},
    openSheet: html => { sheetHtml = html; },
    amountKeypadHTML: () => '<div data-keypad="bote"></div>',
    bindAmountKeypad: () => ({ cents: () => 0, entered: () => false }),
    signField: () => '', accountOptions: () => '', categoryOptions: () => '',
    vibrate: () => {}, dayType: () => null });
  sheets.openCloseDay(TODAY);
  const fold = sheetHtml.indexOf('Más detalles');
  assert.ok(fold > 0);
  assert.ok(sheetHtml.indexOf('data-keypad="bote"') < fold);
  assert.ok(sheetHtml.indexOf('Método del bote') < fold);
  assert.ok(sheetHtml.indexOf('id="c-start"') > fold);
  assert.ok(sheetHtml.indexOf('id="c-expense"') > fold);
  assert.match(sheetHtml, /<details class="close-details">/);
});

test('4.5 filas: una acción principal visible y ⋯ sin gesto, swipe oculto a AT', () => {
  const html = fin(seed());
  assert.match(html, /data-action="movement-menu"[^>]*aria-label="Más acciones de Mercado"/);
  assert.match(html, /data-action="payment-menu"[^>]*aria-label="Más acciones de Coche"/);
  // La acción principal de pago aparece una vez fuera del swipe oculto.
  const swipeActions = [...html.matchAll(/<div class="actions" aria-hidden="true">([\s\S]*?)<\/div><div class="content">/g)]
    .map(m => m[1]).join('');
  assert.doesNotMatch(swipeActions, /data-action="pay"|data-action="unpay"/);
  const visible = html.replace(/<div class="actions" aria-hidden="true">[\s\S]*?<\/div><div class="content">/g, '<div class="content">');
  assert.doesNotMatch(visible, /data-action="delete-movement"|data-action="delete-payment"/);
});

test('4.6 Ajustes agrupados, copias en lista y diagnóstico; categorías fuera', () => {
  const stA = seed();
  const html = [null, 'dinero', 'turnos', 'apariencia', 'datos', 'cuenta', 'avanzado']
    .map(sub => createViewAjustes({ ...base(stA), getSubView: () => sub, getCatKind: () => 'gasto',
      localHolidayEntries: () => [], readHistory: () => [{ at: '2026-12-11T10:00:00', label: 'Bote apuntado' }],
      autoBackupInfo: () => ({ rows: [{ at: Date.parse('2026-12-10T10:00:00') }], warning: '' }),
      e2eState: () => 'off' }).renderAjustes()).join(''); // v195: índice + subpantallas
  order(html, ['<h2>Dinero</h2>', '<h2>Turnos y bote</h2>', '<h2>Apariencia</h2>',
    '<h2>Datos</h2>', '<h2>Privacidad, en claro</h2>', '<h2>Cuenta y sincronización</h2>',
    '<h2>Diagnóstico</h2>']);
  assert.doesNotMatch(html, /<h2>Categorías<\/h2>|id="new-category"/);
  assert.match(html, /class="auto-backup-row"[\s\S]*?Restaurar/);
  assert.match(html, /Versión aine-v[0-9]+/);
  assert.match(html, /Festivos locales/);
});

test('4.7 tipografía rem/clamp, suelo 12px y contraste AA de temas', () => {
  assert.match(css, /--fs-xs:max\(13px/);
  assert.doesNotMatch(css, /font-size:(?:[0-9]|1[01](?:\.\d+)?)px/);
  assert.match(css, /@media \(prefers-contrast:more\)/);
  assert.match(css, /:focus-visible\{[^}]*outline:/);
  // Contraste calculado desde variables: texto y atenuado sobre superficie.
  const vars = block => Object.fromEntries([...block.matchAll(/(--[\w-]+):(#[0-9a-f]{6})/gi)]
    .map(m => [m[1], m[2]]));
  const lum = hex => {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
      .map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  const dark = vars(css.slice(css.indexOf(':root{'), css.indexOf('html[data-theme="light"]')));
  const lightBlock = css.slice(css.indexOf('html[data-theme="light"]{'));
  const light = vars(lightBlock.slice(0, lightBlock.indexOf('\n}')));
  for (const v of [dark, light]) {
    assert.ok(ratio(v['--text'], v['--surface']) >= 4.5);
    assert.ok(ratio(v['--dim'], v['--surface']) >= 4.5, `dim ${ratio(v['--dim'], v['--surface'])}`);
    assert.ok(ratio(v['--silver'], v['--surface']) >= 3);
  }
});

test('4.8 sin style inline en plantillas ni unsafe-inline en style-src', () => {
  const html = fin(seed()) + createViewHoy(base(seed())).renderHoy();
  assert.doesNotMatch(html, /\sstyle="/);
  assert.doesNotMatch(indexHtml, /style-src[^;]*unsafe-inline/);
  assert.match(sw, /aine-v[0-9]+/);
});

});

// ── Origen: tests/v11-fase5.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v11-fase5.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const readdirSync = __imp13;
const existsSync = __imp14;
const projectFileExists = __imp4;
// Áine v11 Fase 5: arquitectura y calidad. Comportamiento del modelo y
// de las factories; lo estructural (modulepreload, VERSION, ctx mínimo)
// se comprueba sobre las fuentes porque es el contrato de arranque.

const plano = projectFileExists('app.js');
const imp = name => import(plano ? `../${name}` : `../js/${name}`);
const read = name => readFileSync(new URL(plano ? `../${name}` : `../js/${name}`, import.meta.url), 'utf8');
const M = await imp('model.js');

function seed() {
  const st = M.emptyState();
  st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  return st;
}

test('5.1 dominio en el modelo: isBoteMovement, entra, forecastBote, copyWeek, vacaciones', () => {
  assert.equal(M.isBoteMovement({ boteId: 'b1' }), true);
  assert.equal(M.isBoteMovement({ link: { type: 'bote', id: 'b1' } }), true);
  assert.equal(M.isBoteMovement({ link: { type: 'recurring', id: 'r1' } }), false);
  assert.equal(M.isBoteMovement(null), false);

  const st = seed();
  st.movements = [{ id: 'm1', date: '2026-12-02', kind: 'ingreso', category: 'Nómina',
    accountId: 'banco', amountCents: 145000, note: '', link: null }];
  st.bote = [
    { id: 'b1', date: '2026-12-10', amountCents: 5860, status: 'cobrado', method: 'efectivo' },
    { id: 'b2', date: '2026-12-11', amountCents: 4000, status: 'pendiente', method: 'efectivo' },
  ];
  st.shifts = [{ id: 's1', date: '2026-12-12', type: 'previsto', start: '09:00', end: '17:00' }];
  const entra = M.monthEntraDetail(st, '2026-12');
  assert.equal(entra.ingresosApuntados, 145000);
  assert.equal(entra.boteCobrado, 5860);
  assert.equal(entra.botePendiente, 4000);
  assert.doesNotMatch(entra.text, /aparte de tu nómina/); // v283
  // Previsión: media 90 días (5860 en 1 día no llega al mínimo de 5:
  // cae a la del mes) + 1 previsto restante.
  assert.equal(M.forecastBote(st, '2026-12', '2026-12-11'), 5860 + 4000 + 5860); // v271: + pendiente conocido
  assert.equal(M.forecastBote(st, '2026-11', '2026-12-11'), null);

  const st2 = seed();
  st2.shifts = [
    { id: 'a', date: '2026-12-07', type: 'trabajado', start: '09:00', end: '17:00' },
    { id: 'b', date: '2026-12-08', type: 'libre', start: null, end: null },
  ];
  st2.bote = [{ id: 'bb', date: '2026-12-15', amountCents: 1000, status: 'cobrado' }];
  assert.equal(M.copyWeek(st2, '2026-12-07'), 1); // el 15 tiene bote: no se pisa
  const copied = st2.shifts.find(s => s.date === '2026-12-14');
  assert.equal(copied.type, 'previsto');
  assert.equal(M.copyWeek(st2, '2026-12-07'), 0);

  const st3 = seed();
  st3.bote = [{ id: 'x', date: '2026-12-24', amountCents: 1000, status: 'cobrado' }];
  const plan = M.vacationRangePlan(st3, '2026-12-23', '2026-12-25',
    { mode: 'naturales', holidayName: () => null });
  assert.deepEqual([plan.span, plan.marked, plan.skippedBote, plan.countable], [3, 2, 1, 2]);
  const done = M.markVacationRange(st3, '2026-12-23', '2026-12-25');
  assert.equal(done.marked, 2);
  assert.equal(st3.shifts.filter(s => s.type === 'vacaciones').length, 2);
});

test('5.5 pendingItems con clave estable y 5.6 overdueOn sin firma por celda', async () => {
  const { createViewHoy } = await imp('view-hoy.js');
  const st = seed();
  st.shifts = [{ id: 's1', date: '2026-12-10', type: 'trabajado', start: '09:00', end: '17:00' }];
  st.recurring = [{ id: 'r1', name: 'Coche', day: 5, amountCents: 32735, kind: 'gasto',
    accountId: 'banco', category: 'Transporte', paidPeriods: {}, createdAt: '2026-01-01' }];
  const hoy = createViewHoy({
    getState: () => st, save: () => true, render: () => {}, toast: () => {},
    openSheet: () => {}, closeSheet: () => {}, field: (l, i) => i,
    header: t => `<h1>${t}</h1>`, holidayName: () => null, vacUsedCount: () => 0,
    today: () => '2026-12-11', fmtSignedEUR: c => M.fmtEUR(c),
    dias: n => `${n} días`, prefs: {}, corrupt: {}, safeGet: () => null,
    syncPill: () => '', setTab: () => {}, setFinMonth: () => {},
    openBoteSheet: () => {}, openDaySheet: () => {}, syncClient: { session: null },
  });
  const items = hoy.pendingItems();
  assert.ok(items.length >= 2);
  for (const it of items) assert.match(it.key, /^[^:]+(?::[^:]+)*:\d{4}-\d{2}-\d{2}(?::.+)?$/);
  assert.equal(new Set(items.map(i => i.key)).size, items.length);
  const html = hoy.renderHoy();
  assert.match(html, /home-coming-row" data-key="/);
  assert.doesNotMatch(html, /data-action="pending" data-i=/);
  // La firma se calcula una vez por pintado: el código ya no serializa
  // recurring/scheduled dentro de overdueOn.
  const src = read('view-hoy.js');
  const body = src.slice(src.indexOf('function overdueOn'), src.indexOf('function pendingItems'));
  assert.doesNotMatch(body, /JSON\.stringify/);
  assert.equal(hoy.overdueOn('2026-12-05').length, 1);
  assert.equal(hoy.overdueOn('2026-12-06').length, 0);
});

test('5.7 toast con kind explícito, sin regex sobre el texto', async () => {
  const toastRoot = { _html: '', firstChild: null,
    set innerHTML(h) { this._html = h;
      this.firstChild = h ? { classList: { add() {} }, addEventListener() {} } : null; },
    get innerHTML() { return this._html; } };
  globalThis.document = { querySelector: s => s === '#toast-root' ? toastRoot : null };
  globalThis.matchMedia = () => ({ matches: true });
  const { createToast } = await imp('toast.js');
  const { toast } = createToast({ getState: () => ({}), setState: () => {},
    save: () => true, render: () => {}, closeSheet: () => {},
    bumpChain: () => {}, vibrate: () => {} });
  toast('Revisa esto, pero es un aviso.', null, { kind: 'info' });
  assert.match(toastRoot.innerHTML, /toast info/);
  toast('Todo bien en apariencia.', null, { kind: 'error' });
  assert.match(toastRoot.innerHTML, /toast error/);
  toast('Sin kind: por defecto ok, nunca adivinado del texto.');
  assert.match(toastRoot.innerHTML, /toast ok/);
  assert.doesNotMatch(read('toast.js'), /Revisa\|Falta/);
});

test('5.8 migrateState ligero e importLegacy con alias, mismo resultado', () => {
  const st = seed();
  st.movements = [{ id: 'm1', date: '2026-12-02', kind: 'gasto', category: 'Comida',
    accountId: 'banco', amountCents: 4230, note: 'Mercado', link: null }];
  const viaMigrate = M.migrateState(JSON.parse(JSON.stringify(st)));
  const viaImport = M.importBackup(JSON.stringify(st));
  assert.deepEqual(JSON.parse(JSON.stringify(viaMigrate)),
    JSON.parse(JSON.stringify(viaImport)));
  // Alias heredados (Argent/Muse) siguen entrando por importLegacy.
  const legacy = M.importLegacy(JSON.stringify({ cuentas: [{ id: 1, nombre: 'Banco', tipo: 'banco' }],
    movimientos: [{ id: 9, date: '2026-12-01', amount: 12.5, accountId: 1 }] }));
  assert.equal(legacy.accounts.some(a => a.name === 'Banco'), true);
  assert.equal(legacy.movements.length, 1);
  // normalizeState ya no pasa por JSON.stringify del estado entero.
  const src = read('model-dinero.js'); // v316 Fase 4c
  const norm = src.slice(src.indexOf('export function normalizeStateWithReport'),
    src.indexOf('export function normalizeState('));
  assert.doesNotMatch(norm, /importBackup\(JSON\.stringify/);
});

test('5.3/5.4/5.10/5.11 actions a nivel de módulo, ctx mínimo, preload y VERSION única', () => {
  const app = read('app.js');
  assert.ok(app.split('\n').length <= 840, // v303: early-tap + tick iOS + sonda de plegables
     'app.js debe seguir compacto tras extraer acciones');
  assert.doesNotMatch(app, /const actions = \{/);
  assert.match(app, /console\.warn\(.*[Aa]cción desconocida/);
  // Cada factory recibe solo lo que desestructura (lista explícita en
  // app.js): nada de pasar el appCtx entero a las vistas/hojas.
  assert.doesNotMatch(app, /createViewHoy\(appCtx\)|createSheetsDia\(appCtx\)/);
  assert.match(app, /const pickCtx =/);
  for (const f of ['view-hoy.js', 'view-calendario.js', 'view-finanzas.js',
    'view-ajustes.js', 'sheets-dia.js', 'sheets-dinero.js', 'sheets-misc.js'])
    assert.doesNotMatch(read(f), /@param <class/, f);
  const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const preloads = [...index.matchAll(/rel="modulepreload" href="([^"]+)"/g)]
    .map(m => m[1].replace(/^js\//, ''));
  const modules = readdirSync(new URL(plano ? '../' : '../js/', import.meta.url))
    .filter(f => f.endsWith('.js') && !['boot.js', 'theme-boot.js', 'sw.js', 'ledger-queue-runner.js', 'ledger-batches.js', 'ledger-commit.js', 'ledger-read.js', 'ledger-coordinator.js', 'ledger-auth-lifecycle.js', 'ledger-rehearsal.js', 'ledger-legacy-inventory.js', 'demo.js', 'design.js', 'interactions.js', 'navigation.js', 'overview.js', 'profile.js', 'search.js', 'symbols.js', 'types.js'].includes(f));
  assert.deepEqual(preloads.sort(), modules.sort());
  const constants = read('constants.js');
  const version = constants.match(/export const VERSION = '(aine-v\d+)'/)?.[1];
  assert.ok(version, 'VERSION en constants.js');
  assert.match(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), new RegExp(`CACHE = '${version}'|VERSION`));
  assert.doesNotMatch(read('view-ajustes.js'), /aine-v\d+/);
  assert.match(read('view-ajustes.js'), /VERSION/);
});

test('5.2 mutaciones de ajustes por dispatch (sin rollback a mano)', () => {
  const app = read('actions.js');
  for (const action of ['theme', 'vibration', 'spend-horizon', 'add-category'])
    assert.match(app, new RegExp(`'${action}':|${action}:`), action);
  assert.doesNotMatch(app, /if \(!save\(\)\) state\.settings\.theme = prev/);
  assert.doesNotMatch(app, /Object\.assign\(state\.settings, prevSettings\)/);
});

test('5.9 E2E fuera del zip y CI opcional presente', () => {
  const root = new URL('../', import.meta.url);
  // En el repo el E2E vive en tests/e2e/; en el zip de la app no va.
  if (existsSync(new URL('tests/e2e/', root)))
    assert.ok(existsSync(new URL('tests/e2e/package.json', root)));
  assert.ok(existsSync(new URL('.github/workflows/ci.yml', root)));
  const ci = readFileSync(new URL('.github/workflows/ci.yml', root), 'utf8');
  assert.match(ci, /node --test/);
});

test('pickCtx: todo nombre pedido existe en appCtx o en LATE_NAMES (nada llega undefined)', () => {
  const app = read('app.js');
  const literal = app.slice(app.indexOf('const appCtx = {'), app.indexOf('\n};', app.indexOf('const appCtx = {')));
  const keys = new Set([...literal.matchAll(/(?:^|[,{]\s*)([A-Za-z_$][\w$]*)\s*(?=[:,}])/gm)].map(m => m[1]));
  const late = app.slice(app.indexOf('const LATE_NAMES'), app.indexOf('];', app.indexOf('const LATE_NAMES')));
  for (const m of late.matchAll(/'([A-Za-z]+)'/g)) keys.add(m[1]);
  const missing = [];
  for (const m of app.matchAll(/pickCtx\(([\s\S]*?)\)\)/g))
    for (const s of m[1].matchAll(/'([^']*)'/g))
      for (const name of s[1].split(' ')) if (name && !keys.has(name)) missing.push(name);
  assert.deepEqual(missing, [], `pickCtx pide nombres que appCtx no tiene: ${missing.join(', ')}`);
});

});

// ── Origen: tests/v170.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v170.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp9;

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

const state = () => {
  const s = M.emptyState();
  s.accounts = [
    { id: 1, name: 'Efectivo', type: 'efectivo', openingCents: 0, openingDate: '2026-01-01', confirmed: true },
    { id: 2, name: 'Banco', type: 'banco', openingCents: 0, openingDate: '2026-01-01', confirmed: true },
    { id: 3, name: 'Tarjeta prepago', type: 'tarjeta', openingCents: 0, openingDate: '2026-01-01', confirmed: true },
  ];
  return s;
};

test('v170 · mover un bote de fecha conserva la cuenta de su pata', () => {
  const s = state();
  M.upsertBote(s, { date: '2026-12-10', amountCents: 5000, status: 'cobrado', method: 'tarjeta' });
  // La pata vivía en la prepago, no en el Banco por defecto.
  s.movements[0].accountId = 3;
  const id = s.bote[0].id;
  M.moveBote(s, '2026-12-10', { date: '2026-12-11', amountCents: 5000, status: 'cobrado', method: 'tarjeta', note: '' });
  assert.equal(s.bote.length, 1);
  assert.equal(s.bote[0].id, id);
  assert.equal(s.bote[0].date, '2026-12-11');
  assert.deepEqual(s.movements.map(m => [m.date, m.accountId, m.amountCents]),
    [['2026-12-11', 3, 5000]]);
  // El día origen pierde la marca automática; el destino queda trabajado.
  assert.equal(s.shifts.find(x => x.date === '2026-12-10'), undefined);
  assert.equal(s.shifts.find(x => x.date === '2026-12-11')?.type, 'trabajado');
});

test('v170 · mover un bote incomeOff no lo convierte en histórico', () => {
  const s = state();
  s.settings.boteIncome = false;
  M.upsertBote(s, { date: '2026-12-10', amountCents: 5000, status: 'cobrado', method: 'efectivo' });
  assert.equal(s.bote[0].incomeOff, true);
  assert.equal(s.movements.length, 0);
  M.moveBote(s, '2026-12-10', { date: '2026-12-12', amountCents: 5000, status: 'cobrado', method: 'efectivo', note: '' });
  assert.equal(s.bote[0].date, '2026-12-12');
  assert.equal(s.bote[0].incomeOff, true);
  assert.equal(s.movements.length, 0);
});

test('v170 · mover a un día que ya tiene bote se rechaza sin tocar nada', () => {
  const s = state();
  M.upsertBote(s, { date: '2026-12-10', amountCents: 5000, status: 'cobrado', method: 'efectivo' });
  M.upsertBote(s, { date: '2026-12-11', amountCents: 3000, status: 'cobrado', method: 'efectivo' });
  assert.throws(() => M.moveBote(s, '2026-12-10',
    { date: '2026-12-11', amountCents: 5000, status: 'cobrado', method: 'efectivo', note: '' }),
    /ya tiene bote/);
  assert.deepEqual(s.bote.map(b => [b.date, b.amountCents]).sort(),
    [['2026-12-10', 5000], ['2026-12-11', 3000]]);
  assert.equal(s.movements.length, 2);
});

test('[texto] v170 · la hoja de bote mueve con moveBote, no borra y recrea', () => {
  const dia = read('sheets-dia.js');
  assert.match(dia, /M\.moveBote\(getState\(\), date,/);
  assert.doesNotMatch(dia, /if \(existing && d !== date\) M\.deleteBote/);
});

test('v170 · mes de inicio anterior a la creación avisa, no se ignora en silencio', () => {
  // Nuevo pago creado hoy con inicio pasado: esos meses no vencen.
  assert.match(M.recurringAnchorWarning(null, '2026-09', '2026-12-18'), /no se contarán como vencidos/);
  // Existente creado en diciembre con inicio en septiembre: igual.
  assert.match(M.recurringAnchorWarning({ createdAt: '2026-12-10' }, '2026-09', '2026-12-18'),
    /no se contarán como vencidos/);
  // Inicio en el mes de creación o futuro: sin aviso.
  assert.equal(M.recurringAnchorWarning({ createdAt: '2026-09-10' }, '2026-09', '2026-12-18'), null);
  assert.equal(M.recurringAnchorWarning(null, '2026-12', '2026-12-18'), null);
  assert.equal(M.recurringAnchorWarning(null, '2027-02', '2026-12-18'), null);
});

test('[texto] v170 · la hoja de pago fijo muestra el aviso de inicio pasado', () => {
  assert.match(read('sheets-dinero.js'), /M\.recurringAnchorWarning\(existing, anchor, today\(\)\)/);
});

});

// ── Origen: tests/v171.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v171.test.mjs', async () => {
const test = __imp8;
const assert = __imp2;
const M = __imp9;
const createDispatch = __imp15;
const createSyncClient = __imp16;
const e2eCloudProblem = __imp17;
const encryptState = __imp18;
const unlockState = __imp19;
const generatePassphrase = __imp20;
const passphraseStrength = __imp21;

const clone = v => JSON.parse(JSON.stringify(v));

test('v171 mutadores inválidos no dejan estado a medias', () => {
  const cases = [
    st => M.moveBote(st, '2026-12-01', { date: '2026-12-02', amountCents: 10.5 }),
    st => M.closeDay(st, { date: '2026-12-01', boteCents: 10.5 }),
    st => M.upsertBote(st, { date: '2026-12-03', amountCents: 10.5 }),
    st => M.adjustAccount(st, 1, 10.5),
    st => M.setBudget(st, 'gasto', 'Comida', 10.5),
    st => M.payRecurring(st, 999, '2026-12', 10.5),
    st => M.payScheduled(st, 999),
    st => M.setBoteIncome(st, 'sí'),
  ];
  for (const fn of cases) {
    const st = M.normalizeState({ onboarded: true,
      bote: [{ date: '2026-12-01', amountCents: 5000, status: 'cobrado' }],
      shifts: [{ date: '2026-12-01', type: 'trabajado', start: '09:00', end: '17:00' }],
      movements: [{ id: 1, date: '2026-12-01', kind: 'ingreso', amountCents: 5000, accountId: 1, category: 'Bote', note: 'Bote', boteDate: '2026-12-01' }] });
    const before = clone(st);
    assert.throws(() => fn(st));
    assert.deepEqual(clone(st), before);
  }
});

test('v171 dispatch sin deshacer restaura y relanza', () => {
  let state = { n: 1 };
  const { dispatch } = createDispatch({ withUndo: () => true, save: () => true,
    render: () => {}, toast: () => {}, snapshot: () => JSON.stringify(state),
    setState: next => { state = next; } });
  assert.throws(() => dispatch({ undo: false, persist: true,
    mutate: () => { state.n = 2; throw new Error('boom'); } }), /boom/);
  assert.equal(state.n, 1);
});

test('v171 nube en claro o sobre antiguo exigen decisión', () => {
  assert.equal(e2eCloudProblem({ e2e: true, encrypted: false, cloudExists: true }), 'plain');
  assert.equal(e2eCloudProblem({ e2e: true, encrypted: true, seq: 2, maxSeq: 3 }), 'replay');
  assert.equal(e2eCloudProblem({ e2e: true, encrypted: true, seq: null, maxSeq: 3 }), 'replay');
  assert.equal(e2eCloudProblem({ e2e: true, encrypted: true, seq: null, maxSeq: 0 }), null);
  assert.equal(e2eCloudProblem({ e2e: false, encrypted: false, cloudExists: true }), null);
});

test('v171 signOut local por defecto y global aparte', async () => {
  const urls = [];
  const data = new Map([['aine-supabase-session-v1', JSON.stringify({
    access_token: 'a', refresh_token: 'r', expires_at: Date.now() + 3600000,
    user: { id: 'u1', email: 'a@b.es' } })]]);
  const storage = { get: k => data.get(k) || null, set: (k, v) => data.set(k, v), del: k => data.delete(k) };
  const fetchFn = async url => { urls.push(url); return { ok: true, text: async () => '' }; };
  const c = createSyncClient({ fetchFn, storage, url: 'https://example.test', key: 'k' });
  await c.signOut();
  assert.match(urls[0], /logout\?scope=local$/);
});

test('v171 frase NFKC en sobres nuevos y compatibilidad antigua', async () => {
  const nfc = 'café con leche y pan tostado';
  const nfd = nfc.normalize('NFD');
  const env = await encryptState({ ok: 1 }, nfc);
  assert.equal(env.norm, 1);
  assert.deepEqual((await unlockState(env, nfd)).state, { ok: 1 });
  assert.equal(generatePassphrase().trim().split(/\s+/).length, 6); // v202: 6 palabras de 1024 (≈60 bits), antes 5 de 64 (30)
  assert.ok(passphraseStrength('corta') < passphraseStrength(generatePassphrase()));
});

});

// ── Origen: tests/v172.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v172.test.mjs', async () => {
const test = __imp8;
const assert = __imp2;
const fs = __imp22;
const vm = __imp23;
const M = __imp9;
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('v172 tema local: aine-theme manda y settings.theme no se fusiona ni sella',()=>{
 const boot=read('theme-boot.js');
 const run=(store)=>{const html={dataset:{}};const meta={content:''};vm.runInNewContext(boot,{localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>store[k]=v},document:{documentElement:html,querySelector:()=>meta},matchMedia:()=>({matches:false})});return {html,meta,store}};
 let r=run({'aine-theme':'light','aine-data-v1':JSON.stringify({settings:{theme:'dark'}})});
 assert.equal(r.html.dataset.theme,'light');
 r=run({'aine-data-v1':JSON.stringify({settings:{theme:'light'}})});
 assert.equal(r.html.dataset.theme,'light'); assert.equal(r.store['aine-theme'],'light');
 const local=M.emptyState(); local.settings.theme='dark'; local.settingsUpdatedAt={theme:1000};
 const cloud=M.emptyState(); cloud.settings.theme='light'; cloud.settingsUpdatedAt={theme:2000};
 const merged=M.mergeStates(local,cloud).state;
 assert.notEqual(merged.settings.theme,'light');
 const prev=M.emptyState(); const next=M.emptyState(); next.settings.theme='light';
 M.stampStateChanges(prev,next,3000); assert.equal(next.settingsUpdatedAt?.theme,undefined);
 assert.match(read('actions.js'),/prefs\.theme/); assert.match(read('store.js'),/aine-theme/);
});

test('v172 almacenamiento: límite estimado sin sonda (v251), estimate y avisos 60/80',()=>{
 const store=read('store.js'), app=read('app.js');
 // v251 (P3-26): fuera la búsqueda binaria que llenaba localStorage;
 // el límite se estima con navigator.storage.estimate (ver v251).
 assert.match(store,/estimateLocalStorageLimit/);
 assert.doesNotMatch(store,/aine-storage-probe-v1',|x'\.repeat/);
 assert.match(store,/navigator\.storage\?\.estimate/); assert.match(app,/pct >= 80/); assert.match(app,/pct >= 60/);
});

test('v172 guardado incremental: caché validada no oculta mutaciones',()=>{
 const prev=M.emptyState(); prev.movements=[{id:'1',date:'2026-12-01',amountCents:100,updatedAt:10}];
 const next=structuredClone(prev);
 assert.equal(M.stampStateChanges(prev,next,20),0);
 next.movements[0].amountCents=200;
 assert.equal(M.stampStateChanges(prev,next,30),1); assert.equal(next.movements[0].updatedAt,30);
 assert.match(read('model-dinero.js'),/WeakMap/); assert.doesNotMatch(read('store.js'),/stampStateChanges\(JSON\.parse\(lastSaved\)/);
});

test('v172 diagnóstico tombstones y comportamiento categorías por entrada (v248)',()=>{
 assert.match(read('view-ajustes.js'),/Tombstones/);
 const local=M.emptyState(); local.categories={gasto:['A'],ingreso:[]}; local.settingsUpdatedAt={categories:2000};
 const cloud=M.emptyState(); cloud.categories={gasto:['B'],ingreso:[]}; cloud.settingsUpdatedAt={categories:1000};
 // v248 (P0-5): categorías se fusionan por entrada, no como bloque:
 // añadir una en cada aparato une ambas (antes ganaba una clave).
 assert.deepEqual(M.mergeStates(local,cloud).state.categories.gasto,['A','B']);
 assert.ok(fs.existsSync(new URL('../docs/fase2-tombstones-presupuestos.md',import.meta.url)));
});

});

// ── Origen: tests/v174.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v174.test.mjs', async () => {
const test = __imp8;
const assert = __imp2;
const execFileSync = __imp24;
const M = __imp9;
const createErrorNoticeGate = __imp25;
// Fase 4 (auditoría v170): calidad del modelo y pruebas.
// 4.1 fuzz con semilla, 4.4 limpieza, 4.5 aviso global de errores.
// Sin campo mode (4.2 necesita OK) y sin tocar cifras visibles.

const mulberry32 = seed => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const clone = x => JSON.parse(JSON.stringify(x));

function seededState() {
  const st = M.emptyState();
  st.recurring.push({ id: 'r1', name: 'Coche', amountCents: 32735, day: 5,
    kind: 'gasto', accountId: 'banco', category: 'Transporte',
    createdAt: '2026-11-01', endDate: null, paidPeriods: {} });
  st.scheduled.push({ id: 's1', name: 'Taller', amountCents: 12113,
    date: '2026-12-31', kind: 'gasto', accountId: 'banco',
    category: 'Transporte', paidMovementId: null });
  return st;
}

test('v174 · fuzz con semilla: invariantes tras cada operación', () => {
  const seed = Number(process.env.AINE_FUZZ_SEED || 20261218);
  const rnd = mulberry32(seed);
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const dates = Array.from({ length: 40 }, (_, i) => M.addDays('2026-12-01', i));
  const st = seededState();
  for (let step = 0; step < 400; step++) {
    const date = pick(dates);
    const op = Math.floor(rnd() * 9);
    try {
      if (op === 0) M.upsertBote(st, { date, amountCents: Math.floor(rnd() * 12000),
        status: pick(['cobrado', 'cobrado', 'pendiente']),
        method: pick(['efectivo', 'tarjeta', 'mixto']),
        cashCents: Math.floor(rnd() * 6000) });
      else if (op === 1) M.closeDay(st, { date, worked: true,
        start: '09:00', end: pick(['17:00', '18:30', '16:00']),
        boteCents: Math.floor(rnd() * 9000),
        expenseCents: pick([null, 0, 350, 1200]) });
      else if (op === 2) {
        const from = pick(st.bote)?.date;
        if (from) M.moveBote(st, from, { date, amountCents: Math.floor(rnd() * 9000) });
      } else if (op === 3) M.setBoteIncome(st, rnd() < 0.5, true);
      else if (op === 4) M.payRecurring(st, 'r1', pick(['2026-12', '2027-01']));
      else if (op === 5) M.unpayRecurring(st, 'r1', pick(['2026-12', '2027-01']));
      else if (op === 6) M.deleteBote(st, date);
      else if (op === 7) M.adjustAccount(st, pick(['efectivo', 'banco']),
        Math.floor(rnd() * 200000) - 5000, date);
      else if (rnd() < 0.5) M.payScheduled(st, 's1');
      else M.unpayScheduled(st, 's1');
    } catch { /* operación rechazada: el estado debe seguir íntegro */ }
    assert.deepEqual(M.assertInvariants(st), [],
      `semilla ${seed} paso ${step} op ${op}`);
  }
});

test('v174 · fusión: idempotente, conmutativa sin conflicto y sin resucitar borrados', () => {
  const base = seededState();
  M.upsertBote(base, { date: '2026-12-10', amountCents: 5000 });
  M.stampStateChanges(M.emptyState(), base, 1000);
  const self = M.mergeStates(clone(base), clone(base), 2000);
  assert.deepEqual(M.assertInvariants(self.state), []);
  assert.equal(self.state.bote.length, 1);
  assert.equal(self.state.bote[0].amountCents, 5000);

  const a = clone(base), b = clone(base);
  M.upsertBote(a, { date: '2026-12-11', amountCents: 4000 });
  M.upsertBote(b, { date: '2026-12-12', amountCents: 6000 });
  M.stampStateChanges(base, a, 3000);
  M.stampStateChanges(base, b, 3000);
  const ab = M.mergeStates(clone(a), clone(b), 4000).state;
  const ba = M.mergeStates(clone(b), clone(a), 4000).state;
  const amounts = s => s.bote.map(x => x.amountCents).sort((x, y) => x - y);
  assert.deepEqual(amounts(ab), [4000, 5000, 6000]);
  assert.deepEqual(amounts(ba), amounts(ab));
  assert.deepEqual(M.assertInvariants(ab), []);

  const deleted = clone(base);
  M.deleteBote(deleted, '2026-12-10');
  M.stampStateChanges(base, deleted, 5000);
  const merged = M.mergeStates(clone(deleted), clone(base), 6000).state;
  assert.equal(merged.bote.some(x => x.date === '2026-12-10'), false,
    'el borrado sellado no resucita desde la nube antigua');
  assert.deepEqual(M.assertInvariants(merged), []);
});

test('v174 · ida y vuelta parseEUR/fmtEUR/fmtEURCell con semilla', () => {
  const rnd = mulberry32(42);
  for (let i = 0; i < 500; i++) {
    const cents = Math.floor(rnd() * 2000000) - 1000000;
    assert.equal(M.parseEUR(M.fmtEUR(cents)), cents);
    // fmtEURCell es compacto y con pérdida desde 1.000 € («1,2 k €»):
    // ida y vuelta exacta solo por debajo; por encima, formato k.
    if (Math.abs(cents) < 100000) assert.equal(M.parseEUR(M.fmtEURCell(cents)), cents);
    else assert.match(M.fmtEURCell(cents), /k\u00A0€$/);
  }
});

test('v174 · repeatShiftWeeks crea previsto, no trabajado: la bolsa no sube', () => {
  const st = seededState();
  st.shifts.push({ id: 'w1', date: '2026-12-14', type: 'trabajado',
    start: '09:00', end: '19:00', note: '' });
  const before = M.hoursBankMinutes(st);
  const created = M.repeatShiftWeeks(st, st.shifts[0], 2);
  assert.equal(created.length, 2);
  assert.ok(created.every(s => s.type === 'previsto'));
  assert.equal(M.hoursBankMinutes(st), before);
});

test("v174 · parseEUR('-0') es 0, no -0", () => {
  assert.ok(Object.is(M.parseEUR('-0'), 0));
  assert.ok(Object.is(M.parseEUR('-0,00'), 0));
  assert.ok(Object.is(M.parseEUR(-0), 0));
});

test('v174 · aviso de errores: mismo origen, deduplicado y uno por minuto', () => {
  let now = 100000;
  const gate = createErrorNoticeGate({ origin: 'https://ejemplo.test', now: () => now });
  assert.equal(gate.shouldNotify({ message: 'boom', filename: 'https://otro.test/x.js' }), false);
  assert.equal(gate.shouldNotify({ message: 'boom', filename: 'https://ejemplo.test/app.js' }), true);
  assert.equal(gate.shouldNotify({ message: 'boom', filename: 'https://ejemplo.test/app.js' }), false);
  now += 30000;
  assert.equal(gate.shouldNotify({ message: 'otro', filename: 'https://ejemplo.test/app.js' }), false);
  now += 31000;
  assert.equal(gate.shouldNotify({ message: 'otro', filename: '' }), true);
});

test('v174 · script de exports sin importadores', () => {
  const out = execFileSync(process.execPath,
    ['scripts/unused-exports.mjs', 'model.js'], { encoding: 'utf8' });
  assert.match(out, /exports sin importadores/);
});

});

// ── Origen: tests/v181.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v181.test.mjs', async () => {
const test = __imp8;
const assert = __imp2;
const M = __imp9;
const createViewHoy = __imp26;
// v181: el € del bote en la celda no se corta (sin espacio antes);
// la medida real a 320/raíz 23 vive en el E2E de geometría.
// v196 (fase 4): comportamiento con dayCell real.

const header=(t,o={})=>`<header><p>${o.dateLine||''}</p><h1>${t}</h1></header>`;
function seed(){const st=M.emptyState();st.onboarded=true;
  st.accounts.forEach(a=>{a.confirmed=true;a.openingDate='2026-01-01';a.openingCents=100000;});
  return st;}
const base=st=>({getState:()=>st,render:()=>{},openSheet:()=>{},closeSheet:()=>{},
  field:(l,i)=>`<div>${l}${i}</div>`,header,
  holidaysForYear:()=>[['2026-12-25','Navidad']],holidayName:()=>null,
  vacMode:()=>'naturales',vacUsedCount:()=>0,today:()=>'2026-12-11',
  clampPeriod:p=>p,dias:n=>`${n} ${n===1?'día':'días'}`,
  getCalMonth:()=>'2026-12',setCalMonth:()=>{},getHoraShow:()=>8,
  getChartSel:()=>null,setMonthSlide:()=>{},
  shiftPeriod:(p,d)=>d>0?M.nextPeriod(p):M.prevPeriod(p),
  dayCell:d=>`<button class="day">${Number(d.slice(8))}</button>`,
  prefs:{},corrupt:{},safeGet:()=>null,syncStatusText:()=>'',
  syncClient:{session:null},localHolidayEntries:()=>[],readHistory:()=>[],
  readErrorLog:()=>[],getSubView:()=>null});

function hoyView(st){
  return createViewHoy({...base(st),save:()=>true,toast:()=>{},
    fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
    setTab:()=>{},setFinMonth:()=>{},openBoteSheet:()=>{},openDaySheet:()=>{},
    swipeRow:i=>i,syncAlertState:()=>({})});
}
test('v181: importe de bote en celda termina en € sin espacio',()=>{
  const st=seed();
  st.bote.push({id:'b1',date:'2026-12-10',amountCents:1234,status:'recibido'});
  const cell=hoyView(st).dayCell('2026-12-10');
  const amt=cell.match(/<span class="meta amt[^"]*">([\s\S]*?)<\/span><\/span>|<span class="meta amt">([^<]+)<\/span>/)
    .slice(1).find(Boolean).replace(/<[^>]+>/g,''); // v302 amt-lines
  assert.ok(amt.endsWith('€'),amt);
  assert.equal(amt,'12,34\u00A0€','v223 compacto de celda: '+amt);
});
test('v181: bote pendiente se rotula «pend.» en la celda',()=>{
  const st=seed();
  st.bote.push({id:'b1',date:'2026-12-10',amountCents:0,status:'pendiente'});
  assert.match(hoyView(st).dayCell('2026-12-10'),/meta amt">pend\.</);
});

});

// ── Origen: tests/v202.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v202.test.mjs', async () => {
const test = __imp8;
const assert = __imp2;
const readFileSync = __imp3;
const vm = __imp23;
const M = __imp9;
const parseHoursText = __imp27;
const parseIntStrict = __imp28;
const PASSPHRASE_WORDS = __imp29;
const generatePassphrase = __imp20;
const passphraseStrength = __imp21;
const passphraseBits = __imp30;
const encryptState = __imp18;
const unlockState = __imp19;
const createActions = __imp31;
const createViewHoy = __imp26;
const createDispatch = __imp15;
// aine-v202 · auditoría A: theme-boot sin globales, frase de cifrado
// de 60 bits, entradas numéricas estrictas, puesta en marcha atómica
// y categoría __proto__ rechazada. Test primero en rojo.

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// ---------- A1 · theme-boot ----------
function runThemeBoot(theme) {
  const metas = {
    'meta[name="theme-color"]': { content: '' },
    'meta[name="apple-mobile-web-app-status-bar-style"]': { content: 'default' },
  };
  const documentElement = { dataset: {} };
  let statusText = '';
  const sandbox = {
    document: { documentElement, querySelector: s => metas[s] || null },
    localStorage: {
      getItem: k => (k === 'aine-theme' ? theme : null),
      setItem: () => {},
    },
    matchMedia: () => ({ matches: false }),
  };
  // window.status real: accesor que solo acepta texto.
  Object.defineProperty(sandbox, 'status', {
    get: () => statusText,
    set: v => { statusText = String(v); },
    enumerable: true, configurable: true,
  });
  const before = Object.keys(sandbox).sort();
  vm.createContext(sandbox);
  vm.runInContext(read('theme-boot.js'), sandbox);
  return { metas, documentElement, sandbox, before, statusText: () => statusText };
}
test('v202 A1: theme-boot en claro pone default y no crea globales ni pisa window.status', () => {
  const r = runThemeBoot('light');
  assert.equal(r.documentElement.dataset.theme, 'light');
  assert.equal(r.metas['meta[name="theme-color"]'].content, '#f2f2f7');
  assert.equal(
    r.metas['meta[name="apple-mobile-web-app-status-bar-style"]'].content, 'default');
  assert.equal(r.statusText(), '');
  assert.deepEqual(Object.keys(r.sandbox).sort(), r.before);
});
test('v202 A1: theme-boot en oscuro pone default sin globales', () => {
  const r = runThemeBoot('dark');
  assert.equal(r.documentElement.dataset.theme, 'dark');
  assert.equal(
    r.metas['meta[name="apple-mobile-web-app-status-bar-style"]'].content,
    'default');
  assert.equal(r.statusText(), '');
  assert.deepEqual(Object.keys(r.sandbox).sort(), r.before);
});

// ---------- A2 · frase de cifrado ----------
test('v202 A2: lista de 1024 palabras sin duplicados ni tildes', () => {
  assert.equal(PASSPHRASE_WORDS.length, 1024);
  assert.equal(new Set(PASSPHRASE_WORDS).size, 1024);
  for (const w of PASSPHRASE_WORDS) assert.match(w, /^[a-z]{3,}$/, w);
});
test('v202 A2: genera 6 palabras de la lista (≈60 bits) con muestreo de 10 bits', () => {
  const phrase = generatePassphrase();
  const words = phrase.split(' ');
  assert.equal(words.length, 6);
  for (const w of words) assert.ok(PASSPHRASE_WORDS.includes(w), w);
  assert.ok(6 * Math.log2(PASSPHRASE_WORDS.length) >= 60);
  // Muestreo sin sesgo: 16 bits aleatorios con máscara de 10; el índice
  // sale tal cual, sin módulo ni rechazo.
  const original = globalThis.crypto.getRandomValues;
  const seq = [0, 1, 1023, 1024, 2047, 65535];
  let i = 0;
  globalThis.crypto.getRandomValues = arr => {
    const v = seq[i++];
    arr[0] = v >> 8; arr[1] = v & 0xff;
    return arr;
  };
  try {
    assert.equal(generatePassphrase(),
      [0, 1, 1023, 0, 1023, 1023].map(n => PASSPHRASE_WORDS[n]).join(' '));
  } finally { globalThis.crypto.getRandomValues = original; }
});
test('v202 A2: fuerza por bits con penalización de repeticiones', () => {
  // 12 veces «a»: como mucho Débil (1), nunca Fuerte.
  assert.ok(passphraseStrength('a a a a a a a a a a a a') <= 1);
  assert.ok(passphraseStrength('casa casa casa casa casa casa') <= 1);
  assert.ok(passphraseBits('a a a a a a a a a a a a') < 45);
  // La antigua generada (5 palabras de 64 = 30 bits) ya no es Fuerte.
  assert.ok(passphraseStrength('alba arena barco brisa campo') < 3);
  // 6 palabras distintas de la lista = 60 bits: Fuerte.
  const six = PASSPHRASE_WORDS.slice(0, 6).join(' ');
  assert.ok(passphraseBits(six) >= 60);
  assert.ok(passphraseStrength(six) >= 3);
  assert.ok(passphraseStrength('corta') < passphraseStrength(six));
});
test('v202 A2: un sobre con frase antigua sigue abriendo', async () => {
  const env = await encryptState({ ok: 1 }, 'alba arena barco brisa campo');
  assert.deepEqual((await unlockState(env, 'alba arena barco brisa campo')).state,
    { ok: 1 });
});
test('v202 A2: la UI anuncia 6 palabras · ≈60 bits', () => {
  assert.match(read('sync-ui.js'), /6 palabras · ≈60 bits/);
  assert.doesNotMatch(read('sync-ui.js'), /cinco palabras/);
});

// ---------- A3 · entradas numéricas ----------
test('v202 A3: parseHoursText acepta 7, 7,5, 7.5, 7:30 y 7h30', () => {
  assert.equal(parseHoursText('7'), 420);
  assert.equal(parseHoursText('7,5'), 450);
  assert.equal(parseHoursText('7.5'), 450);
  assert.equal(parseHoursText('7:30'), 450);
  assert.equal(parseHoursText('7h30'), 450);
  assert.equal(parseHoursText(' 8 '), 480);
  assert.equal(parseHoursText('0,5'), 30);
});
test('v202 A3: parseHoursText y parseIntStrict rechazan lo permisivo', () => {
  for (const bad of ['8abc', '1e1', 'Infinity', '', '-1', '7:60', '7:5:5',
    'abc', '7,5,5', 'NaN', '0x10'])
    assert.equal(parseHoursText(bad), null, bad);
  assert.equal(parseIntStrict('22'), 22);
  assert.equal(parseIntStrict(' 7 '), 7);
  for (const bad of ['22,5', '1e2', '', '-1', '7.0', 'abc', 'Infinity'])
    assert.equal(parseIntStrict(bad), null, bad);
});
function actionsHarness() {
  const state = M.normalizeState({ onboarded: true });
  const toasts = [];
  const { handleChange } = createActions({
    getState: () => state, render: () => {},
    toast: (m, _a, o) => toasts.push({ m, kind: o?.kind }),
    dispatch: ({ mutate }) => { mutate(); return true; },
    nav: {},
  });
  return { state, toasts, handleChange };
}
test('v202 A3: Ajustes guarda 7:30 y rechaza 8abc/1e1/Infinity sin guardar', () => {
  const { state, toasts, handleChange } = actionsHarness();
  const before = state.settings.workdayMinutes;
  handleChange({ target: { id: 'set-work', value: '7:30' } });
  assert.equal(state.settings.workdayMinutes, 450);
  for (const bad of ['8abc', '1e1', 'Infinity', '-1', '']) {
    handleChange({ target: { id: 'set-work', value: bad } });
    assert.equal(state.settings.workdayMinutes, 450, bad);
  }
  assert.ok(toasts.some(t => t.kind === 'error'));
  assert.notEqual(before, 450);
  handleChange({ target: { id: 'set-weekly-contract', value: '37,5' } });
  assert.equal(state.settings.weeklyContractMinutes, 2250);
  handleChange({ target: { id: 'set-weekly-contract', value: '1e2' } });
  assert.equal(state.settings.weeklyContractMinutes, 2250);
  handleChange({ target: { id: 'set-vac', value: '22,5' } });
  assert.notEqual(state.settings.vacationDays, 22);
  handleChange({ target: { id: 'set-vac', value: '30' } });
  assert.equal(state.settings.vacationDays, 30);
  handleChange({ target: { id: 'set-day-cutoff', value: '7,5' } });
  assert.equal(state.settings.dayCutoffHour, undefined);
  handleChange({ target: { id: 'set-day-cutoff', value: '4' } });
  assert.equal(state.settings.dayCutoffHour, 4);
});

// ---------- A4 · puesta en marcha ----------
function setupHarness({ saveOk = true } = {}) {
  let state = M.normalizeState({});
  const toasts = [];
  let sheetCb = null, closed = false;
  const els = {};
  const el = id => (els[id] ||= {
    id, value: '', textContent: '', innerHTML: '', style: {}, onclick: null,
  });
  const sheet = { querySelector: sel => el(sel.replace('#', '').replace('.', '')) };
  const { dispatch } = createDispatch({
    withUndo: () => true, save: () => saveOk, render: () => {},
    toast: (m, _a, o) => toasts.push({ m, kind: o?.kind }),
    snapshot: () => JSON.stringify(state),
    setState: next => { state = next; },
  });
  const hoy = createViewHoy({
    getState: () => state, save: () => saveOk, dispatch,
    render: () => {}, toast: (m, _a, o) => toasts.push({ m, kind: o?.kind }),
    openSheet: (_html, cb) => { sheetCb = cb; },
    closeSheet: () => { closed = true; },
    header: () => '', holidayName: () => null, today: () => '2026-12-19',
    fmtSignedEUR: () => '', prefs: {}, corrupt: {}, safeGet: () => null,
    setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {},
    openDaySheet: () => {}, syncClient: {}, swipeRow: () => '',
    syncAlertState: () => ({}),
  });
  hoy.openSetup();
  sheetCb(sheet);
  return {
    el, toasts, getState: () => state, isClosed: () => closed,
    next: () => el('su-next').onclick(),
  };
}
test('v202 A4: «abc» en banco con efectivo válido no avanza ni muta', () => {
  const h = setupHarness();
  const before = JSON.stringify(h.getState());
  h.el('su-bank').value = 'abc';
  h.el('su-cash').value = '50';
  h.next();
  assert.equal(h.el('su-next').textContent, 'Continuar');
  assert.ok(h.toasts.some(t => t.kind === 'error'));
  assert.equal(JSON.stringify(h.getState()), before);
});
test('v202 A4: si guardar falla, el estado queda como estaba', () => {
  const h = setupHarness({ saveOk: false });
  const before = JSON.stringify(h.getState());
  h.el('su-bank').value = '100';
  h.el('su-cash').value = '50';
  h.next(); // paso 2
  h.el('su-work').value = '7:30';
  h.next(); // paso 3
  h.el('su-vac').value = '30';
  h.next(); // guardar: save() false
  assert.equal(JSON.stringify(h.getState()), before);
  assert.equal(h.isClosed(), false);
});
test('v202 A4: puesta en marcha válida guarda saldos, jornada 7:30 y vacaciones', () => {
  const h = setupHarness();
  h.el('su-bank').value = '100,50';
  h.el('su-cash').value = '';
  h.next();
  h.el('su-work').value = '7:30';
  h.next();
  h.el('su-vac').value = '30';
  h.next();
  const st = h.getState();
  assert.equal(st.onboarded, true);
  assert.equal(st.settings.workdayMinutes, 450);
  assert.equal(st.settings.vacationDays, 30);
  assert.equal(M.accountBalance(st, M.bankAccount(st)), 10050);
  assert.equal(h.isClosed(), true);
});

// ---------- A5 · __proto__ ----------
test('v202 A5: __proto__ se rechaza en sobre, alta y normalización', () => {
  const st = M.normalizeState({ onboarded: true });
  assert.throws(() => M.setBudget(st, 'gasto', '__proto__', 5000), /__proto__|no válid/i);
  assert.deepEqual(M.budgetsFor(st), { gasto: {}, ingreso: {} });
  assert.ok(!M.normalizeCategories({ gasto: ['__proto__', 'Comida'], ingreso: [] })
    .gasto.includes('__proto__'));
  const dirty = JSON.parse('{"gasto":{"__proto__":5000,"Comida":1000},"ingreso":{}}');
  assert.deepEqual(M.normalizeBudgets(dirty), { gasto: { Comida: 1000 }, ingreso: {} });
  assert.throws(() => M.renameCategory(st, 'gasto', 'Comida', '__proto__'),
    /__proto__|no válid/i);
});

});

// ── Origen: tests/v204.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v204.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const emptyState = __imp32;
const hasData = __imp33;
const hasDataPropuesto = __imp34;
const duplicadosEnEstado = __imp35;
const informeDuplicados = __imp36;
// v204 · bloque C preparado sin activar: las propuestas viven en
// experimental/ con tests. En v205 Adri activó SOLO C1 («Activa C1»):
// el hasData del runtime ya ve los casos de H1, así que las
// expectativas de abajo pasan de «hoy no lo ve» a «ya lo ve, igual
// que la propuesta». La garantía de no-activación se mantiene para
// C2 (mergeStates sin cambios) sigue sin activar; C3 se activó en
// v226 con el OK de Adri y schema.sql ya lleva el endurecimiento.
// C5 estuvo en curso desde v227 y se activó en v253 (2026-12-23):
// Adri creó .github/workflows/pages.yml con su OK, puso la variable
// y Source=GitHub Actions; Pages despliega solo dist/. C4 abierto.

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('v204 C1: la propuesta y, desde v205, hasData ven los ajustes de H1', () => {
  const casos = [
    { boteIncome: false }, { dayCutoffHour: 4 },
    { weeklyContractMinutes: 2400 }, { spendHorizon: 'next-pay' },
    { nextPayDate: '2027-01-31' }, { salaryCents: 0 },
  ];
  for (const patch of casos) {
    const st = emptyState();
    Object.assign(st.settings, patch);
    assert.equal(hasData(st), true, `v205 ya lo ve: ${JSON.stringify(patch)}`);
    assert.equal(hasDataPropuesto(st), true, `propuesta sí: ${JSON.stringify(patch)}`);
  }
});

test('v204 C1: cuentas renombradas o excluidas cuentan (propuesta y v205)', () => {
  const renombrada = emptyState();
  renombrada.accounts[1].name = 'Mi banco';
  assert.equal(hasData(renombrada), true); // v205: C1 activado
  assert.equal(hasDataPropuesto(renombrada), true);
  const excluida = emptyState();
  excluida.accounts[0].excludeFromSpendable = true;
  assert.equal(hasData(excluida), true); // v205: C1 activado
  assert.equal(hasDataPropuesto(excluida), true);
});

test('v204 C1: el estado de partida sigue sin datos en la propuesta', () => {
  assert.equal(hasDataPropuesto(emptyState()), false);
  assert.equal(hasDataPropuesto(null), false);
  const tema = emptyState();
  tema.settings.theme = 'light'; // tema local: no provoca decisión
  assert.equal(hasDataPropuesto(tema), false);
});

test('v204 C2: el informe detecta duplicados sin tocar la fusión', () => {
  const st = emptyState();
  st.movements = [{ id: 'm1' }, { id: 'm1' }, { id: 'm2' }];
  st.shifts = [{ date: '2026-12-19' }, { date: '2026-12-19' }];
  // v210: el informe añade distintos/sinClave/sobrevive (qué copia
  // ganaría hoy en el Map de mergeStates: la última del array).
  assert.deepEqual(duplicadosEnEstado(st), [
    { c: 'movements', id: 'm1', n: 2, distintos: false,
      sinClave: false, sobrevive: 1 },
    { c: 'shifts', id: '2026-12-19', n: 2, distintos: false,
      sinClave: false, sobrevive: 1 },
  ]);
  assert.deepEqual(informeDuplicados(emptyState(), st).local, []);
  assert.equal(informeDuplicados(emptyState(), st).cloud.length, 2);
});

test('v204/v205/v253: C2 sin activar, C5 activado; C3 ya en schema.sql', () => {
  for (const f of ['app.js', 'sync.js', 'model.js', 'sw.js', 'index.html'])
    assert.ok(!read(f).includes('bloque-c'), `${f} no importa la propuesta`);
  // C3 activado en v226: el endurecimiento ya vive en schema.sql.
  assert.ok(read('schema.sql').includes('force row level security'));
  assert.ok(read('schema.sql').includes(
    'revoke all on table public.aine_data from public, anon'));
  assert.ok(read('docs/bloque-c-migracion.sql').includes('revoke all on table'));
  // C5 activado en v253 (2026-12-23): workflow creado por Adri,
  // variable puesta y Source en GitHub Actions; el despliegue sigue
  // cerrado tras la variable, copia documentada en docs/.
  assert.ok(read('.github/workflows/pages.yml').includes('AINE_PAGES_ACTIONS'));
  assert.ok(read('docs/pages-workflow.yml').includes('AINE_PAGES_ACTIONS'));
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v205.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v205.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const emptyState = __imp32;
const hasData = __imp33;
const decideSync = __imp37;
// v205 · C1 activado con el OK de Adri («Activa C1»): el hasData del
// runtime (sync.js) ve los ajustes y cuentas de H1, para que en un
// aparato nuevo decideSync pregunte antes de bajar la nube encima.
// C2 sigue sin activar; C3 se activó en v226 con su OK; C5 se
// activó en v253 (2026-12-23, variable y Source hechos por Adri)
// y C4 sigue abierto por decisión suya.

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('v205 C1: hasData ve cada ajuste de H1 como dato', () => {
  const casos = [
    { boteIncome: false }, { dayCutoffHour: 4 },
    { weeklyContractMinutes: 2400 }, { spendHorizon: 'payday' },
    { nextPayDate: '2027-01-31' }, { salaryCents: 0 },
    { vibration: false }, { region: 'andalucia' },
  ];
  for (const patch of casos) {
    const st = emptyState();
    Object.assign(st.settings, patch);
    assert.equal(hasData(st), true, `debe verse: ${JSON.stringify(patch)}`);
  }
});

test('v205 C1: cuentas renombradas, excluidas o de otro tipo cuentan', () => {
  const renombrada = emptyState();
  renombrada.accounts[1].name = 'Mi banco';
  assert.equal(hasData(renombrada), true);
  const excluida = emptyState();
  excluida.accounts[0].excludeFromSpendable = true;
  assert.equal(hasData(excluida), true);
  const otroTipo = emptyState();
  otroTipo.accounts[1].type = 'tarjeta';
  assert.equal(hasData(otroTipo), true);
  const conFecha = emptyState();
  conFecha.accounts[0].openingDate = '2026-01-01';
  assert.equal(hasData(conFecha), true);
});

test('v205 C1: el estado de partida sigue sin datos (tema incluido)', () => {
  assert.equal(hasData(emptyState()), false);
  assert.equal(hasData(null), false);
  assert.equal(hasData({ onboarded: true }), false);
  const tema = emptyState();
  tema.settings.theme = 'light'; // tema local: no provoca decisión
  assert.equal(hasData(tema), false);
  const onboarded = emptyState();
  onboarded.onboarded = true;
  assert.equal(hasData(onboarded), false);
});

test('v205 C1: aparato nuevo con solo ajustes pregunta, no baja en silencio', () => {
  const local = emptyState();
  local.settings.boteIncome = false;
  assert.equal(decideSync({
    localHasData: hasData(local), cloudHasData: true, cloudExists: true,
    cloudUpdatedAt: 1000, lastSyncedAt: 0, dirty: false,
  }), 'needs-decision');
  // Y un aparato de verdad vacío sigue bajando la nube sin preguntar.
  assert.equal(decideSync({
    localHasData: hasData(emptyState()), cloudHasData: true,
    cloudExists: true, cloudUpdatedAt: 1000, lastSyncedAt: 0,
    dirty: false,
  }), 'download');
});

test('v205/v253: C2 sin activar, C5 activado, C3 activado; versión aine-v301', () => {
  for (const f of ['app.js', 'sync.js', 'model.js', 'sw.js', 'index.html'])
    assert.ok(!read(f).includes('bloque-c'), `${f} no importa la propuesta`);
  assert.ok(read('schema.sql').includes('force row level security'));
  assert.ok(read('docs/pages-workflow.yml').includes('AINE_PAGES_ACTIONS'));
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v206.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v206.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp9;
const homeModel = __imp38;
const fmtDate = __imp39;
const parseCsv = __imp40;
const parseAmountCents = __imp41;
const mappingReady = __imp42;
const MAX_CSV_COLS = __imp43;
const createErrorLog = __imp44;
const hasData = __imp33;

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

});

// ── Origen: tests/v214.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v214.test.mjs', async () => {
const mock = __imp7;
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// v214 · Corrección de v213 (Adri, 2026-12-19 23:49): «El banner de
// puedes gastar en inicio sustitúyelo por mi patrimonio total, para
// tener una vista clara de cuánto tengo, en la pestaña finanzas quita
// el banner de entre todas tus cuentas y sustitúyelo por el de puedes
// gastar de la pantalla de inicio». En v213 el banner principal de Hoy
// seguía siendo «Puedes gastar» y Patrimonio quedaba debajo como tile
// ancho (duplicado con Finanzas). Aquí se pinta Hoy y Finanzas reales.

const M = await import('../model.js');
const { createViewHoy } = await import('../view-hoy.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-11';

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  // Cuenta fuera del margen: su nota en Hoy no debe resucitar la frase
  // «puedes gastar» ni en el banner ni en «Cómo se calcula» abierto.
  st.accounts.push({ id: 'ahorro', name: 'Ahorro', type: 'otra', openingCents: 420000,
    openingDate: '2026-12-01', openingBaselineCents: 0, confirmed: true,
    excludeFromSpendable: true });
  st.movements = [{ id: 'm1', date: '2026-12-02', kind: 'gasto', category: 'Comida',
    accountId: 'banco', amountCents: 4230, note: 'Mercado' }];
  st.recurring = [{ id: 'r1', name: 'Coche', day: 5, amountCents: 32735, kind: 'gasto',
    accountId: 'banco', category: 'Transporte', paidPeriods: {}, createdAt: '2026-01-01' }];
  return st;
}
const header = (t, o = {}) => `<header>${o.dateLine || ''}<h1>${t}</h1></header>`;
const field = (l, i) => `<div class="field"><label>${l}</label>${i}</div>`;
const base = st => ({ getState: () => st, save: () => true, render: () => {}, toast: () => {},
  openSheet: () => {}, closeSheet: () => {}, field, header, holidayName: () => null,
  holidaysForYear: () => [], holidayYearsLoaded: () => [2026], vacMode: () => 'naturales',
  vacUsedCount: () => 0, today: () => TODAY, clampPeriod: p => p,
  fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`, prefs: { calcOpen: true, weekOpen: true },
  corrupt: {}, safeGet: () => String(Date.now()), syncPill: () => '', syncStatusText: () => '',
  syncClient: { session: null }, getCatKind: () => 'gasto', readHistory: () => [],
  localHolidayEntries: () => [], categorySummaryRows: () => [],
  freqLabel: () => 'Cada mes', getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
  monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: inner => inner, getFinShow: () => 120, getFinFiltersOpen: () => false });
const count = (html, needle) => html.split(needle).length - 1;

test('v214 · Hoy: banner principal Mi dinero (v220), sin tile duplicado', () => {
  const st = seed();
  const f = M.forecast(st, TODAY);
  const html = createViewHoy(base(st)).renderHoy();
  assert.doesNotMatch(html, /Patrimonio total|Cierre previsto|Cómo se calcula/); // v220
  const hero = html.slice(html.indexOf('data-home-section="hero"'),
    html.indexOf('data-home-section="month"'));
  assert.match(hero, /Mi dinero/);
  assert.match(hero, /Puedes gastar[\s\S]*?Banco/); // v261: héroe sobre tiles
  assert.ok(hero.includes(M.fmtEUR(f.total)), `hero con ${M.fmtEUR(f.total)}`);
  assert.match(hero, /data-action="goto"[^>]*data-tab="finanzas"[^>]*data-scroll="fin-cuentas"/);
  // v220: sin tarjeta debajo; Este mes y Tu semana van debajo.
  assert.equal(count(html, 'class="home-tile"'), 0);
  assert.doesNotMatch(html, /patrimonio-banner|Saldo total/);
  assert.ok(html.indexOf('Mi dinero') < html.indexOf('Este mes'));
  assert.ok(html.indexOf('Este mes') < html.indexOf('Tu semana'));
  assert.ok(html.indexOf('Tu semana') < html.indexOf('Lo que viene'));
  // «Tu semana» sigue abierta por defecto (v213).
  assert.match(html, /<details class="week-fold" id="week-details" open>/);
});

test('v214 · Hoy sin saldo fijado tampoco anuncia «Puedes gastar»', () => {
  const st = seed();
  st.accounts = st.accounts.map(a => ({ ...a, openingDate: null, openingCents: 0 }));
  st.movements = [];
  const html = createViewHoy(base(st)).renderHoy();
  assert.doesNotMatch(html, /Puedes gastar|Patrimonio total/); // v220: sin saldo, sin cifra inventada
  assert.match(html, /Mi dinero/);
  assert.match(html, /Fija el saldo de tus cuentas/);
});

test('v214 · Finanzas: «Puedes gastar» sustituye a «Entre todas tus cuentas», cuentas debajo', () => {
  const st = seed();
  const f = M.forecast(st, TODAY);
  const html = createViewFinanzas(base(st)).renderFinanzas();
  assert.doesNotMatch(html, /Entre todas tus cuentas/);
  const banner = html.slice(html.indexOf('id="fin-cuentas"'));
  assert.match(banner, /Puedes gastar/);
  assert.ok(banner.includes(M.fmtEUR(f.puedesGastar)), `banner con ${M.fmtEUR(f.puedesGastar)}`);
  assert.ok(banner.indexOf('Puedes gastar') < banner.indexOf('account-row'),
    'las filas de cuentas quedan debajo del banner');
  assert.match(banner, /data-action="adjust"/); // se siguen pudiendo ajustar
});

test('v214 · versión y caché aine-v214', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v215.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v215.test.mjs', async () => {
const mock = __imp7;
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// v215 · Rediseño de la tarjeta Patrimonio total (Adri, 2026-12-20):
// «Rediseña la tarjeta de patrimonio total». Nativa iOS: cabecera con
// icono en cuadrado de color de sistema + chevron (tocable a cuentas),
// cifra que manda y desglose por cuentas con separadores finos, para
// ver de un vistazo cuánto hay y dónde. Cifras del modelo intactas:
// el desglose suma exactamente el total y «Puedes gastar» no vuelve.

const M = await import('../model.js');
const { createViewHoy } = await import('../view-hoy.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-11';

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  st.accounts.push({ id: 'ahorro', name: 'Ahorro', type: 'otra', openingCents: 420000,
    openingDate: '2026-12-01', openingBaselineCents: 0, confirmed: true,
    excludeFromSpendable: true });
  st.movements = [{ id: 'm1', date: '2026-12-02', kind: 'gasto', category: 'Comida',
    accountId: 'banco', amountCents: 4230, note: 'Mercado' }];
  return st;
}
const header = (t, o = {}) => `<header>${o.dateLine || ''}<h1>${t}</h1></header>`;
const base = st => ({ getState: () => st, save: () => true, render: () => {}, toast: () => {},
  openSheet: () => {}, closeSheet: () => {}, header, holidayName: () => null,
  today: () => TODAY, fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  prefs: { calcOpen: false, weekOpen: true }, corrupt: {},
  safeGet: () => String(Date.now()), syncClient: { session: null },
  swipeRow: inner => inner });
const heroOf = html => html.slice(html.indexOf('data-home-section="hero"'),
  html.indexOf('data-home-section="month"')); // v220: sin tiles, sigue Este mes

test('v215 · cabecera nativa: icono, título y chevron tocables a las cuentas', () => {
  const st = seed();
  const hero = heroOf(createViewHoy(base(st)).renderHoy());
  assert.match(hero, /class="patrimonio-head"[^>]*data-action="goto"[^>]*data-tab="finanzas"[^>]*data-scroll="fin-cuentas"/);
  assert.match(hero, /tile-ico green patrimonio-ico/);
  assert.match(hero, /patrimonio-title">Mi dinero</); // v220: renombrada
  assert.match(hero, /patrimonio-chev[^>]*aria-hidden="true"/);
  // La cifra sigue siendo la del modelo, entera y seleccionable.
  assert.ok(hero.includes(M.fmtEUR(M.forecast(st, TODAY).total)));
  assert.match(hero, /Puedes gastar/); // v220: bajo Banco
  assert.doesNotMatch(hero, /Cómo se calcula/);
});

test('v215 · desglose por cuentas que suma el total, excluida marcada', () => {
  const st = seed();
  const hero = heroOf(createViewHoy(base(st)).renderHoy());
  assert.match(hero, /home-account-tiles/); // v261: cuentas en tiles
  let sum = 0;
  for (const a of st.accounts) {
    const bal = M.accountBalance(st, a); sum += bal;
    assert.ok(hero.includes(`fin-tile-label">${a.name}`), a.name); // v261
    assert.ok(hero.includes(M.fmtEUR(bal)), `${a.name} ${M.fmtEUR(bal)}`);
  }
  assert.equal(sum, M.forecast(st, TODAY).total);
  assert.match(hero, /Ahorro[\s\S]*?fuera del margen/);
  // v276 (Adri): cada tile abre ajustar saldo real de su cuenta.
  assert.equal((hero.match(/data-action="adjust"/g) || []).length, st.accounts.length);
});

test('v215 · CSS nativo y texto grande: importes acotados por ancho', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /\.patrimonio-hero\{/);
  assert.match(css, /\.patrimonio-amount\{[^}]*font-size:max\(var\(--fs-hero-amount\),min\(/); // v222 rol protagonista
  assert.match(css, /\.patrimonio-amount\{[^}]*vw/);
  assert.match(css, /\.fin-tile-value\{[^}]*cqw/); // v261: tiles por ancho real
  assert.match(css, /\.home-account-tiles/); // v261: cuentas en tiles
  // Sin barra de color bajo la cifra (regla de Adri desde la spec iOS).
  const block = css.slice(css.indexOf('v215'), css.indexOf('v261')); // v261: la barra fina es del mes en Este mes, no bajo la cifra
  assert.doesNotMatch(block, /linear-gradient\(90deg|height:4px|height:3px/);
});

test('v215 · versión y caché aine-v230', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v223.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v223.test.mjs', async () => {
const test = __imp8;
const assert = __imp2;
const readFileSync = __imp3;
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
// Adri (2026-12-21): «El número de dinero del bote en el horario está
// cortado, y cuando pones por ejemplo 100 euros también». La celda
// pintaba fmtEUR completo sin espacio («100,00€», 7 caracteres) a
// 12px en una celda de ~52px: se cortaba. Debe usar el compacto de
// celda fmtEURCell («100 €», «58,9 €», «127,55 €»), exacto bajo
// 1.000 €; el importe completo sigue en aria y hoja del día.
test('v223 bote en celda calendario/horario con formato compacto, no cortado', async () => {
  const hoy = read('view-hoy.js');
  assert.match(hoy, /M\.fmtEURCell\(bote\.amountCents\)/);
  assert.doesNotMatch(hoy, /fmtEUR\(bote\.amountCents\)\.replace/);
  const M = await import('../model.js');
  assert.equal(M.fmtEURCell(10000), '100\u00A0€');
  assert.equal(M.fmtEURCell(5890), '58,9\u00A0€');
  assert.equal(M.fmtEURCell(12755), '127,55\u00A0€');
  assert.equal(M.parseEUR(M.fmtEURCell(12755)), 12755);
});
test('v223 importe largo de celda escala por ancho de pantalla', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  // 3 cifras con decimales («127,55 €»): la letra cede por vw para
  // que entre entera en la celda en vez de cortarse el €.
  assert.match(ios, /\.day \.meta\.amt-lines\{[^}]*font-size:max\(12px/); // v302
});
// v224 supersede: Adri dijo «siguen mal» y «simplifica no arregla
// animaciones»: plegables y cambio de día instantáneos (tests/v224).
test('v223->v225 plegables fluidos y día instantáneo', () => {
  assert.match(read('util.js'), /animateFolds/);
  const sheets = read('sheets.js');
  assert.match(sheets, /day-swap/);
  assert.match(read('styles.css'), /\.sheet\.day-swap\{animation:none\}/);
  assert.match(read('styles.css'), /\.scrim\.static\{animation:none\}/);
  const dia = read('sheets-dia.js');
  assert.match(dia, /openDaySheet\(M\.addDays\(date, -1\), -1\)/);
  assert.match(dia, /openDaySheet\(M\.addDays\(date, 1\), 1\)/);
});

});

// ── Origen: tests/v249.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v249.test.mjs', async () => {
const mock = __imp7;
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 12, 2, 0) }); });
__after(() => { mock.timers.reset(); });
// v249 · Tanda P1 (6-12) de la auditoría externa sobre v246.
// Conductual: vistas pintadas, búsqueda con hoja falsa, modelo puro e
// importador CSV. Sin tocar Supabase real.
// Madrugada del 12 con cambio de día a las 4: la fecha efectiva es el 11.

const M = await import('../model.js');
const I = await import('../import-csv.js');
const { createViewHoy } = await import('../view-hoy.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const { createViewAjustes } = await import('../view-ajustes.js');
const { createSheetsMisc } = await import('../sheets-misc.js');
const { homeModel } = await import('../home-model.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-11'; // fecha efectiva (natural: 2026-12-12 02:00)
const header = (t, o = {}) => `<header><p>${o.dateLine || ''}</p><h1>${t}</h1></header>`;
const fmtSignedEUR = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.settings.dayCutoffHour = 4;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-10-01'; a.openingCents = 100000; });
  return st;
}
const hoyHtml = st => createViewHoy({ getState: () => st, save: () => true, render: () => {},
  toast: () => {}, openSheet: () => {}, closeSheet: () => {}, header, holidayName: () => null,
  today: () => TODAY, fmtSignedEUR, prefs: {}, corrupt: {}, safeGet: () => String(Date.now()),
  setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
  syncClient: { session: null }, swipeRow: i => i, syncAlertState: () => ({}) }).renderHoy();
const finanzasHtml = (st, finMonth) => createViewFinanzas({ getState: () => st, header,
  categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
  freqLabel: () => 'Cada mes', today: () => TODAY, fmtSignedEUR,
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`, getFinMonth: () => finMonth,
  getFinCatKind: () => 'gasto', monthNav: () => '',
  getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null }).renderFinanzas();
const alquiler = (extra = {}) => ({ id: 'r-alq', name: 'Alquiler', day: 1, amountCents: 60000,
  kind: 'gasto', accountId: 'banco', category: 'Casa', everyMonths: 1,
  createdAt: '2026-10-01', paidPeriods: {}, ...extra });

test('v249 P1-6 · buscar una categoría lleva a Finanzas → categorías, con su tipo', () => {
  const st = seed();
  const calls = [];
  let sheetCb = null;
  const misc = createSheetsMisc({ getState: () => st, setState: () => {}, save: () => true,
    render: () => calls.push(['render']), toast: () => {}, snapshot: () => {}, pushUndo: () => {},
    dispatch: () => true, markImportedState: () => {}, accountOptions: () => '',
    categoryOptions: () => '', openSheet: (html, cb) => { sheetCb = cb; },
    closeSheet: () => {}, chainSheet: fn => fn(), holidayName: () => null,
    freqLabel: () => '', today: () => TODAY, dias: n => `${n}`, corrupt: {},
    safeGet: () => null, saveAutoBackup: () => {}, getAutoBackups: async () => [],
    getTab: () => 'hoy', setTab: (...a) => calls.push(['setTab', ...a]),
    setCalMonth: () => {}, setCatKind: k => calls.push(['setCatKind', k]),
    setSkipTypedOnce: () => {}, openHoraAdjust: () => {}, openBoteSheet: () => {},
    openShiftSheet: () => {}, openCloseDay: () => {}, openDaySheet: () => {},
    openTransferSheet: () => {}, openMovementSheet: () => {},
    openRecurringSheet: () => {}, openScheduledSheet: () => {} });
  misc.openSearch();
  const input = { value: 'nomina' };
  const status = { textContent: '' };
  const results = { innerHTML: '', querySelector: () => null, _btns: null, _html: null,
    querySelectorAll(sel) {
      if (sel !== '[data-go]') return [];
      if (this._html === this.innerHTML) return this._btns;
      this._html = this.innerHTML;
      return this._btns = [...this.innerHTML.matchAll(/<button class="row" data-go="([^"]+)"([^>]*)>/g)]
        .map(m => {
          const dataset = { go: m[1] };
          for (const a of m[2].matchAll(/data-(\w+)="([^"]*)"/g)) dataset[a[1]] = a[2];
          return { dataset, onclick: null };
        });
    } };
  const sheet = { querySelector: sel =>
    sel === '#q' ? input : sel === '#q-status' ? status : results };
  sheetCb(sheet);
  input.oninput();
  const catBtn = results.querySelectorAll('[data-go]')
    .find(b => results.innerHTML.includes('Nómina'));
  // El botón de categoría es el único resultado: pulsarlo navega.
  const buttons = results.querySelectorAll('[data-go]');
  assert.equal(buttons.length, 1, results.innerHTML);
  buttons[0].onclick();
  assert.ok(catBtn);
  assert.deepEqual(calls.filter(c => c[0] !== 'render'),
    [['setCatKind', 'ingreso'], ['setTab', 'finanzas', 'fin-categorias']]);
});

test('v249 P1-7 · privacidad: borrar la cuenta se hace en la app, no pidiendo al administrador', () => {
  const st = seed();
  const html = createViewAjustes({ getState: () => st, prefs: {}, header,
    vacMode: () => 'naturales', today: () => TODAY, dias: n => `${n} días`,
    corrupt: {}, safeGet: () => null, syncStatusText: () => '',
    syncClient: { session: null }, localHolidayEntries: () => [],
    readHistory: () => [], readErrorLog: () => [], gesturesOff: () => false,
    autoBackupInfo: () => ({ rows: [], warning: '' }), e2eState: () => 'off',
    ledgerObservationText: () => '', hasLegacyCopy: () => false,
    getSubView: () => 'datos' }).renderAjustes();
  assert.match(html, /Privacidad, en claro/);
  assert.doesNotMatch(html, /pide a quien administra el proyecto que la borre/);
  assert.match(html, /«Borrar mi cuenta»/);
});

test('v249 P1-8 · un solo nombre: «Puedes gastar» en Hoy y en Finanzas', () => {
  const st = seed();
  const hoy = hoyHtml(st);
  assert.match(hoy, /home-spend-label" aria-hidden="true">Puedes gastar /); // v302 UI6
  assert.doesNotMatch(hoy, /Puedo gastar/);
  const fin = finanzasHtml(st, '2026-12');
  assert.match(fin, /spend-kicker">Puedes gastar</);
  assert.doesNotMatch(fin, /Puedo gastar/);
});

test('v249 P1-9 · Finanzas en un mes pasado no enseña cifras de hoy', () => {
  const st = seed();
  st.recurring.push(alquiler());
  st.scheduled.push({ id: 's1', name: 'Taller', date: '2026-12-31', amountCents: 12113,
    kind: 'gasto', accountId: 'banco', category: 'Transporte', paidMovementId: null });
  st.movements.push({ id: 'm-nov', date: '2026-11-15', kind: 'gasto', amountCents: 4230,
    accountId: 'banco', category: 'Comida', note: 'Mercado noviembre', link: null });
  const past = finanzasHtml(st, '2026-11');
  // Fuera lo de hoy: banner, cuentas con saldo actual, vencidos de
  // cualquier mes y cuotas pendientes actuales.
  assert.doesNotMatch(past, /spend-banner|Puedes gastar|account-row/);
  assert.doesNotMatch(past, /overdue-fold|Todas las cuotas pendientes/);
  // Dentro lo del mes visto: resumen, su pago pendiente y movimientos.
  assert.match(past, /Balance de noviembre/); // v258 hero
  assert.match(past, /Alquiler/);
  assert.match(past, /Mercado noviembre/);
  assert.match(past, /Por categoría · Noviembre/);
  // En el mes en curso todo eso sigue en su sitio.
  const cur = finanzasHtml(st, '2026-12');
  assert.match(cur, /spend-banner/);
  assert.match(cur, /Puedes gastar/);
  assert.match(cur, /overdue-fold/);
  assert.match(cur, /Pagos con fecha exacta sin apuntar, incl\. vencidos y futuros \(1\)/);
});

test('v249 P1-10 · vencidos: el recuento cuenta lo mismo que la suma (gastos)', () => {
  const st = seed();
  st.recurring.push(alquiler({ paidPeriods: { '2026-10': 'm-oct', '2026-11': 'm-nov' } }),
    { id: 'r-nom', name: 'Nómina esperada', day: 5, amountCents: 145000, kind: 'ingreso',
      accountId: 'banco', category: 'Nómina', everyMonths: 1,
      createdAt: '2026-12-01', paidPeriods: {} });
  // Alquiler de diciembre vencido (600 €) + ingreso vencido: 1 y 600 €.
  const hm = homeModel(st, new Date(2026, 11, 11, 10, 0), {});
  assert.equal(hm.coming.overdueCount, 1);
  assert.equal(hm.coming.overdueCents, 60000);
  const hoy = hoyHtml(st);
  assert.match(hoy, /1 vencido · 600,00/);
  assert.doesNotMatch(hoy, /2 vencidos/);
  const fin = finanzasHtml(st, '2026-12');
  assert.match(fin, /Vencidos<span class="fold-count">1 vencido · 600,00/);
  // El ingreso vencido sigue listado dentro, solo no infla el recuento.
  assert.match(fin, /Nómina esperada/);
});

test('v249 P1-11 · CSV: el alquiler importado se enlaza a su pago y deja de vencer', () => {
  const st = seed();
  st.recurring.push(alquiler());
  const rows = I.parseCsv('Fecha;Concepto;Importe\n02/12/2026;ALQUILER PISO;-600,00');
  const { items } = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
  assert.equal(items.length, 1);
  assert.equal(items[0].payCandidates?.length, 1, 'un candidato: el alquiler de diciembre');
  assert.equal(items[0].category, 'Casa', 'la categoría vista es la del pago');
  assert.deepEqual(items[0].payLink,
    { type: 'recurring', id: 'r-alq', period: '2026-12' },
    'sugerido en revisión, visible y desmarcable');
  const before = M.forecast(st, TODAY);
  I.applyImport(st, items, 'banco');
  assert.equal(st.movements.length, 1, 'un solo movimiento, sin duplicar');
  assert.deepEqual(st.movements[0].link,
    { type: 'recurring', id: 'r-alq', period: '2026-12' });
  assert.equal(st.recurring[0].paidPeriods['2026-12'], st.movements[0].id);
  assert.ok(!M.pendingPayments(st, TODAY).some(p => p.id === 'r-alq' && p.period === '2026-12'),
    'ya no sigue vencido');
  // La previsión ya no lo descuenta otra vez: baja solo el movimiento.
  const after = M.forecast(st, TODAY);
  assert.equal(after.puedesGastar, before.puedesGastar);
  assert.deepEqual(M.assertInvariants(st), []);
});

test('v249 P1-11 · CSV ambiguo: varios candidatos, ninguno enlazado hasta elegir', () => {
  const st = seed();
  st.scheduled.push(
    { id: 's-a', name: 'Taller', date: '2026-12-10', amountCents: 12113, kind: 'gasto',
      accountId: 'banco', category: 'Transporte', paidMovementId: null },
    { id: 's-b', name: 'Seguro', date: '2026-12-10', amountCents: 12113, kind: 'gasto',
      accountId: 'banco', category: 'Casa', paidMovementId: null });
  const rows = I.parseCsv('Fecha;Concepto;Importe\n10/12/2026;CARGO;-121,13');
  const { items } = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
  assert.equal(items[0].payCandidates?.length, 2);
  assert.equal(items[0].payLink, null, 'ambiguo: no se enlaza en silencio');
  // La persona elige en revisión y entonces sí se enlaza ese.
  items[0].payLink = { type: 'scheduled', id: 's-b' };
  I.applyImport(st, items, 'banco');
  assert.equal(st.scheduled[1].paidMovementId, st.movements[0].id);
  assert.equal(st.scheduled[0].paidMovementId, null);
  assert.deepEqual(st.movements[0].link, { type: 'scheduled', id: 's-b' });
});

test('v249 P1-11 · CSV sin casar: importe distinto, fecha lejana u otra cuenta no sugieren', () => {
  const mk = (csv, accountId = 'banco') => {
    const st = seed(); st.recurring.push(alquiler());
    const rows = I.parseCsv(csv);
    return I.prepareImport(rows, I.guessMapping(rows).mapping, st, accountId).items[0];
  };
  assert.equal(mk('Fecha;Concepto;Importe\n02/12/2026;ALQUILER;-599,00').payCandidates?.length || 0, 0);
  assert.equal(mk('Fecha;Concepto;Importe\n20/12/2026;ALQUILER;-600,00').payCandidates?.length || 0, 0,
    '19 días tras el vencimiento ya no es fecha cercana');
  assert.equal(mk('Fecha;Concepto;Importe\n02/12/2026;ALQUILER;-600,00', 'efectivo')
    .payCandidates?.length || 0, 0, 'el pago sale de Banco, no de Efectivo');
  // Ya apuntado ese periodo: nada que enlazar.
  const st = seed();
  st.recurring.push(alquiler({ paidPeriods: { '2026-12': 'm-x' } }));
  st.movements.push({ id: 'm-x', date: '2026-12-01', kind: 'gasto', amountCents: 60000,
    accountId: 'banco', category: 'Casa', note: 'Alquiler',
    link: { type: 'recurring', id: 'r-alq', period: '2026-12' } });
  const rows = I.parseCsv('Fecha;Concepto;Importe\n02/12/2026;OTRO CARGO;-600,00');
  const it = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco').items[0];
  assert.equal(it.payCandidates?.length || 0, 0);
});

test('v249 P1-11 · revisión CSV: la sugerencia se ve y se puede quitar', async () => {
  const st = seed();
  st.recurring.push(alquiler());
  let sheetCb = null, dispatched = null;
  const misc = createSheetsMisc({ getState: () => st, setState: () => {}, save: () => true,
    render: () => {}, toast: () => {}, snapshot: () => {}, pushUndo: () => {},
    dispatch: o => { dispatched = o; o.mutate(); return true; },
    markImportedState: () => {}, accountOptions: sel => `<option value="banco" selected>Banco</option>`,
    categoryOptions: sel => `<option selected>${sel}</option>`,
    openSheet: (html, cb) => { sheetCb = cb; }, closeSheet: () => {},
    chainSheet: fn => fn(), holidayName: () => null, freqLabel: () => '',
    today: () => TODAY, dias: n => `${n}`, corrupt: {}, safeGet: () => null,
    saveAutoBackup: () => {}, getAutoBackups: async () => [], getTab: () => 'ajustes',
    setTab: () => {}, setCalMonth: () => {}, setCatKind: () => {},
    setSkipTypedOnce: () => {}, openHoraAdjust: () => {}, openBoteSheet: () => {},
    openShiftSheet: () => {}, openCloseDay: () => {}, openDaySheet: () => {},
    openTransferSheet: () => {}, openMovementSheet: () => {},
    openRecurringSheet: () => {}, openScheduledSheet: () => {} });
  const text = 'Fecha;Concepto;Importe\n02/12/2026;ALQUILER PISO;-600,00';
  misc.importCsvFromFile({ size: text.length,
    arrayBuffer: async () => new TextEncoder().encode(text).buffer });
  await new Promise(r => setTimeout(r, 10));
  assert.ok(sheetCb, 'la hoja de revisión se abre');
  const els = new Map();
  const el = sel => {
    if (!els.has(sel)) els.set(sel, { hidden: false, innerHTML: '', textContent: '',
      disabled: false, closest: () => null });
    return els.get(sel);
  };
  const listeners = {};
  const sheet = { querySelector: el,
    addEventListener: (type, fn) => { listeners[type] = fn; } };
  sheetCb(sheet);
  const list = el('#csv-list').innerHTML;
  assert.match(list, /Este es tu pago Alquiler/);
  assert.match(list, /data-csv-pay="0"/);
  assert.match(list, /<option value="recurring:r-alq:2026-12" selected>/,
    'sugerido y marcado en revisión');
  // Quitar el enlace en revisión: entra como movimiento suelto.
  listeners.change({ target: { dataset: { csvPay: '0' }, value: '' } });
  listeners.click({ target: { closest: () => ({ id: 'csv-go' }) } });
  assert.ok(dispatched, 'importa al pulsar');
  assert.equal(st.movements.length, 1);
  assert.equal(st.movements[0].link, null);
  assert.deepEqual(st.recurring[0].paidPeriods, {});
});

test('v249 P1-12 · fecha efectiva: comparación y ajuste de cuenta usan el día efectivo', () => {
  const st = seed(); // dayCutoffHour 4; ahora 2026-12-12 02:00 → efectivo 11
  st.bote.push(
    { id: 'b1', date: '2026-11-11', amountCents: 10000, status: 'cobrado', method: 'efectivo' },
    { id: 'b2', date: '2026-12-11', amountCents: 15000, status: 'cobrado', method: 'efectivo' },
    { id: 'b3', date: '2026-12-12', amountCents: 99000, status: 'cobrado', method: 'efectivo' });
  const cmp = M.sameSpanComparison(st);
  assert.equal(cmp.day, 11, 'mismo tramo hasta el día efectivo, no el natural');
  assert.equal(cmp.cur.totalCents, 15000);
  M.adjustAccount(st, 'banco', 123456);
  assert.equal(st.accounts.find(a => a.id === 'banco').openingDate, '2026-12-11',
    'el saldo se fija a fecha efectiva');
});

test('v249 · versión y caché aine-v280', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v250.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v250.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
// v250 · Tanda P2 (13-24) de la auditoría externa sobre v246.
// Conductual: vistas pintadas, hojas capturadas y acciones con stubs.

const M = await import('../model.js');
const { createViewHoy } = await import('../view-hoy.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const { createViewCalendario } = await import('../view-calendario.js');
const { createViewAjustes } = await import('../view-ajustes.js');
const { createSheetsDinero } = await import('../sheets-dinero.js');
const { createActions } = await import('../actions.js');
const syncUi = await import('../sync-ui.js');
const withFolds = v => v.renderFinanzas() + (v.renderInformes?.() || '') + ['ingresos-mes','mes-a-mes','chart','categorias'].map(k => v.renderFinanzasFold(k)).join(''); // v293: plegables perezosos, como al abrirlos
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-22';
const header = (t, o = {}) => `<header>${o.dateLine ? `<p>${o.dateLine}</p>` : ''}<h1>${t}</h1></header>`;
const fmtSignedEUR = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);
const dias = n => `${n} ${n === 1 ? 'día' : 'días'}`;

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-10-01'; a.openingCents = 100000; });
  return st;
}
const hoyHtml = st => createViewHoy({ getState: () => st, save: () => true, render: () => {},
  toast: () => {}, openSheet: () => {}, closeSheet: () => {}, header, holidayName: () => null,
  today: () => TODAY, fmtSignedEUR, prefs: {}, corrupt: {}, safeGet: () => String(Date.now()),
  setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
  syncClient: { session: null }, swipeRow: i => i, syncAlertState: () => ({}) }).renderHoy();

function calendario(st, { calView = 'mes', calWeek = '' } = {}) {
  return createViewCalendario({ getState: () => st, render: () => {}, openSheet: () => {},
    closeSheet: () => {}, field: (l, c) => `<label>${l}${c}</label>`, header,
    holidaysForYear: () => [], vacMode: () => 'naturales', vacUsedCount: () => 0,
    today: () => TODAY, clampPeriod: p => p, dias, getCalMonth: () => '2026-12',
    setCalMonth: () => {}, getHoraShow: () => 12, getChartSel: () => null,
    setMonthSlide: () => {}, shiftPeriod: (p, d) => M.addPeriods(p, d),
    dayCell: d => `<span>${d}</span>`, getSubView: () => null,
    prefs: { calView }, holidayName: () => null, getCalWeek: () => calWeek });
}
const finanzasHtml = (st, monthNav) => withFolds(createViewFinanzas({ getState: () => st, header,
  categorySummaryRows: () => [], freqLabel: () => 'Cada mes', today: () => TODAY,
  fmtSignedEUR, dias, getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
  monthNav, getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null }));
const ajustesHtml = (st, sub) => createViewAjustes({ getState: () => st, prefs: {}, header,
  vacMode: () => 'naturales', today: () => TODAY, dias, corrupt: {}, safeGet: () => null,
  syncStatusText: () => '', syncClient: { session: null }, localHolidayEntries: () => [],
  readHistory: () => [], readErrorLog: () => [], gesturesOff: () => false,
  autoBackupInfo: () => ({ rows: [], warning: '' }), e2eState: () => 'off',
  ledgerObservationText: () => 'Ledger: observación.', hasLegacyCopy: () => true,
  getSubView: () => sub }).renderAjustes();

// Captura las hojas de dinero sin DOM: html + opts de openSheet.
function dineroSheets(st, prefs = {}) {
  const sheets = [];
  const api = createSheetsDinero({ getState: () => st, toast: () => {},
    dispatch: () => true, openSheet: (html, cb, opts) => sheets.push({ html, cb, opts }),
    closeSheet: () => {}, openSheetAfterClose: fn => fn(),
    amountKeypadHTML: (p, o = {}) => `<div data-keypad="${p}" data-part="${o.part || 'all'}"></div>`,
    bindAmountKeypad: () => ({ cents: () => 100, entered: () => true, setSource: () => {} }),
    field: (l, c) => `<label>${l}${c}</label>`,
    signField: (l, id) => `<label>${l}<input id="${id}"></label>`,
    accountOptions: sel => st.accounts.map(a =>
      `<option value="${a.id}"${a.id === sel ? ' selected' : ''}>${a.name}</option>`).join(''),
    categoryOptions: (sel, kind) => M.categoriesFor(st, kind).map(c =>
      `<option${c === sel ? ' selected' : ''}>${c}</option>`).join(''),
    renameCategoryEverywhere: () => {}, deleteCategoryReassignEverywhere: () => {},
    recurringStart: () => '2026-12', today: () => TODAY, getFinMonth: () => '2026-12',
    openBoteSheet: () => {}, openContextMenu: (t, items) => sheets.push({ menu: items }),
    prefs, savePrefs: () => {} });
  return { api, sheets };
}

test('v250 P2-13 · Gasto/Ingreso/Transferencia: un solo guardar (abajo)', () => {
  const st = seed(); const { api, sheets } = dineroSheets(st);
  api.openMovementSheet(null, 'gasto'); api.openMovementSheet(null, 'ingreso');
  api.openTransferSheet();
  for (const s of sheets) {
    assert.notEqual(s.opts?.nav, 'cancel-save', 'sin Guardar arriba');
    assert.equal((s.html.match(/id="(m|t)-save"/g) || []).length, 1);
  }
  // El hueco bajo el teclado se cierra empujando el teclado al pie.
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.movement-sheet \.keypad\{[^}]*margin-top:auto/);
});

test('v250 P2-14 · teclado propio en pago fijo, fecha exacta, apuntar y sobre', () => {
  const st = seed();
  st.recurring.push({ id: 'r1', name: 'Coche', kind: 'gasto', amountCents: 32735, day: 5,
    accountId: 'banco', category: 'Transporte', everyMonths: 1, createdAt: '2026-10-01', paidPeriods: {} });
  const { api, sheets } = dineroSheets(st);
  api.openRecurringSheet(); api.openScheduledSheet(); api.openPaySheet('recurring', 'r1', '2026-12');
  api.openCategoryMenu('gasto', 'Comida');
  sheets.at(-1).menu[0].fn(); // hoja del sobre
  const htmls = sheets.filter(s => s.html).map(s => s.html);
  assert.equal(htmls.length, 4);
  for (const h of htmls) {
    assert.match(h, /data-keypad=/, 'teclado propio');
    assert.doesNotMatch(h, /inputmode="decimal"/, 'sin teclado del sistema para el importe');
  }
});

test('v250 P2-15 · recuerda última categoría/cuenta y hay importes rápidos', () => {
  const st = seed();
  const prefs = { lastMovement: { gasto: { category: 'Comida', accountId: 'efectivo' } } };
  const { api, sheets } = dineroSheets(st, prefs);
  api.openMovementSheet(null, 'gasto');
  assert.match(sheets[0].html, /<option selected>Comida<\/option>/);
  assert.match(sheets[0].html, /<option value="efectivo" selected>/);
  assert.match(sheets[0].html, /data-part="quick"/, 'rápidos visibles');
  // Sin pref guardada se sigue naciendo en Otros/Banco.
  const fresh = dineroSheets(st, {});
  fresh.api.openMovementSheet(null, 'gasto');
  assert.match(fresh.sheets[0].html, /<option selected>Otros<\/option>/);
});

test('v250 P2-16 · degradado bajo la barra sin cambiar su forma ni opacarla', () => {
  const ios = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(ios, /body::after\{[^}]*linear-gradient\(transparent/);
  assert.match(ios, /#tabbar\{[^}]*bottom:max\(32px/); // forma/posición intactas
  assert.match(ios, /background:rgba\(15,15,15,\.48\)/); // translúcida como YouTube
});

test('v250 P2-17 · Finanzas no repite el mes en cabecera y selector', () => {
  const st = seed();
  const html = finanzasHtml(st, calendario(st).monthNav).split('<h1>Informes</h1>')[0];
  assert.equal((html.match(/>Diciembre de 2026/g) || []).length, 1, html.slice(0, 400));
});

test('v250 P2-18 · leyenda solo con lo presente en el mes, en rejilla', () => {
  const st = seed();
  st.shifts.push({ id: 's1', date: '2026-12-21', type: 'trabajado' },
    { id: 's2', date: '2026-12-22', type: 'libre' });
  const html = calendario(st).renderCalendario();
  const legend = html.match(/<div class="legend legend-\d+"[\s\S]*?<\/div>/)?.[0] || '';
  assert.match(legend, /Trabajado/); assert.match(legend, /Libre/);
  assert.doesNotMatch(legend, /Vacaciones|Baja|Festivo|Previsto|Vencido/);
  assert.match(src('styles.css') + src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.legend\{display:grid/);
});

test('v250 P2-19 · «Este mes»: la media del bote sale desde 2 días', () => {
  const st = seed();
  st.bote.push({ id: 'b1', date: '2026-12-21', amountCents: 5860, status: 'cobrado', method: 'efectivo' });
  const one = hoyHtml(st);
  assert.match(one, /58,60/);
  assert.doesNotMatch(one, /media 58,60/);
  st.bote.push({ id: 'b2', date: '2026-12-22', amountCents: 4140, status: 'cobrado', method: 'efectivo' });
  assert.match(hoyHtml(st), /Media por día con bote[\s\S]*?50,00/);
});

test('v250 P2-20 · jerga tras modo diagnóstico; Gestos en Apariencia', () => {
  const st = seed();
  assert.match(ajustesHtml(st, 'apariencia'), /Gestos avanzados/);
  const adv = ajustesHtml(st, 'avanzado');
  assert.doesNotMatch(adv, /Gestos avanzados/);
  const foldAt = adv.indexOf('Modo diagnóstico');
  assert.ok(foldAt >= 0 && foldAt < adv.indexOf('Tombstones'));
  assert.ok(!adv.includes('Sincronización ledger'), 'v314: fila ledger retirada');
  assert.ok(foldAt < adv.indexOf('Borrar copia antigua de Argent'));
  assert.doesNotMatch(ajustesHtml(st, 'datos'), /Borrar copia antigua de Argent/);
});

test('v250 P2-21 · resumen de cada lado: fecha, movimientos y saldo', () => {
  const st = seed();
  st.movements.push({ id: 'm1', date: '2026-12-20', kind: 'gasto', amountCents: 1000,
    accountId: 'banco', category: 'Comida', note: '', link: null });
  const s = syncUi.syncChoiceSummary(st, Date.UTC(2026, 11, 21, 10, 30));
  assert.match(s, /1 movimiento/);
  assert.match(s, /saldo/);
  assert.match(s, /21/); // día de la fecha
  assert.match(src('sync-ui.js'), /syncChoiceSummary\(cloud/);
  assert.match(src('sync-ui.js'), /syncChoiceSummary\(getState\(\)/);
});

test('v250 P2-22 · cerrar sesión en todos los aparatos pide confirmación', async () => {
  let signOuts = 0; let sheet = null;
  const ctx = new Proxy({}, { get: (_, k) => ({
    getState: seed, today: () => TODAY, nav: {}, prefs: {},
    openSheet: (html, cb) => { sheet = { html, cb }; },
    closeSheet: () => {}, render: () => {}, toast: () => {},
    syncClient: { signOut: async () => { signOuts++; } },
    setSyncStatus: () => {}, bumpSyncGeneration: () => {},
  })[k] || (() => {}) });
  const { actions } = createActions(ctx);
  await actions['sync-logout-global']();
  assert.equal(signOuts, 0, 'no cierra sin confirmar');
  assert.ok(sheet && /todos los aparatos/.test(sheet.html));
  const btns = {};
  sheet.cb({ querySelector: sel => btns[sel] ||= { onclick: null } });
  await btns['#logout-global-yes'].onclick();
  assert.equal(signOuts, 1);
});

test('v250 P2-23 · copiar semana vive en Semana y copia la visible', () => {
  const st = seed();
  const week = calendario(st, { calView: 'semana', calWeek: '2026-12-14' }).renderCalendario();
  assert.match(week, /data-action="copy-week" data-base="2026-12-14"/);
  const month = calendario(st).renderCalendario();
  assert.doesNotMatch(month, /data-action="copy-week"/);
});

test('v250 P2-24 · leyenda del gráfico clara: Ingresos / Gastos', () => {
  const html = finanzasHtml(seed(), calendario(seed()).monthNav);
  assert.match(html, /fin-chart-legend"><span>Ingresos<\/span><span>Gastos<\/span>/);
  assert.doesNotMatch(html, /Gastos \(punta\)/);
});

});

// ── Origen: tests/v252.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v252.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
// v252 · Punto 2 de la auditoría externa sobre v246, decidido por Adri:
// los movimientos con fecha futura no cuentan hoy; se ven como
// «Programado». Un gasto programado dentro del horizonte sí resta en
// «Puedes gastar» (apuntar por adelantado un pago fijo no infla la cifra).

const M = await import('../model.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const { spendEvolution } = await import('../home-model.js');
const TODAY = '2026-12-22';
const header = t => `<header><h1>${t}</h1></header>`;
const fmtSignedEUR = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-12-01'; a.openingCents = 100000; });
  return st;
}
const mov = (id, date, kind, amountCents, extra = {}) => ({ id, date, kind, amountCents,
  accountId: 'banco', category: kind === 'ingreso' ? 'Nómina' : 'Casa', note: id, link: null, ...extra });
const finanzasHtml = st => createViewFinanzas({ getState: () => st, header,
  categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
  freqLabel: () => 'Cada mes', today: () => TODAY, fmtSignedEUR,
  dias: n => `${n} días`, getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
  monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null }).renderFinanzas();

test('v252 P0-2 · ingreso futuro no sube hoy saldo, total ni Puedes gastar', () => {
  const st = seed();
  st.movements.push(mov('hoy', TODAY, 'ingreso', 10000),
    mov('marzo', '2027-03-01', 'ingreso', 500000));
  const banco = st.accounts.find(a => a.id === 'banco');
  assert.equal(M.accountBalance(st, banco, TODAY), 110000);
  assert.equal(M.totalBalance(st, TODAY), 210000);
  assert.equal(M.spendableBalance(st, TODAY), 210000);
  const f = M.forecast(st, TODAY);
  assert.equal(f.total, 210000);
  assert.equal(f.puedesGastar, 210000);
  assert.equal(f.cierre, 210000, 'marzo tampoco entra en el cierre de diciembre');
  // Al llegar su fecha sí cuenta, sin tocar el dato.
  assert.equal(M.accountBalance(st, banco, '2027-03-01'), 610000);
  assert.deepEqual(M.programmedMovements(st, TODAY).map(m => m.id), ['marzo']);
  assert.equal(M.accountProgrammedCents(st, banco, TODAY), 500000);
});

test('v252 P0-2 · gasto futuro en el horizonte resta Puedes gastar, no el saldo de hoy', () => {
  const st = seed();
  st.movements.push(mov('alquiler-enero', '2027-01-05', 'gasto', 60000),
    mov('gasto-marzo', '2027-03-01', 'gasto', 70000),
    mov('ingreso-enero', '2027-01-03', 'ingreso', 90000));
  const f = M.forecast(st, TODAY);
  assert.equal(f.spendable, 200000, 'hoy aún no ha salido');
  assert.equal(f.horizonDate, '2027-01-07');
  assert.equal(f.programmedPendingCents, 60000);
  assert.equal(f.horizonPendingCents, 60000);
  assert.equal(f.puedesGastar, 140000,
    'el gasto del horizonte resta; el ingreso futuro no suma y marzo queda fuera');
  assert.equal(f.cierre, 200000, 'enero no entra en el cierre de diciembre');
  const steps = spendEvolution(st, TODAY, f);
  assert.equal(steps.at(-1).cents, f.puedesGastar);
  assert.equal(steps.reduce((s, x) => s + x.deltaCents, 0), -f.horizonPendingCents);
});

test('v252 P0-2 · pago fijo apuntado por adelantado no infla ni se descuenta dos veces', () => {
  const st = seed();
  st.recurring.push({ id: 'r-coche', name: 'Coche', kind: 'gasto', amountCents: 32735,
    day: 5, accountId: 'banco', category: 'Transporte', everyMonths: 1,
    createdAt: '2026-12-01', paidPeriods: { '2026-12': 'm-dic' } });
  st.movements.push(mov('m-dic', '2026-12-05', 'gasto', 32735,
    { category: 'Transporte', link: { type: 'recurring', id: 'r-coche', period: '2026-12' } }));
  const before = M.forecast(st, TODAY);
  assert.equal(before.puedesGastar, 200000 - 32735 - 32735,
    'diciembre ya salió y enero pendiente resta en el horizonte');
  M.payRecurring(st, 'r-coche', '2027-01');
  assert.equal(st.movements.at(-1).date, '2027-01-05');
  const after = M.forecast(st, TODAY);
  assert.equal(after.spendable, before.spendable, 'apuntarlo no mueve el saldo de hoy');
  assert.equal(after.puedesGastar, before.puedesGastar,
    'pasa de pendiente a programado: resta una sola vez');
  assert.equal(after.programmedPendingCents, 32735);
  assert.ok(!after.pending.some(p => p.id === 'r-coche'));
});

test('v252 P0-2 · programados del mes entran en el cierre, no en Puedes gastar si son ingreso', () => {
  const st = seed();
  st.movements.push(mov('nomina-28', '2026-12-28', 'ingreso', 145000),
    mov('seguro-29', '2026-12-29', 'gasto', 20000));
  const f = M.forecast(st, TODAY);
  assert.equal(f.spendable, 200000);
  assert.equal(f.puedesGastar, 180000);
  assert.equal(f.cierre, 325000);
  assert.equal(f.programmedMonthCents, 125000);
});

test('v252 P0-2 · transferencia futura interna no castiga Puedes gastar', () => {
  const st = seed();
  st.movements.push(
    mov('t-out', '2026-12-28', 'gasto', 30000, { accountId: 'banco', category: 'Transferencia', link: { type: 'transfer', id: 't1' } }),
    mov('t-in', '2026-12-28', 'ingreso', 30000, { accountId: 'efectivo', category: 'Transferencia', link: { type: 'transfer', id: 't1' } }));
  const f = M.forecast(st, TODAY);
  assert.equal(f.puedesGastar, 200000);
  assert.equal(f.cierre, 200000);
});

test('v252 P0-2 · Finanzas enseña el futuro como Programado y el saldo de hoy', () => {
  const st = seed();
  st.movements.push(mov('Seguro futuro', '2026-12-29', 'gasto', 20000));
  const html = finanzasHtml(st);
  assert.match(html, /Seguro futuro/);
  assert.match(html, /Programado/);
  assert.match(html, /Programado −200,00/, 'la cuenta nombra su programado');
  assert.doesNotMatch(html, /<span class="abal">800,00/,
    'el gasto futuro no baja el saldo pintado de Banco');
});

});

// ── Origen: tests/v256.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v256.test.mjs', async () => {
const mock = __imp7;
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 26, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// v256 · Finanzas: apartado detallado de ingresos mes y año (Adri).
const M = await import('../model.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-26';
const fmtSignedEUR = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);
function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; });
  const mv = (id, date, amountCents, category, note = '', extra = {}) =>
    st.movements.push({ id, date, kind: 'ingreso', amountCents, category, note,
      accountId: st.accounts[1].id, ...extra });
  mv('n1', '2026-11-30', 143238, 'Nómina', 'Nómina');
  mv('n2', '2026-12-24', 145000, 'Nómina', 'Nómina');
  mv('o1', '2026-12-10', 2000, 'Otros', 'Reintegro lotería');
  mv('t1', '2026-12-10', 50000, 'Transferencia', '', { link: { type: 'transfer', id: 'x' } });
  st.bote.push(
    { id: 'b1', date: '2026-11-15', amountCents: 5000, status: 'cobrado' },
    { id: 'b2', date: '2026-12-05', amountCents: 2500, status: 'cobrado' },
    { id: 'b3', date: '2026-12-20', amountCents: 3000, status: 'pendiente' });
  return st;
}
const finHtml = st => { const v = createViewFinanzas({ getState: () => st,
  header: t => `<header><h1>${t}</h1></header>`,
  categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
  freqLabel: () => 'Cada mes', today: () => TODAY, fmtSignedEUR,
  dias: n => `${n} días`, getFinMonth: () => '2026-12',
  getFinCatKind: () => 'gasto', monthNav: () => '',
  getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null  }); return v.renderFinanzas() + v.renderInformes() + ['ingresos-mes','mes-a-mes','categorias'].map(k=>v.renderFinanzasFold(k)).join(''); };

test('v256-1 · desglose mes: nómina + bote + otros = Entra, sin transferencia ni pendiente', () => {
  const st = seed(); const d = M.incomeBreakdown(st, '2026-12');
  assert.equal(d.nominaCents, 145000);
  assert.equal(d.boteCents, 2500);
  assert.equal(d.otrosCents, 2000);
  assert.equal(d.totalCents, M.monthSummary(st, '2026-12').entra);
  assert.equal(d.totalCents, 149500);
  assert.equal(d.botePendienteCents, 3000);
});
test('v256-2 · desglose año: suma los meses y detalla por mes', () => {
  const st = seed(); const y = M.incomeYearBreakdown(st, 2026);
  assert.equal(y.nominaCents, 143238 + 145000);
  assert.equal(y.boteCents, 7500);
  assert.equal(y.otrosCents, 2000);
  assert.equal(y.totalCents, y.nominaCents + y.boteCents + y.otrosCents);
  assert.equal(y.months.length, 12);
  assert.equal(y.months[11].totalCents, 149500);
  assert.equal(y.months[10].totalCents, 143238 + 5000);
});
test('v256-3 · Finanzas pinta apartado Ingresos con mes, año y totales', () => {
  const html = finHtml(seed());
  assert.match(html, /aria-label="Resumen financiero"/);
  assert.match(html, /Resumen financiero/);
  assert.ok(html.includes(M.fmtEUR(149500)), 'total mes');
  assert.ok(html.includes(M.fmtEUR(143238 + 145000 + 7500 + 2000)), 'total año');
  assert.match(html, /Nóminas/); assert.match(html, /Bote cobrado/);
  assert.match(html, /Otros ingresos/); assert.doesNotMatch(html, /Total ingresos 2026/); // v282: el tile Ingresos ya es el total
  assert.match(html, /pendiente de cobrar/);
});
test('v256-4 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v257.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v257.test.mjs', async () => {
const mock = __imp7;
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 26, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// v257 · Finanzas: resumen financiero completo y bolsa de días libres (Adri).
const M = await import('../model.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-26';
const fmtSignedEUR = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);
function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.settings.vacationDays = 49;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; });
  const mv = (id, date, kind, amountCents, category, note = '', extra = {}) =>
    st.movements.push({ id, date, kind, amountCents, category, note,
      accountId: st.accounts[1].id, ...extra });
  mv('n1', '2026-11-30', 'ingreso', 143238, 'Nómina', 'Nómina');
  mv('n2', '2026-12-24', 'ingreso', 145000, 'Nómina', 'Nómina');
  mv('o1', '2026-12-10', 'ingreso', 2000, 'Otros', 'Reintegro lotería');
  mv('g1', '2026-11-05', 'gasto', 60000, 'Alquiler');
  mv('g2', '2026-12-05', 'gasto', 32735, 'Coche');
  mv('t1', '2026-12-10', 'ingreso', 50000, 'Transferencia', '', { link: { type: 'transfer', id: 'x' } });
  mv('t2', '2026-12-10', 'gasto', 50000, 'Transferencia', '', { link: { type: 'transfer', id: 'x' } });
  st.bote.push(
    { id: 'b1', date: '2026-11-15', amountCents: 5000, status: 'cobrado' },
    { id: 'b2', date: '2026-12-05', amountCents: 2500, status: 'cobrado' },
    { id: 'b3', date: '2026-12-20', amountCents: 3000, status: 'pendiente' });
  const sh = (date, type, start = null, end = null) =>
    st.shifts.push({ id: `sh-${date}-${type}`, date, type, start, end, note: '', auto: false });
  sh('2026-12-01', 'libre'); sh('2026-12-26', 'libre'); sh('2026-12-27', 'libre');
  sh('2026-12-02', 'vacaciones'); sh('2026-12-28', 'vacaciones');
  sh('2026-12-03', 'trabajado', '09:00', '17:00');
  sh('2026-12-29', 'trabajado', '09:00', '17:00');
  st.hora.push({ id: 'h1', date: '2026-12-08', minutes: -60, note: 'Debe una hora' });
  return st;
}
const finHtml = st => { const v = createViewFinanzas({ getState: () => st,
  header: t => `<header><h1>${t}</h1></header>`,
  categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
  freqLabel: () => 'Cada mes', today: () => TODAY, fmtSignedEUR,
  dias: n => `${n} días`, getFinMonth: () => '2026-12',
  getFinCatKind: () => 'gasto', monthNav: () => '',
  getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null  }); return v.renderFinanzas() + v.renderInformes() + ['ingresos-mes','mes-a-mes','categorias'].map(k=>v.renderFinanzasFold(k)).join(''); };

test('v257-1 · año financiero: gastos y neto registrados sin transferencias', () => {
  const y = M.financialYearSummary(seed(), 2026, TODAY);
  assert.equal(y.incomeCents, 143238 + 145000 + 7500 + 2000);
  assert.equal(y.expenseCents, 60000 + 32735);
  assert.equal(y.netCents, y.incomeCents - y.expenseCents);
  assert.equal(y.months[11].incomeCents, 149500);
  assert.equal(y.months[11].expenseCents, 32735);
  assert.equal(y.months[11].netCents, 149500 - 32735);
  assert.equal(y.elapsedMonths, 12);
  assert.equal(y.avgIncomeCents, Math.round(y.incomeCents / 2)); // v312 desde noviembre, primer mes con datos
  assert.equal(y.avgExpenseCents, Math.round(y.expenseCents / 2)); // v312 desde noviembre, primer mes con datos
  assert.equal(y.avgNetCents, Math.round(y.netCents / 2)); // v312 desde noviembre, primer mes con datos
  assert.equal(y.savedPct, Math.round(y.netCents / y.incomeCents * 1000) / 10);
});
test('v257-2 · medias: meses transcurridos, año cerrado y año futuro', () => {
  const st = seed();
  assert.equal(M.financialYearSummary(st, 2026, '2026-06-15').elapsedMonths, 6);
  assert.equal(M.financialYearSummary(st, 2025, TODAY).elapsedMonths, 12);
  const future = M.financialYearSummary(st, 2027, TODAY);
  assert.equal(future.elapsedMonths, 0);
  assert.equal(future.avgIncomeCents, null);
  assert.equal(future.avgExpenseCents, null);
  assert.equal(future.avgNetCents, null);
});
test('v257-3 · porcentaje ahorrado solo con ingresos y gastos registrados', () => {
  const st = M.emptyState();
  st.movements.push({ id: 'i', date: '2026-01-01', kind: 'ingreso', amountCents: 10000,
    category: 'Otros', note: '', accountId: st.accounts[0].id });
  assert.equal(M.financialYearSummary(st, 2026, TODAY).savedPct, null);
  st.movements.push({ id: 'g', date: '2026-01-02', kind: 'gasto', amountCents: 12500,
    category: 'Otros', note: '', accountId: st.accounts[0].id });
  assert.equal(M.financialYearSummary(st, 2026, TODAY).savedPct, -25);
});
test('v257-4 · bolsa libre 95: disfrutados, previstos y vacaciones aparte', () => {
  const w = M.workYearSummary(seed(), 2026, TODAY);
  assert.deepEqual(w.free, { target: 95, total: 3, enjoyed: 2, planned: 1,
    remaining: 92, excess: 0, pct: 3 });
  assert.deepEqual(w.vacation, { target: 49, total: 2, enjoyed: 1, planned: 1,
    remaining: 47, excess: 0, pct: 4 });
  assert.equal(w.workedDays, 4); // turno + 3 días con bote (pendiente incluido); futuro fuera
  assert.equal(w.boteDays, 2);
  assert.equal(w.hoursBankMinutes, -60);
});
test('v257-5 · fronteras y bisiesto: solo el año pedido, sin duplicar días', () => {
  const st = M.emptyState(); st.settings.vacationDays = 30;
  const sh = (date, type) => st.shifts.push({ id: `${date}-${type}`, date, type,
    start: null, end: null, note: '', auto: false });
  sh('2027-12-31', 'libre'); sh('2028-01-01', 'libre'); sh('2028-02-29', 'libre');
  sh('2028-02-29', 'libre'); sh('2028-06-15', 'libre'); sh('2028-06-16', 'libre');
  sh('2028-12-31', 'libre'); sh('2029-01-01', 'libre');
  sh('2028-03-01', 'libre'); sh('2028-03-02', 'vacaciones');
  st.bote.push({ id: 'b', date: '2028-03-01', amountCents: 1000, status: 'pendiente' });
  const w = M.workYearSummary(st, 2028, '2028-06-15');
  assert.equal(w.free.total, 5); // 1 ene, 29 feb, 15 jun, 16 jun, 31 dic; 1 mar trabajado
  assert.equal(w.free.enjoyed, 3);
  assert.equal(w.free.planned, 2);
  assert.equal(w.vacation.target, 30);
  assert.equal(w.vacation.total, 1);
  assert.equal(w.workedDays, 1);
});
test('v257-6 · exceso sobre 95 y sobre vacaciones', () => {
  const st = M.emptyState(); st.settings.vacationDays = 2;
  for (let i = 0; i < 97; i++)
    st.shifts.push({ id: `l${i}`, date: M.addDays('2026-01-01', i), type: 'libre',
      start: null, end: null, note: '', auto: false });
  for (let i = 0; i < 3; i++)
    st.shifts.push({ id: `v${i}`, date: M.addDays('2026-06-01', i), type: 'vacaciones',
      start: null, end: null, note: '', auto: false });
  const w = M.workYearSummary(st, 2026, TODAY);
  assert.equal(w.free.remaining, 0); assert.equal(w.free.excess, 2); assert.equal(w.free.pct, 100);
  assert.equal(w.vacation.remaining, 0); assert.equal(w.vacation.excess, 1);
});
test('v257-7 · Finanzas pinta resumen completo con progreso accesible', () => {
  const html = finHtml(seed());
  assert.match(html, /aria-label="Resumen financiero"/);
  assert.match(html, /Resumen financiero/);
  assert.match(html, /Gastos registrados/);
  assert.match(html, /Neto registrado/);
  assert.match(html, /Media mensual/);
  assert.match(html, /% neto registrado/);
  // v261: las bolsas ya no duplican en Finanzas; viven en Calendario.
  assert.doesNotMatch(html, /Trabajo y descanso|Bolsa de días libres|Bolsa de horas/);
  assert.ok(html.includes(M.fmtEUR(149500 - 32735)), 'neto del mes');
});
test('v257-8 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v258.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v258.test.mjs', async () => {
const mock = __imp7;
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 26, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// v258 · Finanzas rediseñada e «Ir a un mes» sin input nativo (Adri).
const M = await import('../model.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const withFolds = v => v.renderFinanzas() + (v.renderInformes?.() || '') + ['ingresos-mes','mes-a-mes','chart','categorias'].map(k => v.renderFinanzasFold(k)).join(''); // v293: plegables perezosos, como al abrirlos
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-26';
const fmtSignedEUR = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);
function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.settings.vacationDays = 49;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; });
  const mv = (id, date, kind, amountCents, category, note = '') =>
    st.movements.push({ id, date, kind, amountCents, category, note, accountId: st.accounts[1].id });
  mv('n1', '2026-12-24', 'ingreso', 145000, 'Nómina', 'Nómina');
  mv('g1', '2026-12-05', 'gasto', 32735, 'Coche');
  st.bote.push({ id: 'b1', date: '2026-12-05', amountCents: 2500, status: 'cobrado' });
  st.shifts.push(
    { id: 'l1', date: '2026-12-01', type: 'libre', start: null, end: null, note: '', auto: false },
    { id: 'v1', date: '2026-12-02', type: 'vacaciones', start: null, end: null, note: '', auto: false });
  st.recurring.push({ id: 'r1', name: 'Coche', amountCents: 32735, day: 5, kind: 'gasto',
    accountId: st.accounts[1].id, category: 'Coche', anchorPeriod: '2026-01', paidPeriods: {}, skippedPeriods: {} });
  return st;
}
const finHtml = (st, month = '2026-12') => withFolds(createViewFinanzas({ getState: () => st,
  header: t => `<header><h1>${t}</h1><button data-action="search">Buscar</button></header>`,
  categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
  freqLabel: () => 'Cada mes', today: () => TODAY, fmtSignedEUR,
  dias: n => `${n} días`, getFinMonth: () => month,
  getFinCatKind: () => 'gasto', monthNav: () => '<nav>Mes</nav>',
  getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null }));

test('v258-1 · Ir a un mes de Finanzas: año + rejilla, sin input month nativo', () => {
  const actions = src('actions.js');
  const finJump = actions.slice(actions.indexOf("'fin-month-jump'"), actions.indexOf('movement:'));
  assert.doesNotMatch(finJump, /type="month"|fj-month/);
  assert.match(finJump, /mj-year/);
  assert.match(finJump, /month-grid/);
  assert.match(finJump, /aria-pressed/);
  assert.match(finJump, /nav\.finMonth/);
});

test('v258-2 · orden: hero, acciones, cuentas, año, pagos, gráfico, categorías, movimientos (v261 sin trabajo)', () => {
  const html = finHtml(seed());
  const marks = ['fin-hero', 'fin-cuentas', 'quick-actions', 'id="fin-movimientos"',
    'id="fin-pagos"', 'id="fin-categorias"', 'data-v="informes"', 'Resumen financiero',
    'Ingresos y gastos · 6 meses'];
  const at = marks.map(m => html.indexOf(m));
  assert.ok(at.every(i => i >= 0), `faltan marcas: ${marks.filter((_, i) => at[i] < 0)}`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
});

test('v258-3 · hero del mes: balance grande y tiles Entra/Sale/Bote sin perder detalle', () => {
  const html = finHtml(seed());
  assert.match(html, /class="card fin-hero compact"/);
  assert.match(html, /Balance de diciembre/);
  assert.match(html, /fin-hero-amount/);
  assert.match(html, /fin-tiles/);
  assert.match(html, />Entra</);
  assert.match(html, />Sale</);
  assert.match(html, />Bote cobrado</);
  assert.ok(html.includes(M.fmtEUR(145000 + 2500 - 32735)), 'balance intacto');
  assert.ok(html.includes(fmtSignedEUR(147500, '+')), 'entra intacto');
  assert.ok(html.includes(fmtSignedEUR(32735, '−')), 'sale intacto');
});

test('v258-4 · inventario conservado una sola vez', () => {
  const html = finHtml(seed());
  for (const action of ['quick-gasto', 'quick-ingreso', 'transfer', 'add-account',
    'add-recurring', 'add-scheduled', 'fin-filters', 'fin-pending', 'fin-cat-kind'])
    assert.ok(html.includes(`data-action="${action}"`), action);
  for (const label of ['Puedes gastar', 'Resumen financiero', 'Mes a mes',
    'Pagos', 'Por categoría', 'Movimientos', 'Gestionar categorías'])
    assert.ok(html.includes(label), label);
  assert.equal((html.match(/data-action="quick-gasto"/g) || []).length, 1);
  assert.doesNotMatch(html, /Trabajo y descanso/); // v261: en Calendario
});

test('v258-5 · mes no actual sigue sin cifras de hoy', () => {
  const html = finHtml(seed(), '2027-11');
  assert.doesNotMatch(html, /Puedes gastar/);
  assert.match(html, /Balance de noviembre/);
  assert.match(html, /Resumen financiero/);
});

test('v258-6 · CSS v258: tiles acotados y rejilla de meses a ancho completo', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /\.fin-hero-amount\{[^}]*vw/);
  assert.match(css, /\.fin-tiles\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css, /\.fin-tile-value\{[^}]*cqw[^}]*white-space:nowrap/); // v259: cqw, no vw
  assert.match(css, /\.month-grid \.chip\{[^}]*min-width:0/);
});

test('v258-7 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v261.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v261.test.mjs', async () => {
const mock = __imp7;
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
__before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 26, 10, 0) }); });
__after(() => { mock.timers.reset(); });
// v261 · Hoy y Añadir rediseñados + Finanzas sin duplicado (Adri:
// «Rediseña Hoy y Añadir así», «Quita lo duplicado de Finanzas»).
const M = await import('../model.js');
const { createViewHoy } = await import('../view-hoy.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const { createSheetsMisc } = await import('../sheets-misc.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-26';
const fmtSignedEUR = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);

function seed({ closeDue = false } = {}) {
  const st = M.emptyState(); st.onboarded = true;
  st.settings.vacationDays = 49;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; });
  const bank = st.accounts.find(a => a.type === 'banco') || st.accounts[1];
  const cash = st.accounts.find(a => a.type === 'efectivo') || st.accounts[0];
  st.movements.push(
    { id: 'n1', date: '2026-12-24', kind: 'ingreso', amountCents: 145000, category: 'Nómina', note: 'Nómina', accountId: bank.id },
    { id: 'g1', date: '2026-12-05', kind: 'gasto', amountCents: 32735, category: 'Coche', note: '', accountId: bank.id },
    { id: 'ap1', date: '2026-12-01', kind: 'ingreso', amountCents: 200000, category: 'Otros', note: 'Apertura', accountId: cash.id });
  st.bote.push({ id: 'b1', date: '2026-12-21', amountCents: 6000, status: 'cobrado', method: 'efectivo' },
    { id: 'b2', date: '2026-12-22', amountCents: 4000, status: 'cobrado', method: 'efectivo' });
  st.shifts.push(
    { id: 't1', date: '2026-12-21', type: 'trabajado', start: '09:00', end: '17:00', note: '' },
    { id: 't2', date: '2026-12-22', type: 'trabajado', start: '09:00', end: '17:00', note: '' },
    { id: 'hoy', date: TODAY, type: 'previsto', start: '09:00', end: closeDue ? '09:30' : '17:00', note: '' });
  st.recurring.push({ id: 'r1', name: 'Coche', amountCents: 32735, day: 5, kind: 'gasto',
    accountId: bank.id, category: 'Coche', anchorPeriod: '2026-01', paidPeriods: {}, skippedPeriods: {} });
  return st;
}
const hoyHtml = (st, sync = {}) => createViewHoy({
  getState: () => st, save: () => true, dispatch: () => {}, render: () => {},
  toast: () => {}, openSheet: () => {}, closeSheet: () => {},
  header: (t, o) => `<header class="top"><div><p class="date-line">${o?.dateLine || ''}</p><h1>${t}</h1></div><button data-action="search" aria-label="Buscar"></button></header>`,
  holidayName: () => null, today: () => TODAY, fmtSignedEUR,
  prefs: { weekOpen: true }, corrupt: {}, safeGet: () => null,
  setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {},
  openDaySheet: () => {}, syncClient: { session: sync.session || null },
  swipeRow: x => x, syncAlertState: () => sync.alert || {},
  syncStatusText: () => sync.text || '',
}).renderHoy();
const finHtml = st => { const v = createViewFinanzas({ getState: () => st,
  header: t => `<header><h1>${t}</h1></header>`,
  categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
  freqLabel: () => 'Cada mes', today: () => TODAY, fmtSignedEUR,
  dias: n => `${n} días`, getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
  monthNav: () => '<nav>Mes</nav>',
  getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null  }); return v.renderFinanzas() + v.renderInformes() + ['ingresos-mes','mes-a-mes','categorias'].map(k=>v.renderFinanzasFold(k)).join(''); };
const addHtml = st => {
  let html = '';
  createSheetsMisc({ getState: () => st, openSheet: h => { html = h; },
    today: () => TODAY, holidayName: () => null }).openAddMenu();
  return html;
};

test('v261-1 · Hoy: orden Mi dinero → día → Este mes → Tu semana → Lo que viene', () => {
  const html = hoyHtml(seed());
  const marks = ['data-home-section="hero"', 'data-home-section="workday"',
    'data-home-section="month"', 'data-home-section="week"', 'data-home-section="coming"'];
  const at = marks.map(m => html.indexOf(m));
  assert.ok(at.every(i => i >= 0), `faltan: ${marks.filter((_, i) => at[i] < 0)}`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.match(html, /<h1>Hoy<\/h1>/);
  assert.match(html, /data-action="search"/);
  assert.doesNotMatch(html, /Horas y vacaciones|Cómo se calcula/);
  assert.equal((html.match(/>Puedes gastar /g) || []).length, 1, 'visible una sola vez (aria lo nombra)'); // v280: + «hasta el X»
});

test('v261-2 · Mi dinero: Puedes gastar héroe, tiles de cuentas y total secundario', () => {
  const st = seed();
  const html = hoyHtml(st);
  const hero = html.slice(html.indexOf('data-home-section="hero"'),
    html.indexOf('data-home-section="workday"'));
  const f = M.forecast(st, TODAY);
  assert.match(hero, /Mi dinero/);
  assert.match(hero, /home-spend-label[^>]*>Puedes gastar /);
  // v267: decimales héroe en span menor; mismo valor del forecast.
  const heroText = hero.replace(/<span class="hero-cents">/g, '').replace(/<\/span>/g, '');
  assert.ok(heroText.includes(`home-spend-amount selectable${f.puedesGastar < 0 ? ' neg' : ''}" aria-hidden="true">`), // v302 UI6
    'la cifra héroe es puedesGastar del forecast, sin fórmula nueva');
  assert.ok(heroText.includes(`>${M.fmtEUR(f.puedesGastar)}<`), 'valor héroe intacto');
  assert.match(hero, /fin-tiles home-account-tiles/);
  for (const a of st.accounts) assert.ok(hero.includes(a.name), a.name);
  assert.match(hero, /home-total-label">Total</); // v276 destacado
  assert.ok(hero.includes(`home-total-value selectable${f.total < 0 ? ' neg' : ''}">${M.fmtEUR(f.total)}<`), 'total destacado');
  assert.doesNotMatch(hero, /patrimonio-spendable/, 'fuera la fila vieja bajo Banco');
});

test('v261-3 · Este mes en tiles + barra de mes; Tu semana abierta', () => {
  const html = hoyHtml(seed());
  const month = html.slice(html.indexOf('data-home-section="month"'),
    html.indexOf('data-home-section="week"'));
  for (const label of ['Entra', 'Sale', 'Bote', 'Media por día con bote'])
    assert.ok(month.includes(label), label);
  assert.match(month, /home-month-progress[^>]*role="progressbar"/);
  assert.ok(month.includes(M.fmtEUR(5000)), 'media bote 100 € / 2 días');
  assert.match(html, /<details class="week-fold" id="week-details" open>/);
  assert.match(html, /Tu semana/);
});

test('v261-4 · franja del día: Cerrar el día solo elevado cuando toca', () => {
  const calm = hoyHtml(seed());
  assert.doesNotMatch(calm, /work-strip elevated/);
  const due = hoyHtml(seed({ closeDue: true }));
  assert.match(due, /work-strip elevated/);
  assert.ok(due.indexOf('work-strip elevated') < due.indexOf('data-home-section="coming"'),
    'vencidos nunca bajo la franja elevada');
});

test('v261-5 · sync: píldora discreta solo si hay algo que decir', () => {
  assert.doesNotMatch(hoyHtml(seed()), /sync-pill/);
  const syncing = hoyHtml(seed(), { session: {}, alert: { status: 'syncing' }, text: 'Sincronizando…' });
  assert.match(syncing, /sync-pill[^>]*>Sincronizando…</);
  const idle = hoyHtml(seed(), { session: {}, alert: { status: 'idle' }, text: 'Sincronizado · 26 dic' });
  assert.doesNotMatch(idle, /sync-pill/, 'sincronizado no ocupa sitio');
});

test('v261-6 · Añadir: héroe según momento, rejilla 2 columnas y filas pequeñas', () => {
  const calm = addHtml(seed());
  assert.match(calm, /add-hero" data-menu="bote"[^>]*>[\s\S]*?Bote de hoy/, 'sin cierre debido, héroe bote');
  assert.match(calm, /add-grid/);
  for (const k of ['gasto', 'ingreso', 'transfer', 'shift', 'hora', 'close-day'])
    assert.ok(calm.includes(`data-menu="${k}"`), k);
  assert.match(calm, /add-small-row" data-menu="hora"/);
  assert.match(calm, /add-small-row" data-menu="close-day"/);
  const due = addHtml(seed({ closeDue: true }));
  assert.match(due, /add-hero" data-menu="close-day"[^>]*>[\s\S]*?Cerrar el día/, 'toca cerrar: héroe cerrar');
  assert.match(due, /add-small-row" data-menu="bote"/, 'bote sigue accesible');
});

test('v261-7 · pulsación larga en el botón central abre Bote de hoy', () => {
  const g = src('gestures.js');
  assert.match(g, /openBoteToday/, 'gestures recibe la acción');
  assert.match(g, /longPress|long-press|pulsación larga/i);
  assert.match(src('app.js'), /openBoteToday:\s*\(\)\s*=>\s*openBoteSheet\(workDate\(\)\)/);
  assert.match(g, /aria-label="[^"]*Pulsación larga[^"]*bote/i, 'alternativa accesible nombrada');
});

test('v261-8 · Finanzas sin duplicado: fuera Trabajo y descanso, gráfico y categorías plegados', () => {
  const html = finHtml(seed());
  assert.doesNotMatch(html, /Trabajo y descanso|Bolsa de días libres|Bolsa de horas/);
  for (const label of ['Resumen financiero', 'Pagos', 'Movimientos', 'Puedes gastar'])
    assert.ok(html.includes(label), label);
  assert.match(html, /Ingresos y gastos · 6 meses[\s\S]*?fin-chart-card/);
  assert.match(html, /<details class="fold fin-cat-fold"[^>]*id="fin-categorias"[^>]*>[\s\S]*?<summary>Por categoría/);
  assert.doesNotMatch(html, /<details class="fold fin-cat-fold"[^>]*\bopen\b/, 'categorías plegadas por defecto');
  const marks = ['fin-hero', 'fin-cuentas', 'quick-actions', 'id="fin-movimientos"',
    'id="fin-pagos"', 'id="fin-categorias"', 'data-v="informes"', 'Resumen financiero', 'fin-chart-card'];
  const at = marks.map(m => html.indexOf(m));
  assert.ok(at.every(i => i >= 0), `faltan: ${marks.filter((_, i) => at[i] < 0)}`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
});

test('v261-9 · CSS v261: tiles cqw, rejilla Añadir y respuesta del botón central', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const block = css.slice(css.indexOf('v261'));
  assert.ok(block.length > 200, 'bloque CSS v261');
  assert.match(block, /\.home-spend-amount\{[^}]*white-space:nowrap/);
  assert.match(block, /\.add-grid\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(block, /\.tab\.add[^{]*\{[^}]*transform:scale\(\.9/);
  assert.match(block, /\.home-month-progress/);
});

test('v261-10 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v271.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v271.test.mjs', async () => {
const test = __imp8;
const assert = __imp2;
const readFileSync = __imp3;
// v271: revisión exhaustiva, tanda datos — bote pendiente sin doble
// conteo en cierre/previsión, marcas de ajustes en IndexedDB, texto de
// error de sync honesto y limpieza de código muerto.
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

test('v325 auditoría · forecastBote suma el cobrado futuro conocido', () => {
  for (const status of ['pendiente', 'cobrado']) {
    const st = base();
    st.shifts.push({ id: 's1', date: '2026-12-30', type: 'previsto', start: '09:00', end: '17:00' });
    st.bote.push({ id: 'bf', date: '2026-12-31', amountCents: 7000,
      status, method: 'efectivo' });
    // cobrado hasta hoy 250 + futuro conocido 70 + media 50 × 1 previsto
    assert.equal(M.forecastBote(st, '2026-12', '2026-12-29'), 37000, status);
  }
});

test('v325 auditoría · semana e informes cortan el bote a hoy y a lo que suma', () => {
  const st = base();
  st.bote.push({ id: 'bf', date: '2027-01-02', amountCents: 7000,
    status: 'cobrado', method: 'efectivo' });
  const week = M.calendarWeek(st, '2026-12-29', { today: '2026-12-29' });
  assert.equal(week.boteCents, 0, 'el bote del 2 ene aún no ha ocurrido');
  assert.equal(week.boteDays, 0);
  st.settings.boteIncome = false;
  const inc = M.incomeBreakdown(st, '2026-12', '2026-12-29');
  assert.equal(inc.boteCents, 0);
  assert.equal(inc.boteDays, 0, 'sin días junto a 0 € si no suma en Entra');
});

test('v325 auditoría · borrar bote no borra horario manual posterior', () => {
  const st = M.emptyState(); st.onboarded = true;
  st.shifts.push({ id: 's1', date: '2026-12-20', type: 'libre',
    start: null, end: null, auto: false });
  M.upsertBote(st, { date: '2026-12-20', amountCents: 5000 });
  M.closeDay(st, { date: '2026-12-20', worked: true,
    start: '09:00', end: '19:00', breakMinutes: 0, boteCents: 5000 });
  M.deleteBote(st, '2026-12-20');
  const sh = st.shifts.find(x => x.date === '2026-12-20');
  assert.equal(sh.type, 'trabajado');
  assert.equal(sh.start, '09:00');
  assert.equal(sh.end, '19:00');
  assert.equal(M.hoursBankMinutes(st, '2026-12-20'), 120);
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

test('v271-7 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v273.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v273.test.mjs', async () => {
const test = __imp8;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp9;
const I = __imp45;
const homeModel = __imp38;
// v273: revisión exhaustiva, tanda datos — borrar pago suelta enlaces,
// bolsa sin futuro, media anual transcurrida, Lo que viene programado,
// freeDaysTarget conservado, CSV coma decimal, nómina como palabra y
// reimport del CSV propio con cuenta/categoría/transferencia.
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
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v278.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v278.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const M = __imp9;
const I = __imp45;
const createViewAjustes = __imp46;
// v278 · resto blanco en Datos y copia (llave literal) + deduplicación
// CSV bancario por concepto: mismo importe/fecha con concepto distinto
// es un movimiento nuevo, no un duplicado.

const state = movements => {
  const st = M.emptyState(); st.onboarded = true;
  st.movements = movements.map((m, i) => ({ id: `m${i}`, origin: 'manual', link: null,
    accountId: 'banco', category: 'Otros', note: '', ...m }));
  return st;
};
const ctx = st => ({ getState: () => st, prefs: {}, header: t => `<h1>${t}</h1>`,
  vacMode: () => 'naturales', today: () => '2026-12-26', dias: n => `${n} días`,
  corrupt: {}, safeGet: () => null, syncStatusText: () => '',
  syncClient: { session: null }, localHolidayEntries: () => [],
  readHistory: () => [], readErrorLog: () => [], gesturesOff: () => false,
  autoBackupInfo: () => ({ rows: [], warning: '' }), e2eState: () => 'off',
  ledgerObservationText: () => '', hasLegacyCopy: () => false,
  getSubView: () => 'datos' });

test('v278 · Datos y copia no pinta una llave suelta bajo CSV bote', () => {
  const html = createViewAjustes(ctx(state([]))).renderAjustes();
  assert.match(html, /CSV bote/);
  assert.doesNotMatch(html, /CSV bote[\s\S]*?\n\}\s*<\/div>/);
  assert.ok(!html.includes('\n}</div>'), 'sin texto «}» dentro de la tarjeta');
});

test('v278 · mismo importe y fecha con concepto distinto importa como nuevo', () => {
  const st = state([
    { date: '2026-12-05', kind: 'gasto', amountCents: 32735, note: 'Coche', category: 'Transporte' },
    { date: '2026-12-20', kind: 'gasto', amountCents: 13177, note: 'Dentista', category: 'Salud' },
    { date: '2026-12-01', kind: 'gasto', amountCents: 60000, note: 'Alquiler', category: 'Casa' },
    { date: '2026-12-24', kind: 'gasto', amountCents: 299, note: 'iCloud', category: 'Suscripciones' },
  ]);
  const rows = I.parseCsv([
    'Fecha de operación;Fecha de valor;Concepto;Importe;Saldo',
    '05/12/2026;05/12/2026;RECIBO FINANCIERA COCHE REF 884120;-327,35;1.000,00',
    '05/12/2026;05/12/2026;COMPRA TARJ MERCADONA;-327,35;672,65',
    '21/12/2026;21/12/2026;COMPRA FARMACIA;-131,77;540,88',
    '02/12/2026;02/12/2026;BIZUM ENVIADO;-600,00;-59,12',
    '24/12/2026;24/12/2026;COMPRA APPLE.COM/BILL REF 991200;-2,99;-62,11',
    '24/12/2026;24/12/2026;COMPRA APPLE.COM/BILL REF 991201;-2,99;-65,10',
  ].join('\n'));
  const { items } = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
  const byNote = Object.fromEntries(items.map(i => [i.note, i.status]));
  assert.equal(byNote['RECIBO FINANCIERA COCHE REF 884120'], 'dup', 'mismo concepto: duplicado');
  assert.equal(byNote['COMPRA TARJ MERCADONA'], 'new', 'mismo día e importe, otro concepto: nuevo');
  assert.equal(byNote['COMPRA FARMACIA'], 'new', 'parecido ±3 días sin concepto común: nuevo');
  assert.equal(byNote['BIZUM ENVIADO'], 'new');
  // Dos cargos Apple el mismo día e importe con referencias distintas:
  // ninguno es el «iCloud» apuntado a mano por concepto, entran los dos
  // (quedan visibles en revisión por si uno era ese iCloud).
  const apple = items.filter(i => i.note.includes('APPLE'));
  assert.deepEqual(apple.map(i => i.status).sort(), ['new', 'new']);
  assert.ok(items.filter(i => i.include).length >= 4, 'hay movimientos nuevos marcados');
});

test('v278 · reimportar el mismo extracto sigue sin duplicar', () => {
  const csv = 'Fecha;Concepto;Importe;Saldo\n'
    + '24/12/2026;COMPRA APPLE.COM/BILL REF 991200;-2,99;100,00\n'
    + '24/12/2026;COMPRA APPLE.COM/BILL REF 991201;-2,99;97,01\n'
    + '25/12/2026;NOMINA HOTEL BENIDORM;1.432,38;1.529,39';
  const rows = I.parseCsv(csv);
  const st = state([]);
  const first = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
  assert.deepEqual(first.items.map(i => i.status), ['new', 'new', 'new']);
  I.applyImport(st, first.items, 'banco');
  const second = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
  assert.deepEqual(second.items.map(i => i.status), ['dup', 'dup', 'dup']);
  assert.equal(second.items.filter(i => i.include).length, 0);
});

test('v278 · referencias distintas del mismo comercio no se tapan entre sí', () => {
  const st = state([{ date: '2026-12-24', kind: 'gasto', amountCents: 299,
    note: 'COMPRA APPLE.COM/BILL REF 991200' }]);
  const rows = I.parseCsv('Fecha;Concepto;Importe\n24/12/2026;COMPRA APPLE.COM/BILL REF 991201;-2,99');
  const { items } = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
  assert.equal(items[0].status, 'new');
  assert.equal(items[0].include, true);
});

test('v278 · cabeceras de bancos españoles se reconocen', () => {
  for (const text of [
    'Fecha;Fecha valor;Movimiento;Más datos;Importe;Saldo\n26/12/2026;26/12/2026;COMPRA;REF;-10,00;100,00',
    'Fecha Operación;Fecha Valor;Concepto;Importe EUR;Saldo\n26/12/2026;26/12/2026;COMPRA;-10,00;100,00',
    'F.Valor;Fecha;Concepto;Movimiento;Importe;Divisa;Disponible;Observaciones\n26/12/2026;26/12/2026;COMPRA;Pago;-10,00;EUR;100,00;',
    'F. VALOR;CATEGORÍA;SUBCATEGORÍA;DESCRIPCIÓN;COMENTARIO;IMAGEN;IMPORTE (€);SALDO (€)\n26/12/2026;Compras;Súper;MERCADONA;;;-10,00;100,00',
    'Fecha;Concepto;Cargo;Abono;Saldo\n26/12/2026;COMPRA;10,00;;100,00',
  ]) {
    const rows = I.parseCsv(text);
    const { mapping } = I.guessMapping(rows);
    assert.ok(I.mappingReady(mapping), text.split('\n')[0]);
    assert.equal(I.buildItems(rows, mapping).items.length, 1, text.split('\n')[0]);
  }
});

test('v278 · sin marcados, el mensaje dice cómo marcarlos a mano', async () => {
  const { readFileSync } = await import('node:fs');
  const sheets = readFileSync(new URL('../sheets-misc.js', import.meta.url), 'utf8');
  assert.match(sheets, /marca a mano los que sean nuevos de verdad/);
});

});

// ── Origen: tests/v282.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v282.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp9;
const createViewHoy = __imp26;
const createViewFinanzas = __imp47;
// v282 · duplicados anotados en la revisión v280: cada cosa una vez,
// sin cambiar cifras/fórmulas/sync/formato. Test en rojo primero.
const withFolds = v => v.renderFinanzas() + (v.renderInformes?.() || '') + ['ingresos-mes','mes-a-mes','chart','categorias'].map(k => v.renderFinanzasFold(k)).join(''); // v293: plegables perezosos, como al abrirlos

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const seed = () => { const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; a.openingCents = 100000; });
  return st; };
const signed = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);
const hoy = st => createViewHoy({
  getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
  header: t => `<h1>${t}</h1>`, holidayName: () => null, today: () => '2026-12-26',
  fmtSignedEUR: signed, prefs: {}, corrupt: {}, safeGet: () => null, setTab: () => {},
  setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
  syncClient: { session: null }, swipeRow: i => i, syncAlertState: () => ({}),
  save: () => true, toast: () => {},
}).renderHoy();
const finanzas = (st, filter = {}) => withFolds(createViewFinanzas({
  getState: () => st, header: t => `<h1>${t}</h1>`,
  categorySummaryRows: (period, kind) => M.categorySummary(st, period, kind),
  freqLabel: r => r.everyMonths > 1 ? `Cada ${r.everyMonths} meses` : `Día ${r.day} de cada mes`,
  today: () => '2026-12-26', fmtSignedEUR: signed, dias: n => `${n} días`,
  getFinMonth: () => filter.month || '2026-12', getFinCatKind: () => 'gasto',
  monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes',
    pendingOnly: false, ...filter }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null,
}));
const count = (html, re) => (html.match(re) || []).length;

test('v282 Hoy · vencidos una sola vez como resumen: píldora sí, cabecera no', () => {
  const st = seed();
  st.recurring.push({ id: 'r1', name: 'Coche', amountCents: 32735, day: 5, kind: 'gasto',
    accountId: 'banco', category: 'Transporte', startPeriod: '2026-12', anchorPeriod: '2026-12', createdAt: '2026-12-01', paidPeriods: { '2026-11': 'm-nov' }, skippedPeriods: {} });
  const html = hoy(st);
  assert.equal(count(html, /1 vencido · 327,35/g), 1, 'un solo resumen de vencidos');
  assert.match(html, /overdue-pill/, 'la píldora accionable se queda');
  assert.doesNotMatch(html, /overdue-summary/, 'la cabecera de Lo que viene no repite');
  assert.match(html, /Coche/, 'la fila accionable se queda');
});

test('v282 Finanzas · pago fijo representado no se repite en Con fecha fija', () => {
  const st = seed();
  st.recurring.push(
    { id: 'r1', name: 'Coche', amountCents: 32735, day: 5, kind: 'gasto', accountId: 'banco',
      category: 'Transporte', startPeriod: '2026-12', anchorPeriod: '2026-12', createdAt: '2026-12-01', paidPeriods: { '2026-11': 'm-nov' }, skippedPeriods: {} },
    { id: 'r2', name: 'Seguro anual', amountCents: 20000, day: 10, kind: 'gasto', accountId: 'banco',
      category: 'Otros', startPeriod: '2026-06', anchorPeriod: '2026-06', everyMonths: 12, paidPeriods: {}, skippedPeriods: {} });
  const html = finanzas(st);
  assert.equal(count(html, />Coche</g), 1, 'Coche una vez en Pagos');
  assert.match(html, /Seguro anual/, 'el no representado este mes sigue accesible');
  assert.match(html, /Otros pagos fijos/, 'la sección dice lo que es');
});

test('v282 Finanzas · resumen sin totales repetidos y % neto registrado', () => {
  const st = seed();
  st.movements.push(
    { id: 'm1', date: '2026-12-05', kind: 'ingreso', amountCents: 145000, accountId: 'banco', category: 'Nómina', note: 'Nómina' },
    { id: 'm2', date: '2026-12-06', kind: 'gasto', amountCents: 50000, accountId: 'banco', category: 'Otros', note: 'Gasto' });
  const html = finanzas(st);
  assert.doesNotMatch(html, /Porcentaje ahorrado/, 'no se llama ahorrado');
  assert.match(html, /% neto registrado/, 'se nombra lo que es');
  assert.doesNotMatch(html, /Total ingresos 2026/, 'el tile Ingresos ya es el total');
  assert.doesNotMatch(html, /Neto registrado del mes/, 'el hero ya da el balance');
  assert.equal(count(html, /Neto 950,00/g), 0, 'Mes a mes no repite el neto en el detalle');
});

test('v282 Finanzas · barra de categorías con escala etiquetada', () => {
  const st = seed();
  st.movements.push(
    { id: 'm1', date: '2026-12-06', kind: 'gasto', amountCents: 7500, accountId: 'banco', category: 'Comida', note: 'Super' },
    { id: 'm2', date: '2026-12-07', kind: 'gasto', amountCents: 2500, accountId: 'banco', category: 'Transporte', note: 'Bus' });
  const html = finanzas(st);
  assert.match(html, /75 % del gasto/, 'cuota sobre el total en la fila');
  assert.match(html, /25 % del gasto/);
  assert.match(html, /comparada con la categoría mayor/, 'leyenda de escala');
  assert.match(html, /cat-bar" aria-hidden="true"/, 'barra decorativa para lector');
});

test('v282 Finanzas · vacíos de Movimientos correctos por filtro', () => {
  const st = seed();
  const soloPend = finanzas(st, { pendingOnly: true });
  assert.match(soloPend, /Nada pendiente en diciembre/);
  assert.match(soloPend, /data-action="fin-pending"[^>]*>Ver movimientos|Ver movimientos/);
  const conFiltro = finanzas(st, { category: 'Comida' });
  assert.match(conFiltro, /Sin movimientos con esos filtros/);
  assert.match(conFiltro, /data-action="fin-clear-filters"[^>]*>Quitar filtros/);
  const todo = finanzas(st, { range: 'todo' });
  assert.match(todo, /Sin movimientos todavía/);
  assert.doesNotMatch(todo, /Este mes está en blanco/);
  const pasado = finanzas(st, { month: '2026-11' });
  assert.match(pasado, /Sin movimientos en noviembre/);
});

test('v282 Ajustes · Municipio fuera: no hacía nada visible', () => {
  assert.doesNotMatch(src('view-ajustes.js'), /set-municipality/);
});

test('v282 cuenta · un solo guardar coherente en la hoja', () => {
  const s = src('sheets-dinero.js');
  const sheet = s.slice(s.indexOf('function openAdjustSheet'), s.indexOf('function openCategoryMenu'));
  assert.equal(count(sheet, /id="a-save"|id="a-rename"/g), 1, 'un solo botón guardar');
  assert.match(sheet, /Guardar cuenta/);
});

test('v282 Añadir · cambiar a Transferencia y volver conserva lo tecleado', () => {
  const s = src('sheets-dinero.js');
  assert.match(s, /openTransferSheet\(draft|openTransferSheet\(\{/);
  assert.match(s, /openMovementSheet\(null, b\.dataset\.kind, draft|openMovementSheet\(null, [^)]*draft/);
  assert.match(s, /initialCents: draft\?\.cents|initialCents: existing \? m\.amountCents : draft/);
});

test('v282 búsqueda · el mismo bote no sale tres veces', () => {
  const s = src('sheets-misc.js');
  assert.match(s, /!M\.isBoteMovement\(m\)/, 'movimientos de bote fuera de Movimientos');
  assert.match(s, /boteDates|botes\.some/, 'días con bote ya en el grupo Bote no se repiten');
});

test('v282 toast instalar · info, no check verde de guardado', () => {
  assert.match(src('app.js'), /Añadir a pantalla de inicio[\s\S]{0,200}kind: 'info'/);
});

});

// ── Origen: tests/v283.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v283.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp9;
const createViewHoy = __imp26;
const createViewFinanzas = __imp47;
// v283 · revisión finita tras v282: regresiones y hallazgos reales
// restantes (datos, gestos, interfaz). Test en rojo primero.

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const seed = () => { const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; a.openingCents = 100000; });
  return st; };
const signed = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);
const count = (html, re) => (html.match(re) || []).length;

test('v283 store · saveDurable no dedup contra un intento posterior distinto', () => {
  const s = src('store.js');
  assert.match(s, /a\.text === text && !a\.settled && a === lastDurableAttempt/,
    'solo se reutiliza el intento si es el último: X→Y→X encola escritura nueva');
});

test('v283 bote · apuntar en un día que ya tiene bote no lo sobrescribe en silencio', () => {
  const s = src('sheets-dia.js');
  assert.match(s, /getState\(\)\.bote\.some\(b => b\.date === d\) && !\(existing && d === date\)/,
    'la guarda cubre también abrir sin bote y cambiar la fecha');
});

test('v283 cerrar día · el gasto precargado no viaja a otra fecha sin tocarlo', () => {
  const s = src('sheets-dia.js');
  assert.match(s, /expenseTouched/, 'se sabe si el gasto se tocó');
  assert.match(s, /d !== date && !expenseTouched/, 'sin tocar y con otra fecha, no se aplica ni se borra');
});

test('v283 cuenta · el único Banco tampoco se convierte a otra cosa', () => {
  const s = src('sheets-dinero.js');
  assert.match(s, /soleBank/, 'Banco es papel único como Efectivo');
});

test('v283 borrador · Hasta se conserva y no nace igual que Desde', () => {
  const s = src('sheets-dinero.js');
  assert.match(s, /toAccountId/, 'el borrador lleva la cuenta destino');
  assert.match(s, /accounts\.find\(a => String\(a\.id\) !== String\(fromId\)\)/,
    'Hasta por defecto es otra cuenta distinta de Desde');
});

test('v283 movimiento existente · cambiar de tipo no cambia su categoría', () => {
  const s = src('sheets-dinero.js');
  assert.match(s, /let catTouched = !!existing/, 'la categoría existente cuenta como elegida');
});

test('v283 CSV · error al importar se anuncia y el botón revive', () => {
  const s = src('sheets-misc.js');
  assert.match(s, /catch \(e\) \{[^}]*toast\(e\.message/, 'el motivo del throw llega a un toast');
  assert.match(s, /finally \{ ui\.csvBusy = false; \}/, 'csvBusy siempre se resetea');
});

test('v283 sync · la fusión cierra la hoja que editaba el estado anterior', () => {
  const s = src('sync-ui.js');
  const mergeAt = s.indexOf('setState(ensureStateShape(merged.state))');
  assert.ok(mergeAt > 0);
  assert.match(s.slice(mergeAt, mergeAt + 400), /closeSheet\(\)/,
    'como la descarga y otra pestaña: la hoja vieja no pisa la fusión');
});

test('v283 hojas · una acción async no cierra la hoja siguiente', () => {
  assert.match(src('sheets.js'), /closeSheetIfCurrent/, 'existe cierre por identidad');
  assert.match(src('sheets-misc.js'), /closeSheetIfCurrent\(sheet\)/, 'importar cierra solo su hoja');
  assert.match(src('sync-ui.js'), /closeSheetIfCurrent\(sheet\)/, 'elecciones sync cierran solo su hoja');
});

test('v283 hojas · la que sale por flick ya no es tocable y re-agarrar no salta', () => {
  const s = src('sheets.js');
  assert.match(s, /sheetEl\.classList\.add\('closing'\)/, 'flick marca closing (pointer-events none)');
  assert.match(s, /if \(draggingSheet\) return; sheetEl\.style\.transition = ''/,
    'el timeout de vuelta no limpia un arrastre nuevo');
});

test('v283 sync · cifrar de nuevo y entrar no admiten doble envío', () => {
  const s = src('sync-ui.js');
  assert.match(s, /reencryptBusy/, 'guarda propia del botón interior');
  assert.match(s, /let authBusy/, 'Enter no salta el botón deshabilitado');
});

test('v283 barra · pulsación larga + deslizar no repinta otra pestaña; vertical cancela', () => {
  const s = src('gestures.js');
  assert.match(s, /if \(longFired\) \{[^}]*paintTabs\(barState\.activeIdx/,
    'al soltar tras long-press se restaura la pestaña activa');
  assert.match(s, /Math\.abs\(e\.clientY - startY\) > 44/, 'deslizar fuera en vertical cancela el toque');
});

test('v283 borde · pointercancel no hace pop', () => {
  const s = src('gestures.js');
  assert.match(s, /ev\.type !== 'pointercancel' && navPopDecision\(dx, velocity, width\)/, 'cancelación del sistema no vuelve atrás'); // v290
});

test('v283 signOut global · si el servidor no confirma, no se anuncia', () => {
  assert.match(src('sync.js'), /return true;|return false;/, 'signOut devuelve si el servidor confirmó');
  assert.match(src('actions.js'), /const globalOk = await syncClient\.signOut\('global'\)/,
    'el toast depende del resultado real');
});

test('v283 Hoy · día cerrado sin repetir horas y bote', () => {
  const st = seed();
  const hoy = M.todayStr(); // v286: no depender del día en que se escribió
  st.shifts.push({ id: 's1', date: hoy, type: 'trabajado', start: '09:00', end: '17:00' });
  st.bote.push({ id: 'b1', date: hoy, amountCents: 5860, status: 'cobrado', method: 'efectivo' });
  const html = createViewHoy({
    getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
    header: t => `<h1>${t}</h1>`, holidayName: () => null, today: () => hoy,
    fmtSignedEUR: signed, prefs: {}, corrupt: {}, safeGet: () => null, setTab: () => {},
    setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
    syncClient: { session: null }, swipeRow: i => i, syncAlertState: () => ({}),
    save: () => true, toast: () => {},
  }).renderHoy();
  const strip = html.slice(html.indexOf('work-strip'), html.indexOf('work-strip') + 900);
  assert.equal(count(strip, /(?<!\d)58,60/g), 1, 'el bote de hoy una vez en la franja');
  assert.match(html, /Día cerrado ✓/, 'la marca de cerrado se queda');
});

test('v283 Finanzas · el bote cobrado no se repite tras el tile ni finge nómina', () => {
  const st = seed();
  st.movements.push({ id: 'm1', date: '2026-12-05', kind: 'ingreso', amountCents: 50000,
    accountId: 'banco', category: 'Otros ingresos', note: 'Venta' });
  M.upsertBote(st, { date: '2026-12-06', amountCents: 5860, status: 'cobrado', method: 'efectivo' });
  const html = createViewFinanzas({
    getState: () => st, header: t => `<h1>${t}</h1>`,
    categorySummaryRows: (period, kind) => M.categorySummary(st, period, kind),
    freqLabel: r => `Día ${r.day}`, today: () => '2026-12-26', fmtSignedEUR: signed,
    dias: n => `${n} días`, getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
    monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
    swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false, getChartSel: () => null,
  }).renderFinanzas();
  assert.doesNotMatch(html, /aparte de tu nómina/, 'sin nómina no se dice');
  const hero = html.slice(html.indexOf('fin-hero'), html.indexOf('fin-hero') + 1600);
  assert.equal(count(hero, /(?<!\d)58,60/g), 1, 'en el héroe el bote sale en su tile y no otra vez en la frase');
});

test('v283 interfaz · ayuda ⓘ dentro de pantalla y cabecera de día sin solape', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /\.set-info\[open\]\{flex:1 1 100%/, 'la ayuda abierta ocupa su fila y envuelve');
  assert.match(css, /\.day-nav-head h2\{[^}]*overflow:hidden[^}]*text-overflow:ellipsis/,
    'la fecha no se pinta encima de Anterior/Siguiente');
});

test('v283 toast · Deshacer no se puede tocar dos veces e instalar espera visibilidad', () => {
  assert.match(src('toast.js'), /undoBusy|dataset\.busy/, 'guarda de doble toque en Deshacer');
  assert.match(src('app.js'), /document\.hidden/, 'el aviso de instalar no se quema en segundo plano');
});

test('v283 CSV propio · reimportar reconstruye el bote, no un ingreso genérico', async () => {
  const I = await import('../import-csv.js');
  const st = seed();
  const items = [{ include: true, status: 'new', csvType: 'bote', kind: 'ingreso',
    date: '2026-12-06', amountCents: 5500, accountId: 'efectivo', category: 'Bote', note: 'Bote' }];
  I.applyImport(st, items, 'efectivo');
  assert.equal(st.bote.length, 1, 'hay fila de bote');
  assert.equal(st.bote[0].amountCents, 5500);
  assert.equal(st.movements.filter(m => m.link?.type === 'bote').length, 1, 'pata enlazada');
  assert.ok(st.shifts.some(s => s.date === '2026-12-06' && s.type === 'trabajado'), 'día trabajado');
});

});

// ── Origen: tests/v286.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v286.test.mjs', async () => {
const test = __imp8;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp9;
const homeModel = __imp38;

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
  assert.match(read('model-turnos.js'), /hoursBankMinutes\(st, today = null\)/);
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
  assert.match(read('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.chart-head \+ \.year-month-row\{border-top:0\}/);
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

});

// ── Origen: tests/v298.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v298.test.mjs', async () => {
const test = __imp8;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp9;
const I = __imp45;
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const runtime=['app.js','gestures.js','sheets.js','util.js','toast.js','motion.js','styles.css'].map(read).join('\n');
test('v298 movimiento iOS sin Pixel/Material',()=>{
 assert.doesNotMatch(runtime,/emphasized|sharedAxis|fadeThrough|predictiveBack|containerTransform|installRipple|ripple-ink|Material shared|fade-through/);
 assert.match(read('gestures.js'),/NAV_MS = 350/);
 assert.match(read('gestures.js'),/NAV_PARALLAX = 0\.30/);
 assert.match(read('gestures.js'),/NAV_DIM = 0\.25/);
 assert.match(read('gestures.js'),/NAV_EASE = 'cubic-bezier\(0\.32, 0\.72, 0, 1\)'/);
});
test('v298 pestañas iOS sin escala/fade Material',()=>{
 assert.doesNotMatch(read('app.js'),/scale\(\.92\).*delay:90|tab-switching/);
});
test('v298 versión',()=>{assert.match(read('constants.js'),rx(/__V__/));assert.match(read('sw.js'),rx(/__V__/));});
test('v298 import bote gasto no se convierte en ingreso ni pisa bote',()=>{
 const st=M.emptyState();
 const item={include:true,status:'new',date:'2026-12-20',kind:'gasto',amountCents:5000,accountId:'efectivo',category:'Bote',note:'',csvType:'bote'};
 assert.throws(()=>I.applyImport(st,[item],'efectivo'),/bote/i);
 assert.equal(st.bote.length,0); assert.equal(st.movements.length,0);
 M.upsertBote(st,{date:'2026-12-20',amountCents:4000,status:'cobrado'});
 const ok={...item,kind:'ingreso',status:'dup'};
 assert.throws(()=>I.applyImport(st,[ok],'efectivo'),/bote/i);
 assert.equal(st.bote[0].amountCents,4000);
});
test('v298 parsers rechazan doble divisa/signo contradictorio',()=>{
 assert.equal(M.parseEUR('€12€'),null); assert.equal(I.parseAmountCents('€12€'),null);
 assert.equal(I.parseAmountCents('+12-'),null); assert.equal(I.parseAmountCents('12 €'),1200);
});
test('v298 recurringStatus fuera de vigencia no es vencido',()=>{
 const st=M.emptyState();
 const rec={id:'r',day:5,amountCents:100,accountId:'banco',anchorPeriod:'2026-06',endDate:'2026-08-31',paidPeriods:{}};
 assert.equal(M.recurringStatus(st,rec,'2026-05','2026-12-27'),'no-toca');
 assert.equal(M.recurringStatus(st,rec,'2026-09','2026-12-27'),'no-toca');
 assert.equal(M.recurringStatus(st,rec,'2026-07','2026-12-27'),'vencido');
});

});

// ── Origen: tests/v300.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v300.test.mjs', async () => {
const test = __imp8;
const assert = __imp2;
const M = __imp9;
// v300 · Enlaces/ancla tras tombstones: el dinero vivo queda suelto,
// no podado; el ancla borrada no resucita desde el perdedor.
const clone = x => JSON.parse(JSON.stringify(x));
function base() {
  const st = M.emptyState(); st.onboarded = true;
  st.recurring.push({ id: 'r1', name: 'Alquiler', kind: 'gasto', amountCents: 20000,
    day: 5, accountId: 'banco', category: 'Casa', everyMonths: 1,
    createdAt: '2026-10-01', anchorPeriod: '2026-10', paidPeriods: {} });
  M.payRecurring(st, 'r1', '2026-12');
  M.stampStateChanges(M.emptyState(), st, 1000);
  return st;
}
const device = (b, at, edit) => { const st = clone(b); edit(st);
  M.stampStateChanges(b, st, at); return st; };

test('v300 · borrar pago contra editar su movimiento: dinero suelto', () => {
  const b = base();
  const a = device(b, 2000, st => M.deletePayment(st, 'recurring', 'r1'));
  const c = device(b, 3000, st => { st.movements[0].note = 'editado'; });
  const r = M.mergeStates(clone(a), clone(c), 10000, { baseAt: 1500 });
  assert.equal(r.state.recurring.length, 0);
  assert.equal(r.state.movements.length, 1);
  assert.equal(r.state.movements[0].amountCents, 20000);
  assert.equal(r.state.movements[0].link, null);
});

test('v300 · desapuntar contra editar movimiento: conflicto atómico', () => {
  // Antes quedaba el gasto suelto y el pago pendiente a la vez
  // («Puedes gastar» lo descontaba dos veces); ahora, como la
  // transferencia v321, es conflicto y el provisional es lo local
  // íntegro: desapuntado entero, sin movimiento.
  const b = base();
  const a = device(b, 2000, st => M.unpayRecurring(st, 'r1', '2026-12'));
  const c = device(b, 3000, st => { st.movements[0].note = 'editado'; });
  const r = M.mergeStates(clone(a), clone(c), 10000, { baseAt: 1500 });
  assert.equal(r.conflicts.length, 1);
  assert.equal(r.conflicts[0].c, 'recurring');
  assert.equal(r.state.recurring[0].paidPeriods['2026-12'], undefined);
  assert.equal(r.state.movements.length, 0);
});

test('v300 · ancla borrada no resucita desde aparato viejo', () => {
  const b = base();
  const a = device(b, 2000, st => { st.recurring[0].anchorPeriod = null; });
  for (const r of [M.mergeStates(clone(a), clone(b), 10000),
                   M.mergeStates(clone(b), clone(a), 10000)])
    assert.ok(!r.state.recurring[0].anchorPeriod);
});

});

// ── Origen: tests/v301.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v301.test.mjs', async () => {
const test = __imp8;
const assert = __imp2;
const M = __imp9;
const clone = x => JSON.parse(JSON.stringify(x));
function base() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts.push({ id:'extra', name:'Extra', type:'otra', openingCents:0,
    openingDate:null, openingBaselineCents:0, confirmed:true });
  st.movements.push({ id:'m1', date:'2026-12-01', kind:'gasto', amountCents:1200,
    accountId:'banco', category:'Comida', note:'base', link:null });
  st.settings.budgets.gasto.Comida = 30000;
  M.stampStateChanges(M.emptyState(), st, 1000);
  return st;
}
const device = (b, at, edit) => { const st=clone(b); edit(st);
  M.stampStateChanges(b, st, at); return st; };
const merge = (a,b) => M.mergeStates(clone(a), clone(b), 10000, {baseAt:1500});

test('v301 · fusión sin Efectivo no inventa cuenta y queda conflicto', () => {
  const b=base();
  // Estado alcanzable por borrados cruzados/importación: A quita la
  // Efectivo por defecto y B quita la otra efectivo/extra según el caso.
  b.accounts.push({id:'caja',name:'Caja',type:'efectivo',openingCents:0,
    openingDate:null,openingBaselineCents:0,confirmed:true});
  M.stampStateChanges(M.emptyState(), b, 1000);
  const a=device(b,2000,st=>{st.accounts=st.accounts.filter(x=>x.id!=='efectivo');});
  const c=device(b,3000,st=>{st.accounts=st.accounts.filter(x=>x.id!=='caja');});
  const r=merge(a,c);
  assert.ok(!r.state.accounts.some(x=>x.type==='efectivo' && x.confirmed===false),
    'no debe aparecer una Efectivo sintética');
  assert.ok(r.conflicts.some(x=>x.c==='accounts'),
    'la falta de Efectivo debe decidirse, no aplicarse en silencio');
  assert.ok(M.assertInvariants(r.state).some(p=>/Efectivo/.test(p)));
});

test('v301 · fusión con cero cuentas no recrea Banco/Efectivo', () => {
  const b=base();
  const a=device(b,2000,st=>{st.accounts=st.accounts.filter(x=>x.id==='extra');});
  const c=device(b,3000,st=>{st.accounts=st.accounts.filter(x=>x.id!=='extra');});
  const r=merge(a,c);
  assert.equal(r.state.accounts.length,0);
  assert.ok(r.conflicts.some(x=>x.c==='accounts'));
  // Referencia huérfana conservada para recuperación, no remapeada.
  assert.equal(r.state.movements[0].accountId,'banco');
});

test('v301 · movimiento creado con categoría renombrada se mapea', () => {
  const b=base();
  const a=device(b,2000,st=>M.renameCategory(st,'gasto','Comida','Alimentación'));
  const c=device(b,3000,st=>st.movements.push({id:'m2',date:'2026-12-02',
    kind:'gasto',amountCents:500,accountId:'efectivo',category:'Comida',
    note:'nuevo',link:null}));
  const r=merge(a,c);
  assert.ok(!r.state.categories.gasto.includes('Comida'));
  assert.equal(r.state.movements.find(m=>m.id==='m2').category,'Alimentación');
  assert.equal(r.state.movements.find(m=>m.id==='m2').amountCents,500);
  assert.equal(r.state.settings.budgets.gasto['Alimentación'],30000);
  const round=M.importBackup(M.exportBackup(a));
  assert.ok(round.categoryRenames?.some(x=>x.from==='Comida' && x.to==='Alimentación'));
});

test('v301 · campos distintos de la misma fila se unen', () => {
  const b=base();
  const a=device(b,2000,st=>{st.movements[0].note='nota A';});
  const c=device(b,3000,st=>{st.movements[0].category='Casa';});
  const r=merge(a,c);
  assert.deepEqual(r.conflicts,[]);
  assert.equal(r.state.movements[0].note,'nota A');
  assert.equal(r.state.movements[0].category,'Casa');
  assert.equal(r.discarded,0);
});

test('v301 · mismo campo editado en ambos: manda reciente y se cuenta', () => {
  const b=base();
  const a=device(b,2000,st=>{st.movements[0].amountCents=1300;});
  const c=device(b,3000,st=>{st.movements[0].amountCents=1400;});
  const r=merge(a,c);
  assert.deepEqual(r.conflicts,[]);
  assert.equal(r.state.movements[0].amountCents,1400);
  assert.equal(r.discarded,1);
});

test('v301 · onboarded puede volver a false con marca posterior', () => {
  const b=base();
  const a=device(b,2000,st=>{st.onboarded=false;});
  const r=merge(a,b);
  assert.equal(r.state.onboarded,false);
  const c=device(a,3000,st=>{st.onboarded=true;});
  assert.equal(merge(c,a).state.onboarded,true);
});

test('v301 · borrar un campo y editar otro se unen; renombre en cadena', () => {
  const b=base();
  const a=device(b,2000,st=>{delete st.movements[0].note;});
  const c=device(b,3000,st=>{st.movements[0].category='Casa';});
  const r=merge(a,c);
  assert.equal(r.state.movements[0].note,'');
  assert.equal(r.state.movements[0].category,'Casa');
  const a2=device(b,2000,st=>M.renameCategory(st,'gasto','Comida','Alimentación'));
  const a3=device(a2,3000,st=>M.renameCategory(st,'gasto','Alimentación','Mercado'));
  const c2=device(b,4000,st=>st.movements.push({id:'m9',date:'2026-12-03',
    kind:'gasto',amountCents:700,accountId:'banco',category:'Comida',note:'',link:null}));
  const r2=merge(a3,c2);
  assert.equal(r2.state.movements.find(m=>m.id==='m9').category,'Mercado');
});

test('v301 · categoría recreada tras renombrar no se remapea', () => {
  const b=base();
  const a=device(b,2000,st=>M.renameCategory(st,'gasto','Comida','Alimentación'));
  const a2=device(a,3000,st=>{st.categories.gasto.push('Comida');});
  const c=device(a2,4000,st=>st.movements.push({id:'m8',date:'2026-12-03',
    kind:'gasto',amountCents:700,accountId:'banco',category:'Comida',note:'',link:null}));
  assert.equal(merge(a2,c).state.movements.find(m=>m.id==='m8').category,'Comida');
});

test('v301 · metadata sobrevive export/import e invariantes', () => {
  const b=base();
  const a=device(b,2000,st=>{st.movements[0].note='x';
    M.renameCategory(st,'gasto','Comida','Alimentación'); st.onboarded=false;});
  const round=M.importBackup(M.exportBackup(a));
  assert.ok(round.rowFieldUpdatedAt['movements:m1'].note);
  assert.ok(round.categoryRenames.length);
  assert.equal(round.onboarded,false);
  assert.ok(round.onboardedUpdatedAt);
  assert.deepEqual(M.assertInvariants(round),[]);
});

test('v301 · referencia a cuenta extra borrada no se reubica a Banco', () => {
  const b=base(); b.accounts.push({id:'otra',name:'Otra',type:'otra',
    openingCents:0,openingDate:null,confirmed:true});
  M.stampStateChanges(M.emptyState(),b,1000);
  const a=device(b,2000,st=>{st.accounts=st.accounts.filter(x=>x.id!=='otra');});
  const c=device(b,3000,st=>st.movements.push({id:'m7',date:'2026-12-03',
    kind:'gasto',amountCents:900,accountId:'otra',category:'Casa',note:'',link:null}));
  const r=merge(a,c);
  assert.equal(r.state.movements.find(m=>m.id==='m7').accountId,'otra');
  assert.ok(r.conflicts.some(x=>x.c==='accounts'));
});

test('v301 · fusión sin Banco no convierte Efectivo en Banco en silencio', () => {
  const b=base();
  const a=device(b,2000,st=>{st.accounts=st.accounts.filter(x=>x.id!=='banco');});
  const r=merge(a,clone(b));
  assert.ok(r.conflicts.some(x=>x.c==='accounts'));
  assert.ok(!r.state.accounts.some(x=>x.type==='banco'));
});

test('v301 · sobre editado con nombre viejo compite en el destino', () => {
  const b=base(); b.settings.budgets={gasto:{Comida:30000},ingreso:{}};
  M.stampStateChanges(M.emptyState(),b,1000);
  const a=device(b,2000,st=>M.renameCategory(st,'gasto','Comida','Alimentación'));
  const c=device(b,3000,st=>{st.settings.budgets.gasto.Comida=35000;
    st.movements.push({id:'m6',date:'2026-12-03',kind:'gasto',amountCents:700,
      accountId:'banco',category:'Comida',note:'',link:null});});
  const r=merge(a,c);
  assert.deepEqual(r.state.settings.budgets.gasto,{Alimentación:35000});
  assert.equal(r.state.movements.find(m=>m.id==='m6').category,'Alimentación');
});

});

// ── Origen: tests/v302.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v302.test.mjs', async () => {
const test = __imp8;
const assert = __imp2;
const readFileSync = __imp3;
const execFileSync = __imp24;
const M = __imp9;
const I = __imp45;
const Crypto = __imp48;
const hasData = __imp33;
const Build = __imp49;
const Holidays = __imp50;
// v302 · auditoría final v301. Cada caso nació en rojo antes de su arreglo.

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const clone = v => JSON.parse(JSON.stringify(v));
const base = () => {
  const st = M.emptyState();
  st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; });
  return st;
};
const worked = (st, date) => st.shifts.push({
  id: 'shift-' + date, date, type: 'trabajado', start: '09:00', end: '17:00',
  shiftMode: 'seguido', start2: null, end2: null, breakMinutes: 0, note: '',
});
const boteState = ({ amount = 5000, note = 'vieja', at = 200, legAmount = amount,
  legAccount = 'efectivo', legId = 'leg-1', date = '2026-12-01' } = {}) => {
  const st = base();
  worked(st, date);
  st.movements.push({ id: legId, date, kind: 'ingreso', amountCents: legAmount,
    accountId: legAccount, category: 'Bote', note: 'Bote',
    link: { type: 'bote', id: 'bote-1' }, updatedAt: at });
  st.bote.push({ id: 'bote-1', date, amountCents: amount, status: 'cobrado',
    note, historical: false, incomeOff: false, method: legAccount === 'efectivo' ? 'efectivo' : 'tarjeta',
    cashCents: legAccount === 'efectivo' ? amount : 0,
    cardCents: legAccount === 'efectivo' ? 0 : amount,
    movementIds: [legId], movementId: legId, updatedAt: at });
  const fields = {};
  for (const k of Object.keys(st.bote[0])) if (k !== 'updatedAt') fields[k] = at;
  st.rowFieldUpdatedAt = { ['bote:' + date]: fields };
  return st;
};

test('A1 · backfill completo determinista aunque el cambio vaya al final', () => {
  const prev = base();
  prev.movements.push({ id: 'm1', date: '2026-12-01', kind: 'gasto',
    amountCents: 1000, accountId: 'banco', category: 'Otros', link: null,
    note: 'antes', updatedAt: 100 });
  const next = clone(prev);
  next.movements[0].note = 'después';
  M.stampStateChanges(prev, next, 200);
  const fields = next.rowFieldUpdatedAt['movements:m1'];
  assert.deepEqual(Object.keys(fields).sort(),
    Object.keys(next.movements[0]).filter(k => k !== 'updatedAt').sort());
  assert.equal(fields.note, 200);
  assert.equal(fields.amountCents, 100);
});

test('A1 · mapa parcial heredado se completa sin fingir edición nueva', () => {
  const prev = base();
  prev.movements.push({ id: 'm1', date: '2026-12-01', kind: 'gasto',
    amountCents: 1000, accountId: 'banco', category: 'Otros', link: null,
    note: 'igual', updatedAt: 100 });
  prev.rowFieldUpdatedAt = { 'movements:m1': { note: 150 } };
  const next = clone(prev);
  M.stampStateChanges(prev, next, 200, { movements: new Set() });
  const fields = next.rowFieldUpdatedAt['movements:m1'];
  assert.equal(fields.note, 150);
  assert.equal(fields.amountCents, 100);
  assert.equal(Object.keys(fields).length,
    Object.keys(next.movements[0]).filter(k => k !== 'updatedAt').length);
});

test('A1 · merge con mapa parcial no usa row.updatedAt: conflicto explícito', () => {
  const local = base(), cloud = base();
  const row = amount => ({ id: 'm1', date: '2026-12-01', kind: 'gasto',
    amountCents: amount, accountId: 'banco', category: 'Otros', link: null,
    note: 'igual' });
  local.movements.push({ ...row(1000), updatedAt: 300 });
  cloud.movements.push({ ...row(2000), updatedAt: 200 });
  local.rowFieldUpdatedAt = { 'movements:m1': { note: 300 } }; // falta amountCents
  const cloudFields = {};
  for (const k of Object.keys(cloud.movements[0])) if (k !== 'updatedAt') cloudFields[k] = 200;
  cloud.rowFieldUpdatedAt = { 'movements:m1': cloudFields };
  const merged = M.mergeStates(local, cloud, 1000, { baseAt: 50 });
  assert.ok(merged.conflicts.some(c => c.c === 'movements' && c.id === 'm1'),
    JSON.stringify(merged.conflicts));
  assert.equal(merged.state.movements[0].amountCents, 1000); // provisional local
});

test('A1 · la poda por tope retira filas enteras, nunca campos sueltos', () => {
  const local = base(), cloud = base();
  const stamps = {};
  stamps['movements:boundary'] = { amountCents: 999999, note: 1 };
  for (let i = 0; i < 50000; i++)
    stamps[`movements:m${i}`] = { amountCents: 100000 + i, note: 100000 + i };
  local.rowFieldUpdatedAt = stamps;
  const merged = M.mergeStates(local, cloud, 1000000);
  const maps = Object.values(merged.state.rowFieldUpdatedAt || {});
  assert.ok(maps.length > 0);
  assert.ok(maps.every(f => Object.keys(f).length === 2),
    'ninguna fila conservada queda parcial');
  assert.ok(maps.reduce((n, f) => n + Object.keys(f).length, 0) <= M.MAX_ROW_FIELD_STAMPS);
});

test('A2 · las patas siguen al ganador del núcleo, no al de la nota', () => {
  const local = boteState({ amount: 5000, note: 'vieja', at: 200, legId: 'leg-local' });
  const cloud = boteState({ amount: 4000, note: 'nueva', at: 200, legId: 'leg-cloud' });
  cloud.bote[0].updatedAt = 300;
  for (const k of Object.keys(cloud.rowFieldUpdatedAt['bote:2026-12-01']))
    cloud.rowFieldUpdatedAt['bote:2026-12-01'][k] = 100; // núcleo viejo
  cloud.rowFieldUpdatedAt['bote:2026-12-01'].note = 300; // solo nota nueva
  const merged = M.mergeStates(local, cloud, 1000, { baseAt: 50 });
  assert.deepEqual(merged.conflicts, []);
  assert.equal(merged.state.bote[0].amountCents, 5000);
  assert.equal(merged.state.bote[0].note, 'nueva');
  const legs = merged.state.movements.filter(m => merged.state.bote[0].movementIds.includes(m.id));
  assert.equal(legs.reduce((s, m) => s + m.amountCents, 0), 5000);
  assert.deepEqual(M.assertInvariants(merged.state), []);
});

test('A2 · patas que no suman: conflicto y el importe no se revierte', () => {
  const local = boteState({ amount: 5000, legAmount: 4000, note: 'vieja', at: 200, legId: 'leg-local' });
  const cloud = boteState({ amount: 4000, note: 'nueva', at: 200, legId: 'leg-cloud' });
  cloud.bote[0].updatedAt = 300;
  for (const k of Object.keys(cloud.rowFieldUpdatedAt['bote:2026-12-01']))
    cloud.rowFieldUpdatedAt['bote:2026-12-01'][k] = 100;
  cloud.rowFieldUpdatedAt['bote:2026-12-01'].note = 300;
  const merged = M.mergeStates(local, cloud, 1000, { baseAt: 50 });
  assert.ok(merged.conflicts.some(c => c.c === 'bote'), JSON.stringify(merged.conflicts));
  assert.equal(merged.state.bote[0].amountCents, 5000);
});

test('M2 · mover bote contra edición en fecha vieja: conflicto sin duplicar', () => {
  const local = boteState({ date: '2026-12-02', amount: 5000, at: 300, legId: 'leg-local' });
  const cloud = boteState({ date: '2026-12-01', amount: 6000, at: 200, legId: 'leg-cloud' });
  const merged = M.mergeStates(local, cloud, 1000, { baseAt: 50 });
  assert.ok(merged.conflicts.some(c => c.c === 'bote'), JSON.stringify(merged.conflicts));
  assert.equal(merged.state.bote.length, 1);
  assert.equal(M.boteInRange(merged.state, '2026-12-01', '2026-12-31').totalCents, 5000);
});

test('v325 auditoría · mover turno contra edición en fecha vieja: conflicto sin duplicar', () => {
  const shift = (date, start, at) => ({ id: 'shift-1', date, type: 'trabajado',
    start, end: '17:00', shiftMode: 'seguido', start2: null, end2: null,
    breakMinutes: 0, note: '', updatedAt: at });
  // Local mueve 01→02 (tombstone de la fecha vieja a las 300); la nube
  // edita el turno en la fecha vieja después (400): antes quedaban
  // los dos turnos, uno por fecha, con el mismo id.
  const local = base();
  local.shifts.push(shift('2026-12-02', '09:00', 300));
  local.tombstones = [{ c: 'shifts', id: '2026-12-01', at: 300 }];
  const cloud = base();
  cloud.shifts.push(shift('2026-12-01', '10:00', 400));
  const merged = M.mergeStates(local, cloud, 1000, { baseAt: 50 });
  assert.ok(merged.conflicts.some(c => c.c === 'shifts'),
    JSON.stringify(merged.conflicts));
  assert.deepEqual(merged.state.shifts.map(x => x.date), ['2026-12-02'],
    'provisional solo lo local: no duplica');
  // Al revés (la nube mueve, local edita la fecha vieja después):
  // mismo conflicto y provisional solo lo local.
  const local2 = base();
  local2.shifts.push(shift('2026-12-01', '10:00', 400));
  const cloud2 = base();
  cloud2.shifts.push(shift('2026-12-02', '09:00', 300));
  cloud2.tombstones = [{ c: 'shifts', id: '2026-12-01', at: 300 }];
  const merged2 = M.mergeStates(local2, cloud2, 1000, { baseAt: 50 });
  assert.ok(merged2.conflicts.some(c => c.c === 'shifts'),
    JSON.stringify(merged2.conflicts));
  assert.deepEqual(merged2.state.shifts.map(x => x.date), ['2026-12-01']);
});

test('M1 · canónico sin Efectivo y con huérfano: no inventa ni remapea', () => {
  const raw = { version: 2, schemaVersion: 2, onboarded: true,
    accounts: [{ id: 'banco', name: 'Banco', type: 'banco', openingCents: 0,
      openingDate: null, openingBaselineCents: 0, confirmed: true }],
    movements: [{ id: 'm1', date: '2026-12-01', kind: 'gasto', amountCents: 100,
      accountId: 'fantasma', category: 'Otros', note: '', link: null }],
    bote: [], shifts: [], recurring: [], scheduled: [], hora: [],
    categories: M.DEFAULT_CATEGORIES, settings: base().settings };
  const st = M.importLegacy(JSON.stringify({ app: 'Áine', version: 2, schemaVersion: 2, data: raw }));
  assert.equal(st.accounts.some(a => a.type === 'efectivo'), false);
  assert.equal(st.movements[0].accountId, 'fantasma');
  assert.ok(M.assertInvariants(st).some(p => /Efectivo|inexistente|desconocida/.test(p)));
});

test('M1 · legacy repara, pero lo reporta para avisar antes de aplicar', () => {
  const st = M.importLegacy(JSON.stringify({
    cuentas: [{ id: 'banco', nombre: 'Banco', tipo: 'banco' }],
    movimientos: [{ id: 'm1', fecha: '2026-12-01', tipo: 'gasto', importe: '1,00',
      account_id: 'fantasma', categoria: 'Otros', nota: '' }],
  }));
  assert.ok(st.accounts.some(a => a.type === 'efectivo'));
  assert.ok(st.accounts.some(a => a.id === st.movements[0].accountId));
  assert.ok(st.normalizeReport.repaired.length >= 2, JSON.stringify(st.normalizeReport));
  assert.match(read('sheets-misc.js'), /report\.repaired|repaired/);
});

test('M3 · hasData: freeDaysTarget y settings exhaustivo salvo locales', () => {
  const a = M.emptyState(); a.settings.freeDaysTarget = 95;
  assert.equal(hasData(a), true);
  const b = M.emptyState(); b.settings.unaClaveNueva = 123;
  assert.equal(hasData(b), true);
  const c = M.emptyState(); c.settings.theme = 'light';
  assert.equal(hasData(c), false);
});

test('M4 · CSV bote conserva cuenta exacta y reparto por patas', () => {
  const st = base();
  st.accounts.push(
    { id: 'caja', name: 'Caja', type: 'efectivo', openingCents: 0, openingDate: null, openingBaselineCents: 0, confirmed: true },
    { id: 'visa', name: 'Visa', type: 'tarjeta', openingCents: 0, openingDate: null, openingBaselineCents: 0, confirmed: true });
  const items = [
    { date: '2026-12-01', kind: 'ingreso', amountCents: 3000, note: 'Bote', category: 'Bote', include: true, status: 'new', csvType: 'bote', accountId: 'caja' },
    { date: '2026-12-01', kind: 'ingreso', amountCents: 2000, note: 'Bote', category: 'Bote', include: true, status: 'new', csvType: 'bote', accountId: 'visa' },
  ];
  I.applyImport(st, items, 'banco');
  const legs = st.movements.filter(m => m.link?.type === 'bote');
  assert.deepEqual(legs.map(m => [m.accountId, m.amountCents]).sort(),
    [['caja', 3000], ['visa', 2000]]);
  assert.equal(st.bote[0].cashCents, 3000);
  assert.equal(st.bote[0].cardCents, 2000);
});

test('M4 · CSV de bote exporta patas/cuentas y se reimporta igual', () => {
  const src = base();
  src.accounts.push({ id: 'caja', name: 'Caja', type: 'efectivo', openingCents: 0,
    openingDate: null, openingBaselineCents: 0, confirmed: true });
  worked(src, '2026-12-01');
  src.movements.push({ id: 'l1', date: '2026-12-01', kind: 'ingreso', amountCents: 3000,
    accountId: 'caja', category: 'Bote', note: 'Bote', link: { type: 'bote', id: 'b1' } },
  { id: 'l2', date: '2026-12-01', kind: 'ingreso', amountCents: 2000,
    accountId: 'banco', category: 'Bote', note: 'Bote', link: { type: 'bote', id: 'b1' } });
  src.bote.push({ id: 'b1', date: '2026-12-01', amountCents: 5000, status: 'cobrado',
    note: 'turno', method: 'mixto', cashCents: 3000, cardCents: 2000,
    movementIds: ['l1', 'l2'], movementId: 'l1' });
  const csv = M.boteCSV(src);
  assert.match(csv, /Caja/);
  const rows = I.parseCsv(csv);
  const { mapping } = I.guessMapping(rows);
  const dst = base();
  dst.accounts.push({ id: 'caja', name: 'Caja', type: 'efectivo', openingCents: 0,
    openingDate: null, openingBaselineCents: 0, confirmed: true });
  const prepared = I.prepareImport(rows, mapping, dst, 'banco');
  I.applyImport(dst, prepared.items, 'banco');
  assert.deepEqual(dst.movements.filter(m => m.link?.type === 'bote')
    .map(m => [m.accountId, m.amountCents]).sort(), [['banco', 2000], ['caja', 3000]]);
});

test('B2 · CSV: paréntesis con signo contradictorio es null', () => {
  for (const raw of ['(-12,50)', '(+12,50)', '-(12,50)', '+(12,50)', '(12,50)-', '--12,50', '+-12,50'])
    assert.equal(I.parseAmountCents(raw), null, raw);
  assert.equal(I.parseAmountCents('(12,50)'), -1250);
  assert.equal(I.parseAmountCents('12,50-'), -1250);
});

test('B1 · maxStamp considera todas las marcas', () => {
  const src = read('store.js');
  const body = src.slice(src.indexOf('const maxStamp'), src.indexOf('const initAutoBackups'));
  for (const token of ['rowFieldUpdatedAt', 'categoryRenames', 'onboardedUpdatedAt'])
    assert.match(body, new RegExp(token), token);
});

test('A3/B3 · recovery se parsea antes de limpiar y el iframe no tiene efectos', () => {
  const app = read('app.js');
  const tail = app.slice(app.indexOf('// Enlace de recuperación'));
  assert.ok(tail.indexOf('new URLSearchParams') < tail.indexOf('history.replaceState'));
  assert.match(tail, /type === 'recovery'|get\('type'\) === 'recovery'/);
  assert.match(tail, /signup|confirm/);
  assert.match(app, /if \(!framed\) \{?[^}]*navigator\.storage/s);
  assert.match(app, /if \(!framed\) addEventListener\('online'/);
  assert.match(app, /if \(!framed\) addEventListener\('storage'/);
  assert.doesNotMatch(tail, /if \(location\.hash\.includes\('access_token='\)\) \{\s*\/\/ Confirmación/);
});

test('A4 · verificador de frase y recuperación de frase con código', async () => {
  assert.equal(typeof Crypto.createPassphraseVerifier, 'function');
  assert.equal(typeof Crypto.verifyPassphraseVerifier, 'function');
  assert.equal(typeof Crypto.recoverPassphraseFromRec, 'function');
  const pass = 'frase correcta de prueba';
  const verifier = await Crypto.createPassphraseVerifier(pass);
  assert.equal(await Crypto.verifyPassphraseVerifier(verifier, pass), true);
  assert.equal(await Crypto.verifyPassphraseVerifier(verifier, 'frase errónea de prueba'), false);
  const envelope = await Crypto.encryptState(base(), pass, 'ABCD-EFGH-IJKL-MNOP-QRST-UVWX');
  assert.equal(await Crypto.recoverPassphraseFromRec(envelope.rec, 'ABCD-EFGH-IJKL-MNOP-QRST-UVWX'), pass);
  await assert.rejects(() => Crypto.recoverPassphraseFromRec(envelope.rec, 'ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ'));
  const ui = read('sync-ui.js');
  assert.match(ui, /pendingE2EVerifier/);
  assert.match(ui, /provePendingPassphrase|demostrar.*frase|verifyPassphraseVerifier/);
});

test('UI1 · cerrar el swipe anterior usa el cierre accesible completo', () => {
  const src = read('gestures.js');
  assert.match(src, /const setSwipeOpen|function setSwipeOpen/);
  assert.match(src, /setSwipeOpen\(openSwipeWrap, false\)/);
});

test('UI2 · accesibilidad inmediata, binds pesados diferidos', () => {
  const app = read('app.js');
  const immediate = app.slice(app.indexOf('const deferPostRender'), app.indexOf('// Segmentados'));
  assert.match(immediate, /prepareAccessibility|labelGroups\(pageAtRender\)/);
  assert.match(immediate, /aria-pressed/);
  assert.match(immediate, /restoreFocus/);
  assert.doesNotMatch(app.slice(app.indexOf('deferPostRender(() => {', app.indexOf('// Segmentados'))),
    /labelGroups|aria-pressed/);
});

test('UI3 · firma keep-alive Hoy/Ajustes con copia y elevación', () => {
  const src = read('nav-cache.js') + read('app.js');
  for (const token of ['lastExport', 'backupRemindAt', 'workElevation'])
    assert.match(src, new RegExp(token), token);
});

test('UI4/UI7 · toast: un live region, repone Deshacer e inert con hoja', () => {
  assert.doesNotMatch(read('index.html'), /id="toast-root"[^>]*aria-live/);
  const toast = read('toast.js');
  assert.match(toast, /keepUndo[\s\S]{0,300}showUndo\(\)/);
  const sheets = read('sheets.js');
  assert.match(sheets, /toast-root/);
  assert.match(sheets, /toast sobre la hoja, nunca inert/i); // v318
});

test('UI5 · celda: mínimo 12, sin cortar, líneas y crecimiento', () => {
  const css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.doesNotMatch(css, /\.day \.meta\.amt\.amt-long\{font-size:min\(12px/);
  assert.doesNotMatch(css, /\.day \.meta\.schedule-long\{font-size:min\(10px/);
  assert.doesNotMatch(css, /\.cal \.day \.meta\.schedule-2\{font-size:min\(var\(--fs-xs\),19cqw\)/);
  assert.match(css, /\.day[^{]*\{[^}]*min-height:/s);
  assert.match(read('view-hoy.js'), /scheduleLines|amt-lines|meta-lines/);
});

test('UI6 · Mi dinero se anuncia una sola vez', () => {
  const src = read('view-hoy.js');
  const hero = src.slice(src.indexOf('function heroHtml'), src.indexOf('// Sin redundancia'));
  assert.equal((hero.match(/aria-label="\$\{esc\(aria\)\}/g) || []).length, 1);
  assert.doesNotMatch(hero, /<section[^>]*aria-label="\$\{aria\}"/);
});

test('UI8 · fold cerrando queda inert', () => {
  assert.match(read('util.js'), /wrap\.inert\s*=\s*!opening|wrap\.inert\s*=\s*true/);
});

test('Código · build guarda destino destructivo', () => {
  assert.equal(typeof Build.assertSafeBuildDestination, 'function');
  const root = new URL('../', import.meta.url).pathname.replace(/\/$/, '');
  for (const bad of ['/', root, root + '/..', process.env.HOME])
    assert.throws(() => Build.assertSafeBuildDestination(root, bad), /destino|build/i, bad);
  assert.doesNotThrow(() => Build.assertSafeBuildDestination(root, root + '/dist'));
});

test('Código · CAMBIOS es exactamente lo generado desde CHANGELOG', () => {
  assert.equal(read('CAMBIOS.md'), Build.renderCambios(read('CHANGELOG.md')));
});

test('Código · cache --write actualiza ambos registros', () => {
  const src = read('tests/check-cache-version.mjs');
  assert.match(src, /cache-version\.json/);
  assert.match(src, /join\(root, 'cache-version\.json'\)/);
  assert.equal(read('cache-version.json'), read('tests/cache-version.json'));
});

test('Código · check-holidays fecha real y argumentos estrictos', () => {
  assert.equal(Holidays.checkHolidays('2026-02-31').ok, false);
  assert.equal(typeof Holidays.parseCheckHolidaysArgs, 'function');
  assert.deepEqual(Holidays.parseCheckHolidaysArgs(['--date', '2026-12-28']), { date: '2026-12-28' });
  assert.throws(() => Holidays.parseCheckHolidaysArgs(['--bogus']), /Uso|argumento/i);
  assert.throws(() => Holidays.parseCheckHolidaysArgs(['--date']), /Uso|fecha/i);
  assert.doesNotMatch(read('scripts/check-holidays.mjs'), /toISOString\(\)\.slice\(0, 10\)/);
});

test('Código · E2E espera por condición con mensaje observado', () => {
  const helpers = read('tests/e2e/helpers.mjs');
  assert.match(helpers, /waitForObserved/);
  assert.match(helpers, /observado|observed/i);
});

test('Código · regresión del modelo sigue la semántica vigente', () => {
  const out = execFileSync(process.execPath, ['regresion-modelo.mjs'],
    { cwd: new URL('../', import.meta.url), encoding: 'utf8' });
  assert.match(out, /OK:/);
  assert.doesNotMatch(read('regresion-modelo.mjs'), /PROPUESTOS|propuestos/);
});

test('Código · import graph cubre subcarpetas y módulos sin side effects', () => {
  const src = read('scripts/reachability.mjs');
  assert.match(src, /subcarpeta|recursive|readdirSync\([^)]*recursive/);
  assert.match(read('tests/reachability.test.mjs'), /side effect|sin efectos|import\(/i);
});

});

// ── Origen: tests/v304.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v304.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
// v304 · decisión de Adri (2026-12-28): los resúmenes del mes y del
// año cuentan solo lo ocurrido hasta la fecha efectiva; un movimiento
// o bote futuro del mismo mes/año es «Programado» y no entra.

const M = await import('../model.js');
const TODAY = '2026-12-28';

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  const mov = (id, date, kind, amountCents, category) => ({ id, date, kind,
    amountCents, accountId: 'banco', category, note: id, link: null });
  st.movements.push(
    mov('nomina-dic', '2026-12-05', 'ingreso', 140000, 'Nómina'),
    mov('gasto-dic', '2026-12-10', 'gasto', 20000, 'Casa'),
    mov('nomina-futura', '2026-12-31', 'ingreso', 150000, 'Nómina'),
    mov('gasto-futuro', '2026-12-30', 'gasto', 30000, 'Casa'),
    mov('ingreso-2027', '2027-01-05', 'ingreso', 90000, 'Otros'));
  st.bote.push(
    { id: 'b-hoy', date: TODAY, amountCents: 5000, status: 'cobrado' },
    { id: 'b-futuro', date: '2026-12-31', amountCents: 7000, status: 'cobrado' });
  return st;
}

test('v304 · resumen del mes solo hasta la fecha efectiva', () => {
  const st = seed();
  const ms = M.monthSummary(st, '2026-12', TODAY);
  assert.equal(ms.entra, 145000);
  assert.equal(ms.sale, 20000);
  assert.equal(ms.bote.totalCents, 5000);
  assert.equal(ms.bote.days, 1);
  const det = M.monthEntraDetail(st, '2026-12', TODAY);
  assert.equal(det.boteCobrado, 5000);
  assert.equal(det.ingresosApuntados, 140000);
  const inc = M.incomeBreakdown(st, '2026-12', TODAY);
  assert.equal(inc.nominaCents, 140000);
  assert.equal(inc.boteCents, 5000);
  assert.equal(inc.totalCents, 145000);
  const cats = M.categorySummary(st, '2026-12', 'gasto', TODAY);
  assert.equal(cats.find(c => c.category === 'Casa').totalCents, 20000);
});

test('v304 · resumen anual y mes a mes excluyen futuros', () => {
  const st = seed();
  const y = M.financialYearSummary(st, 2026, TODAY);
  assert.equal(y.incomeCents, 145000);
  assert.equal(y.expenseCents, 20000);
  assert.equal(y.months[11].incomeCents, 145000);
  assert.equal(y.months[11].expenseCents, 20000);
  const y27 = M.financialYearSummary(st, 2027, TODAY);
  assert.equal(y27.incomeCents, 0);
  assert.equal(y27.expenseCents, 0);
});

test('v304 · al llegar la fecha, el futuro entra sin tocar el dato', () => {
  const st = seed();
  const ms = M.monthSummary(st, '2026-12', '2026-12-31');
  assert.equal(ms.entra, 140000 + 150000 + 5000 + 7000);
  assert.equal(ms.sale, 50000);
});

});

// ── Origen: tests/v95.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v95.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const join = __imp51;
const dirname = __imp52;
const fileURLToPath = __imp53;
// v95 · Finanzas y hojas del día. Lo medible se mide; lo que solo lee fuentes lleva [texto].

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const css = read('styles.css'), ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
const v95 = ios.slice(ios.indexOf('/* v95 ·'), ios.indexOf('/* v96 ·'));

const toks = b => Object.fromEntries([...b.matchAll(/(--[a-z0-9-]+):([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const after = css.split(':root{')[1];
const iosRoot = ios.split(':root{')[1].split('\n}')[0];
const iosLight = ios.split('html[data-theme="light"]{')[1].split('\n}')[0];
const baseDark = toks(after.split('html[data-theme="light"]{')[0]);
const baseLight = { ...baseDark, ...toks(after.split('html[data-theme="light"]{')[1].split('}')[0]) };
const resolve = T => Object.fromEntries(Object.entries(T).map(([k, v]) => {
  let x = v; for (let i = 0; i < 4; i++) x = x.replace(/var\((--[a-z0-9-]+)\)/g, (_, n) => T[n] ?? '');
  return [k, x];
}));
const THEMES = { oscuro: resolve({ ...baseDark, ...toks(iosRoot) }),
  claro: resolve({ ...baseLight, ...toks(iosRoot), ...toks(iosLight) }) };
const rgb = v => { let h = v.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join(''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); };
const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
const ratio = (a, b) => { const x = lum(rgb(a)), y = lum(rgb(b)); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

for (const [theme, T] of Object.entries(THEMES)) {
  test(`v95 · hoja del día en «Puntos»: título y detalle llegan a AA sobre la pastilla neutra y la barrita pasa 3:1 en ${theme}`, () => {
    assert.ok(ratio(T['--text'], T['--surface2']) >= 4.5, 'título (--text) sobre --surface2');
    assert.ok(ratio(T['--dim'], T['--surface2']) >= 4.5, 'detalle (--dim) sobre --surface2');
    const barras = [...v95.matchAll(/\.day-block\.([a-z]+)\{--day-bar:var\((--p-[a-z]+-d)\)\}/g)];
    assert.deepEqual(barras.map(m => m[1]), ['trabajado', 'libre', 'vacaciones', 'baja', 'festivo']);
    for (const [, tipo, token] of barras)
      assert.ok(ratio(T[token], T['--surface2']) >= 3, `${tipo} (${token}) sobre --surface2 en ${theme}`);
  });
  test(`v95 · los gastos van en texto normal y los ingresos en verde AA sobre la superficie en ${theme}`, () => {
    assert.ok(ratio(T['--text'], T['--surface']) >= 4.5);
    assert.ok(ratio(T['--ok'], T['--surface']) >= 4.5, '.pos sigue en --ok');
  });
}

test('[texto] v95 · gastos y «Sale» en rojo suave desde v217 V5, signo siempre', () => {
  assert.match(ios, /^\.neg\{color:var\(--danger\)\}$/m);
  assert.match(v95, /^\.fin-flow\.sale \.fvalue\{color:var\(--danger\)\}$/m);
  assert.doesNotMatch(v95, /\.pill\.bad|\.envelope-track|\.critical-alert|\.overdue/);
  // La vista sigue marcando el gasto con .neg y el ingreso con .pos (el color es solo CSS).
  assert.match(read('view-finanzas.js'), /m\.kind === 'gasto' \? 'neg' : 'pos'/);
});

test('[texto] v95 · las tarjetas con radios de la paleta antigua (30 y 24 px) usan --radius', () => {
  assert.match(v95, /\.fin-summary,\.cal-card\{border-radius:var\(--radius\)\}/);
  assert.match(ios, /details\.fold summary\{border-radius:(var\(--radius\)|20px)\}/); // v197: fusionada; 20px = --radius en ios
  assert.match(ios, /details\.fold\[open\] summary\{border-radius:(var\(--radius\) var\(--radius\)|20px 20px) 0 0\}/);
  assert.match(ios, /details\.fold \.fold-body\{[^}]*border-radius:0 0 (var\(--radius\) var\(--radius\)|20px 20px)\}/);
});

test('[texto] v95 · la hoja del día solo cambia en «Puntos»; «Relleno» conserva el bloque de color', () => {
  const reglas = v95.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map(r => r.trim()).filter(r => /\.day-block/.test(r));
  const dePuntos = reglas.filter(r => r.startsWith('html:not([data-cal="relleno"])'));
  assert.ok(dePuntos.length >= 8);
  // Lo común a los dos modos es el bloque base (v197: fusionado en su
  // última regla, fuera del corte v95; radio efectivo 20px).
  assert.deepEqual(reglas.filter(r => !r.startsWith('html:not(')), []);
  assert.match(ios, /\.day-block\{[^}]*border-radius:20px/);
});

});

// ── Origen: tests/v99.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v99.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const join = __imp51;
const dirname = __imp52;
const fileURLToPath = __imp53;
// v99 · Los importes negativos de fmtEUR llevan el signo menos tipográfico (U+2212), como los gastos
// de filas y flujos. fmtEURCell conserva el guion (la celda del calendario va ajustada a 320 px).

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const M = await import('../model.js');
const MENOS = '\u2212';

test('v99 · fmtEUR: negativos con «−» (U+2212), positivos y cero sin signo', () => {
  for (const c of [-1, -5000, -123456, -99999999]) {
    const t = M.fmtEUR(c);
    assert.equal(t[0], MENOS, `${c} → ${t}`);
    assert.doesNotMatch(t, /-/, 'ningún guion en el texto');
    assert.match(t, /\d,\d\d\u00A0€$/);
  }
  assert.equal(M.fmtEUR(-123456), `${MENOS}1.234,56\u00A0€`);
  for (const c of [0, -0, 4, 5000]) assert.doesNotMatch(M.fmtEUR(c), /[-\u2212]/, String(c));
  assert.equal(M.fmtEUR(-0.4), M.fmtEUR(0)); // nunca «−0,00 €»
});

test('v99 · parseEUR entiende «−» y guion, y la ida y vuelta de fmtEUR no pierde el signo', () => {
  assert.equal(M.parseEUR(`${MENOS}50,00 €`), -5000);
  assert.equal(M.parseEUR('-50,00 €'), -5000);
  assert.equal(M.parseEUR(`${MENOS}1.234,56`), -123456);
  for (const c of [-1, -5000, -123456, 7, 0, 99999])
    assert.equal(M.parseEUR(M.fmtEUR(c)), c, `ida y vuelta de ${c}`);
  assert.equal(M.parseEUR('50,00 −'), null); // el signo va delante: no se inventa otra gramática
});

test('v99 · fmtEURCell conserva el guion: la celda del calendario va ajustada a 320 px', () => {
  for (const c of [-5, -5000, -123456]) {
    const t = M.fmtEURCell(c);
    assert.equal(t[0], '-', t); assert.doesNotMatch(t, new RegExp(MENOS));
  }
});

test('v99 · el export a CSV no usa fmtEUR: los negativos siguen siendo numéricos para la hoja de cálculo', () => {
  const st = M.emptyState();
  st.accounts[0].confirmed = true;
  st.movements = [{ id: 'm1', date: '2026-12-02', kind: 'gasto', category: 'Comida', accountId: st.accounts[0].id, amountCents: 4230, note: 'Mercado' }];
  const csv = M.movementsCSV(st);
  assert.match(csv, /;-42,30\r\n/);
  assert.doesNotMatch(csv, new RegExp(MENOS));
});

test('[texto] v99 · el cambio vive en fmtEUR y parseEUR; ninguna otra pieza vuelve a escribir el signo a mano', () => {
  const src = readFileSync(join(root, 'model-dinero.js'), 'utf8'); // v316
  assert.match(src, /\.format\(v\)\.replace\(\/\^\[-\\u2212\]\/, '\\u2212'\)/);
  assert.match(src, /\.replace\(\/\\u2212\/g, '-'\)/);
});

});
