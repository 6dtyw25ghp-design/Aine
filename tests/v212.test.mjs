// v212 (Adri): «Sube la barra inferior un poquito». El hueco bajo la
// barra crece 6px en todas las pestañas: de max(12px, safe-area-13px)
// a max(18px, safe-area-7px), tanto en el anclaje 100dvh (v200, el
// que manda en Safari/PWA) como en el respaldo con bottom. Altura,
// iconos sin nombres (v211), colores WhatsApp y lente intactos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v212: la barra sube 6px, igual en toda pestaña', () => {
  const ios = src('ios.css');
  const supports = ios.match(/@supports \(height:100dvh\)\{[^}]*#tabbar\{[^}]*\}[^}]*\}/)?.[0] || '';
  assert.match(supports, /top:100dvh/);
  assert.match(supports, /bottom:auto/);
  assert.match(supports, /transform:translateY\(calc\(-100% - max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)\)\) translateZ\(0\)/);
  assert.match(ios, /#tabbar\{left:max\(20px,[^}]*bottom:max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)/);
  // Ni rastro del hueco anterior en la barra.
  assert.doesNotMatch(ios, /#tabbar\{[^}]*max\(12px,calc\(env\(safe-area-inset-bottom\) - 13px\)\)/);
});

test('v212: altura, iconos y colores sin cambio', () => {
  const ios = src('ios.css');
  assert.match(ios, /#tabbar\{left:max\(20px,[^}]*min-height:52px/);
  assert.match(ios, /#tabbar \.tabs\{min-height:52px;height:52px;padding:0 4px\}/);
  assert.match(ios, /#tabbar \.tab \.svg-ico\{width:26px;height:26px;stroke-width:1\.8\}/);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar\{background:rgba\(15,15,15,\.48\)/ /* v231 cristal */);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.pill-bg\{background:rgba\(255,255,255,\.20\)/);
});

test('v212: versión', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v266'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v266'/);
});
