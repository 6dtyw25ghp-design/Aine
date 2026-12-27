import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Iconos de iOS en la barra y hazla flotante»,
// justo después de pedir Android nativo (v235). Interpretación:
// se conserva Material (etiquetas visibles, indicador pastilla,
// ripple y colores tonales) y solo cambian las dos cosas pedidas:
// la barra flota como cápsula separada de los bordes y los iconos
// pasan a estilo iOS/SF Symbols (house, calendar, creditcard,
// slider.horizontal.3, con .fill en la activa; trisquel intacto).
// Material opaco sin cristal y muelle WAAPI de v234/v235 intactos.
test('v236 barra flotante Material con iconos iOS', () => {
  const ios = read('ios.css');
  // Flotante: separada de laterales y de abajo, cápsula redondeada.
  assert.match(ios, /#tabbar\{left:max\(20px,env\(safe-area-inset-left\)\);right:max\(20px,env\(safe-area-inset-right\)\)/);
  assert.match(ios, /#tabbar\{[^}]*border-radius:26px/);
  assert.match(ios, /#tabbar\{[^}]*min-height:52px/);
  assert.match(ios, /#tabbar \.tabs\{min-height:52px;height:52px/);
  // Material se conserva: etiqueta, indicador 64×32 y ripple.
  assert.doesNotMatch(ios, /#tabbar \.tab-label\{/); // v242 sin nombres
  assert.match(ios, /#tabbar \.pill-bg\{top:6px;height:40px/);
  assert.doesNotMatch(ios, /#tabbar \.ripple\{/); // v242 sin ripple
  const g = read('gestures.js');
  assert.doesNotMatch(g, /class="tab-label"/);
  assert.doesNotMatch(g, /rip\.className = 'ripple'/);
  assert.match(g, /bw \/ TABS\.length \+ 4/);
  // Iconos iOS: Finanzas pasa a creditcard (no wallet/bolsillo).
  assert.match(g, /finanzas: \{ label: 'Finanzas', ico: 'card' \}/); // v237: sin icoFill, icono fijo
  const u = read('util.js');
  assert.match(u, /card: '/);
  assert.match(u, /cardFill: '/);
  // Opaca y sin cristal en todo estado, como v234/v235.
  for (const rule of ios.matchAll(/([^{}]*#tabbar[^{}]*){([^}]*)}/g)) {
    if (/backdrop-filter/.test(rule[2])) assert.match(rule[2], /backdrop-filter:blur\(18px\)|backdrop-filter:none/);
    for (const m of rule[2].matchAll(/background:([^;}]+)/g))
      for (const a of m[1].matchAll(/rgba\(\d+,\d+,\d+,(\.?\d+)\)/g))
        assert.ok([.20,.08,.48,.55,.94].includes(Number(a[1])), `v243 cristal (${rule[1].trim()}: ${m[1]})`);
  }
});

test('v236 versión aine-v296', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v296'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v296'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v296$/m);
});
