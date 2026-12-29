import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('v291: sin subvista no queda handler de borde obsoleto', () => {
  const app = read('app.js');
  assert.match(app, /else bindEdgeBack\(app, null\)/);
});

test('v291: compacta en subpantalla lleva atrás y título', () => {
  const app = read('app.js');
  assert.match(app, /cb-back/);
  assert.match(app, /data-action="pop-view"/);
});

test('v291: arrastre de hoja decide por proyección y sin salto de enganche', () => {
  const s = read('sheets.js');
  assert.match(s, /dy \+ vel \* 160/);
  assert.match(s, /my - 8/);
});

test('v291: cambiar de día desliza en su dirección; scrim encadenado fijo', () => {
  const s = read('sheets.js'), css = read('styles.css') + read('ios.css');
  assert.match(s, /day-swap-\$\{slide/);
  assert.match(css, /@keyframes day-in-next/);
  assert.match(s, /chained \? ' static'/);
});

test('v291: versión', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v313'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v313'/);
});
