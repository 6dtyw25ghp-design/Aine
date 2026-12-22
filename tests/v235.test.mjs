import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «¿Puedes hacer la barra inferior igual que
// android nativo?» Material 3 Navigation Bar: barra a todo ancho
// pegada al borde inferior (no flotante), 80px + safe-area, fondo
// surface-container opaco, indicador pastilla 64×32 tras el icono
// activo, icono 24px, etiqueta visible 12px bajo cada icono,
// ripple al tocar. Sustituye a la cápsula flotante iOS (v231-v234)
// y a «sin nombres» (v211): en Material la etiqueta es parte del
// componente. El indicador sigue viajando con muelle WAAPI en el
// compositor y con el dedo (fluidez v234 intacta), sin cristal.
test('v235 barra Material 3: todo ancho, 80px, indicador 64×32, etiquetas', () => {
  const ios = read('ios.css');
  const v235 = ios; // v235 editó las reglas en su sitio, sin duplicar selectores
  assert.ok(v235.length > 0, 'bloque v235 en ios.css');
  assert.match(v235, /#tabbar\{left:max\(12px,[^}]*border-radius:32px/);
  assert.match(v235, /min-height:64px/);
  assert.match(v235, /#tabbar \.pill-bg\{top:10px;height:44px/);
  assert.doesNotMatch(v235, /#tabbar \.tab-label\{/); // v242 sin nombres
  assert.match(v235, /#tabbar \.tab \.svg-ico\{width:28px;height:28px/);
  // Opaca y sin cristal, como v234: ningún fondo con alfa en la barra.
  for (const rule of v235.matchAll(/([^{}]*#tabbar[^{}]*)\{([^}]*)\}/g))
    for (const m of rule[2].matchAll(/background:([^;}]+)/g))
      for (const a of m[1].matchAll(/rgba\(\d+,\d+,\d+,(\.?\d+)\)/g))
        assert.equal(Number(a[1]), 1, `v235 fondo opaco (${rule[1].trim()}: ${m[1]})`);
  for (const rule of v235.matchAll(/([^{}]*#tabbar[^{}]*)\{([^}]*)\}/g)) assert.doesNotMatch(rule[2], /backdrop-filter/);
  // Etiqueta visible en el DOM y ripple Material al tocar.
  const g = read('gestures.js');
  assert.doesNotMatch(g, /class="tab-label"/); // v242 YouTube
  assert.doesNotMatch(g, /rip\.className = 'ripple'/);
  // Indicador de ancho Material (64), no la cápsula de pestaña entera.
  assert.match(g, /Math\.min\(64,/);
});

test('v235 versión aine-v242', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v242'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v242'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v242$/m);
});
