// Diagnóstico de fluidez local (v294): solo ruta técnica y tiempos.
// Nunca importes, correos, nombres ni texto de filas: la ruta se sanea
// a [a-z0-9:_-] y el registro vive solo en este aparato.
export const PERF_LOG_KEY = 'aine-perf-log-v1';
const MAX_ROWS = 24;
const ROUTE_RE = /^[a-z][a-z-]{0,24}(:[a-z][a-z-]{0,24})?$/;
const cleanRoute = value => {
  const route = String(value ?? '').toLowerCase().trim();
  return ROUTE_RE.test(route) ? route : 'interaccion';
};
const num = value => Math.max(0, Math.round(Number(value) || 0));

export function summarizeFrames(times = []) {
  const clean = (Array.isArray(times) ? times : [])
    .map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  const gaps = [];
  let gt16 = 0, gt25 = 0, gt34 = 0, worstMs = 0;
  for (let i = 1; i < clean.length; i++) {
    const gap = clean[i] - clean[i - 1];
    gaps.push(gap);
    if (gap > 16.7) gt16++;
    if (gap > 25) gt25++;
    if (gap > 34) gt34++;
    if (gap > worstMs) worstMs = gap;
  }
  gaps.sort((a, b) => a - b);
  const median = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 0;
  return { frames: clean.length, gt16, gt25, gt34,
    worstMs: Math.round(worstMs), hz: median > 0 ? Math.round(1000 / median) : 0 };
}

/** @param {{storage?: Storage, version?: string, now?: () => string}} [opts] */
export function createPerfLog({ storage, version = '', now = () => new Date().toISOString() } = {}) {
  const read = () => {
    try {
      const rows = JSON.parse(storage?.getItem(PERF_LOG_KEY) || '[]');
      return Array.isArray(rows) ? rows.filter(r => r && typeof r.route === 'string').slice(-MAX_ROWS) : [];
    } catch { return []; }
  };
  const record = row => {
    const clean = {
      at: now(), route: cleanRoute(row?.route), version: /^[a-z0-9-]{1,24}$/.test(String(version)) ? String(version) : '',
      tapToFirstMs: num(row?.tapToFirstMs), downToHandlerMs: num(row?.downToHandlerMs),
      handlerToFrameMs: num(row?.handlerToFrameMs), frames: num(row?.frames),
      gt16: num(row?.gt16), gt25: num(row?.gt25), gt34: num(row?.gt34),
      worstMs: num(row?.worstMs), hz: num(row?.hz),
    };
    try { storage?.setItem(PERF_LOG_KEY, JSON.stringify([...read(), clean].slice(-MAX_ROWS))); }
    catch { /* diagnóstico opcional */ }
    return clean;
  };
  const clear = () => { try { storage?.removeItem(PERF_LOG_KEY); } catch { /* opcional */ } };
  return { read, record, clear };
}

export const perfRowsText = rows => (Array.isArray(rows) && rows.length
  ? rows.slice(-8).reverse().map(r =>
      `${cleanRoute(r.route)} · primer frame ${num(r.tapToFirstMs)} ms · dedo→handler ${num(r.downToHandlerMs)} ms · handler→frame ${num(r.handlerToFrameMs)} ms · >25 ms: ${num(r.gt25)} · >34 ms: ${num(r.gt34)} · peor ${num(r.worstMs)} ms${r.hz ? ` · ${num(r.hz)} Hz` : ''}`)
      .join('<br>')
  : 'Sin medidas todavía: abre pantallas y hojas y vuelve aquí.');

/**
 * Mide pointerdown→handler→primer frame y huecos rAF. El primer rAF
 * ya es el frame que pinta el cambio; esperar al segundo (v293)
 * sumaba un frame entero a cada medida de Adri.
 * @param {{record?: Function, now?: Function, raf?: Function, cancelRaf?: Function, durationMs?: number}} opts
 */
export function createFrameProbe({ record, now = () => performance.now(),
    raf = cb => requestAnimationFrame(cb), cancelRaf = id => cancelAnimationFrame(id),
    durationMs = 720 } = {}) {
  let active = null;
  const finish = probe => {
    if (active !== probe) return;
    active = null;
    if (probe.rafId) cancelRaf(probe.rafId);
    const summary = summarizeFrames(probe.times);
    const firstAt = probe.firstAt === null ? now() : probe.firstAt;
    record?.({ route: probe.route,
      tapToFirstMs: firstAt - probe.downAt,
      downToHandlerMs: probe.handlerAt - probe.downAt,
      handlerToFrameMs: firstAt - probe.handlerAt,
      ...summary });
  };
  const start = (route, /** @type {{downAt?: number, handlerAt?: number}} */ { downAt, handlerAt } = {}) => {
    if (active) finish(active);
    const handler = Number.isFinite(handlerAt) ? handlerAt : now();
    const probe = { route: cleanRoute(route), handlerAt: handler,
      downAt: Number.isFinite(downAt) && downAt <= handler ? downAt : handler,
      times: [], firstAt: null, rafId: 0 };
    active = probe;
    const loop = t => {
      if (active !== probe) return;
      const at = Number.isFinite(t) ? t : now();
      probe.times.push(at);
      if (probe.firstAt === null) probe.firstAt = at;
      if (at - probe.handlerAt >= durationMs) { finish(probe); return; }
      probe.rafId = raf(loop);
    };
    probe.rafId = raf(loop);
    return probe;
  };
  return { start, finish: () => active && finish(active), active: () => !!active };
}

/** Cablea la sonda a toques reales sin overlay ni datos personales. */
export function installFrameProbe(doc, frameProbe, fillLazyFold) {
  let lastAt = 0, lastRoute = '', pendingDown = null;
  const routeOf = target => {
    const tab = target.closest?.('#tabbar [data-tab]');
    if (tab) return `pestana:${tab.dataset.tab}`;
    const el = target.closest?.('[data-action],summary,[data-sheet-close]');
    if (!el) return '';
    if (el.tagName === 'SUMMARY') return 'plegable';
    if (el.hasAttribute('data-sheet-close')) return 'hoja:cerrar';
    if (['push-view','pop-view','cal-view','theme','cal-style','fin-cat-kind','goto','search'].includes(el.dataset.action))
      return `${el.dataset.action}:${el.dataset.v || el.dataset.scroll || ''}`;
    return '';
  };
  const start = (route, downAt) => {
    const now = performance.now();
    if (route === lastRoute && now - lastAt < 600) return;
    lastRoute = route; lastAt = now;
    frameProbe.start(route, { downAt, handlerAt: now });
  };
  doc.addEventListener('pointerdown', e => {
    const route = routeOf(e.target);
    pendingDown = route ? { route, at: e.timeStamp || performance.now() } : null;
  }, { capture: true, passive: true });
  doc.addEventListener('click', e => {
    fillLazyFold(e.target.closest?.('details[data-lazy-year], details[data-lazy-fin]'));
    const route = routeOf(e.target);
    if (route && !route.startsWith('pestana:'))
      start(route, pendingDown?.route === route ? pendingDown.at : undefined);
  }, true);
  doc.addEventListener('pointerup', e => {
    const tab = e.target.closest?.('#tabbar [data-tab]');
    if (tab) {
      const route = `pestana:${tab.dataset.tab}`;
      start(route, pendingDown?.route === route ? pendingDown.at : undefined);
    }
  }, true);
}
