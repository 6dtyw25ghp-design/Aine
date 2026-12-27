// Diagnóstico de fluidez local (v293): solo ruta técnica y tiempos.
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
  let gt16 = 0, gt34 = 0, worstMs = 0;
  for (let i = 1; i < clean.length; i++) {
    const gap = clean[i] - clean[i - 1];
    if (gap > 16.7) gt16++;
    if (gap > 34) gt34++;
    if (gap > worstMs) worstMs = gap;
  }
  return { frames: clean.length, gt16, gt34, worstMs: Math.round(worstMs) };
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
      tapToFirstMs: num(row?.tapToFirstMs), frames: num(row?.frames),
      gt16: num(row?.gt16), gt34: num(row?.gt34), worstMs: num(row?.worstMs),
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
      `${cleanRoute(r.route)} · primer frame ${num(r.tapToFirstMs)} ms · >16 ms: ${num(r.gt16)} · >34 ms: ${num(r.gt34)} · peor ${num(r.worstMs)} ms`)
      .join('<br>')
  : 'Sin medidas todavía: abre pantallas y hojas y vuelve aquí.');

/**
 * Mide toque→primer frame pintado y huecos rAF durante la animación.
 * Inyectable para tests; en app usa performance/rAF reales.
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
    record?.({ route: probe.route,
      tapToFirstMs: probe.firstAt === null ? now() - probe.startedAt : probe.firstAt - probe.startedAt,
      ...summary });
  };
  const start = route => {
    if (active) finish(active);
    const probe = { route: cleanRoute(route), startedAt: now(), times: [], firstAt: null, rafId: 0 };
    active = probe;
    const loop = t => {
      if (active !== probe) return;
      const at = Number.isFinite(t) ? t : now();
      probe.times.push(at);
      if (probe.times.length === 2) probe.firstAt = at; // segundo rAF: ya hubo pintura
      if (at - probe.startedAt >= durationMs) { finish(probe); return; }
      probe.rafId = raf(loop);
    };
    probe.rafId = raf(loop);
    return probe;
  };
  return { start, finish: () => active && finish(active), active: () => !!active };
}

/** Cablea la sonda a toques reales sin overlay ni datos personales. */
export function installFrameProbe(doc, frameProbe, fillLazyFold) {
  let lastAt = 0, lastRoute = '';
  const start = route => {
    const now = performance.now();
    if (route === lastRoute && now - lastAt < 600) return;
    lastRoute = route; lastAt = now; frameProbe.start(route);
  };
  doc.addEventListener('click', e => {
    fillLazyFold(e.target.closest?.('details[data-lazy-year], details[data-lazy-fin]'));
    const el = e.target.closest?.('[data-action],summary,[data-sheet-close]');
    if (!el) return;
    if (el.tagName === 'SUMMARY') start('plegable');
    else if (el.hasAttribute('data-sheet-close')) start('hoja:cerrar');
    else if (['push-view','pop-view','cal-view','theme','cal-style','fin-cat-kind','goto','search'].includes(el.dataset.action))
      start(`${el.dataset.action}:${el.dataset.v || el.dataset.scroll || ''}`);
  }, true);
  doc.addEventListener('pointerup', e => {
    const tab = e.target.closest?.('#tabbar [data-tab]');
    if (tab) start(`pestana:${tab.dataset.tab}`);
  }, true);
}
