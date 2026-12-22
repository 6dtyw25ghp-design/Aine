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
  assert.match(css, /#tabbar\{left:max\(16px,env\(safe-area-inset-left\)\);right:max\(16px,env\(safe-area-inset-right\)\)[^}]*min-height:56px;border-radius:28px[^}]*background:rgba\(18,18,18,\.78\)[^}]*backdrop-filter:blur\(24px\) saturate\(160%\)[^}]*border:0;overflow:hidden;box-shadow:inset 0 0 0 1px rgba\(255,255,255,\.16\)/);
  assert.match(css, /#tabbar \.tabs\{min-height:56px;height:56px;padding:0 4px\}/);
  assert.match(css, /#tabbar \.tab\{[^}]*color:rgb\(255,255,255\)[^}]*min-height:56px/);
  assert.match(css, /#tabbar \.tab \.svg-ico\{width:26px;height:26px;stroke-width:1\.7\}/);
  assert.match(css, /#tabbar \.pill-bg\{top:4px;height:48px;background:rgba\(255,255,255,\.18\);border-radius:24px/);
  assert.match(css, /#tabbar\.dragging \.pill-bg\{height:48px;top:4px;border-radius:24px;background:rgba\(255,255,255,\.18\)/);
  // Añadir: círculo de trazo tipo «+» de YouTube, trisquel blanco.
  assert.match(css, /#tabbar \.tab\.add>\.ico\{width:28px;height:28px;margin:0;border-radius:50%;background:transparent;color:rgb\(255,255,255\);box-shadow:none;border:2px solid currentColor\}/);
  assert.match(css, /#tabbar \.tab\.add \.svg-ico\{width:18px;height:18px;stroke-width:1\.6\}/);
  assert.doesNotMatch(css, /linear-gradient\(135deg,rgb\(241,243,244\)/);
  // Casa maciza siempre (no cambia al seleccionarse, v237).
  assert.match(g, /hoy: \{ label: 'Hoy', ico: 'homeFill' \}/);
  assert.doesNotMatch(g, /class="tab-label"/);
});

test('v243 versión aine-v243', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v243'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v243'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v243$/m);
});
