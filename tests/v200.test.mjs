// aine-v200: captura de Adri (iPhone, texto grande) — en Ajustes la
// barra inferior «se sube» respecto al resto de pestañas. Ajustes es
// la única página corta (sin scroll apenas): en Safari/PWA con
// viewport-fit=cover, un fixed anclado con bottom puede quedar
// referido a un viewport recortado por el safe-area inferior cuando
// el contenido no llena la pantalla, y la barra aparece subida justo
// ese tramo. En páginas largas (Finanzas) queda donde debe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('la página llena siempre el viewport (Ajustes corto incluido)', () => {
  const ios = read('ios.css');
  // Sin esto, el documento de Ajustes mide menos que la pantalla y
  // Safari recorta el área de referencia del fixed inferior.
  assert.match(ios, /html,body\{min-height:100dvh;background:var\(--bg\)\}/);
  assert.match(ios, /#app\{[^}]*min-height:100dvh/);
});

test('la barra se ancla al alto real del viewport, igual en toda pestaña', () => {
  const ios = read('ios.css');
  // Anclaje por arriba con 100dvh (alto visible real, safe-area
  // incluido en standalone) menos el mismo hueco de siempre, y la
  // barra se sube su propio alto con translateY(-100%): su borde
  // inferior queda exactamente donde estaba en Finanzas
  // (max(18px, safe-area - 7px) del borde desde v212), también en Ajustes.
  const supports = ios.match(/@supports \(height:100dvh\)\{[^}]*#tabbar\{[^}]*\}[^}]*\}/)?.[0] || '';
  assert.match(supports, /top:100dvh/);
  assert.match(supports, /bottom:auto/);
  assert.match(supports, /transform:translateY\(calc\(-100% - max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)\)\) translateZ\(0\)/);
  // Respaldo sin dvh: la regla base con bottom sigue existiendo.
  assert.match(ios, /#tabbar\{left:max\(20px,[^}]*bottom:max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)/);
});

test('euros del calendario: importe de 3 cifras acotado por ancho de celda', () => {
  // Adri (iPhone, texto grande): «127,00€» se cortaba en la celda.
  // En Chromium a 402/raíz 23 el importe a 12,86px mide 45,9px en
  // celda de 48,9: 1,5px de margen por lado, que SF Pro se come.
  // v219 A5: suelo 12px sin excepción; el largo aprieta el tracking
  // en vez de encoger la letra bajo el suelo.
  const hoy = read('view-hoy.js');
  assert.match(hoy, /meta amt\$\{amount\.length >= 7 \? ' amt-long' : ''\}/);
  const ios = read('ios.css');
  assert.match(ios, /\.day \.meta\.amt\.amt-long\{font-size:min\(12px,2\.85vw\);letter-spacing:-\.06em\}/); // v223: escala por vw, entero antes que cortado
  assert.match(ios, /\.day \.meta\.amt\{font-size:max\(12px,min\(\.75rem,3\.2vw\)\)/);
});
