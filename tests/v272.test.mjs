// v272: revisión exhaustiva, tanda documentación — manuales y README
// honestos y al día con lo que la app hace hoy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v272-1 · PRUEBAS-MANUALES al día: versión, Hoy, bote pendiente trabajado', () => {
  const p = src('PRUEBAS-MANUALES.md');
  assert.match(p, /estado aine-v277/);
  assert.doesNotMatch(p, /bajo Banco, «Puedes gastar»/);
  assert.match(p, /«Puedes gastar»\s+como cifra héroe/);
  assert.doesNotMatch(p, /ni el día como trabajado hasta apuntar el cobrado/);
  assert.match(p, /día con bote.*trabajado/s);
  assert.match(p, /95/);
  assert.match(p, /49 días\s+naturales/);
  assert.match(p, /pulsación larga/);
  assert.match(p, /Resumen del año/);
  assert.doesNotMatch(p, /a aine-v253 esto sigue pendiente/);
});

test('v272-2 · README: dist servido, build propio, IndexedDB, aviso copia', () => {
  const r = src('README.md');
  assert.doesNotMatch(r, /Raíz: la app servida tal cual/);
  assert.match(r, /Pages sirve solo `dist\/`/);
  assert.doesNotMatch(r, /grafo de imports \(`scripts\/reachability\.mjs`\)/);
  assert.match(r, /sin cuenta.*IndexedDB/s);
  assert.match(r, /con sesión de sincronización.*no avisa/s);
});

test('v272-3 · workflow CI preparado sin comentario caducado de Pages', () => {
  const w = src('docs/ci-workflow.yml');
  assert.doesNotMatch(w, /Pages sigue desde main hasta que Adri active Actions/);
  assert.match(w, /Pages ya\s+# despliega `dist\/` desde Actions/);
});

test('v272-4 · RESULTADOS marcado histórico, no estado actual', () => {
  const r = src('RESULTADOS.md');
  assert.match(r, /^# RESULTADOS · aine-v237 \(histórico\)$/m);
  assert.match(r, /No es el estado actual/);
});

test('v272-5 · versión aine-v277', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v277'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v277$/m);
});

test('v272-6 · E2E rojos de v270 corregidos por causa', () => {
  const css = src('ios.css');
  // Importe protagonista a 390 (56px) sin dejar de acotar por ancho.
  assert.match(css, /--fs-movement-amount:max\(12px,min\(56px,14\.4vw\)\)/);
  // El pie de guardar va fuera del scroll: sin relleno fantasma de 84px
  // la hoja entra entera a 375x667 con Fecha/Nota visibles.
  assert.match(css, /\.sheet\.movement-sheet:has\(> \.sheet-foot\) \.sheet-scroll\{padding-bottom:8px\}/);
  // Cristal apagado durante el plegable (v270): el E2E lo espera así.
  const e2e = src('tests/e2e/aine.e2e.mjs');
  assert.match(e2e, /blur\\\(18px\\\)/); // v276 regex escapada
  assert.match(css, /@media \(max-height:740px\)\{[\s\S]*\.movement-sheet \.quick-amounts\{grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
});
