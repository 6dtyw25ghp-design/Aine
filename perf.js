// Diagnóstico de fluidez local (v295): solo ruta técnica y tiempos.
// Nunca importes, correos, nombres ni texto de filas: la ruta se sanea
// a [a-z0-9:_-] y el registro vive solo en este aparato. La clave v2
// descarta las filas v293/v294: sin esquema, la v294 las pintaba con
// componentes a cero y un primer frame de 104 ms parecía imposible.
export const PERF_LOG_KEY = 'aine-perf-log-v2';
const MAX_ROWS = 24;
const ROUTE_RE = /^[a-z][a-z-]{0,24}(:[a-z][a-z-]{0,24})?$/;
const cleanRoute = value => {
  const route = String(value ?? '').toLowerCase().trim();
  return ROUTE_RE.test(route) ? route : 'interaccion';
};
const num = value => Math.max(0, Math.round(Number(value) || 0));
const cleanCache = value => ['hit', 'miss', 'na'].includes(value) ? value : 'na';
const cleanOrigin = value => ['puntero', 'teclado', 'gesto', 'programa'].includes(value)
  ? value : 'programa';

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
      return Array.isArray(rows)
        ? rows.filter(r => r && r.schema === 2 && typeof r.route === 'string').slice(-MAX_ROWS)
        : [];
    } catch { return []; }
  };
  const record = row => {
    const clean = {
      schema: 2,
      at: now(), route: cleanRoute(row?.route),
      version: /^[a-z0-9-]{1,24}$/.test(String(version)) ? String(version) : '',
      origin: cleanOrigin(row?.origin), cache: cleanCache(row?.cache),
      nodes: num(row?.nodes),
      tapToFirstMs: num(row?.tapToFirstMs),
      downToHandlerMs: num(row?.downToHandlerMs),
      handlerToDomMs: num(row?.handlerToDomMs),
      domToPaintMs: num(row?.domToPaintMs),
      handlerMs: num(row?.handlerMs),
      longTasks: num(row?.longTasks), longTaskMs: num(row?.longTaskMs),
      frames: num(row?.frames),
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
      `${cleanRoute(r.route)} · primer frame ${num(r.tapToFirstMs)} ms · origen ${cleanOrigin(r.origin)} · cache ${cleanCache(r.cache)} · nodos ${num(r.nodes)} · dedo→handler ${num(r.downToHandlerMs)} ms · handler→DOM ${num(r.handlerToDomMs)} ms · DOM→paint ${num(r.domToPaintMs)} ms · handler ${num(r.handlerMs)} ms · longtask ${num(r.longTasks)}/${num(r.longTaskMs)} ms · >25 ms: ${num(r.gt25)} · >34 ms: ${num(r.gt34)} · peor ${num(r.worstMs)} ms${r.hz ? ` · ${num(r.hz)} Hz` : ''}`)
      .join('<br>')
  : 'Sin medidas todavía: abre pantallas y hojas y vuelve aquí.');

/**
 * Sonda coherente v295. Todas las marcas salen del mismo reloj
 * (performance.now() al ejecutarse el handler/rAF), nunca de
 * event.timeStamp ni del timestamp de rAF: ese último es el inicio
 * del frame y puede ser anterior a un handler largo, lo que daba
 * componentes a cero. Primer frame = segundo rAF tras el DOM listo
 * (el primero corre antes de pintar; el segundo ya lo ha pintado).
 * @param {{record?: Function, now?: Function, raf?: Function,
 *   cancelRaf?: Function, durationMs?: number, longTaskObserver?: any}} opts
 */
