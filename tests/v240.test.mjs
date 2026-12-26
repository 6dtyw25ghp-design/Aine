import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { restingPillX, tabIndexAtX } from '../gestures.js';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Las burbujas cuando estás en un icono no
// terminan de estar centradas». Causa: .tabs lleva padding lateral
// (4px, 2px en estrecho) y restingX repartía el ancho total de la
// barra entre 5, ignorándolo: la burbuja quedaba 3,2px a la
// izquierda en Hoy y 3,2px a la derecha en Ajustes (centrada solo
// en Añadir). El reposo debe salir del centro real de cada botón.
test('v240 burbuja centrada en el centro real de cada icono', () => {
  // Barra 378px, padding 4px: botones de 74px, centros reales:
  const centers = [41, 115, 189, 263, 337];
  const pw = 64;
  assert.deepEqual(centers.map((_, i) => restingPillX(centers, i, pw)),
    [9, 83, 157, 231, 305]);
  centers.forEach((c, i) =>
    assert.equal(restingPillX(centers, i, pw) + pw / 2, c));
  // Estrecho 320px de pantalla: barra 296px, padding 2px, botones
  // de 58,4px; indicador 56px (tw-8 acotado). Centros exactos.
  const narrow = [31.2, 89.6, 148, 206.4, 264.8];
  narrow.forEach((c, i) =>
    assert.ok(Math.abs(restingPillX(narrow, i, 56) + 28 - c) < 1e-9));
  // El dedo decide pestaña por el punto medio entre centros reales.
  assert.equal(tabIndexAtX(0, centers), 0);
  assert.equal(tabIndexAtX(77, centers), 0);
  assert.equal(tabIndexAtX(79, centers), 1);
  assert.equal(tabIndexAtX(378, centers), 4);
});

test('v240 la geometría mide los centros de los botones', () => {
  const g = read('gestures.js');
  assert.match(g, /centers: rects\.map\(r => r\.left - rect\.left \+ r\.width \/ 2\)/);
  assert.match(g, /const restingX = idx => restingPillX\(geom\(\)\.centers, idx, pillW\(\)\)/);
  assert.doesNotMatch(g, /idx \* tabW\(\) \+ \(tabW\(\) - pillW\(\)\) \/ 2/);
});

test('v240 versión aine-v278', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v278'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v278'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v278$/m);
});
