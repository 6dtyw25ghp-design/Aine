// aine-v201: captura de Adri (iPhone, texto grande) — «41,20€»
// (6 caracteres) seguía cortado en v200, que solo encogía el
// importe de 3 cifras (>=7). Medido en la captura: el texto mide
// ~46px en celda de ~49px a 402px de ancho (SF Pro tabular
// ~3,54em para 6 caracteres a 12,86px): sin margen, el € toca el
// borde redondeado y se corta. Todo importe baja acotado por vw
// con margen real por lado; el de 3 cifras baja un paso más.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('euros del calendario: todo importe acotado por ancho, con margen', () => {
  const ios = read('ios.css');
  // 402px: 2,75vw = 11,06px -> «41,20€» ~39px en celda de ~49px,
  // ~5px de margen por lado. 320px: suelo 10px, ~35px en ~38px.
  assert.match(ios, /\.day \.meta\.amt\{font-size:max\(10px,min\(\.72rem,2\.75vw\)\)/);
  // 3 cifras: 402px -> 10,05px, «127,00€» ~42px, margen ~3,5px.
  assert.match(ios, /\.day \.meta\.amt\.amt-long\{font-size:max\(9\.5px,min\(\.68rem,2\.5vw\)\)/);
  // La tarjeta cede aire lateral para ensanchar la celda.
  assert.match(ios, /\.cal-card\{padding:8px 4px\}/);
});
