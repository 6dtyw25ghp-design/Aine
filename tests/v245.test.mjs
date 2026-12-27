import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): en v244 la barra sigue sin estar como la de
// YouTube o no va fluida. Medida fina de su captura (515×1120,
// escalada a 402pt): cápsula inset ~21, alto ~51, pastilla ancha
// (~80×39, casi todo el segmento) y cristal que deja ver el
// contenido. La nuestra era inset 16, alto 56 y pastilla estrecha
// 64×48: por eso no se parecía. Fluidez: blur 28px sobre toda la
// cápsula obliga a Safari a repintar el cristal cada frame y el
// muelle (k=340) tardaba ~0,45s en asentarse.
test('v245 barra YouTube: cápsula baja, pastilla ancha, cristal ligero', () => {
  const css = read('ios.css');
  assert.match(css, /#tabbar\{left:max\(20px[^}]*min-height:52px;border-radius:26px[^}]*background:rgba\(15,15,15,\.48\)[^}]*backdrop-filter:blur\(18px\) saturate\(160%\)/);
  assert.match(css, /#tabbar \.tabs\{min-height:52px;height:52px/);
  assert.match(css, /#tabbar \.tab\{[^}]*min-height:52px/);
  assert.match(css, /#tabbar \.pill-bg\{top:6px;height:40px[^}]*border-radius:20px[^}]*transition:none\}/);
  assert.match(css, /html\[data-theme="light"\] #tabbar\{background:rgba\(248,248,248,\.55\)/);
  assert.match(css, /html:not\(\[data-theme="light"\]\) #tabbar\{background:rgba\(15,15,15,\.48\);background-color:rgba\(15,15,15,\.48\)\}/);
  assert.doesNotMatch(css, /blur\(28px\)/);
  const g = read('gestures.js');
  // Pastilla ancha tipo YouTube: segmento + 4, centrada (v240) y
  // con el borde interior a ~1px en Hoy/Ajustes.
  assert.match(g, /pw: bw \/ TABS\.length \+ 4/);
  // Muelle más firme: asentamiento corto, sin flotar.
  assert.match(g, /const k = 380, c = 2 \* 0\.92 \* Math\.sqrt\(k\)/);
});

test('v245 versión aine-v290', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v290'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v290'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v290$/m);
});
