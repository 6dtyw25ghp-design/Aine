import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): la barra de YouTube de su captura está un poco
// más arriba y es un poco translúcida; dejarla exactamente igual.
// Medida sobre la captura (515×1120): borde inferior de la cápsula a
// ~42px del borde de pantalla, que escalado a 390–402pt son ~32px.
// El cristal deja ver el contenido: alfa .55 en oscuro (antes .78).
test('v244 barra YouTube: 32px sobre el borde y cristal translúcido', () => {
  const css = read('ios.css');
  assert.match(css, /#tabbar\{[^}]*bottom:max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)[^}]*background:rgba\(15,15,15,\.48\)[^}]*backdrop-filter:blur\(18px\) saturate\(160%\)/);
  assert.match(css, /@supports \(height:100dvh\)\{#tabbar\{top:100dvh;bottom:auto;transform:translateY\(calc\(-100% - max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)\)\) translateZ\(0\)\}\}/);
  assert.match(css, /html\[data-theme="light"\] #tabbar\{background:rgba\(248,248,248,\.55\)/);
  assert.match(css, /html:not\(\[data-theme="light"\]\) #tabbar\{background:rgba\(15,15,15,\.48\);background-color:rgba\(15,15,15,\.48\)\}/);
  assert.doesNotMatch(css, /rgba\(18,18,18,\.78\)/);
});

test('v244 versión aine-v250', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v250'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v250'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v250$/m);
});
