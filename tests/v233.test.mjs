import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22, vídeo): «Cada vez que se cambia de pestaña se
// transparenta». Causa: en v232 la clase .moving apaga el
// backdrop-filter durante todo el viaje para que Safari no repinte
// el cristal por frame, pero el fondo de la barra seguía translúcido
// (rgba(36,36,40,.78) en oscuro): sin blur, el texto de detrás se
// lee a través de la barra mientras la cápsula viaja. Arreglo sin
// perder fluidez: el cristal sigue apagado en movimiento, pero el
// fondo pasa a casi opaco (mismo tono) y en reposo sube la opacidad
// para que no haya salto al volver el blur.
const v233css = () => {
  const css = read('ios.css');
  const i = css.indexOf('v233 · Barra opaca');
  assert.ok(i >= 0, 'bloque v233 en ios.css');
  return css.slice(i);
};
const alphas = s => [...s.matchAll(/rgba\(\d+,\d+,\d+,(\.\d+|1)\)/g)]
  .map(m => Number(m[1]));

test('v233 barra: en movimiento cristal apagado pero fondo casi opaco', () => {
  const css = v233css();
  const moving = css.match(/#tabbar\.moving[^{]*\{([^}]*)\}/);
  assert.ok(moving, 'regla #tabbar.moving');
  assert.match(moving[1], /backdrop-filter:none/); // fluidez v232 intacta
  // La capa base del fondo (último rgba) casi opaca: nada se lee detrás.
  const a = alphas(moving[1]);
  assert.ok(a.length && a[a.length - 1] >= 0.96,
    `fondo en movimiento casi opaco (${a})`);
  // Sin transiciones de fondo/sombra por frame.
  assert.doesNotMatch(css, /transition:[^;}]*\b(width|height|top|left|box-shadow|background)\b/);
});

test('v233 barra: reposo más opaco y claro también; compacta igual', () => {
  const css = v233css();
  // Reposo oscuro: base >= .88 (antes .78) para que al volver el
  // blur al asentar no se note el cambio de material.
  const dark = read('ios.css').match(/html:not\(\[data-theme="light"\]\) #tabbar\{([^}]*)\}/);
  assert.ok(dark, 'reposo oscuro v233');
  const da = alphas(dark[1]);
  assert.ok(da[da.length - 1] >= 0.88, `reposo oscuro (${da})`);
  // Movimiento en claro casi opaco también.
  const light = css.match(/html\[data-theme="light"\] #tabbar\.moving[^{]*\{([^}]*)\}/);
  assert.ok(light, 'movimiento claro v233');
  const la = alphas(light[1]);
  assert.ok(la[la.length - 1] >= 0.96, `movimiento claro (${la})`);
  // La barra compacta pierde el blur con plegable/hoja (v225): mismo
  // arreglo, fondo casi opaco mientras tanto.
  assert.match(css, /body\.fold-animating #compact-bar[^{]*\{[^}]*background:/);
  // Especificidad: el reposo oscuro html:not(...) #tabbar (1,1,1)
  // ganaba a #tabbar.moving (1,1,0) y el fondo se quedaba en .90;
  // cazado con el color computado en Chromium, no con el texto.
  assert.match(css, /html:not\(\[data-theme="light"\]\) #tabbar\.moving/);
});

test('v233 versión aine-v233', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v233'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v233'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v233$/m);
});
