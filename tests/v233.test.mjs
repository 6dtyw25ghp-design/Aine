import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22, vídeo): «Cada vez que se cambia de pestaña se
// transparenta». v233 lo parcheó con fondo .97 en movimiento y .90
// en reposo con blur, pero Adri confirmó que seguía
// transparentándose: dos materiales que Safari intercambia al
// viajar. v234 lo replantea (ver tests/v234.test.mjs): un solo
// material opaco sin backdrop-filter en ningún estado. Estas
// expectativas quedan actualizadas a ese replanteo, más fuertes
// que las de v233 (opaco total, no casi opaco), sin borrar cobertura.
const alphas = s => [...s.matchAll(/rgba\(\d+,\d+,\d+,(\.?\d+)\)/g)]
  .map(m => Number(m[1]));

test('v233 barra: ya no hay dos materiales; opaca siempre (v234)', () => {
  const css = read('ios.css');
  assert.match(css, /#tabbar\{[^}]*backdrop-filter:blur\(18px\) saturate\(160%\)/); // v243 cristal YouTube único
  assert.doesNotMatch(css, /#tabbar\.moving/);
  const dark = css.match(/html:not\(\[data-theme="light"\]\) #tabbar\{([^}]*)\}/);
  assert.ok(dark, 'reposo oscuro');
  assert.ok(alphas(dark[1].match(/background:[^;]+/)[0]).every(a => a === .48), `cristal .48 v245 (${dark[1]})`);
  assert.match(dark[1], /background-color:rgba\(15,15,15,\.48\)/);
  const v234 = css.slice(css.indexOf('v234 · Barra opaca'));
  assert.doesNotMatch(v234, /transition:[^;}]*\b(width|height|top|left|box-shadow|background)\b/);
});

test('v233 barra: claro opaco también; compacta opaca al plegar (v234)', () => {
  const css = read('ios.css');
  const light = css.match(/html\[data-theme="light"\] #tabbar\{([^}]*)\}/);
  assert.ok(light, 'reposo claro');
  assert.ok(alphas(light[1].match(/background:[^;]+/)[0]).every(a => a === .55), `cristal claro .55 v245 (${light[1]})`);
  assert.match(css, /#compact-bar\{background:#000/); // v288: color literal de página
  assert.doesNotMatch(css, /--bar-bg/); // v288: fuera el rgb(28,28,30) distinto de --bg
});

test('v233 versión aine-v291', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v291'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v291'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v291$/m);
});
