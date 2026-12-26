// v268: correcciones del E2E de la tanda — detalle sin redundancia
// (envuelve, no se recorta), tira semanal ≥44 a 320 y locators E2E
// del índice de Ajustes con estado tocable.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v268-1 · detalle futuro sin «· Pendiente» redundante', () => {
  const hoy = src('view-hoy.js');
  assert.match(hoy, /state === 'Pendiente'\) return rel/);
  const css = src('ios.css');
  assert.doesNotMatch(css.slice(css.indexOf('v262'), css.indexOf('v263')),
    /detail\{[^}]*text-overflow:ellipsis/);
});

test('v268-2 · tira semanal a 320 con celdas ≥44', () => {
  const css = src('ios.css');
  const block = css.slice(css.indexOf('v268'));
  assert.match(block, /#app \.home-week\{margin-inline:-6px;padding-inline:0\}/);
});

test('v268-3 · versión aine-v278', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v278'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v278$/m);
});
