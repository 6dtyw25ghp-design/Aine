// v289 · animación del título al scroll (vídeo de Adri, iOS
// 27.2.1: degradado arreglado, «se ve mal la animación»).
// Causa: umbral binario a 72px + compacta que baja/sube con
// transición temporal de 250ms desacoplada del dedo: al bajar,
// el título grande ya se fue y la compacta aún no llega (hueco
// sin título); al volver, la compacta tarda en salir y tapa/
// recorta el título grande. Arreglo por causa, sin quitar el
// efecto: fundido ligado a la posición de scroll (como iOS),
// secuencial para que nunca convivan los dos títulos plenos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { compactTitleProgress } from '../render-restore.js';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v289 título · progreso ligado al scroll, secuencial', () => {
  assert.deepEqual(compactTitleProgress(0), { compact: 0, large: 1 });
  assert.deepEqual(compactTitleProgress(-30), { compact: 0, large: 1 },
    'rebote arriba: título grande pleno, sin compacta');
  const mid = compactTitleProgress(42);
  assert.ok(mid.large < 0.35 && mid.compact < 0.35,
    `a mitad de camino ninguno manda (large=${mid.large}, compact=${mid.compact})`);
  for (let y = 0; y <= 120; y += 2) {
    const p = compactTitleProgress(y);
    assert.ok(p.compact >= 0 && p.compact <= 1 && p.large >= 0 && p.large <= 1);
    assert.ok(!(p.compact > 0.6 && p.large > 0.6),
      `sin duplicado pleno a scrollY=${y}`);
  }
  assert.deepEqual(compactTitleProgress(72), { compact: 1, large: 0 });
  assert.deepEqual(compactTitleProgress(600), { compact: 1, large: 0 });
  // Monótono en ambos sentidos: volver arriba deshace el fundido
  // al ritmo del dedo, sin cola temporal.
  let prev = compactTitleProgress(0);
  for (let y = 2; y <= 90; y += 2) {
    const p = compactTitleProgress(y);
    assert.ok(p.compact >= prev.compact && p.large <= prev.large);
    prev = p;
  }
});

test('v289 título · movimiento reducido: cambio seco, sin fundido', () => {
  assert.deepEqual(compactTitleProgress(30, true), { compact: 0, large: 1 });
  assert.deepEqual(compactTitleProgress(80, true), { compact: 1, large: 0 });
});

test('v289 título · CSS sin transición temporal en la compacta', () => {
  const ios = src('ios.css');
  const bar = ios.match(/#compact-bar\{[^}]*--compact-p[^}]*\}/);
  assert.ok(bar, 'compacta gobernada por --compact-p');
  assert.match(bar[0], /opacity:var\(--compact-p,0\)/);
  assert.match(bar[0], /transition:none/,
    'sin cola de 250ms: manda la posición de scroll');
  assert.doesNotMatch(bar[0], /backdrop-filter|gradient/,
    'sin blur ni degradado nuevos');
  const head = ios.match(/header\.top\{[^}]*--large-p[^}]*\}/);
  assert.ok(head, 'título grande gobernado por --large-p');
  assert.match(head[0], /opacity:var\(--large-p,1\)/);
  // La banda anti-degradado de v288 sigue intacta y opaca.
  assert.match(ios, /#top-edge\{display:block;position:fixed[^}]*background:#000[^}]*opacity:1/);
  assert.match(ios, /#compact-bar\{background:#000;border-bottom-color:var\(--hairline\);/,
    'compacta del color literal de la página, como v288');
});

test('v289 título · app sincroniza al scroll y al repintar', () => {
  const app = src('app.js');
  assert.match(app, /syncCompactTitle\(\{[^}]*scrollY/,
    'progreso calculado desde scrollY real');
  const rr = src('render-restore.js');
  assert.match(rr, /setProperty\('--compact-p'/);
  assert.match(rr, /setProperty\('--large-p'/);
  assert.doesNotMatch(app, /scrollY > 72 \|\| \(on && scrollY > 24\)/,
    'fuera el umbral binario con histéresis');
  // Al cambiar de pestaña el estado se sincroniza en el mismo
  // repintado, no 250ms después sobre el título nuevo.
  const render = app.slice(app.indexOf('function renderInner()'));
  assert.match(render.slice(0, render.indexOf('\n}\n')), /syncCompact\(\)/,
    'renderInner sincroniza la compacta antes de entregar el frame');
});

test('v289 versión aine-v289', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v289'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v289'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v289$/m);
});
