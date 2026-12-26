import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Ponle un color silver». Sustituye el rojo de
// v238 por silver en círculo del trisquel, indicador, icono activo
// y ripple. El trisquel va oscuro sobre silver para contraste
// (blanco sobre silver no se leería); forma intacta.
test('v239 barra silver, círculo trisquel silver, sin rojo', () => {
  const ios = read('ios.css');
  assert.match(ios, /#tabbar \.tab\.add>\.ico\{width:28px;height:28px;margin:0;border-radius:50%;background:transparent;color:rgb\(255,255,255\)/);
  assert.match(ios, /#tabbar \.tab\.add\.active \.ico,#tabbar \.tab\.add\.focused \.ico\{transform:none;color:rgb\(255,255,255\)\}/);
  assert.match(ios, /#tabbar \.pill-bg\{top:6px;height:40px;background:rgba\(255,255,255,\.20\)/);
  assert.match(ios, /#tabbar\.dragging \.pill-bg\{height:40px;top:6px;border-radius:20px;background:rgba\(255,255,255,\.20\)/);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.pill-bg\{background:rgba\(255,255,255,\.20\)/);
  assert.match(ios, /#tabbar \.tab\.active \.ico\{transform:none;color:rgb\(255,255,255\)\}/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.pill-bg\{background:rgba\(0,0,0,\.08\)/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.tab\.active \.ico\{color:rgb\(15,15,15\)\}/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.tab\.focused\{color:rgb\(32,33,36\)\}/);
  assert.doesNotMatch(ios, /#tabbar \.ripple\{/); // v242 YouTube sin ripple
  assert.doesNotMatch(ios, /rgb\(179,38,30\)|rgb\(147,0,10\)|rgb\(255,218,214\)|rgb\(65,0,2\)/);
});

test('v239 versión aine-v282', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v282'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v282'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v282$/m);
});
