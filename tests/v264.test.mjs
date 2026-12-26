// v264 (Adri «Rediseña y arregla todo», punto 3): hojas de apuntar con
// lenguaje visual común — mismo radio/aire, filas ≥52, fecha/hora sin
// desbordar con texto grande, un solo guardar pegado abajo visible.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v264-1 · CSS común de hojas: tokens, filas y guardar visible', () => {
  const css = src('ios.css');
  const block = css.slice(css.indexOf('v264'));
  assert.ok(block.length > 200, 'bloque v264');
  assert.match(block, /body \.sheet\{[^}]*--sheet-radius:28px/);
  assert.match(block, /\.sheet \.sheet-row,\.sheet \.menu-item\{[^}]*min-height:52px/);
  assert.match(block, /body \.sheet input\[type=\"date\"\],body \.sheet input\[type=\"time\"\]\{[^}]*box-sizing:border-box[^}]*min-width:0/);
  assert.match(block, /\.sheet \.btn\[id\$=\"-save\"\]\{[^}]*position:sticky[^}]*bottom:/);
});

test('v264-2 · cada hoja de apuntar tiene un solo guardar principal', () => {
  for (const f of ['sheets-dia.js', 'sheets-dinero.js']) {
    const s = src(f);
    for (const id of ['h-save', 'b-save', 's-save', 'm-save', 't-save'])
      assert.ok((s.match(new RegExp(`id="${id}"`, 'g')) || []).length <= 1, `${f} ${id}`);
  }
});

test('v264-3 · versión aine-v277', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v277'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v277$/m);
});
