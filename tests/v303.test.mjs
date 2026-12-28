import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const exists = f => existsSync(new URL(`../${f}`, import.meta.url));

test('v303 sonda schema 3: dwell y segmentos separados, sin ceros fabricados', async () => {
  const { createFrameProbe, createPerfLog, perfRowsText, PERF_LOG_KEY } = await import('../perf.js');
  assert.equal(PERF_LOG_KEY, 'aine-perf-log-v3');
  let t = 100; const queue = []; const rows = [];
  const probe = createFrameProbe({ record: r => rows.push(r), now: () => t,
    raf: cb => { queue.push(cb); return queue.length; }, cancelRaf: () => {}, durationMs: 80 });
  probe.begin('pestana:calendario', { origin: 'puntero' }); // pointerdown t=100
  t = 102; probe.handler();                                  // handler t=102
  t = 108; probe.dom({ cache: 'hit', nodes: 392 });          // DOM t=108
  t = 180; probe.up();                                       // dedo sube t=180 (dwell 80)
  for (const at of [110, 124, 141, 190]) { t = at; queue.shift()(at); }
  assert.equal(rows.length, 1);
  const r = rows[0];
  assert.equal(r.schema, 3);
  assert.equal(r.dwellMs, 80);
  assert.equal(r.downToHandlerMs, 2);
  assert.equal(r.handlerToDomMs, 6);
  assert.equal(r.domToPaintMs, 2);       // paint = 1.er frame con el DOM (110)
  assert.equal(r.handlerToPaintMs, 8);
  assert.equal(r.tapToFirstMs, 10);
  // Sin pointerup (teclado/programa): dwell null, nunca 0 fabricado.
  const rows2 = []; let t2 = 0; const q2 = [];
  const p2 = createFrameProbe({ record: r => rows2.push(r), now: () => t2,
    raf: cb => { q2.push(cb); return q2.length; }, cancelRaf: () => {}, durationMs: 50 });
  p2.begin('plegable', { origin: 'teclado' });
  t2 = 3; p2.handler();
  t2 = 9; p2.dom({ cache: 'na', nodes: 40 });
  for (const at of [12, 28, 60]) { t2 = at; q2.shift()(at); }
  assert.equal(rows2[0].dwellMs, null);
  assert.equal(rows2[0].tapToFirstMs, 12);
  assert.match(perfRowsText(rows2), /dedo en pantalla —/);
  assert.match(perfRowsText(rows), /dedo en pantalla 80 ms/);
  assert.match(perfRowsText(rows), /handler→paint 8 ms/);
  // Filas schema 2 descartadas aunque vivan en la clave nueva.
  const mem = new Map([[PERF_LOG_KEY, JSON.stringify([
    { schema: 2, route: 'pestana:hoy', tapToFirstMs: 173 },
    { route: 'plegable', tapToFirstMs: 0 },
  ])]]);
  const log = createPerfLog({ storage: { getItem: k => mem.get(k) || null,
    setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) }, version: 'aine-v303' });
  assert.deepEqual(log.read(), []);
  log.record(r);
  assert.equal(log.read()[0].schema, 3);
  assert.equal(log.read()[0].dwellMs, 80);
});

test('v303 plegable: primer frame real (handler y DOM marcados al togglear)', () => {
  const util = read('util.js'), perf = read('perf.js');
  // animateFolds avisa activación y DOM listo; la sonda ya no espera al click.
  assert.match(util, /onActivate/);
  assert.match(util, /onDomReady/);
  assert.match(perf, /plegable/);
  assert.doesNotMatch(perf, /paintAt \?\? probe\.domAt \?\? probe\.handlerAt/);
});

