import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Puedes hacerla exactamente igual?» a la barra
// de YouTube de su captura. Medida sobre la captura (515×1120,
// escala a 390pt): cápsula inset ~16, alto ~56, radio completo,
// cristal negro translúcido con borde claro, pastilla gris ocupando
// casi todo el alto, iconos blancos ~26 (casa maciza, resto trazo),
// Añadir como círculo de trazo con el trisquel dentro. Cinco
// pestañas nuestras: la pastilla se estrecha a su segmento.
test('v243 barra YouTube exacta: cristal, medidas e iconos', () => {
  const css = read('ios.css'), g = read('gestures.js');
  assert.match(css, /#tabbar\{left:max\(20px,env\(safe-area-inset-left\)\);right:max\(20px,env\(safe-area-inset-right\)\)[^}]*min-height:52px;border-radius:26px[^}]*background:rgba\(15,15,15,\.48\)[^}]*backdrop-filter:blur\(18px\) saturate\(160%\)[^}]*border:0;overflow:hidden;box-shadow:inset 0 0 0 1px rgba\(255,255,255,\.16\)/);
  assert.match(css, /#tabbar \.tabs\{min-height:52px;height:52px;padding:0 4px\}/);
  assert.match(css, /#tabbar \.tab\{[^}]*color:rgb\(255,255,255\)[^}]*min-height:52px/);
  assert.match(css, /#tabbar \.tab \.svg-ico\{width:26px;height:26px;stroke-width:1\.8\}/);
  assert.match(css, /#tabbar \.pill-bg\{top:6px;height:40px;background:rgba\(255,255,255,\.20\);border-radius:20px/);
  assert.match(css, /#tabbar\.dragging \.pill-bg\{height:40px;top:6px;border-radius:20px;background:rgba\(255,255,255,\.20\)/);
  // Añadir: círculo de trazo tipo «+» de YouTube, trisquel blanco.
  assert.match(css, /#tabbar \.tab\.add>\.ico\{width:28px;height:28px;margin:0;border-radius:50%;background:transparent;color:rgb\(255,255,255\);box-shadow:none;border:2px solid currentColor\}/);
  assert.match(css, /#tabbar \.tab\.add \.svg-ico\{width:18px;height:18px;stroke-width:1\.6\}/);
  assert.doesNotMatch(css, /linear-gradient\(135deg,rgb\(241,243,244\)/);
  // Casa siempre igual (v237); desde v246 house SF en contorno, ya no maciza YouTube.
  assert.match(g, /hoy: \{ label: 'Hoy', ico: 'home' \}/);
  assert.doesNotMatch(g, /class="tab-label"/);
});

test('v243 versión aine-v256', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v256'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v256'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v256$/m);
});
