import test from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
// Adri (2026-12-21): «Siguen estando mal las animaciones» y
// «simplifica no arregla animaciones». La animación de altura de
// v223 obliga a recalcular el layout de toda la página en cada
// frame (y el morph de la hoja igual): en su iPhone va mal.
// Simplificar = quitar, no pulir: plegables y cambio de día
// instantáneos, sin entradas escalonadas de página/tarjetas/mes/
// barras ni escalado de toda la app tras la hoja. Quedan solo
// transform/opacity cortos: hoja, cápsula, chevron, pulsación.
test('v224 plegables instantáneos: sin animación de altura', () => {
  const util = read('util.js');
  assert.doesNotMatch(util, /animateFolds/);
  assert.doesNotMatch(read('app.js'), /animateFolds/);
  assert.doesNotMatch(read('sheets.js'), /animateFolds/);
  const css = read('styles.css') + read('ios.css');
  assert.doesNotMatch(css, /fold-animating|fold-closing/);
  // El chevron sí gira: es transform, no layout.
  assert.match(css, /summary \.chev\{transition:transform/);
});
test('v224 cambiar de día instantáneo: sin slide ni morph de altura', () => {
  const sheets = read('sheets.js');
  assert.doesNotMatch(sheets, /day-slide/);
  assert.doesNotMatch(sheets, /prevSheetH/);
  const css = read('styles.css');
  assert.doesNotMatch(css, /@keyframes day-in-/);
  // Scrim fijo al cambiar de día: sin parpadeo.
  assert.match(css, /\.scrim\.static\{animation:none\}/);
  assert.match(sheets, /scrim\$\{slide \? ' static'/);
  assert.match(sheets, /day-swap/);
  assert.match(css, /\.sheet\.day-swap\{animation:none\}/);
});
test('v224 sin entradas escalonadas de página, tarjetas, mes ni barras', () => {
  const css = read('styles.css') + read('ios.css');
  assert.doesNotMatch(css, /\.page\.enter \.card\{animation/);
  assert.doesNotMatch(css, /\.page\.tab-in-(right|left)\{animation/);
  assert.doesNotMatch(css, /\.page\.month-in-(right|left)[^{]*\{animation/);
  assert.doesNotMatch(css, /\.page\.enter\{animation/);
  assert.doesNotMatch(css, /\.bar\{animation:bar-grow/);
});
test('v224 la app tras la hoja ya no se escala entera', () => {
  const ios = read('ios.css');
  assert.doesNotMatch(ios, /body\.sheet-tall #app\{transform:scale/);
  assert.doesNotMatch(ios, /#app\{[^}]*transition:opacity \.35s[^}]*transform \.45s/);
});
test('v224 versión aine-v224', () => {
  assert.match(read('constants.js'), /aine-v224/);
  assert.match(read('sw.js'), /aine-v224/);
});
