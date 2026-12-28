// Diagnóstico de fluidez local (v303, schema 3): solo ruta técnica y
// tiempos. Nunca importes, correos, nombres ni texto de filas: la ruta
// se sanea a [a-z0-9:_-] y el registro vive solo en este aparato.
// Schema 3 separa el dwell del dedo (down→up) de la respuesta de la
// app: con actuación en pointerdown, dedo→handler ya no esconde los
// ~120 ms que el dedo pasaba apoyado esperando al click (v302: hoy
// dedo→handler 122 ms, plegables 113-133 ms, primer frame del
// plegable a 0 porque nadie marcaba su DOM). Segmento ausente = null
// y se pinta «—», nunca un cero fabricado. La clave v3 descarta las
// filas schema ≤2.
export const PERF_LOG_KEY = 'aine-perf-log-v3';
const MAX_ROWS = 24;
const ROUTE_RE = /^[a-z][a-z-]{0,24}(:[a-z][a-z-]{0,24})?$/;
const cleanRoute = value => {
  const route = String(value ?? '').toLowerCase().trim();
  return ROUTE_RE.test(route) ? route : 'interaccion';
};
const num = value => Math.max(0, Math.round(Number(value) || 0));
// Segmento temporal: null si no ocurrió (sin up, sin DOM, sin paint).
const seg = value => value === null || value === undefined ||
  !Number.isFinite(Number(value)) ? null : Math.max(0, Math.round(Number(value)));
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
        ? rows.filter(r => r && r.schema === 3 && typeof r.route === 'string').slice(-MAX_ROWS)
        : [];
    } catch { return []; }
  };
  const record = row => {
    const clean = {
      schema: 3,
      at: now(), route: cleanRoute(row?.route),
      version: /^[a-z0-9-]{1,24}$/.test(String(version)) ? String(version) : '',
      origin: cleanOrigin(row?.origin), cache: cleanCache(row?.cache),
      nodes: num(row?.nodes),
      dwellMs: seg(row?.dwellMs),
      tapToFirstMs: seg(row?.tapToFirstMs),
      downToHandlerMs: seg(row?.downToHandlerMs),
      handlerToDomMs: seg(row?.handlerToDomMs),
      domToPaintMs: seg(row?.domToPaintMs),
      handlerToPaintMs: seg(row?.handlerToPaintMs),
      handlerMs: seg(row?.handlerMs),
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

const fmtSeg = value => seg(value) === null ? '—' : `${seg(value)} ms`;
export const perfRowsText = rows => (Array.isArray(rows) && rows.length
  ? rows.slice(-8).reverse().map(r =>
      `${cleanRoute(r.route)} · primer frame ${fmtSeg(r.tapToFirstMs)} · origen ${cleanOrigin(r.origin)} · cache ${cleanCache(r.cache)} · nodos ${num(r.nodes)} · dedo en pantalla ${fmtSeg(r.dwellMs)} · dedo→handler ${fmtSeg(r.downToHandlerMs)} · handler→DOM ${fmtSeg(r.handlerToDomMs)} · DOM→paint ${fmtSeg(r.domToPaintMs)} · handler→paint ${fmtSeg(r.handlerToPaintMs)} · handler ${fmtSeg(r.handlerMs)} · longtask ${num(r.longTasks)}/${num(r.longTaskMs)} ms · >25 ms: ${num(r.gt25)} · >34 ms: ${num(r.gt34)} · peor ${num(r.worstMs)} ms${r.hz ? ` · ${num(r.hz)} Hz` : ''}`)
      .join('<br>')
  : 'Sin medidas todavía: abre pantallas y hojas y vuelve aquí.');

/**
 * Sonda coherente v303. Todas las marcas salen del mismo reloj
 * (performance.now() al ejecutarse el handler/rAF), nunca de
 * event.timeStamp. Paint = timestamp del primer frame rAF que ya
 * incluye el DOM (frameTime >= domAt): con el segundo rAF de v295
 * DOM→paint medía 16-33 ms a 60 Hz aunque el primer frame pintara
 * a tiempo, y el objetivo <16 ms era inalcanzable por definición.
 * Si falta una marca (sin up, sin DOM,
 * sin paint), su segmento es null: no se inventa un cero ni se
 * sustituye paint por handler (eso daba el plegable a 0 en v302).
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
    const diff = (a, b) => a !== null && a !== undefined && b !== null && b !== undefined ? a - b : null;
    record?.({ schema: 3, route: probe.route, origin: probe.origin,
      cache: probe.cache, nodes: probe.nodes,
      dwellMs: diff(probe.upAt, probe.downAt),
      tapToFirstMs: diff(probe.paintAt, probe.downAt),
      downToHandlerMs: diff(probe.handlerAt, probe.downAt),
      handlerToDomMs: diff(probe.domAt, probe.handlerAt),
      domToPaintMs: diff(probe.paintAt, probe.domAt),
      handlerToPaintMs: diff(probe.paintAt, probe.handlerAt),
      handlerMs: diff(probe.handlerEndAt || probe.domAt, probe.handlerAt),
      longTasks: probe.longTasks, longTaskMs: probe.longTaskMs,
      ...summary });
  };
  const loop = (probe, frameTime) => {
    const at = now(); // ejecución para gaps/duración
    probe.times.push(at);
    if (probe.domAt && !probe.paintAt) {
      const ft = Number.isFinite(frameTime) ? frameTime : at;
      // Frame que empezó antes del DOM no lo pinta: esperar al siguiente.
      if (ft >= probe.domAt) probe.paintAt = ft;
      else probe.rafAfterDomAt = at;
    }
    if (at - probe.handlerAt >= durationMs) { finish(probe); return; }
    probe.rafId = raf(ts => loop(probe, ts));
  };
  const begin = (route, { origin = 'puntero' } = {}) => {
    if (active) finish(active);
    active = { route: cleanRoute(route), origin: cleanOrigin(origin),
      downAt: now(), upAt: null, handlerAt: null, handlerEndAt: null, domAt: null,
      rafAfterDomAt: null, paintAt: null, cache: 'na', nodes: 0,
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
      active.rafId = raf(ts => loop(active, ts));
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
  const up = () => { if (active && !active.upAt) active.upAt = now(); };
  const handlerEnd = () => { if (active && !active.handlerEndAt) active.handlerEndAt = now(); };
  const start = (route, opts = {}) => {
    begin(route, { origin: opts.origin || 'programa' });
    return handler(route, opts.origin || 'programa');
  };
  return { begin, handler, dom, up, handlerEnd, start,
    finish: () => active && finish(active), active: () => !!active,
    route: () => active?.route || '' };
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
  // Dwell: cuándo sube el dedo, actúe la app en down o en click.
  doc.addEventListener('pointerup', () => frameProbe.up(),
    { capture: true, passive: true });
  doc.addEventListener('pointercancel', () => frameProbe.finish(),
    { capture: true, passive: true });
  doc.addEventListener('click', e => {
    fillLazyFold(e.target.closest?.('details[data-lazy-year], details[data-lazy-fin]'));
    const route = routeOf(e.target);
    // Con actuación en pointerdown el handler ya se marcó al apoyar
    // (early-tap/barra/plegable); este click solo marca lo que sigue
    // actuando en click (teclado/VoiceOver y controles no seguros).
    if (route && frameProbe.route() === route) frameProbe.handler(route, e.detail === 0 ? 'teclado' : 'puntero');
    else if (route && e.detail === 0) frameProbe.handler(route, 'teclado');
  }, true);
  doc.addEventListener('keydown', e => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const route = routeOf(e.target);
    if (route) frameProbe.begin(route, { origin: 'teclado' });
  }, true);
}
