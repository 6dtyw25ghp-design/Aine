import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { navPopDecision, navSettleMs, NAV_MS, NAV_PARALLAX, NAV_DIM } from '../gestures.js';

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('v290: pop interactivo decide como iOS, por proyección con velocidad', () => {
  // Poco recorrido y sin velocidad: cancela.
  assert.equal(navPopDecision(40, 0, 402), false);
  // Flick corto hacia la derecha: completa aunque no llegue a la mitad.
  assert.equal(navPopDecision(40, 0.9, 402), true);
  // Pasada la mitad completa; con velocidad contraria fuerte cancela.
  assert.equal(navPopDecision(240, 0, 402), true);
  assert.equal(navPopDecision(240, -1.2, 402), false);
});

test('v290: el asentamiento del pop dura lo que queda, no la animación entera', () => {
  assert.equal(NAV_MS, 350); // v298 iOS
  assert.equal(NAV_PARALLAX, 0.30); // v298 iOS
  assert.ok(NAV_DIM > 0 && NAV_DIM <= 0.3);
  const casi = navSettleMs(360, 0, 402); // queda poco recorrido
  const lejos = navSettleMs(60, 0, 402);
  assert.ok(casi < lejos, `${casi} < ${lejos}`);
  assert.ok(navSettleMs(60, 1.5, 402) < lejos); // la velocidad acorta
  assert.ok(navSettleMs(0, 0, 402) <= NAV_MS);
});

test('v290: el gesto atrás entrega posición y velocidad al pop (sin salto)', () => {
  const g = read('gestures.js');
  assert.match(g, /onBack\(\{ fromX: dx, velocity \}\)/);
  assert.match(g, /animatePush\(page, layer, kind, opts/); // v292: nodo real, sin clon
  assert.match(g, /fromX/);
});

test('v290: sin escala al pulsar filas/segmentados/pestañas (iOS resalta, no encoge)', () => {
  const css = read('styles.css') + read('ios.css');
  assert.doesNotMatch(css, /^button:active\{transform:scale/m);
  assert.match(css, /\.segmented button:active\{transform:none/);
});

test('v290: versión publicada', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v299'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v299'/);
});
