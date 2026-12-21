// aine-v201: captura de Adri (iPhone, texto grande) — «41,20€»
// (6 caracteres) seguía cortado en v200, que solo encogía el
// importe de 3 cifras (>=7). Medido en la captura: el texto mide
// ~46px en celda de ~49px a 402px de ancho (SF Pro tabular
// ~3,54em para 6 caracteres a 12,86px): sin margen, el € toca el
// borde redondeado y se corta. v219 A5: suelo 12px para todo el
// texto; el importe ya no baja de ahí y el de 3 cifras aprieta el
// tracking. La tarjeta sigue cediendo aire lateral.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('euros del calendario: todo importe acotado por ancho, con margen', () => {
  const ios = read('ios.css');
  assert.match(ios, /\.day \.meta\.amt\{font-size:max\(12px,min\(\.75rem,3\.2vw\)\)/);
  assert.match(ios, /\.day \.meta\.amt\.amt-long\{font-size:max\(12px,min\(\.75rem,3\.2vw\)\);letter-spacing:-\.06em\}/);
  // La tarjeta cede aire lateral para ensanchar la celda.
  assert.match(ios, /\.cal-card\{padding:8px 4px\}/);
});
