// v269 · Despliegue Pages parado en v260: los pushes v262–v268 no
// incluyeron gestures.js, home-model.js, sheets-misc.js,
// view-ajustes.js ni view-finanzas.js, así que en main los tests
// v261/v263 esperaban un código que no estaba y el job build de
// Pages fallaba en el paso de tests (deploy omitido). Este test
// fija el comportamiento que faltaba en el remoto y la versión.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const { homeModel } = await import('../home-model.js');
const M = await import('../model.js');

test('v269-1 · home-model: secciones Hoy con franja del día y Tu semana', () => {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; });
  const m = homeModel(st, new Date(2026, 11, 26, 10, 0), {});
  assert.deepEqual(m.sections.filter(s => s !== 'alert' && s !== 'soft'),
    ['header', 'hero', 'workday', 'month', 'week', 'coming']);
});

test('v269-2 · los módulos que faltaban en main llevan su cambio', () => {
  assert.match(src('gestures.js'), /openBoteToday/);
  assert.match(src('sheets-misc.js'), /add-hero/);
  assert.match(src('view-ajustes.js'), /indexGroup\('Cuenta'/);
  assert.doesNotMatch(src('view-finanzas.js'), /section-title">Trabajo y descanso/);
});

test('v269-3 · versión aine-v269 en constants y service worker', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v269'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v269'/);
});
