import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22, captura): «Calendario se corta cuando está
// seleccionado». La etiqueta activa va en semibold y «Calendario»
// a 12px con letter-spacing supera el ancho de su pestaña
// (~74px a 402, ~71,6 a 390) en Safari; el overflow:hidden de
// .tab la recorta por ambos lados. La etiqueta debe acotarse por
// ancho de pantalla con margen, sin letter-spacing que la ensanche.
test('v241 etiqueta acotada, sustituida en v242 por sin nombres', () => {
  // v242 (Adri, barra YouTube sin nombres): ya no hay etiqueta que
  // se corte; el nombre queda en aria-label.
  const css = read('ios.css'), g = read('gestures.js');
  assert.doesNotMatch(css, /#tabbar \.tab-label\{/);
  assert.doesNotMatch(g, /class="tab-label"/);
  assert.match(g, /Pulsación larga: bote de hoy/); // v261: Añadir lo anuncia
});

test('v241 versión aine-v266', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v266'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v266'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v266$/m);
});
