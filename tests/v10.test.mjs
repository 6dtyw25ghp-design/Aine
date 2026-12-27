// v10: 7 puntos de pulido/producto. Comportamiento real (modelo y
// vistas pintadas) + reglas CSS que el E2E mide en Chromium.
// Reloj fijo: este archivo compara textos que cambian con la fecha.
import { mock } from 'node:test';
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) });
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app, css, sw, projectFileExists, readProject } from './sources.mjs';
const plano = projectFileExists('app.js');
const imp = n => import(plano ? `../${n}` : `../js/${n}`);
const M = await imp('model.js');
const { createViewHoy } = await imp('view-hoy.js');
const { createViewFinanzas } = await imp('view-finanzas.js');
const { createViewAjustes } = await imp('view-ajustes.js');
const TODAY = '2026-12-11';
function seed(exclude = false) {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  st.accounts.push({ id: 'ahorro', name: 'Ahorro', type: 'otra', openingCents: 420000,
    openingDate: '2026-12-01', openingBaselineCents: 0, confirmed: true,
    ...(exclude ? { excludeFromSpendable: true } : {}) });
  st.shifts = [
    { id: 's1', date: '2026-12-07', type: 'libre' },
    { id: 's2', date: '2026-12-20', type: 'vacaciones' },
    { id: 's3', date: '2026-12-25', type: 'festivo' },
    { id: 's4', date: '2026-12-09', type: 'baja' },
    { id: 's5', date: '2026-12-12', type: 'previsto', start: '09:00', end: '17:00' },
  ];
  st.settings.budgets = { gasto: { Comida: 30000 }, ingreso: {} };
  st.movements = [{ id: 'm1', date: '2026-12-02', kind: 'gasto', category: 'Comida', accountId: 'banco', amountCents: 4230, note: 'Mercado' }];
  return st;
}
const header = (t, o = {}) => `<header>${o.dateLine || ''}<h1>${t}</h1></header>`;
const field = (l, i) => `<div class="field"><label>${l}</label>${i}</div>`;
const base = st => ({ getState: () => st, save: () => true, render: () => {}, toast: () => {},
  openSheet: () => {}, closeSheet: () => {}, field, header, holidayName: () => null,
  holidaysForYear: () => [], holidayYearsLoaded: () => [2026], vacMode: () => 'naturales',
  vacUsedCount: () => 0, today: () => TODAY, clampPeriod: p => p,
  fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`, prefs: { calcOpen: true }, corrupt: {},
  safeGet: () => String(Date.now()), syncPill: () => '', syncStatusText: () => '',
  syncClient: { session: null }, getCatKind: () => 'gasto', readHistory: () => [],
  localHolidayEntries: () => [], categorySummaryRows: () => [{ category: 'Comida', totalCents: 4230, count: 1 }],
  freqLabel: () => 'Cada mes', getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
  monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: inner => inner, getFinShow: () => 120, getFinView: () => 'resumen', getFinFiltersOpen: () => false });

test('1 forecast: sin bandera igual que v9; excluida baja puedes gastar, no el total', () => {
  const a = M.forecast(seed(false), TODAY, []);
  const b = M.forecast(seed(true), TODAY, []);
  assert.equal(a.total, 547285); // 551515 - gasto 4230 assert.equal(b.total, a.total);
  assert.equal(a.puedesGastar, 547285);
  assert.equal(b.puedesGastar, a.puedesGastar - 420000);
  assert.equal(b.perDay, Math.trunc(b.puedesGastar / b.daysLeft));
  assert.ok(b.perDay < a.perDay);
});
test('1 bandera: export/import, normalize e import antiguo la conservan', () => {
  const st = seed(true);
  const round = M.importBackup(M.exportBackup(st));
  assert.equal(round.accounts.find(x => x.id === 'ahorro').excludeFromSpendable, true);
  assert.equal(M.normalizeState(JSON.parse(JSON.stringify(st)))
    .accounts.find(x => x.id === 'ahorro').excludeFromSpendable, true);
  const v9 = M.importBackup(JSON.stringify({ app: 'Áine', version: 2, schemaVersion: 2, data: seed(false) }));
  assert.equal(M.forecast(v9, TODAY, []).puedesGastar, 547285);
  assert.ok(!v9.accounts.some(x => x.excludeFromSpendable));
});
test('1 UI: interruptor en crear/editar, etiqueta y excluidas fuera del margen', () => {
  assert.match(app, /No contar en «puedes gastar»/);
  assert.match(app, /Útil para ahorro o dinero que no quieres tocar/);
  assert.match(app, /excludeFromSpendable/);
  const hoy = createViewHoy(base(seed(true))).renderHoy();
  // v220 (Adri): fuera «Cómo se calcula»; la excluida se nombra
  // fuera del margen en el desglose de Mi dinero.
  assert.doesNotMatch(hoy, /Cómo se calcula/);
  assert.match(hoy, /Ahorro[\s\S]*?fuera del margen/);
  const fin = createViewFinanzas(base(seed(true))).renderFinanzas();
  assert.match(fin, /fuera de «puedes gastar»/);
  assert.match(fin, /Puedes gastar/);
});
test('2 chips repetir: rejilla 7 columnas y pie de hoja con aire', () => {
  assert.match(css, /#s-repeat-days\{[^}]*display:grid[^}]*repeat\(auto-fit,minmax\(44px,1fr\)\)/);
  assert.match(css, /#s-repeat-days \.chip\{[^}]*min-width:44px[^}]*min-height:44px/);
  assert.match(css, /\.sheet:has\(> \.sheet-foot\) \.sheet-scroll\{padding-bottom:calc\(84px \+ env\(safe-area-inset-bottom\)\)\}/);
});
test('3 KPI Hoy: sin ellipsis, reparto y etiquetas cortas', () => {
  const hoy = createViewHoy(base(seed())).renderHoy();
  assert.doesNotMatch(hoy, /Vacaciones|Bolsa de horas/); // v13: salen de Hoy
  assert.doesNotMatch(hoy, /Horas y vacaciones/); // v261
  // v220: sin tiles bajo Mi dinero.
  assert.doesNotMatch(css, /\.home-tiles\{/);
  assert.match(css, /\.spend-hero \.spend-amount\{[^}]*white-space:nowrap/);
});
test('4 Mes: etiquetas visibles Libre/Vac./Fest./Baja en segunda línea', () => {
  const view = createViewHoy(base(seed()));
  for (const [d, lab] of [['2026-12-07', 'Libre'], ['2026-12-20', 'Vac.'],
    ['2026-12-25', 'Fest.'], ['2026-12-09', 'Baja']])
    assert.match(view.dayCell(d), new RegExp(`meta word[^<]*>${lab.replace('.', '\\.')}`), d);
  assert.match(view.dayCell('2026-12-12'), /class="meta schedule">9–17</); // v230: horario, no «8 h»
});
test('5 Hoy: sin chip Sin apuntar redundante y Este mes legible', () => {
  const hoy = createViewHoy(base(seed())).renderHoy();
  assert.match(hoy, /Hoy trabajas|sin apuntar|Sin bote de hoy/);
  assert.doesNotMatch(hoy, /day-chip sin-apuntar/);
  assert.match(hoy, /<h2>Este mes<\/h2>/);
  assert.match(hoy, />Diciembre</);
  assert.match(hoy, /home-month-tiles/); // v261: Este mes en tiles
  assert.match(hoy, /Puedes gastar/); // v220: bajo Banco
});
test('6 Ajustes: privacidad plegada sin perder afirmaciones y placeholder corto', () => {
  const html = createViewAjustes({ ...base(seed()), getSubView: () => 'datos' }).renderAjustes(); // v195: subpantalla Datos y copia
  assert.match(html, /<details class="privacy-fold">/);
  assert.match(html, /Sin cuenta, nada sale de este aparato\. Con cuenta, se guarda en Supabase; el cifrado de extremo a extremo es opcional\./);
  for (const s of ['quien administra el proyecto puede leerlos', 'demás cuentas no',
    'Exportar una copia', 'borrarlos de la nube', 'borrar la nube no borra tu cuenta de acceso'])
    assert.ok(html.includes(s), s);
  const finView = createViewFinanzas(base(seed())); const fin = finView.renderFinanzas() + finView.renderFinanzasFold('categorias');
  assert.match(fin, /placeholder="Nueva categoría"/);
  assert.doesNotMatch(fin, /placeholder="Nueva categoría de/);
});
test('7 detalles: celda, barras, eje, una barra, late al arrancar, README', () => {
  assert.match(css, /\.cal-card\{[^}]*padding:12px/);
  assert.match(css, /\.bars\{[^}]*overflow-x:auto/);
  // WebKit: minmax(0,1fr) + min-width:0 evita scroll horizontal; el E2E exige ≥24 px reales a ≥375.
  assert.ok(
    /\.bars:not\(\.weeks\) \.bar-col\{min-width:0\}/.test(css) ||
    /\.bar-col\{[^}]*min-width:24px/.test(css),
    'bar-col: min-width:0 (WebKit) o min-width:24px');
  const finView2 = createViewFinanzas(base(seed())); const fin = finView2.renderFinanzas() + finView2.renderFinanzasFold('categorias');
  const row = fin.slice(fin.indexOf('cat-row'), fin.indexOf('</button>', fin.indexOf('cat-row')));
  assert.equal((row.match(/cat-bar|envelope-track/g) || []).length, 1, row);
  assert.match(app, /for \(const name of LATE_NAMES\)\s*\n\s*if \(typeof extracted\[name\] !== 'function'\)/);
  assert.doesNotMatch(readProject('README.md'), /argent-pwa/);
  assert.match(sw, /aine-v[0-9]+/);
});
