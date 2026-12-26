import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Mismo iconos que iOS». La barra sigue siendo
// la cápsula YouTube de v245, pero los glifos pasan a los de iOS
// (SF Symbols en contorno): house, calendar, creditcard y
// slider.horizontal.3, fijos al seleccionarse (v237: solo cambian
// pastilla y color). Fuera la casa maciza de YouTube (v243) y los
// puntos del calendario. Trisquel intacto en su círculo.
test('v246 iconos de barra como iOS (SF en contorno), trisquel intacto', () => {
  const g = read('gestures.js'), u = read('util.js'), css = read('ios.css');
  for (const line of [
    "hoy: { label: 'Hoy', ico: 'home' }",
    "calendario: { label: 'Calendario', ico: 'calendar' }",
    "anadir: { label: 'Añadir', ico: 'trisquel' }",
    "finanzas: { label: 'Finanzas', ico: 'card' }",
    "ajustes: { label: 'Ajustes', ico: 'sliders' }",
  ]) assert.ok(g.includes(line), line);
  assert.doesNotMatch(g, /homeFill/);
  // house SF: tejado, paredes y puerta en contorno, sin macizo.
  assert.match(u, /home: '<path d="M3\.6 10\.8 12 3\.4l8\.4 7\.4"\/>/);
  // calendar SF: caja con colgadores y banda, sin puntos de día.
  const cal = /calendar: '([^']*)'/.exec(u)[1];
  assert.doesNotMatch(cal, /circle/);
  assert.match(cal, /rect x="3\.2" y="5" width="17\.6" height="15\.8"/);
  // creditcard y slider.horizontal.3 SF en contorno.
  assert.match(u, /card: '<rect x="2\.8" y="5\.2" width="18\.4" height="13\.6" rx="2\.8"\/><path d="M2\.8 9\.6h18\.4"\/>/);
  assert.match(u, /sliders: '<path d="M3\.6 6\.4h9M17\.6 6\.4h2\.8"\/><circle cx="15\.1" cy="6\.4" r="2\.5"\/>/);
  // Trisquel intacto, byte a byte en su arranque.
  assert.match(u, /trisquel: '<path d="M15\.01 10\.29C14\.72 10\.41/);
  // Trazo SF regular/medio, mismo en reposo y activa (v237).
  assert.match(css, /#tabbar \.tab \.svg-ico\{width:26px;height:26px;stroke-width:1\.8\}/);
  assert.match(css, /#tabbar \.tab\.active \.svg-ico,#tabbar \.tab\.focused \.svg-ico\{stroke-width:1\.8\}/);
  // Barra YouTube de v245 intacta: cápsula, cristal y pastilla.
  assert.match(css, /#tabbar\{left:max\(20px[^}]*min-height:52px;border-radius:26px[^}]*background:rgba\(15,15,15,\.48\)/);
  assert.match(css, /#tabbar \.pill-bg\{top:6px;height:40px/);
});

test('v246 versión aine-v269', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v269'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v269'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v269$/m);
});