export function createFrameProbe({ record, now = () => performance.now(),
    raf = cb => requestAnimationFrame(cb), cancelRaf = id => cancelAnimationFrame(id),
    durationMs = 720, longTaskObserver } = {}) {
  let active = null;
  const finish = probe => {
    if (active !== probe) return;
    active = null;
    if (probe.rafId) cancelRaf(probe.rafId);
    try { probe.observer?.disconnect(); } catch { /* opcional */ }
    if (!probe.handlerAt) return; // toque cancelado: no es una apertura
    const summary = summarizeFrames(probe.times);
    const paintAt = probe.paintAt ?? probe.domAt ?? probe.handlerAt;
    record?.({ schema: 2, route: probe.route, origin: probe.origin,
      cache: probe.cache, nodes: probe.nodes,
      tapToFirstMs: paintAt - probe.downAt,
      downToHandlerMs: probe.handlerAt - probe.downAt,
      handlerToDomMs: (probe.domAt ?? probe.handlerAt) - probe.handlerAt,
      domToPaintMs: paintAt - (probe.domAt ?? probe.handlerAt),
      handlerMs: (probe.handlerEndAt ?? probe.domAt ?? probe.handlerAt) - probe.handlerAt,
      longTasks: probe.longTasks, longTaskMs: probe.longTaskMs,
      ...summary });
  };
  const loop = probe => {
    const at = now(); // ejecución, no timestamp del frame
    probe.times.push(at);
    if (probe.domAt && !probe.rafAfterDomAt) probe.rafAfterDomAt = at;
    else if (probe.domAt && !probe.paintAt) probe.paintAt = at;
    if (at - probe.handlerAt >= durationMs) { finish(probe); return; }
    probe.rafId = raf(() => loop(probe));
  };
  const begin = (route, { origin = 'puntero' } = {}) => {
    if (active) finish(active);
    active = { route: cleanRoute(route), origin: cleanOrigin(origin),
      downAt: now(), handlerAt: 0, handlerEndAt: 0, domAt: 0,
      rafAfterDomAt: 0, paintAt: 0, cache: 'na', nodes: 0,
      times: [], rafId: 0, longTasks: 0, longTaskMs: 0, observer: null };
    return active;
  };
  const handler = (route, origin) => {
    if (!active || (route && cleanRoute(route) !== active.route))
      begin(route || 'interaccion', { origin: origin || 'programa' });
    if (!active.handlerAt) {
      active.handlerAt = now();
      try {
        const Observer = longTaskObserver ||
          (typeof PerformanceObserver !== 'undefined' ? PerformanceObserver : null);
        if (Observer) {
          active.observer = new Observer(list => {
            for (const e of list.getEntries()) {
              active.longTasks++; active.longTaskMs += Math.round(e.duration || 0);
            }
          });
          active.observer.observe({ entryTypes: ['longtask'] });
        }
      } catch { /* Safari puede no exponer longtask */ }
      active.rafId = raf(() => loop(active));
    }
    return active;
  };
  const dom = (/** @type {{cache?: string, nodes?: number}} */ { cache, nodes } = {}) => {
    if (!active) return;
    if (!active.handlerAt) handler(active.route, active.origin);
    if (!active.domAt) active.domAt = now();
    if (cache) active.cache = cleanCache(cache);
    if (nodes) active.nodes = num(nodes);
  };
  const handlerEnd = () => { if (active && !active.handlerEndAt) active.handlerEndAt = now(); };
  // Compatibilidad con llamadas v294 (start(route,{downAt,handlerAt})).
  const start = (route, opts = {}) => {
    begin(route, { origin: opts.origin || 'programa' });
    return handler(route, opts.origin || 'programa');
  };
  return { begin, handler, dom, handlerEnd, start,
    finish: () => active && finish(active), active: () => !!active };
}

/** Cablea la sonda a toques reales sin overlay ni datos personales. */
export function installFrameProbe(doc, frameProbe, fillLazyFold) {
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
  doc.addEventListener('pointerdown', e => {
    const route = routeOf(e.target);
    if (route) frameProbe.begin(route, { origin: 'puntero' });
  }, { capture: true, passive: true });
  doc.addEventListener('pointercancel', () => frameProbe.finish(),
    { capture: true, passive: true });
  doc.addEventListener('click', e => {
    fillLazyFold(e.target.closest?.('details[data-lazy-year], details[data-lazy-fin]'));
    const route = routeOf(e.target);
    if (route && !route.startsWith('pestana:'))
      frameProbe.handler(route, e.detail === 0 ? 'teclado' : 'puntero');
  }, true);
  doc.addEventListener('pointerup', e => {
    const tab = e.target.closest?.('#tabbar [data-tab]');
    if (tab) frameProbe.handler(`pestana:${tab.dataset.tab}`, 'puntero');
  }, true);
  doc.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const route = routeOf(e.target);
    if (route) frameProbe.begin(route, { origin: 'teclado' });
  }, true);
}
