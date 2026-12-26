// v262 (Adri «Rediseña y arregla todo», punto 1): los 2 E2E rojos
// preexistentes v75 por la causa, sin debilitar expectativas.
// - Finanzas 320: el escenario dependía de la fecha (el coche del día 5
//   creado hace 20 días no siempre está vencido); siembra su segundo
//   pago accionable y exige ≥2 filas igual que antes.
// - Hoy «Lo que viene» alto 112: fila compacta (menos aire vertical,
//   importe y detalle en una línea) manteniendo Apuntar ≥44.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v262-1 · E2E v75 Finanzas siembra dos accionables sin depender de la fecha', () => {
  const e2e = src('tests/e2e/aine.e2e.mjs');
  const i = e2e.indexOf("v75 Finanzas: filas de pago");
  const block = e2e.slice(i, i + 2600);
  assert.match(block, /seed-v75-vencido/);
  assert.match(block, /filas\.length >= 2/);
});

test('v262-2 · fila Lo que viene compacta, Apuntar sigue ≥44', () => {
  const css = src('ios.css');
  const block = css.slice(css.indexOf('v262'));
  assert.match(block, /#app \.home-coming-row\{[^}]*padding-block:6px/);
  assert.match(block, /#app \.home-coming-row \.detail\{[^}]*line-height:1\.18/); // v268 envuelve sin recorte
  assert.doesNotMatch(block, /\.pay-btn\{[^}]*height:(3\d|4[0-3])px/);
});

test('v262-3 · versión aine-v282', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v282'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v282'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v282$/m);
});
