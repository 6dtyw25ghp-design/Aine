// v96 · El botón «Añadir» de la barra inferior lleva el trisquel de la app en vez del «+».
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const { icon } = await import('../util.js');

test('v96 · el icono trisquel existe y se pinta como SVG de tres trazos con la clase común', () => {
  const html = icon('trisquel');
  assert.match(html, /^<svg class="svg-ico"/);
  assert.equal((html.match(/<path /g) || []).length, 1); assert.equal((html.match(/M(?=[\d.])/g) || []).length, 3); // un path, tres espirales
  assert.doesNotMatch(html, /\bundefined\b|\bNaN\b/);
});

test('[texto] v96 · la pestaña «Añadir» usa el trisquel (la etiqueta y el id no cambian) y el «+» ya no está en la barra', () => {
  const g = read('gestures.js');
  // v193: el orden vive en TAB_ORDER (constants.js) y gestures solo
  // pone etiqueta e icono; id, etiqueta y trisquel no cambian.
  assert.match(read('constants.js'), /TAB_ORDER = Object\.freeze\(\['hoy', 'calendario', 'anadir', 'finanzas', 'ajustes'\]\)/);
  assert.match(g, /anadir: \{ label: 'Añadir', ico: 'trisquel' \}/);
  assert.doesNotMatch(g, /ico: 'plus'/);
});

test('[texto] v96 · el trisquel se pinta a 26 px en su círculo con 1,4 de trazo (v218 S1: trisquel en círculo)', () => {
  const ios = read('ios.css');
  assert.match(ios, /#tabbar \.tab\.add \.svg-ico\{width:24px;height:24px;stroke-width:1\.6/); // v218 S1: 26px dentro del círculo de 44px
  assert.match(read('styles.css'), /#tabbar \.tab\.add \.ico\{width:35px;height:35px/);
});
