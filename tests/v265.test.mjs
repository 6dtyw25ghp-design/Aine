// v265 (Adri «Rediseña y arregla todo», punto 4): estados vacíos y
// búsqueda cuidados — salida útil sin duplicar el botón +.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v265-1 · búsqueda sin resultados ofrece sugerencias tocables', () => {
  const s = src('sheets-misc.js');
  assert.match(s, /search-suggest/);
  assert.match(s, /data-suggest="bote"/);
  assert.match(s, /data-suggest="vacaciones"/);
  assert.match(s, /querySelectorAll\('\[data-suggest\]'\)/);
});

test('v265-2 · Hoy: mes sin datos lo dice sin botones duplicados', () => {
  const hoy = src('view-hoy.js');
  assert.match(hoy, /Este mes aún está en blanco/);
  assert.doesNotMatch(hoy, /home-month-empty[^<]*<button/);
});

test('v265-3 · vacíos con mismo lenguaje visual', () => {
  const css = src('ios.css');
  const block = css.slice(css.indexOf('v265'));
  assert.match(block, /\.empty\{[^}]*text-align:center/);
  assert.match(block, /\.search-suggest\{[^}]*min-height:44px/);
});

test('v265-4 · versión aine-v277', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v277'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v277$/m);
});
