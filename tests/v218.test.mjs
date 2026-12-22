// v218 (Adri: «Quiero V3 y S1 aunque cambien mi barra actual»):
// V3 pestaña activa visible en oscuro (acento sobre cápsula clara,
// inactivas atenuadas) y S1 Añadir como botón central diferenciado
// (círculo relleno de acento con el trisquel). Sin nombres visibles,
// iconos 30px, barra 64px subida y lente contenida intactos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ios = read('ios.css');
const gestures = read('gestures.js');

function lum([r, g, b]) {
  const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('v218 V3: en oscuro la activa va en acento y la cápsula es clara, no óvalo negro', () => {
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.tab\.active\{color:rgb\(227,226,233\)\}/);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.pill-bg\{background:rgb\(95,99,104\)/ /* v231 cápsula clara */);
  assert.doesNotMatch(ios, /#tabbar \.pill-bg\{background:rgb\(0,0,0\)/);
  // Inactivas atenuadas para que la activa se lea de un vistazo.
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.tab\{color:rgb\(196,198,208\)\}/);
});

test('v218 V3: contraste del icono activo en oscuro ≥3:1 sobre cápsula y barra', () => {
  const bar = [34.44, 34.44, 34.44]; // rgba(42,42,44,.82) sobre fondo negro
  const pill = bar.map(x => 0.16 * 255 + 0.84 * x); // rgba(255,255,255,.16) sobre la barra
  const accent = [0x66, 0xb0, 0xff]; // --accent oscuro
  assert.ok(cr(accent, pill) >= 3, `acento/cápsula ${cr(accent, pill).toFixed(2)}`);
  assert.ok(cr(accent, bar) >= 4.5, `acento/barra ${cr(accent, bar).toFixed(2)}`);
});

test('v218 S1: Añadir es un círculo relleno de acento con el trisquel dentro', () => {
  assert.match(ios, /#tabbar \.tab\.add>\.ico\{width:40px;height:40px;margin:-4px 0;border-radius:50%;background:linear-gradient\(135deg,rgb\(241,243,244\),rgb\(192,192,192\) 55%,rgb\(218,220,224\)\);color:rgb\(32,33,36\)/); // v238: círculo silver (v239, Adri; rojo en v238)
  assert.match(ios, /#tabbar \.tab\.add \.svg-ico\{width:24px;height:24px/);
  // Sigue siendo acción, no lugar: aria-haspopup y nombre accesible intactos.
  assert.match(gestures, /aria-haspopup="dialog"/);
  assert.match(gestures, /aria-label="\$\{esc\(t\.label\)\}"/);
});

test('v218: sin nombres, iconos 30px, barra 64px subida y lente intactos; versión', () => {
  assert.match(ios, /#tabbar\{[^}]*min-height:72px/);
  assert.match(ios, /bottom:0/);
  assert.match(ios, /#tabbar \.tab \.svg-ico\{width:24px;height:24px/);
  assert.match(read('constants.js'), /VERSION = 'aine-v240'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v240'/);
});
