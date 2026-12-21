// v90 · Pulido: sin barra de desplazamiento visible, saltos de línea más limpios y cifras
// con ancho fijo en frases y detalles. Son reglas de CSS: los tests leen la fuente y llevan
// [texto] porque no miden el pintado (eso se mira en las capturas).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const ios = strip(read('ios.css'));

test('[texto] v90 · la barra de desplazamiento queda oculta en las dos sintaxis', () => {
  assert.match(ios, /\*\{scrollbar-width:none\}/);
  assert.match(ios, /\*::-webkit-scrollbar\{display:none;width:0;height:0\}/);
});

test('[texto] v90 · títulos equilibrados y textos de apoyo sin huérfanas', () => {
  assert.match(ios, /\.sheet-head h2[^{]*\{text-wrap:balance\}/);
  assert.match(ios, /\.set-hint[^{]*\.row \.detail[^{]*\{text-wrap:pretty\}/);
});

test('[texto] v90 · cifras tabulares en detalles, frases y avisos con importes', () => {
  const rule = ios.match(/([^{}]*)\{\s*font-variant-numeric:tabular-nums\s*\}/)?.[1] || '';
  for (const sel of ['.spend-sub', '.budget-line', '.row .detail', '.toast-msg', '.home-budget small'])
    assert.ok(rule.includes(sel), `falta ${sel}`);
});

test('[texto] v90 · el resto del bloque nuevo no toca anchos, desbordes ni tamaños de letra', () => {
  // El ajuste fino de v89 (topes por ancho, flex-wrap) queda como estaba.
  const from = ios.indexOf('h1,h2,.card h2');
  const block = ios.slice(from, ios.indexOf('tabular-nums}', from) + 'tabular-nums}'.length);
  assert.doesNotMatch(block, /[{;]\s*(?:width|max-width|min-width|overflow|white-space|font-size)\s*:/);
});
