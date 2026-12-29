// v261 · Hoy y Añadir rediseñados + Finanzas sin duplicado (Adri:
// «Rediseña Hoy y Añadir así», «Quita lo duplicado de Finanzas»).
import { mock } from 'node:test';
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 26, 10, 0) });
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  const css = src('ios.css');
  const block = css.slice(css.indexOf('v261'));
  assert.ok(block.length > 200, 'bloque CSS v261');
  assert.match(block, /\.home-spend-amount\{[^}]*white-space:nowrap/);
  assert.match(block, /\.add-grid\{[^}]*grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
  assert.match(block, /\.tab\.add[^{]*\{[^}]*transform:scale\(\.9/);
  assert.match(block, /\.home-month-progress/);
});

test('v261-10 · versión aine-v301', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v313'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v313'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v313$/m);
});
