// Fase 4 (pulido UI/UX/A11y): bote por cobrar destacado en Hoy,
// previsión como estimación, VoiceOver en semana, salto mes/año,
// tabulación cerrada en hojas y háptica diferenciada honesta.
// [texto] Solo texto (regex sobre fuentes): no cuentan como cobertura
// de comportamiento; ver tests/count-tests.mjs y tests/e2e/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app, css } from './sources.mjs';

test('[texto] Fase 4 Hoy: bote por cobrar destacado y previsión como estimación', () => {
  // Fase 2: sin banner duplicado; el bote pendiente vive en Pendientes
  // y la métrica de hoy se tiñe si el de hoy está por cobrar.
  assert.doesNotMatch(app, /today-pending-bote/);
  assert.match(app, /Bote pendiente de cobrar/);
  assert.match(app, /coming-row/);
  assert.match(app, /bote estimado/); // v198: la estimación se rotula en el detalle del hero y con ~ en el tile
  assert.match(app, /Cierre previsto<\/span>\s*<strong[^>]*>~/);
});

test('[texto] Fase 4 Calendario: mes único con etiqueta tipo+bote+turno y salto mes/año', () => {
  assert.match(app, /const aria = \[fmtDate/);
  assert.match(app, /bote pendiente de cobrar' : `bote /);
  assert.match(app, /Vista del calendario/); // v217 S4: selector Mes|Semana, nace en Mes
  assert.match(app, /class="month-grid"/);
  assert.match(app, /data-period=\"\$\{esc\(period\)\}\"/); // v196: esc() en atributos
  assert.match(css, /\.legend\{font-size:var\(--fs-xs\);gap:6px 10px\}/); // v217 V4: rejilla 3 en ios.css (v217.test)
});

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
