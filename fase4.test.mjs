// Fase 4 (pulido UI/UX/A11y): bote por cobrar destacado en Hoy,
// previsión como estimación, VoiceOver en semana, salto mes/año,
// tabulación cerrada en hojas y háptica diferenciada honesta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app, css } from './sources.mjs';

test('Fase 4 Hoy: bote por cobrar destacado y previsión como estimación', () => {
  assert.match(app, /today-pending-bote/);
  assert.match(app, /Bote por cobrar/);
  assert.match(app, /metric-pending/);
  assert.match(app, /Cierre previsto <span class="estimate-tag">estimación<\/span>/);
  assert.match(css, /\.today-pending-bote\{/);
});

test('Fase 4 Calendario: semana con etiqueta tipo+bote+turno y salto mes/año', () => {
  assert.match(app, /const ariaDay = \[/);
  assert.match(app, /bote pendiente de cobrar' : `bote /);
  assert.match(app, /role="group" aria-label="Vista del calendario"/);
  assert.match(app, /aria-pressed="\$\{getCalView\(\) === 'mes'\}"/);
  assert.match(app, /class="month-grid"/);
  assert.match(app, /data-period="\$\{period\}"/);
  assert.match(css, /\.legend\{font-size:12px;gap:6px 10px\}/);
});

test('Fase 4 Hojas: Tab cicla dentro y cifras con aria-live', () => {
  assert.match(app, /root\.onkeydown = e => \{\s*\n\s*if \(e\.key !== 'Tab'\) return;/);
  assert.match(app, /lastEl\.focus\(\{ preventScroll: true \}\)/);
  // Importe del teclado y avisos ya viven en regiones aria-live.
  assert.match(app, /role="status" aria-live="polite" aria-label="Importe:/);
});

test('Fase 4 Háptica diferenciada y honesta en iPhone web', () => {
  assert.match(app, /const HAPTIC = \{ tap: 8, ok: \[12, 40, 12\], info: 8, error: \[28, 50, 28\], long: 18 \}/);
  assert.match(app, /vibrate\('ok'\)/);
  assert.match(app, /vibrate\('error'\)/);
  assert.match(app, /en iPhone web no vibra/);
});