test('v303 early-tap: solo acciones seguras idempotentes, sin guardar/borrar/switch', async () => {
  const { EARLY_ACTIONS, isEarlyAction } = await import('../early-tap.js');
  for (const a of ['push-view', 'pop-view', 'goto', 'search', 'cal-view',
    'cal-style', 'theme', 'fin-cat-kind', 'month', 'fin-month', 'today'])
    assert.equal(isEarlyAction(a), true, a);
  for (const a of ['vibration', 'gestures-toggle', 'bote-income', 'spend-horizon',
    'delete-movement', 'delete-payment', 'unpay', 'skip-payment', 'pay',
    'sync-now', 'export', 'add-category', 'del-category', 'copy-week', 'pending'])
    assert.equal(isEarlyAction(a), false, a);
  assert.ok(EARLY_ACTIONS.size >= 10);
});

test('v303 early-tap: pointerdown actúa, arrastre cancela/revierte, sin doble click', async () => {
  const { installEarlyTap } = await import('../early-tap.js');
  const listeners = {};
  const doc = { addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); } };
  const fire = (type, e) => (listeners[type] || []).forEach(fn => fn(e));
  let activated = 0, reverted = 0;
  const el = { dataset: { action: 'push-view', v: 'datos' }, disabled: false,
    classList: { add() {}, remove() {} },
    closest: sel => sel.includes('data-action') ? el : null,
    hasAttribute: () => false };
  installEarlyTap(doc, { activate: () => { activated++; return () => { reverted++; }; },
    onPress: () => {} });
  const ev = (x, y, extra = {}) => ({ target: el, pointerId: 1, pointerType: 'touch',
    isPrimary: true, button: 0, clientX: x, clientY: y, detail: 1,
    preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {}, ...extra });
  fire('pointerdown', ev(100, 100));
  assert.equal(activated, 1, 'actúa al apoyar, sin esperar al click');
  fire('pointermove', ev(100, 140)); // arrastra/scroll: cancela
  assert.equal(reverted, 1);
  let prevented = false;
  fire('click', ev(100, 140, { preventDefault: () => { prevented = true; } }));
  assert.equal(prevented, true, 'click fantasma suprimido');
  assert.equal(activated, 1, 'sin doble activación');
  // Teclado/VoiceOver: click detail 0 sin pointerdown previo no se suprime.
  let preventedKb = false;
  fire('click', ev(0, 0, { detail: 0, preventDefault: () => { preventedKb = true; } }));
  assert.equal(preventedKb, false);
});

test('v303 barra: tap cambia al apoyar, drag cambia/cancela, Añadir long-press intacto', () => {
  const g = read('gestures.js');
  assert.match(g, /earlySelected|al apoyar/);
  assert.match(g, /originTab/);
  // El menú de Añadir no se abre en pointerdown: solo feedback + timer largo.
  const down = g.slice(g.indexOf('bar.onpointerdown'), g.indexOf('bar.onpointermove'));
  assert.doesNotMatch(down, /openAddMenu\(\)/);
  assert.match(down, /add-pressing/);
  assert.match(g, /longTimer = setTimeout/);
});

test('v303 keep-alive rasterizado: visible casi transparente, inert, misma geometría', () => {
  const css = read('ios.css');
  const block = css.slice(css.indexOf('.nav-keepalive{'));
  assert.doesNotMatch(block.slice(0, 600), /visibility:hidden/);
  assert.match(block.slice(0, 600), /opacity:\.01|opacity:0\.01/);
  assert.match(block.slice(0, 600), /pointer-events:none/);
  const nav = read('nav-cache.js');
  assert.match(nav, /inert = true/);
  assert.match(nav, /aria-hidden/);
  // Memoria acotada: tope de páginas retenidas explícito.
  assert.match(nav, /MAX_KEEPALIVE|cache\.size > \d+/);
});

test('v303 render navegación: sin trabajo síncrono redundante en caché', () => {
  const app = read('app.js'), nav = read('nav-cache.js');
  // Página cacheada preparada: no re-etiquetar ni re-aria en el tap.
  assert.match(app, /cachedPage && .*prepared|prepared.*cachedPage/);
  // take() en una sola pasada y strip de ids diferido fuera del tap.
  assert.match(nav, /data-ka-id.*data-sync-text|data-sync-text.*data-ka-id/s);
});

