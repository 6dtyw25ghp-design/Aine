// v285 · degradado superior en Hoy (Adri, captura iPhone v284:
// «Se sigue viendo degradado»). La fecha salía difuminada y «Hoy»
// nítido: no es una capa de la app (fondo #000 uniforme, sin
// degradado superior en el CSS), es el «scroll edge effect» de
// iOS 26/27 en la PWA instalada, que pinta blur/degradado sobre
// la franja alta cuando la barra de estado es black-translucent
// y ningún elemento fijo opaco a todo ancho califica en el borde
// superior (la barra compacta oculta no califica: visibility
// hidden y fuera de pantalla). Arreglo: banda fija opaca del
// color de la página sobre el área segura (califica y WebKit
// sustituye el blur por color plano), barra de estado «default»
// en los dos temas y fecha con contraste pleno.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v285 borde superior · banda fija opaca del color de la página en standalone', () => {
  const index = src('index.html'), ios = src('ios.css');
  assert.match(index, /<div id="top-edge" aria-hidden="true"><\/div>\s*<div id="compact-bar">/,
    'la banda va antes de la barra compacta');
  // v288: sin gate standalone (la marca única era frágil y Adri
  // reinstaló el icono sin que se fuera el degradado): la banda
  // se pinta siempre, también en Safari, sobre el padding vacío.
  assert.doesNotMatch(ios, /#top-edge\{height:0/, 'la banda ya no mide 0 sin marca');
  const band = ios.match(/(?:^|\n)#top-edge\{([^}]*)\}/);
  assert.ok(band, 'banda incondicional');
  assert.match(band[1], /display:block;position:fixed;top:0;left:0;right:0;/,
    'fija, a todo ancho, pegada al borde superior');
  assert.match(band[1], /height:max\(env\(safe-area-inset-top\),18px\)/,
    'alto = área segura, mínimo 18px (v288, holgado sobre el umbral >10px)');
  assert.match(band[1], /background:#000(?:;|$)/,
    'opaca y del color literal de la página (v288, no var)');
  assert.doesNotMatch(band[1], /gradient|backdrop-filter|opacity:(?!1(?:;|$))/,
    'sin degradado, sin blur y sin translucidez propios');
  assert.match(band[1], /z-index:47/,
    'bajo la barra compacta (48) y sobre la página: al hacer scroll manda la compacta');
  assert.match(src('theme-boot.js'), /\(navigator\)\.standalone/,
    'theme-boot detecta la app instalada antes del pintado');
});

test('v285 borde superior · barra de estado sin black-translucent en ningún tema', () => {
  const index = src('index.html'), boot = src('theme-boot.js');
  assert.match(index,
    /<meta name="apple-mobile-web-app-status-bar-style" content="default">/,
    'meta en default: con black-translucent el efecto nunca se oculta');
  assert.doesNotMatch(boot, /content =[^;]*black-translucent/,
    'theme-boot ya no pone black-translucent en oscuro');
  assert.match(boot, /statusMeta\)\.content = 'default'/,
    'theme-boot deja default en claro y oscuro');
});

test('v285 Hoy · fecha con contraste pleno y compacta sin sombra en reposo', () => {
  const ios = src('ios.css'), css = src('styles.css');
  // La fecha deja el gris atenuado (--dim) por el token de
  // contraste: en la captura salía a ~154/255 sobre negro.
  assert.match(ios, /header\.top \.date-line\{[^}]*color:var\(--contrast-dim\)/,
    'fecha con contraste pleno en las cuatro pestañas');
  // En reposo nada asoma: compacta fuera del todo y sin sombra,
  // y ningún degradado superior en ninguna de las dos hojas
  // (el único degradado de borde es el inferior, body::after).
  assert.match(css, /#compact-bar\{[^}]*transform:translate3d\(0,-120%,0\)[^}]*box-shadow:none/,
    'compacta oculta: fuera y sin sombra');
  for (const sheet of [css, ios]) {
    assert.doesNotMatch(sheet, /body::before|#app::before|header\.top::before/,
      'sin capa superior propia sobre la cabecera');
  }
});
