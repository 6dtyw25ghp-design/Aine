// v276: ghosting push/pop (vídeo iPhone v275) + tiles Mi dinero tocables.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v276-1 · push/pop sin opacity de página entera; dim separado', () => {
  const g = src('gestures.js');
  const push = g.slice(g.indexOf('function createNavLayer')); // v292
  assert.doesNotMatch(push, /opacity: \.6/);
  assert.match(push, /push-dim/);
});

test('v276-2 · entrante y clon opacos a pantalla completa con misma geometría', () => {
  const css = src('ios.css');
  assert.match(css, /body\.nav-animating #app\{padding:0/);
  assert.match(css, /\.page\.push-in[^{]*\{[^}]*min-height:100dvh/);
  assert.match(css, /\.push-out-inner\{[^}]*max-width:672px/);
});

test('v276-3 · hoja arrastrada/cerrada sin opacity de la hoja', () => {
  const s = src('sheets.js');
  assert.doesNotMatch(s, /sheetEl\.style\.opacity = String\(Math\.max\(\.55/);
  assert.doesNotMatch(s, /opacity: Math\.max\(\.55, 1 - dy \/ 700\)/);
});

test('v276-4 · tiles Banco/Efectivo de Hoy abren ajustar saldo real', () => {
  const v = src('view-hoy.js');
  assert.match(v, /<button[^>]*class="fin-tile home-account-tile"[^>]*data-action="adjust"/);
  assert.match(v, /Ajustar saldo de \$\{esc\(a\.name\)\}/);
});

test('v276-5 · total de Mi dinero destacado con etiqueta e importe', () => {
  const v = src('view-hoy.js');
  assert.match(v, /home-total-label">Total</);
  assert.match(v, /home-total-value[^>]*>\$\{M\.fmtEUR\(total\)\}/);
  assert.match(src('ios.css'), /\.home-total-value\{[^}]*font-variant-numeric:tabular-nums/);
});

test('v276-6 · E2E cristal: regex escapada', () => {
  assert.doesNotMatch(src('tests/e2e/aine.e2e.mjs'), /\/blur\(18px\)\//);
});

test('v276: segmentado no parte «Oscuro/Sistema» con texto grande', () => {
  assert.match(src('ios.css'), /\.segmented button\{[^}]*white-space:nowrap/);
});

test('v276: sin fantasmas en contexto/press/plegable/toast/filas', () => {
  const css = src('styles.css'), ios = src('ios.css');
  assert.doesNotMatch(css, /@keyframes context-(in|out)\{[^}]*opacity/);
  assert.doesNotMatch(ios, /\.btn:active[^{]*\{[^}]*opacity/);
  assert.match(ios, /\.menu-item,\.set-row,\.row\{transition:/);
  assert.doesNotMatch(css, /details\.fold \.fold-body\{[^}]*animation:rise/);
  assert.doesNotMatch(src('toast.js'), /classList\.add\('leaving'\)/);
  assert.doesNotMatch(src('gestures.js'), /cubic-bezier\(\.28,1\.03/);
});
