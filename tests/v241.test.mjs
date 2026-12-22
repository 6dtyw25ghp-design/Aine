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
test('v241 etiqueta de la barra acotada para que Calendario quepa entera', () => {
  const css = read('ios.css');
  const m = css.match(/#tabbar \.tab-label\{([^}]*)\}/);
  assert.ok(m, 'regla .tab-label presente');
  assert.match(m[1], /font-size:clamp\(8\.5px,2\.65vw,11px\)/);
  assert.match(m[1], /letter-spacing:0/);
  // A 390/402 el tamaño resultante deja margen frente al ancho de
  // pestaña: «Calendario» semibold ≈ 6,2em.
  for (const [vw, tab] of [[320, 58.4], [390, 71.6], [402, 74], [430, 79.6]]) {
    const fs = Math.min(11, Math.max(8.5, vw * 0.0265));
    assert.ok(fs * 6.2 < tab - 2, `${vw}px: ${fs}px no cabe en ${tab}px`);
  }
});

test('v241 versión aine-v241', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v241'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v241'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v241$/m);
});
