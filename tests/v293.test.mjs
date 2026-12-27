import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('v293: diagnóstico de fluidez resume frames sin datos personales', async () => {
  const { summarizeFrames, createPerfLog, perfRowsText } = await import('../perf.js');
  assert.deepEqual(summarizeFrames([0, 16, 50, 67, 120]),
    { frames: 5, gt16: 3, gt34: 1, worstMs: 53 });
  const mem = new Map();
  const log = createPerfLog({ storage: {
    getItem: k => mem.get(k) || null, setItem: (k, v) => mem.set(k, v),
    removeItem: k => mem.delete(k) }, version: 'aine-v293' });
  log.record({ route: 'push:turnos € 1.234,56 correo@ejemplo.es', tapToFirstMs: 42.4,
    frames: 40, gt16: 3, gt34: 1, worstMs: 51.2 });
  const rows = log.read();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].route, 'interaccion');
  assert.doesNotMatch(JSON.stringify(rows), /€|correo|1234/);
  log.record({ route: 'push:turnos', tapToFirstMs: 42, frames: 40, gt16: 3, gt34: 1, worstMs: 51 });
  assert.match(perfRowsText(log.read()), /push:turnos · primer frame 42 ms · >16 ms: 3 · >34 ms: 1 · peor 51 ms/);
});

test('v293: Ajustes índice no construye todas las subpantallas', () => {
  const src = read('view-ajustes.js');
  assert.match(src, /const sub = getSubView/);
  assert.ok(src.indexOf('const sub = getSubView') < src.indexOf('const cuenta ='),
    'la subvista manda antes de construir secciones');
  assert.match(src, /if \(sub === 'avanzado'\) return/);
});

test('v293: Finanzas abre con 30 filas y amplía de 60 en 60', () => {
  assert.match(read('ui-state.js'), /finShow: 30/);
  assert.match(read('actions.js'), /nav\.finShow \+= 60/);
  assert.doesNotMatch(read('actions.js'), /nav\.finShow = 120/);
});

test('v293: render de sync se difiere durante animación y compacto no usa variables por frame', () => {
  assert.match(read('app.js'), /renderForSync/);
  assert.doesNotMatch(read('render-restore.js'), /setProperty\('--compact-p'|setProperty\('--large-p'/);
});

test('v293: versión', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v293'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v293'/);
});

test('v293: vistas retenidas y plegables pesados perezosos', () => {
  const app = read('app.js'), nav = read('nav-cache.js');
  assert.match(app, /createNavCache/);
  assert.match(nav, /schedulePrewarm/);
  assert.match(nav, /invalidateIfDirty/);
  assert.match(read('perf.js'), /installFrameProbe/);
  assert.match(read('view-finanzas.js'), /data-lazy-fin="categorias"/);
  assert.match(read('view-finanzas.js'), /data-lazy-fin="chart"/);
  assert.match(read('view-calendario.js'), /data-lazy-year/);
});
