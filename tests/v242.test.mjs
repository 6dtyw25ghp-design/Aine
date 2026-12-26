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
  assert.match(g, /Pulsación larga: bote de hoy/); // v261: Añadir lo anuncia
  assert.doesNotMatch(g, /rip\.className = 'ripple'/);
  assert.match(css, /#tabbar\{[^}]*min-height:52px;border-radius:26px/);
  assert.match(css, /#tabbar \.tabs\{min-height:52px;height:52px/);
  assert.match(css, /#tabbar \.tab\{[^}]*justify-content:center[^}]*min-height:52px;padding:0/);
  assert.match(css, /#tabbar \.tab \.svg-ico\{width:26px;height:26px/);
  assert.match(css, /#tabbar \.pill-bg\{top:6px;height:40px/);
  assert.match(css, /#tabbar \.tab\.add>\.ico\{width:28px;height:28px;margin:0;border-radius:50%;background:transparent/);
  assert.doesNotMatch(css, /#tabbar \.tab-label\{/);
});

test('v242 versión aine-v271', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v271'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v271'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v271$/m);
});
