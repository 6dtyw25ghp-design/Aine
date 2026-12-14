// v75 (Apple Balanced, fase 4): guardas de código de los arreglos de
// diseño. El comportamiento pintado (alineación, recortes, jerarquía) lo
// comprueban los escenarios «v75 …» de tests/e2e; esto solo vigila que las
// reglas y la clase no se pierdan. Todo [texto]: lee fuentes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { css, readProject, projectFileExists } from './sources.mjs';
const plano = projectFileExists('app.js');
const cal = readProject(plano ? 'view-calendario.js' : 'js/view-calendario.js');

test('[texto] 1.1 gráfico anual: tarjeta con clase propia (sin :has) y huecos que caben a 375', () => {
  assert.match(cal, /<section class="card card-bars">\s*<div class="chart-head"><h2>El bote por meses/);
  assert.match(css, /\.card\.card-bars\{[^}]*padding-left:12px/);
  assert.match(css, /\.bars:not\(\.weeks\)\{gap:2px\}/);
  // WebKit: minmax(0,1fr) evita scroll horizontal; el E2E comprueba ≥24 px reales a ≥375.
  assert.match(css, /minmax\(0,1fr\)/, 'columnas flexibles sin forzar scroll');
});

test('[texto] 1.2 filas de pago en dos niveles: Hoy global, Finanzas en ≤430 px', () => {
  assert.match(css, /\.home-coming-row\{display:grid;grid-template-columns:minmax\(0,1fr\) auto auto/);
  assert.match(css, /\.home-coming-row \.title\{[^}]*font-weight:600/);
  assert.match(css, /\.pay-row:not\(\.home-coming-row\) \.pay-main\{display:grid/);
  assert.match(css, /\.pay-row:not\(\.home-coming-row\) \.more-btn\{margin-left:auto\}/);
});

test('[texto] 1.3 ayudas sueltas de Ajustes, «Cerrar el día» y barra a 320 px', () => {
  assert.match(css, /\.settings-card>\.help\{color:var\(--dim\)/);
  assert.match(css, /\.add-hero \.menu-detail\{display:block/);
  assert.match(css, /@media \(max-width:340px\)\{[^}]*#tabbar\{[^}]*\}[^}]*#tabbar \.tab>span:last-child\{[^}]*letter-spacing:-\.04em/);
});
