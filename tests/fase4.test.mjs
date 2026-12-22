// Fase 4 (pulido UI/UX/A11y): bote por cobrar destacado en Hoy,
// previsión como estimación, VoiceOver en semana, salto mes/año,
// tabulación cerrada en hojas y háptica diferenciada honesta.
// [texto] Solo texto (regex sobre fuentes): no cuentan como cobertura
// de comportamiento; ver tests/count-tests.mjs y tests/e2e/.
// v251 (P3-31): Hoy y Calendario salieron convertidos a comportamiento
// en tests/v251.test.mjs; quedan Hojas (Tab) y Háptica.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app, css } from './sources.mjs';



test('[texto] Fase 4 Hojas: Tab cicla dentro y cifras con aria-live', () => {
  assert.match(app, /root\.onkeydown = e => \{\s*\n\s*if \(e\.key !== 'Tab'\) return;/);
  assert.match(app, /lastEl\.focus\(\{ preventScroll: true \}\)/);
  // Importe del teclado y avisos ya viven en regiones aria-live.
  assert.match(app, /role="status" aria-live="polite" aria-label="Importe:/);
});

test('[texto] Fase 4 Háptica diferenciada y honesta en iPhone web', () => {
  assert.match(app, /const HAPTIC = \{ tap: 8, ok: \[12, 40, 12\], info: 8, error: \[28, 50, 28\], long: 18 \}/);
  assert.match(app, /vibrate\('ok'\)/);
  assert.match(app, /vibrate\('error'\)/);
  // Fase 1 v9: el interruptor solo aparece si la plataforma vibra.
  assert.match(app, /'vibrate' in navigator/);
});
