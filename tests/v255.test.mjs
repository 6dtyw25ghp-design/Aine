// v255 · Hoy «Puedes gastar» destacada y Semana ordenada (Adri).
import { mock } from 'node:test';
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) });
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const M = await import('../model.js');
const { createViewHoy } = await import('../view-hoy.js');
const { createViewCalendario } = await import('../view-calendario.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-11';
function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  st.accounts[1].openingDate = '2026-12-01';
  return st;
}
const hoyHtml = st => createViewHoy({ getState: () => st, save: () => true,
  render: () => {}, toast: () => {}, openSheet: () => {}, closeSheet: () => {},
  header: (t, o = {}) => `<header>${o.dateLine || ''}<h1>${t}</h1></header>`,
  holidayName: () => null, today: () => TODAY,
  fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  prefs: { calcOpen: true, weekOpen: true }, corrupt: {},
  safeGet: () => String(Date.now()), syncClient: { session: null },
  swipeRow: inner => inner }).renderHoy();
function weekHtml(st) {
  return createViewCalendario({ getState: () => st, render: () => {}, openSheet: () => {},
    closeSheet: () => {}, field: (l, c) => `<label>${l}${c}</label>`,
    header: t => `<header><h1>${t}</h1></header>`, holidaysForYear: () => [],
    vacMode: () => 'naturales', vacUsedCount: () => 0, today: () => '2026-12-23',
    clampPeriod: p => p, dias: n => `${n} días`, getCalMonth: () => '2026-12',
    setCalMonth: () => {}, getHoraShow: () => 12, getChartSel: () => null,
    setMonthSlide: () => {}, shiftPeriod: (p, d) => M.addPeriods(p, d),
    dayCell: d => `<span>${d}</span>`, getSubView: () => null,
    prefs: { calView: 'semana' }, holidayName: () => null,
    getCalWeek: () => '2026-12-21' }).renderCalendario();
}

test('v255-1 · Hoy: «Puedes gastar» destacada sin quitar total ni cuentas', () => {
  const st = seed(); const html = hoyHtml(st);
  const hero = html.slice(html.indexOf('data-home-section="hero"'),
    html.indexOf('data-home-section="month"'));
  const f = M.forecast(st, TODAY);
  // Total y cuentas intactos, misma cifra del forecast.
  assert.ok(hero.includes(M.fmtEUR(f.total)));
  assert.match(hero, /Efectivo/); assert.match(hero, /Banco/);
  assert.ok(hero.includes(M.fmtEUR(f.puedesGastar)));
  // Fila destacada: clase propia con fondo, aire y cifra mayor acotada.
  assert.match(hero, /patrimonio-account patrimonio-spendable/);
  const css = src('ios.css');
  assert.match(css, /\.patrimonio-spendable\{[^}]*background:var\(--ok-bg\)/);
  assert.match(css, /\.patrimonio-spendable\{[^}]*border-radius:14px/);
  assert.match(css, /\.patrimonio-spendable\{[^}]*padding:12px 14px/);
  assert.match(css, /\.patrimonio-spendable \.patrimonio-account-amount\{[^}]*font-size:max\(var\(--fs-list-amount\),min\(1\.375rem,5.4vw\)\)[^}]*font-weight:700/);
  assert.match(css, /\.patrimonio-spendable \.patrimonio-account-name\{[^}]*font-weight:700/);
});

test('v255-2 · Semana: «Vencido» debajo del texto, detalle a todo ancho', () => {
  const st = seed();
  st.scheduled.push({ id: 'sc1', name: 'Alquiler muy largo de diciembre',
    amountCents: 35000, date: '2026-12-22', kind: 'gasto' });
  const html = weekHtml(st);
  // La pastilla vive dentro del bloque de texto (grow), tras el detalle,
  // no como columna lateral que roba ancho al detalle.
  assert.match(html, /class="detail lg">[^<]*<\/span>\s*<span class="pill bad week-overdue-pill">Vencido<\/span><\/span>/);
  assert.doesNotMatch(html, /<\/span>\s*<span class="pill bad">Vencido<\/span>\s*<span class="chev"/);
  assert.match(src('ios.css'), /\.week-overdue-pill\{display:inline-flex;margin-top:6px\}/);
});

test('v255-3 · Semana: «Copiar esta semana» al final de la lista', () => {
  const html = weekHtml(seed());
  const card = html.indexOf('week-card');
  const foot = html.indexOf('week-foot');
  const copy = html.indexOf('data-action="copy-week"');
  assert.ok(card >= 0 && foot > card && copy > foot,
    'copiar va tras la tarjeta/lista de la semana');
  assert.match(src('ios.css'), /\[data-action="copy-week"\]\{margin-top:12px\}/);
});

test('v255-4 · workflows preparados: despliegue exige E2E y están al día', () => {
  const pages = src('docs/pages-workflow.yml');
  const ci = src('docs/ci-workflow.yml');
  // Cuerpo YAML válido desde «name: Pages», sin fragmentos duplicados.
  assert.equal((pages.match(/^name: Pages$/gm) || []).length, 1);
  assert.doesNotMatch(pages, /^name: Pages»/m);
  assert.match(pages, /deploy:[\s\S]*?needs: \[build, e2e\]/);
  assert.match(pages, /e2e:[\s\S]*?cd tests\/e2e && npm test/);
  assert.match(ci, /e2e:[\s\S]*?browser: \[chromium, webkit\]/);
  // Guardia de suite al día con el tamaño real (v255: >1007).
  assert.match(pages, /n>=1037/); assert.match(ci, /n>=1037/); // v259 guardia
  assert.match(pages, /typescript@5\.9\.3/); assert.match(ci, /typescript@5\.9\.3/);
});

test('v255-5 · Turno o día: Fin redondeado como Inicio (captura Adri)', () => {
  const css = src('ios.css');
  // Safari pinta el time nativo con el borde derecho cuadrado si no se
  // quita la apariencia nativa; radio explícito igual que .field input.
  assert.match(css, /\.sheet input\[type="date"\],\.sheet input\[type="time"\]\{[^}]*-webkit-appearance:none;appearance:none;[^}]*border-radius:14px/);
});

test('v255 · versión y caché aine-v260', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v260'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v260'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v260$/m);
});
