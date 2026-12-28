import test from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
// Adri (2026-12-21): «No es del todo fluida cuando cierras la
// pestaña, revisa todas y cada una de las animaciones». El cierre
// instantáneo de v224 salta; hay que arreglar, no simplificar.
test('v225 plegables cierran/abren fluidos e interrumpibles', () => {
  const util = read('util.js');
  assert.match(util, /export function animateFolds/);
  assert.match(util, /fold-animating/);
  assert.match(util, /aria-expanded/);
  assert.match(read('app.js'), /animateFolds\(pageAtRender/);
  assert.match(read('sheets.js'), /animateFolds\(sheetEl,/); // v303 hooks de sonda
  const css = read('styles.css') + read('ios.css');
  // v234: la barra inferior ya no tiene cristal que apagar (material
  // opaco sin backdrop); la compacta sí se apaga al plegar.
  assert.doesNotMatch(css, /#compact-bar[^{]*\{[^}]*backdrop-filter/);
  assert.match(css, /#tabbar\{[^}]*backdrop-filter:blur\(18px\)/); // v243 cristal único, no se apaga
  assert.match(css, /details\.fold-closing>summary \.chev\.chev\{transform:rotate\(0deg\)\}/);
});
test('v225 ninguna animación anima layout/pintura cara', () => {
  const ios = read('ios.css');
  const pill = ios.match(/#tabbar \.pill-bg\{[^}]+\}/)[0];
  assert.doesNotMatch(pill, /transition:[^}]*\b(width|height|top|box-shadow|background)/);
  assert.match(ios, /#tabbar\.dragging \.pill-bg\{[^}]*transition:none/ /* v245: sin transición, solo transform */);
  assert.doesNotMatch(ios, /\.sheet\{[^}]*transition:transform \.5s/);
  assert.doesNotMatch(ios, /var\\\(--ease-ref\\\)/);
  assert.doesNotMatch(read('sheets-dinero.js'), /height: '0px'/);
});
test('v225 hoja cierra bajando entera, sin cola muerta', () => {
  const sheets = read('sheets.js');
  assert.match(sheets, /calc\(100% \+ /);
  assert.doesNotMatch(sheets, /nav-sheet'\) \? 350/);
});
test('v225 versión aine-v305', () => {
  assert.match(read('constants.js'), /aine-v305/);
  assert.match(read('sw.js'), /aine-v305/);
});
