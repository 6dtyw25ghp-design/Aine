import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Que los iconos de la barra no cambien cuando
// estén seleccionados». Solo cambian el indicador pastilla y el
// color: mismo icono outline siempre (sin crossfade a .fill), mismo
// grosor de trazo y sin escala. Trisquel intacto.
test('v237 iconos de barra fijos: solo indicador y color', () => {
  const g = read('gestures.js');
  assert.doesNotMatch(g, /icoFill/);
  assert.doesNotMatch(g, /ico-stack/);
  for (const line of [
    "hoy: { label: 'Hoy', ico: 'homeFill' }",
    "calendario: { label: 'Calendario', ico: 'calendar' }",
    "anadir: { label: 'Añadir', ico: 'trisquel' }",
    "finanzas: { label: 'Finanzas', ico: 'card' }",
    "ajustes: { label: 'Ajustes', ico: 'sliders' }",
  ]) assert.ok(g.includes(line), line);
  const ios = read('ios.css');
  assert.doesNotMatch(ios, /ico-stack/);
  // Mismo grosor activa que en reposo (1.8): ni 1.7 ni 1.4.
  assert.match(ios, /#tabbar \.tab \.svg-ico\{width:26px;height:26px;stroke-width:1\.7\}/);
  assert.doesNotMatch(ios, /#tabbar \.tab\.active \.svg-ico[^{]*\{stroke-width:(?!1\.7\})/);
  assert.match(ios, /#tabbar \.tab\.add \.svg-ico\{width:18px;height:18px;stroke-width:1\.6\}/);
  assert.match(ios, /#tabbar \.tab\.add\.active \.svg-ico,#tabbar \.tab\.add\.focused \.svg-ico\{stroke-width:1\.6\}/);
  // Lo que sí marca la activa: indicador pastilla y color.
  assert.match(ios, /#tabbar \.pill-bg\{top:4px;height:48px/);
  assert.match(ios, /#tabbar \.tab\.active \.ico\{transform:none;color:rgb\(255,255,255\)\}/);
  assert.match(g, /paintTabs/);
});

test('v237 versión aine-v244', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v244'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v244'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v244$/m);
});
