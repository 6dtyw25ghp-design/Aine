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
  assert.match(ios, /#tabbar \.tab\.add>\.ico\{width:40px;height:40px;margin:-4px 0;border-radius:50%;background:linear-gradient\(135deg,rgb\(241,243,244\),rgb\(192,192,192\) 55%,rgb\(218,220,224\)\);color:rgb\(32,33,36\)/);
  assert.match(ios, /#tabbar \.tab\.add\.active \.ico,#tabbar \.tab\.add\.focused \.ico\{transform:none;color:rgb\(32,33,36\)\}/);
  assert.match(ios, /#tabbar \.pill-bg\{top:8px;height:32px;background:rgb\(95,99,104\)/);
  assert.match(ios, /#tabbar\.dragging \.pill-bg\{height:32px;top:8px;border-radius:16px;background:rgb\(95,99,104\)/);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.pill-bg\{background:rgb\(95,99,104\)/);
  assert.match(ios, /#tabbar \.tab\.active \.ico\{transform:none;color:rgb\(255,255,255\)\}/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.pill-bg\{background:rgb\(218,220,224\)/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.tab\.active \.ico\{color:rgb\(32,33,36\)\}/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.tab\.focused\{color:rgb\(32,33,36\)\}/);
  assert.match(ios, /#tabbar \.ripple\{position:absolute;border-radius:50%;background:rgb\(218,220,224\)/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.ripple\{background:rgb\(95,99,104\)\}/);
  assert.doesNotMatch(ios, /rgb\(179,38,30\)|rgb\(147,0,10\)|rgb\(255,218,214\)|rgb\(65,0,2\)/);
});

test('v239 versión aine-v241', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v241'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v241'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v241$/m);
});
