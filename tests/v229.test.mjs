import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Captura de Adri (2026-12-21, texto grande): los chips de «Tipo»
// salían enormes y desiguales (4 + 2 según el largo de la palabra,
// con el padding asimétrico de los chips de categoría). Deben ser
// una rejilla 3×2 de celdas iguales, con la letra acotada por ancho
// de pantalla para que «Vacaciones» quepa sin recorte a 320-430.
test('v229 Tipo: rejilla 3×2 uniforme con letra acotada por ancho', () => {
  const css = read('styles.css');
  assert.match(css, /#s-types\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\);grid-auto-rows:1fr;gap:8px\}/);
  assert.match(css, /#s-types \.chip\{width:100%;min-width:0;min-height:48px;padding:0 6px;justify-content:center;white-space:nowrap;font-size:clamp\(12px,4\.1vw,17px\)\}/);
});

test('v229 versión aine-v231', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v231'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v231'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v231$/m);
});
