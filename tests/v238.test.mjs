import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Vuelve a ponerle el círculo al trisquel y
// cambia el azul por el rojo» (v238); v239 lo pasa a silver.
// Círculo silver con trisquel oscuro
// (como el de v218, adaptado a la barra con etiquetas: 40px con
// márgenes negativos para que la etiqueta siga alineada) y tonos
// silver en indicador, icono activo y ripple, oscuro y claro.
// Iconos fijos de v237 intactos: ni .fill ni cambio de grosor.
test('v238/v239 círculo al trisquel y barra silver, sin azul ni rojo', () => {
  const ios = read('ios.css');
  // Círculo del trisquel: silver, trisquel oscuro siempre.
  assert.match(ios, /#tabbar \.tab\.add>\.ico\{width:40px;height:40px;margin:-4px 0;border-radius:50%;background:linear-gradient\(135deg,rgb\(241,243,244\),rgb\(192,192,192\) 55%,rgb\(218,220,224\)\);color:rgb\(32,33,36\)/);
  assert.match(ios, /#tabbar \.tab\.add\.active \.ico,#tabbar \.tab\.add\.focused \.ico\{transform:none;color:rgb\(32,33,36\)\}/);
  // Indicador e icono activo en silver (oscuro y claro).
  assert.match(ios, /#tabbar \.pill-bg\{top:8px;height:32px;background:rgb\(95,99,104\)/);
  assert.match(ios, /#tabbar\.dragging \.pill-bg\{height:32px;top:8px;border-radius:16px;background:rgb\(95,99,104\)/);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.pill-bg\{background:rgb\(95,99,104\)/);
  assert.match(ios, /#tabbar \.tab\.active \.ico\{transform:none;color:rgb\(255,255,255\)\}/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.pill-bg\{background:rgb\(218,220,224\)/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.tab\.active \.ico\{color:rgb\(32,33,36\)\}/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.tab\.focused\{color:rgb\(32,33,36\)\}/);
  // Ripple en silver.
  assert.match(ios, /#tabbar \.ripple\{position:absolute;border-radius:50%;background:rgb\(218,220,224\)/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.ripple\{background:rgb\(95,99,104\)\}/);
  // Ni rastro del azul anterior en la barra.
  assert.doesNotMatch(ios, /rgb\(0,74,119\)|rgb\(194,231,255\)|rgb\(0,29,53\)/);
});

test('v238 versión aine-v239', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v239'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v239'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v239$/m);
});
