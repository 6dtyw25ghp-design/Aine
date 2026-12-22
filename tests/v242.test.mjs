import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): barra flotante tipo YouTube, sin nombres,
// como su captura. Interpretación: cápsula flotante opaca de 64px,
// solo iconos iOS fijos centrados, indicador pastilla tras el
// activo viajando con el muelle de siempre, sin ripple Material y
// Añadir conservando el círculo silver con el trisquel oscuro.
// Los nombres siguen en aria-label.
test('v242 barra YouTube flotante sin nombres, trisquel silver', () => {
  const css = read('ios.css'), g = read('gestures.js');
  assert.doesNotMatch(g, /class="tab-label"/);
  assert.match(g, /aria-label="\$\{esc\(t\.label\)\}"/);
  assert.doesNotMatch(g, /rip\.className = 'ripple'/);
  assert.match(css, /#tabbar\{[^}]*min-height:64px;border-radius:32px/);
  assert.match(css, /#tabbar \.tabs\{min-height:64px;height:64px/);
  assert.match(css, /#tabbar \.tab\{[^}]*justify-content:center[^}]*min-height:64px;padding:0/);
  assert.match(css, /#tabbar \.tab \.svg-ico\{width:28px;height:28px/);
  assert.match(css, /#tabbar \.pill-bg\{top:10px;height:44px/);
  assert.match(css, /#tabbar \.tab\.add>\.ico\{width:40px;height:40px;margin:0;border-radius:50%;background:linear-gradient\(135deg,rgb\(241,243,244\),rgb\(192,192,192\) 55%,rgb\(218,220,224\)\)/);
  assert.doesNotMatch(css, /#tabbar \.tab-label\{/);
});

test('v242 versión aine-v242', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v242'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v242'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v242$/m);
});
