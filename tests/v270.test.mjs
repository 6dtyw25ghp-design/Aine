// v270: revisión exhaustiva, tanda UI+gestos — hoja de dinero sin
// campos recortados ni importe cortado, búsqueda legible, tiles de
// Añadir visibles, objetivos ≥44 y barra que no se corrompe tras la
// pulsación larga ni se pasa de pestaña por velocidad.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const block = () => { const css = src('ios.css'); return css.slice(css.indexOf('v270')); };

test('v270-1 · hoja de dinero: campos no encogen e importe acotado por ancho', () => {
  const b = block();
  assert.match(b, /\.movement-sheet \.sheet-scroll>\*\{flex:none\}/);
  assert.match(src('ios.css'), /--fs-movement-amount:max\(12px,min\(56px,14\.4vw\)\)/);
  assert.match(b, /\.movement-fields \.sheet-row select[^{]*\{min-height:44px\}/);
});

test('v270-2 · búsqueda título/detalle en bloque y tiles Añadir visibles', () => {
  const b = block();
  assert.match(b, /#q-results \.title,#q-results \.detail\{display:block\}/);
  assert.match(src('ios.css'), /\.add-tile\{[^}]*background:var\(--surface2\);box-shadow:inset 0 0 0 1px var\(--hairline\)/);
  assert.match(src('ios.css'), /\.add-tile-label\{font-weight:650;font-size:max\(12px,min\(1\.02rem,4\.2vw\)\);white-space:nowrap\}/);
});

test('v270-3 · objetivos ≥44: cabecera Mi dinero, rápidos y gráfico', () => {
  const b = block();
  assert.match(src('ios.css'), /\.patrimonio-head\{[^}]*min-height:44px/);
  assert.doesNotMatch(src('ios.css'), /quick-amounts button\{min-height:40px\}/); // manda el 44 de styles.css
  assert.match(b, /fin-chart-month[^{]*::after\{[^}]*inset:0 -10px/);
});

test('v270-4 · pulsación larga: mover tras disparar no arrastra la barra', () => {
  const g = src('gestures.js');
  assert.match(g, /if \(longFired\) return;/);
  assert.match(g, /Math\.abs\(e\.clientY - startY\) > 6/);
  assert.doesNotMatch(g, /track\.vel\(\) \* 110/);
});

test('v270-5 · feedback de presión con selector real y thumb centrado', () => {
  const b = block();
  assert.match(b, /#tabbar \.tab\.add-pressing \.ico\{transform:scale\(\.92\)/); // v275: especificidad que gana al icono fijo
  assert.match(src('styles.css'), /\.seg-thumb\{position:absolute;top:2px;bottom:2px;left:2px;/);
});

test('v270-6 · gráfico Finanzas: activo visual y aria-controls en filtros', () => {
  const fin = src('view-finanzas.js');
  assert.match(fin, /fin-chart-month"[^>]*class="\$\{r\.period===chartSel\.period \? 'active' : ''\}"/);
  assert.match(fin, /data-action="fin-filters" aria-expanded="\$\{filtersOpen\}" aria-controls="fin-filtros"/);
  assert.match(fin, /<section class="card fin-filters" id="fin-filtros"/);
});

test('v270-7 · versión aine-v280', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v280'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v280$/m);
});
