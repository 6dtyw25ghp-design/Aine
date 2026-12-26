// v266 (Adri «Rediseña y arregla todo», punto 5): modo claro completo
// y VoiceOver/accesibilidad — foco visible, objetivos ≥44, contraste.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v266-1 · foco visible y summaries ≥44 en claro y oscuro', () => {
  const css = src('ios.css');
  const block = css.slice(css.indexOf('v266'));
  assert.match(block, /:focus-visible\{[^}]*outline:2px solid var\(--accent\)/);
  assert.match(block, /summary\{[^}]*min-height:44px/);
  assert.match(block, /html\[data-theme="light"\] \.fin-tile\{[^}]*background:var\(--surface2\)/);
});

test('v266-2 · plegables anuncian estado y segmentados aria-pressed', () => {
  const fin = src('view-finanzas.js'), hoy = src('view-hoy.js');
  assert.match(fin, /fin-chart-fold/);
  assert.match(fin, /aria-pressed="\$\{getFinCatKind\(\) === 'gasto'\}"/);
  assert.match(hoy, /<details class="week-fold" id="week-details"/);
});

test('v266-3 · versión aine-v266', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v266'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v266$/m);
});