test('v303 decisiones Adri: 95 aparte de vacaciones, texto explícito', async () => {
  const M = await import('../model.js');
  const st = M.emptyState();
  st.settings.vacationDays = 49;
  for (let i = 1; i <= 10; i++)
    st.shifts.push({ id: 'l' + i, date: `2026-01-${String(i).padStart(2, '0')}`, type: 'libre' });
  for (let i = 1; i <= 5; i++)
    st.shifts.push({ id: 'v' + i, date: `2026-02-0${i}`, type: 'vacaciones' });
  const w = M.workYearSummary(st, 2026, '2026-12-28');
  assert.equal(w.free.target, 95);
  assert.equal(w.free.total, 10, 'vacaciones no suman a los 95');
  assert.equal(w.vacation.total, 5);
  assert.equal(w.vacation.target, 49);
  assert.match(read('view-calendario.js'), /aparte de (las )?vacaciones/);
});

test('v303 decisiones Adri: bote pendiente antiguo visible en Cerrar el día', () => {
  const dia = read('sheets-dia.js');
  assert.match(dia, /pendientesAnteriores|bote pendiente.*anterior|pendiente de cobrar.*desde/i);
});

test('v303 decisiones Adri: vibración al tocar con ajuste para apagar', () => {
  const app = read('app.js'), ajustes = read('view-ajustes.js');
  // Tick iOS sin navigator.vibrate: switch del sistema; ajuste siempre visible.
  assert.match(app, /switch/);
  assert.doesNotMatch(ajustes, /'vibrate' in navigator \? switchRow\('vibrate'/);
  assert.match(ajustes, /switchRow\('vibrate'/);
});

test('v303 decisiones Adri: splash claro (manifest claro según tema)', () => {
  assert.equal(exists('manifest-light.webmanifest'), true);
  const light = JSON.parse(read('manifest-light.webmanifest'));
  assert.equal(light.background_color.toLowerCase(), '#f2f2f7');
  assert.equal(light.theme_color.toLowerCase(), '#f2f2f7');
  assert.match(read('theme-boot.js'), /manifest-light/);
  assert.match(read('scripts/build.mjs'), /manifest-light/);
  assert.match(read('sw.js'), /manifest-light\.webmanifest/);
});

test('v303 punto 8: scripts/capturas antiguos fuera, runtime/tests vivos intactos', () => {
  const e2e = readdirSync(new URL('../tests/e2e/', import.meta.url));
  // capturas-v278.mjs: único pendiente remoto (tarjeta de borrado
  // caducada el 2026-12-28); al borrarlo, quitar esta excepción.
  assert.deepEqual(e2e.filter(f => /^capturas-v\d+\.mjs$/.test(f)
    && f !== 'capturas-v278.mjs'), []);
  assert.equal(exists('capturas-auditoria'), false);
  assert.equal(exists('tests/e2e/perfil-v293.mjs'), false);
  assert.equal(exists('tests/e2e/snapshot-v197.mjs'), false);
  // Lo vivo se queda:
  for (const f of ['tests/e2e/capturas-version.mjs', 'tests/e2e/capturas.mjs',
    'tests/e2e/contrast.mjs', 'tests/e2e/aine.e2e.mjs', 'scripts/build.mjs',
    'screenshot-hoy.svg', 'screenshot-calendario.svg'])
    assert.equal(exists(f), true, f);
});

test('v303 versión y registros', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v303'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v303'/);
  assert.match(read('index.html'), /early-tap\.js/);
  assert.match(read('sw.js'), /'early-tap\.js'/);
});

test('v303 gráfico: pointerdown (detail 0 con clientX) elige por centro, teclado no', () => {
  const act = read('actions.js');
  assert.doesNotMatch(act, /e\?\.detail && e\.clientX/);
  assert.match(act, /e\?\.clientX/);
  // Keep-alive rasterizado no contamina el texto «visible» del E2E:
  // appText se acota a la página activa.
  assert.match(read('tests/e2e/helpers.mjs'), /active-page/);
});
