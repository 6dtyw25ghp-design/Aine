import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { ICON_PATHS } = await import('../util.js');

// Adri (2026-12-22): la barra v231 «sigue sin ir fluida en mi
// iPhone» y pide rediseñar los iconos (trisquel intacto). Perfil
// Safari de v231: pointermove leía getBoundingClientRect/clientWidth
// y reescribía clases/aria de las 5 pestañas en CADA evento (aunque
// no cambiara la pestaña), al cruzar se parseaba un SVG nuevo con
// innerHTML, y al soltar volvía el backdrop-filter mientras el
// muelle aún viajaba (repintado del cristal por frame).
test('v232 barra: sin layout ni DOM por evento; cristal fuera hasta asentar', () => {
  const g = read('gestures.js');
  const move = g.slice(g.indexOf('bar.onpointermove'), g.indexOf('const finish'));
  assert.doesNotMatch(move, /getBoundingClientRect|clientWidth/);
  assert.match(move, /requestAnimationFrame/); // pintar 1 vez por frame
  assert.doesNotMatch(g, /ico\.innerHTML = icon/); // sin parsear SVG al cruzar
  assert.doesNotMatch(g, /ico-stack/); // v237: un solo icono, sin crossfade a fill
  // v234: sin clase .moving ni cristal que apagar; muelle WAAPI.
  assert.doesNotMatch(g, /classList\.add\('moving'\)/);
  assert.match(g, /\.animate\(frames/);
  const css = read('ios.css');
  const v232 = css.slice(css.indexOf('v232'));
  assert.match(css, /#tabbar\{[^}]*backdrop-filter:blur\(18px\)/); // v243 cristal único siempre
  assert.doesNotMatch(v232, /transition:[^;}]*\b(width|height|top|left|box-shadow|background)\b/);
});

test('v232 iconos de barra rediseñados, trisquel intacto', () => {
  for (const n of ['home', 'homeFill', 'calendar', 'calendarFill',
    'wallet', 'walletFill', 'sliders', 'slidersFill'])
    assert.ok(ICON_PATHS[n], n);
  // El trisquel exacto de Adri no se toca (huella del path v231).
  assert.match(ICON_PATHS.trisquel, /^<path d="M15\.01 10\.29/);
  assert.match(ICON_PATHS.trisquel, /18\.31 16\.82"\/>$/);
  const g = read('gestures.js');
  assert.match(g, /ajustes: \{ label: 'Ajustes', ico: 'sliders' \}/); // v237 sin icoFill
});

test('v232 versión aine-v256', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v256'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v256'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v256$/m);
});
