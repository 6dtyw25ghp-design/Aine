// v254 · Correcciones iPhone texto grande (Adri, 2026-12-23).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const M = await import('../model.js');
const { createViewCalendario } = await import('../view-calendario.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-23';
function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-10-01'; a.openingCents = 100000; });
  return st;
}
function weekHtml(st) {
  return createViewCalendario({ getState: () => st, render: () => {}, openSheet: () => {},
    closeSheet: () => {}, field: (l, c) => `<label>${l}${c}</label>`,
    header: t => `<header><h1>${t}</h1></header>`, holidaysForYear: () => [],
    vacMode: () => 'naturales', vacUsedCount: () => 0, today: () => TODAY,
    clampPeriod: p => p, dias: n => `${n} días`, getCalMonth: () => '2026-12',
    setCalMonth: () => {}, getHoraShow: () => 12, getChartSel: () => null,
    setMonthSlide: () => {}, shiftPeriod: (p, d) => M.addPeriods(p, d),
    dayCell: d => `<span>${d}</span>`, getSubView: () => null,
    prefs: { calView: 'semana' }, holidayName: () => null,
    getCalWeek: () => '2026-12-21' }).renderCalendario();
}

test('v254-1 · fecha/hora nativas acotadas dentro de la hoja', () => {
  const css = src('ios.css');
  assert.match(css, /\.sheet input\[type="date"\],\.sheet input\[type="time"\]\{[^}]*display:block;[^}]*width:100%;[^}]*min-width:0;[^}]*max-width:100%;[^}]*font-size:max\(12px,min\(1rem,4\.6vw\)\)/);
  assert.match(css, /\.sheet \.grid2>\.field\{min-width:0\}/);
});

test('v254-2 · Semana: «Toca para marcar» solo en días sin marcar', () => {
  const st = seed();
  st.shifts.push({ id: 's1', date: '2026-12-21', type: 'libre' });
  const html = weekHtml(st);
  const libre = html.split('data-date="2026-12-21"')[1].split('</button>')[0];
  assert.doesNotMatch(libre, /Toca para marcar/);
  const sinMarcar = html.split('data-date="2026-12-22"')[1].split('</button>')[0];
  assert.match(sinMarcar, /Toca para marcar el día/);
  assert.match(src('ios.css'), /\.week-day-row \.title,\.week-day-row \.detail\{display:block\}/);
});

test('v254-3 · Movimientos: el nombre usa todo el ancho de la fila', () => {
  const css = src('ios.css');
  assert.match(css, /\.movement-main\{display:grid;grid-template-columns:32px minmax\(0,1fr\) auto;/);
  assert.match(css, /\.movement-main \.title\{grid-column:2\/4;grid-row:1;/);
  assert.match(css, /\.movement-main \.detail\{grid-column:2\/4;grid-row:2;/);
  assert.match(css, /\.movement-main \.amount\{grid-column:3;grid-row:3;/);
});

test('v254-4 · separadores visibles, aire de Copiar semana (v255: encima, al final) y Buscar sin corte', () => {
  const css = src('ios.css');
  assert.match(css, /--hairline:rgba\(255,255,255,\.24\)/);
  assert.match(css, /--hairline:rgba\(60,60,67,\.32\)/);
  // v255: el botón pasó al final de la lista; el aire de 12px va encima.
  assert.match(css, /\[data-action="copy-week"\]\{margin-top:12px\}/);
  assert.match(css, /\.search-input:focus-visible\{outline:none;box-shadow:inset 0 0 0 2px var\(--silver\)\}/);
});

test('v254 · versión y caché aine-v280', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v282'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v282'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v282$/m);
});
