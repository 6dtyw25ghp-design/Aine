import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('v292: push/pop mueve el nodo anterior real, sin clonarlo', () => {
  const app = read('app.js'), g = read('gestures.js');
  assert.doesNotMatch(app, /cloneNode\(true\)/);
  assert.match(app, /detachOutgoingPage/);
  assert.match(g, /export function createNavLayer|function createNavLayer/);
});

test('v292: la animación de navegación arranca antes que los binds del render', () => {
  const app = read('app.js');
  const anim = app.indexOf('animatePush(app.firstElementChild');
  const binds = app.indexOf('deferPostRender(() => {\n  preparePage(pageAtRender)');
  assert.ok(anim > 0 && binds > anim, 'animatePush debe ir antes de preparar/bindear');
  assert.match(app, /deferPostRender/);
});

test('v292: hoja entra con WAAPI tras montar, no con CSS que corre durante el montaje', () => {
  const s = read('sheets.js');
  assert.match(s, /animateSheetIn/);
  assert.doesNotMatch(read('styles.css'), /\.sheet\{[^}]*animation:sheet-in/);
});

test('v292: sin backdrop-filter de la barra mientras algo se mueve', () => {
  const css = read('ios.css');
  assert.match(css, /body\.nav-animating #tabbar[^{]*\{[^}]*backdrop-filter:none/);
  assert.match(css, /body\.sheet-open #tabbar/);
});

test('v292: segmentado no desborda sobre la opción vecina', () => {
  assert.match(read('ios.css'), /\.segmented button\{[^}]*overflow:hidden[^}]*text-overflow:ellipsis/);
});

test('v292: versión', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v293'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v293'/);
});
