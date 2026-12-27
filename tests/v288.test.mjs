// v288 · degradado superior tras reinstalar el icono (Adri, iOS
// 27.2.1: sigue desde el icono, no en Safari). La banda #top-edge
// dependía de una sola marca html[data-standalone=1] puesta una
// vez en theme-boot dentro de un try/catch sin fallback: si esa
// marca no entra, la banda mide 0 y WebKit pinta su blur de borde
// (hit-test en el centro a 4px sin elemento fijo opaco que
// califique). Arreglo por causa: banda siempre pintada, también
// en Safari, sobre el padding vacío (contenido a safe+22, banda
// mínima 18px), color literal opaco por tema, compacta del color
// literal de la página y diagnóstico del borde en Ajustes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v288 borde · banda siempre pintada, sin gate standalone', () => {
  const ios = src('ios.css');
  const band = ios.match(/(?:^|\n)#top-edge\{([^}]*)\}/);
  assert.ok(band, 'banda incondicional presente');
  assert.match(band[1],
    /display:block;position:fixed;top:0;left:0;right:0/,
    'fija, a todo ancho, pegada al borde superior');
  assert.match(band[1], /height:max\(env\(safe-area-inset-top\),18px\)/,
    'alto = área segura, mínimo 18px (holgado sobre el umbral >10px)');
  assert.match(band[1], /background:#000(?:;|$)/,
    'fondo literal opaco oscuro, no var(--bg)');
  assert.match(band[1], /z-index:47/, 'bajo la compacta (48) y las hojas');
  assert.match(band[1], /pointer-events:auto/);
  assert.match(band[1], /visibility:visible/);
  assert.match(band[1], /opacity:1(?:;|$)/);
  assert.match(band[1], /transform:none/);
  assert.doesNotMatch(band[1], /gradient|backdrop-filter/,
    'sin degradado ni blur propios');
  assert.doesNotMatch(ios, /html\[data-standalone="1"\] #top-edge/,
    'sin gate frágil de una sola marca');
  assert.doesNotMatch(ios, /#top-edge\{height:0/,
    'la banda ya no mide 0 sin marca');
  const light = ios.match(/html\[data-theme="light"\] #top-edge\{([^}]*)\}/);
  assert.ok(light, 'banda en claro');
  assert.match(light[1], /background:#f2f2f7/,
    'fondo literal opaco claro, el de la página');
  // No tapa contenido: el contenido empieza a safe+22 y la banda
  // mínima es 18 (con safe-area real cubre solo esa franja).
  assert.match(ios, /#app\{[^}]*padding:calc\(env\(safe-area-inset-top\) \+ 22px\)/,
    'contenido a safe+22, por debajo de la banda');
});

test('v288 borde · compacta del color literal de la página', () => {
  const ios = src('ios.css'), css = src('styles.css');
  assert.match(ios, /#compact-bar\{background:#000;border-bottom-color:var\(--hairline\)\}/,
    'compacta oscura = fondo de página, con su hairline');
  assert.match(ios,
    /html\[data-theme="light"\] #compact-bar\{background:#f2f2f7\}/,
    'compacta clara = fondo de página');
  assert.doesNotMatch(ios, /--bar-bg|#compact-bar\{background:var\(--bar-bg\)/,
    'fuera el rgb(28,28,30) distinto de la página');
  for (const m of ios.matchAll(/#compact-bar[^{]*\{([^}]*)\}/g))
    assert.doesNotMatch(m[1], /backdrop-filter|box-shadow|gradient/,
      'compacta sin blur, sombra ni degradado');
  // Animación y reposo intactos en la hoja base.
  assert.match(css, /#compact-bar\{[^}]*transform:translate3d\(0,-120%,0\)[^}]*visibility:hidden/,
    'oculta en reposo como antes');
  assert.match(css, /body\.scrolled #compact-bar\{transform:none;pointer-events:auto;visibility:visible/,
    'entra al scroll como antes');
});

test('v288 borde · re-marca standalone en app.js además de theme-boot', () => {
  const app = src('app.js'), boot = src('theme-boot.js');
  const applyTheme = app.slice(app.indexOf('function applyTheme()'),
    app.indexOf("\n}\nmatchMedia('(prefers-color-scheme: dark)')"));
  assert.match(applyTheme, /dataset\.standalone = '1'/,
    'app.js re-marca en cada render (applyTheme)');
  assert.match(applyTheme, /navigator\)\.standalone/,
    'por navigator.standalone');
  assert.match(applyTheme, /matchMedia\('\(display-mode: standalone\)'\)/,
    'y por display-mode');
  assert.match(boot, /dataset\.standalone = '1'/,
    'theme-boot sigue marcando antes del primer pintado');
});

test('v288 diagnóstico · borde superior en el grupo Diagnóstico', () => {
  const ajustes = src('view-ajustes.js');
  const diag = ajustes.slice(ajustes.indexOf("group('Diagnóstico'"));
  assert.match(diag, /\$\{edgeRow\}/, 'la fila del borde va en el grupo Diagnóstico');
  assert.match(ajustes, /'Borde superior'/, 'fila de diagnóstico del borde');
  for (const label of ['versión', 'data-standalone', 'navigator.standalone',
    'display-mode standalone', 'safe-area-inset-top',
    'apple-mobile-web-app-status-bar-style', '#top-edge',
    'elementFromPoint', 'innerHeight'])
    assert.ok(ajustes.includes(label), `diagnóstico incluye ${label}`);
  assert.match(ajustes, /env\(safe-area-inset-top\)/,
    'safe-area medido con sonda env()');
  assert.match(ajustes, /elementFromPoint\(window\.innerWidth \/ 2, 4\)/,
    'hit-test en el centro a 4px, como WebKit');
  assert.match(ajustes, /getBoundingClientRect\(\)/,
    'rect real de la banda');
  assert.match(ajustes, /getComputedStyle\(band\)\.backgroundColor/,
    'fondo computado de la banda');
});

test('v288 versión aine-v288', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v288'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v288'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v288$/m);
});
