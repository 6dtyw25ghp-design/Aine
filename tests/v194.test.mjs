// Fase 2 de la auditoría v192 (aine-v194): accesibilidad.
// Comportamiento donde se puede pintar la vista real; CSS solo para lo
// que no tiene superficie pintable sin DOM (la medida real a 320 y el
// contraste sobre lo pintado viven en tests/e2e).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import { createViewAjustes } from '../view-ajustes.js';
import { createViewFinanzas } from '../view-finanzas.js';
import { createViewHoy } from '../view-hoy.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const ios = read('ios.css');
const styles = read('styles.css');
const TODAY = '2026-12-11';
const header = (title, opts = {}) =>
  `<header><p>${opts.dateLine || ''}</p><h1>${title}</h1></header>`;
function seed() {
  const st = M.emptyState();
  st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; });
  return st;
}
const base = st => ({
  getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
  field: (l, i) => `<div>${l}${i}</div>`, header,
  holidaysForYear: () => [['2026-12-25', 'Navidad']], holidayName: () => null,
  vacMode: () => 'naturales', vacUsedCount: () => 0,
  today: () => TODAY, clampPeriod: p => p,
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`,
  getCalMonth: () => '2026-12', setCalMonth: () => {}, getHoraShow: () => 8,
  getChartSel: () => null, setMonthSlide: () => {},
  shiftPeriod: (p, d) => d > 0 ? M.nextPeriod(p) : M.prevPeriod(p),
  dayCell: d => `<button class="day">${Number(d.slice(8))}</button>`,
  prefs: {}, corrupt: {}, safeGet: () => null,
  syncStatusText: () => '', syncClient: { session: null },
  localHolidayEntries: () => [], readHistory: () => [], readErrorLog: () => [],
});
const finanzasHtml = st => createViewFinanzas({ ...base(st),
  categorySummaryRows: () => [], freqLabel: () => '',
  fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
  monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: inner => inner, getFinShow: () => 120,
  getFinFiltersOpen: () => false }).renderFinanzas();
// v195: índice + subpantallas con segmentados (Dinero/Turnos/Apariencia).
const ajustesHtml = st => ['dinero', 'turnos', 'apariencia']
  .map(sub => createViewAjustes({ ...base(st), getSubView: () => sub }).renderAjustes()).join('');
const count = (html, needle) => html.split(needle).length - 1;
const headings = html => [...html.matchAll(/<h([1-6])[^>]*>([^<]*)/g)]
  .map(m => [Number(m[1]), m[2].trim()]);

test('v194 · 1: mínimo 12px en celdas, etiquetas de gráfico y «media €/día»', () => {
  // Celda del calendario: suelo de 12px, acotado por ancho por arriba
  // para que con texto grande no se corte el € (v180/v190).
  assert.match(ios, /\.day \.meta\{font-size:max\(12px,min\(\.75rem,3\.2vw\)\)/);
  assert.doesNotMatch(ios, /\.day \.meta\.amt\{font-size:min\(\.72rem,2\.9vw\)/);
  assert.doesNotMatch(ios, /font-size:0\.6875rem/);
  // Etiquetas del gráfico anual: suelo de 12px.
  assert.match(ios, /\.bars:not\(\.weeks\) \.bar-col \.lab\{font-size:max\(12px,min\(\.75rem,3\.4vw\)\)/);
  assert.doesNotMatch(ios + styles, /\.lab\{font-size:(?:min\()?\.625rem/);
  // «media X €/día» de Este mes: el <small> no hereda el 0,83em del navegador.
  assert.match(ios + styles, /\.home-month-stats small\{[^}]*font-size:max\(12px/);
});

test('v194 · 1: un solo dato por celda; el resto va en el aria-label y la hoja de día', () => {
  const st = seed();
  st.shifts = [{ id: 's1', date: '2026-12-10', type: 'trabajado', start: '09:00', end: '17:00' },
    { id: 's2', date: '2026-12-12', type: 'libre' }];
  M.upsertBote(st, { date: '2026-12-10', amountCents: 5860, status: 'cobrado', method: 'efectivo' });
  const view = createViewHoy({ ...base(st), save: () => true, toast: () => {},
    setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {},
    openDaySheet: () => {}, swipeRow: inner => inner, syncAlertState: () => ({}) });
  const worked = view.dayCell('2026-12-10');
  assert.equal(count(worked, 'class="meta'), 1, worked);
  assert.match(worked, /58,60€/);
  assert.doesNotMatch(worked, />8 h</);
  assert.match(worked, /aria-label="[^"]*turno 09:00 a 17:00[^"]*bote 58,60/);
  const libre = view.dayCell('2026-12-12');
  assert.equal(count(libre, 'class="meta'), 1, libre);
  assert.match(libre, />Lib\.</);
});

test('v194 · 2: objetivos táctiles ≥44 (segmentados, barras, celdas a 320)', () => {
  // La regla que manda (ios.css, sin @layer) ya no baja el segmentado a 32.
  assert.doesNotMatch(ios, /\.segmented button\{min-height:32px/);
  assert.match(ios, /\.segmented button\{min-height:44px/);
  // Barras del gráfico anual: zona táctil ampliada con pseudo-elemento
  // (12 columnas no caben a 44px reales en 320) y contenedor con aire
  // para que el pseudo de los extremos no se recorte.
  assert.match(ios, /\.bars:not\(\.weeks\) \.bar-col::after\{[^}]*inset:0 -12px/);
  assert.match(ios, /\.bars:not\(\.weeks\)\{[^}]*padding-inline:12px[^}]*margin-inline:-12px/);
  // Celdas de día y tira semanal: a ≤340 la tarjeta va a sangre para
  // que cada celda mida ≥44px reales (7×44=308 ≤ 320).
  assert.match(ios, /@media \(max-width:340px\)\{[^}]*\.cal-card\{margin-inline:-8px/);
  assert.match(ios, /@media \(max-width:340px\)\{[\s\S]*?\.work-strip\{margin-inline:-8px/);
});

test('v194 · 3: blanco sobre el azul de botón ≥4,5:1 también en oscuro', () => {
  const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const f = v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const ratioWhite = hex => 1.05 / (lum(hex) + .05);
  for (const [theme, block] of [['oscuro', ios.match(/:root\{[^}]*\}/)[0]],
      ['claro', ios.match(/html\[data-theme="light"\]\{[^}]*\}/)[0]]]) {
    const fill = block.match(/--ios-fill:(#[0-9a-f]{6})/i)[1];
    assert.ok(ratioWhite(fill) >= 4.5,
      `blanco sobre --ios-fill ${fill} en ${theme}: ${ratioWhite(fill).toFixed(2)}:1`);
  }
  // El medidor E2E ya no exime el blanco sobre #0a84ff.
  assert.doesNotMatch(read('tests/e2e/contrast.mjs'), /0a84ff/);
});

test('v194 · 4: jerarquía de encabezados sin saltos y un único «Dinero»', () => {
  const fin = headings(finanzasHtml(seed()));
  assert.equal(fin[0][0], 1, JSON.stringify(fin));
  for (let i = 1; i < fin.length; i++)
    assert.ok(fin[i][0] <= fin[i - 1][0] + 1,
      `salto H${fin[i - 1][0]}→H${fin[i][0]} en «${fin[i][1]}»`);
  assert.doesNotMatch(finanzasHtml(seed()), /<h3>/);
  const aj = ajustesHtml(seed());
  assert.equal(count(aj, '<h2>Dinero</h2>'), 1, 'un solo grupo Dinero');
  // El grupo fusionado conserva enlaces y ajustes, en su sitio de siempre.
  for (const t of ['Cuentas', 'Presupuestos', 'Categorías', 'Salario (opcional)',
    '«Puedes gastar» mira hasta', 'El bote cuenta como ingreso'])
    assert.ok(aj.includes(t), `falta «${t}» en Ajustes`);
  assert.ok(aj.indexOf('<h2>Dinero</h2>') < aj.indexOf('<h2>Turnos y bote</h2>'));
});

test('v194 · 5: segmentados de Ajustes y Finanzas exponen su estado', () => {
  for (const [name, html] of [['Ajustes', ajustesHtml(seed())],
      ['Finanzas', finanzasHtml(seed())]]) {
    const segs = [...html.matchAll(/<div class="segmented[^"]*"[^>]*>([\s\S]*?)<\/div>/g)];
    assert.ok(segs.length, `${name}: hay segmentados`);
    for (const [whole, inner] of segs) {
      assert.match(whole, /role="group" aria-label="[^"]+"/, `${name}: grupo con nombre`);
      for (const btn of inner.matchAll(/<button[^>]*>/g)) {
        const active = /class="[^"]*active/.test(btn[0]);
        assert.match(btn[0], new RegExp(`aria-pressed="${active}"`),
          `${name}: ${btn[0]}`);
      }
    }
  }
});

test('v194 · 6: hay test e2e de nombres accesibles en elementos visibles', () => {
  const e2e = read('tests/e2e/aine.e2e.mjs');
  assert.match(e2e, /v194 nombres accesibles/);
  assert.match(e2e, /checkVisibility/);
});

test('v194 · versión aine-v194 en constants y sw', () => {
  // v195 (fase 3) sustituye a la v194 de la fase 2.
  assert.match(read('constants.js'), /VERSION = 'aine-v195'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v195'/);
});
