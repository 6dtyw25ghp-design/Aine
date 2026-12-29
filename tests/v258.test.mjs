// v258 · Finanzas rediseñada e «Ir a un mes» sin input nativo (Adri).
import { mock } from 'node:test';
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 26, 10, 0) });
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  const css = src('ios.css');
  assert.match(css, /\.fin-hero-amount\{[^}]*vw/);
  assert.match(css, /\.fin-tiles\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(css, /\.fin-tile-value\{[^}]*cqw[^}]*white-space:nowrap/); // v259: cqw, no vw
  assert.match(css, /\.month-grid \.chip\{[^}]*min-width:0/);
});

test('v258-7 · versión aine-v301', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v314'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v314'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v314$/m);
});
