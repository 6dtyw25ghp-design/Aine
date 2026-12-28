import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('v294: Fluidez separa dedo, handler y primer frame; >25 y Hz', async () => {
  const { summarizeFrames, createFrameProbe, createPerfLog, perfRowsText } = await import('../perf.js');
  assert.deepEqual(summarizeFrames([0, 17, 34, 51, 85]),
    { frames: 5, gt16: 4, gt25: 1, gt34: 0, worstMs: 34, hz: 59 });
  let t = 100; const queue = []; const rows = [];
  const probe = createFrameProbe({ record: r => rows.push(r), now: () => t,
    raf: cb => { queue.push(cb); return queue.length; }, cancelRaf: () => {}, durationMs: 60 });
  probe.begin('pestana:hoy', { origin: 'puntero' }); t = 100; probe.handler(); probe.dom({ cache: 'hit', nodes: 1 });
  for (const at of [108, 125, 142, 160]) { t = at; queue.shift()(at); }
  assert.equal(rows.length, 1);
  assert.equal(rows[0].downToHandlerMs, 0);
  assert.equal(rows[0].domToPaintMs, 8); // v303: 1.er frame con el DOM
  assert.equal(rows[0].tapToFirstMs, 8); // v303
  const mem = new Map();
  const log = createPerfLog({ storage: { getItem: k => mem.get(k) || null,
    setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) }, version: 'aine-v306' });
  log.record(rows[0]);
  assert.match(perfRowsText(log.read()), /dedo en pantalla — · dedo→handler 0 ms · handler→DOM 0 ms · DOM→paint 8 ms · handler→paint 8 ms/);
  assert.match(perfRowsText(log.read()), />25 ms: 0 · >34 ms: 0 · peor 18 ms · 59 Hz/);
});

test('v294: probe nace en pointerdown y prewarm no se cancela al tocar', () => {
  const perf = read('perf.js'), nav = read('nav-cache.js');
  assert.match(perf, /addEventListener\('pointerdown'/);
  assert.match(perf, /downAt/);
  assert.doesNotMatch(nav, /pointerdown[^\n]*clearTimeout\(timer\)/);
  assert.match(nav, /schedulePrewarm\(delay = 80\)/);
  assert.match(nav, /'avanzado'/);
});

test('v294: navegación no captura tecleados ni segmentados salientes', () => {
  const app = read('app.js');
  assert.match(app, /skipTyped: ui\.skipTypedOnce \|\| navigationOnly/);
  assert.match(app, /const prevSeg = samePage && !navigationOnly/);
});

test('v294: versión', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v306'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v306'/);
});
