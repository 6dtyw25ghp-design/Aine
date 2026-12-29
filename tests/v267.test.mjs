// v267 (Adri «Añade esa pasada de diseño»): sistema visual único —
// ritmo/tokens, cifras tabulares con decimales héroe menores, color
// con significado, iconos mismo trazo, micro-respuesta y gráficos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v267-1 · tokens compartidos y ritmo único', () => {
  const css = src('ios.css');
  const block = css.slice(css.indexOf('v267'));
  assert.match(block, /html\{[^}]*--card:var\(--surface\)[^}]*--radius-card:20px/); // v298 --page-pad muerto fuera);
  assert.match(block, /#app \.card\{[^}]*border-radius:var\(--radius-card\)/);
});

test('v267-2 · cifras tabulares y decimales héroe un pelo menores', () => {
  const css = src('ios.css');
  const block = css.slice(css.indexOf('v267'));
  assert.match(block, /\.amount,\.fin-tile-value,\.fvalue\{[^}]*font-variant-numeric:tabular-nums/);
  assert.match(block, /\.hero-cents\{[^}]*font-size:\.62em/);
  const hoy = src('view-hoy.js');
  assert.match(hoy, /hero-cents/);
  assert.match(hoy, /aria-label="\$\{esc\(aria\)\}/); // valor accesible entero
});

test('v267-3 · color con significado, trazo único y micro-respuesta', () => {
  const css = src('ios.css');
  const block = css.slice(css.indexOf('v267'));
  assert.match(block, /#app \.pos\{color:var\(--ok\)\}/);
  assert.match(block, /#app \.neg\{color:var\(--danger\)\}/);
  assert.match(block, /\.card \.svg-ico,\.sheet \.svg-ico\{stroke-width:2\}/);
  assert.match(block, /button\.card:active,\.set-link:active\{opacity:\.72\}/); // v298 press iOS sin encoger
  assert.match(block, /prefers-reduced-motion:reduce\)\{button\.card:active/);
  assert.match(block, /#app \.fin-chart-bar\{[^}]*border-radius:6px 6px 0 0/);
});

test('v267-4 · versión aine-v301', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v314'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v314$/m);
});
