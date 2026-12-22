import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { springStep } = await import('../gestures.js');


// Adri (2026-12-22): «Rediseña por completo la barra inferior
// animación incluida». Libre previsto automático (v230) confirmado.
test('v231 barra: DOM persistente y muelle con velocidad, solo transform', () => {
  const g = read('gestures.js');
  assert.match(g, /dataset\.built/); // no se recrea en cada render
  assert.match(g, /requestAnimationFrame/);
  const css = read('ios.css');
  const v231 = css.slice(css.indexOf('v231'));
  assert.match(v231, /#tabbar/);
  assert.doesNotMatch(v231, /transition:[^;}]*\b(width|height|top|left)\b/);
  // Muelle: parte con velocidad, se pasa un poco y asienta en el destino.
  let s = { x: 0, v: 900 };
  let max = 0;
  for (let i = 0; i < 240; i++) { s = springStep(s, 200, 1 / 60); max = Math.max(max, s.x); }
  assert.ok(max > 200, `sobrepasa con inercia: ${max}`);
  assert.ok(Math.abs(s.x - 200) < 0.5 && Math.abs(s.v) < 5, JSON.stringify(s));
});

test('v231 versión aine-v245', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v245'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v245'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v245$/m);
});
