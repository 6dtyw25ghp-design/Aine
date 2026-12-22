import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Vuelve a ponerle el círculo al trisquel y
// cambia el azul por el rojo». Círculo rojo con trisquel blanco
// (como el de v218, adaptado a la barra con etiquetas: 40px con
// márgenes negativos para que la etiqueta siga alineada) y tonos
// rojos en indicador, icono activo y ripple, oscuro y claro.
// Iconos fijos de v237 intactos: ni .fill ni cambio de grosor.
test('v238 círculo rojo al trisquel y barra en rojo, sin azul', () => {
  const ios = read('ios.css');
  // Círculo del trisquel: rojo sólido, trisquel blanco siempre.
  assert.match(ios, /#tabbar \.tab\.add>\.ico\{width:40px;height:40px;margin:-4px 0;border-radius:50%;background:rgb\(179,38,30\);color:rgb\(255,255,255\)/);
  assert.match(ios, /#tabbar \.tab\.add\.active \.ico,#tabbar \.tab\.add\.focused \.ico\{transform:none;color:rgb\(255,255,255\)\}/);
  // Indicador e icono activo en rojo (oscuro y claro).
  assert.match(ios, /#tabbar \.pill-bg\{top:8px;height:32px;background:rgb\(147,0,10\)/);
  assert.match(ios, /#tabbar\.dragging \.pill-bg\{height:32px;top:8px;border-radius:16px;background:rgb\(147,0,10\)/);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.pill-bg\{background:rgb\(147,0,10\)/);
  assert.match(ios, /#tabbar \.tab\.active \.ico\{transform:none;color:rgb\(255,218,214\)\}/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.pill-bg\{background:rgb\(255,218,214\)/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.tab\.active \.ico\{color:rgb\(65,0,2\)\}/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.tab\.focused\{color:rgb\(65,0,2\)\}/);
  // Ripple en rojo.
  assert.match(ios, /#tabbar \.ripple\{position:absolute;border-radius:50%;background:rgb\(255,218,214\)/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.ripple\{background:rgb\(147,0,10\)\}/);
  // Ni rastro del azul anterior en la barra.
  assert.doesNotMatch(ios, /rgb\(0,74,119\)|rgb\(194,231,255\)|rgb\(0,29,53\)/);
});

test('v238 versión aine-v238', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v238'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v238'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v238$/m);
});
