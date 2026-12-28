import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('v295: sonda coherente pointerdown→handler→DOM→paint y descarta filas viejas', async () => {
  const { createFrameProbe, createPerfLog, perfRowsText, PERF_LOG_KEY } = await import('../perf.js');
  assert.equal(PERF_LOG_KEY, 'aine-perf-log-v3'); // v303 schema 3
  let t = 100; const queue = []; const rows = [];
  const probe = createFrameProbe({ record: r => rows.push(r), now: () => t,
    raf: cb => { queue.push(cb); return queue.length; }, cancelRaf: () => {}, durationMs: 60 });
  probe.begin('pestana:hoy', { origin: 'puntero' });
  t = 112; probe.handler();
  t = 120; probe.dom({ cache: 'hit', nodes: 207 });
  // rAF timestamps are frame-start times and may predate handler work;
  // execution time is the coherent clock for every component.
  for (const at of [121, 138, 155, 172]) { t = at; queue.shift()(at - 30); }
  assert.equal(rows.length, 1);
  assert.equal(rows[0].schema, 3); // v303
  assert.equal(rows[0].downToHandlerMs, 12);
  assert.equal(rows[0].handlerToDomMs, 8);
  assert.equal(rows[0].domToPaintMs, 5); // v303: 1.er frame con el DOM (ts 125)
  assert.equal(rows[0].tapToFirstMs, 25); // v303
  assert.equal(rows[0].cache, 'hit');
  assert.equal(rows[0].nodes, 207);
  const mem = new Map([[PERF_LOG_KEY, JSON.stringify([
    { route: 'pestana:hoy', tapToFirstMs: 104 },
  ])]]);
  const log = createPerfLog({ storage: { getItem: k => mem.get(k) || null,
    setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) }, version: 'aine-v304' });
  assert.deepEqual(log.read(), []);
  log.record(rows[0]);
  assert.match(perfRowsText(log.read()), /cache hit · nodos 207 · dedo en pantalla — · dedo→handler 12 ms · handler→DOM 8 ms · DOM→paint 5 ms · handler→paint 13 ms/);
});

test('v295: prewarm no se reinicia en cada render y marca paint/caché', () => {
  const nav = read('nav-cache.js'), app = read('app.js'), perf = read('perf.js');
  assert.match(nav, /if \(timer\) return;/);
  assert.match(nav, /dataset\.painted/);
  assert.match(nav, /requestAnimationFrame\(\(\) => requestAnimationFrame/);
  assert.match(app, /frameProbe\.dom\(\{ cache:/);
  assert.match(perf, /origin/);
  assert.doesNotMatch(perf, /e\.timeStamp \|\| performance\.now\(\)/);
});

test('v295: versión', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v304'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v304'/);
});
