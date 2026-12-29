// Fase 4 v9 (calidad/mantenimiento): tests de COMPORTAMIENTO, no de texto.
// - Compatibilidad v3→v9: una copia en formato antiguo (fixture-v3.json,
//   schemaVersion 1, sin budgets/movementIds/everyMonths/categorías
//   separadas) entra en la Áine actual sin perder filas ni céntimos.
//   Nota honesta: no se conserva una exportación literal de la época v3 en
//   el workspace; la fixture está reconstruida con ese formato antiguo que
//   importBackup acepta, que es lo que protege la compatibilidad real.
// - Seed desde el modelo (tests/seed.mjs): el mismo que usan E2E y preview.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { projectFileExists } from './sources.mjs';
import { buildSeed, buildPreviewSeed } from './seed.mjs';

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
