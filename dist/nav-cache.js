// Vistas retenidas y precalentadas (v293). Abrir no reconstruye
// HTML/DOM en el tap si la vista se preparó en reposo o se dejó atrás:
// se intercambia el nodo ya pintado y solo se mueve transform/opacity.
// La caché se invalida cuando un guardado cambia los datos (época) o
// cuando cambia la firma de UI que afecta a esa pestaña; nunca captura
// el estado: todo llega por getters frescos.
import { $ } from './util.js';
import { workElevation } from './home-model.js';
export function createNavCache(ctx) {
  const { getUI, getPrefs, getState, corrupt, today, syncStatusText, syncAlertState,
    sessionEmail, pageHTMLFor, renderYearSummary,
    renderFinanzasFold, recordError, applyGeometry, animateFolds, labelGroups,
    bindSwipes, bindCalendarSwipe, bindLongPress, openDayContext,
    openMovementContext, openPaymentContext, savePrefs, foldHooks } = ctx;
  const cache = new Map();
  let epoch = 0, dirty = false, timer = 0, lastInteractionAt = 0;
  const pageEpoch = new Map(); // época por página: no vaciado total

  // v303: la firma de navegación no lee localStorage en el tap. La
  // última exportación se cachea y se refresca fuera de navegación
  // (render normal, idle de prewarm, evento storage, markDirty).
  let cachedLastExport = null;
  const refreshSignature = () => {
    try { cachedLastExport = Number(localStorage.getItem('aine-last-export') ||
      localStorage.getItem('argent-last-export') || 0); } catch { cachedLastExport = 0; }
  };
  addEventListener('storage', e => {
    if (['aine-last-export', 'argent-last-export'].includes(e.key)) refreshSignature();
  });
  const signature = tab => {
    const ui = getUI(), prefs = getPrefs();
    // v302 UI3: Hoy/Ajustes dependen también de la última exportación,
    // el recordatorio de copia y la hora/estado de elevación de cierre;
    // sin esto la página retenida servía el aviso/elevación viejos.
    if (cachedLastExport === null) refreshSignature();
    const lastExport = cachedLastExport;
    const backupRemindAt = Number(prefs.backupRemindAt || 0);
    const exportDays = lastExport ? Math.floor((Date.now() - lastExport) / 864e5) : null;
    const elevation = tab === 'hoy' ? workElevation(getState()) : null;
    return JSON.stringify([
      today(), getState().onboarded, corrupt.decisionPending, prefs.theme,
      tab === 'hoy' ? [prefs.weekOpen, lastExport, backupRemindAt,
        Date.now() >= backupRemindAt, exportDays,
        elevation.date, elevation.elevated, elevation.closed,
        elevation.shift?.id || '', elevation.shift?.type || '',
        elevation.shift?.start || '', elevation.shift?.end || '',
        elevation.shift?.start2 || '', elevation.shift?.end2 || ''] :
      tab === 'calendario' ? [ui.calMonth, ui.calWeek, ui.horaShow, ui.chartSel,
        prefs.calView, prefs.calStyle, prefs.calYearOpen] :
      tab === 'finanzas' ? [ui.finCatKind, ui.finFiltersOpen, ui.finFilter,
        ui.finShow, ui.finMonth, ui.chartSel] :
      [prefs.calStyle, sessionEmail(), lastExport, backupRemindAt, exportDays],
    ]);
  };
  const keyFor = (tab = getUI().tab, sub = getUI().subView) =>
    `${tab}:${sub || ''}:${signature(tab)}`;
  const clean = node => {
    if (!node) return node;
    node.classList.remove('push-in', 'pop-in', 'edge-drag');
    node.style.transform = ''; node.style.transition = '';
    return node;
  };
  const markDirty = () => { dirty = true; cachedLastExport = null; };
  const invalidateIfDirty = () => {
    if (!dirty) return;
    dirty = false; epoch++;
    // Época por página: las retenidas quedan stale y se reconstruyen
    // en idle una a una; nunca se sirven ni se vacía todo de golpe.
    for (const node of cache.values()) if (node.dataset.epoch !== String(epoch)) node.dataset.stale='1';
    // Validación por página al usarla; no reconstruir todo en idle.
  };
  let warmHost = null;
  const ensureHost = () => {
    const app = document.querySelector('#app');
    if (!app) return null;
    if (!warmHost?.isConnected || warmHost.parentElement !== app) {
      warmHost = document.createElement('div');
      warmHost.className = 'nav-keepalive'; warmHost.setAttribute('aria-hidden','true');
      warmHost.inert = true; app.append(warmHost);
    }
    return warmHost;
  };
  const hostWarm = node => {
    const host = ensureHost();
    node.classList.add('keepalive-page'); node.classList.remove('active-page');
    node.inert = true; node.setAttribute('aria-hidden','true');
    if (host && node.parentElement !== host) host.append(node);
    // v303: quitar ids duplicados fuera del tap (querySelectorAll en
    // el render de navegación robaba primer frame). La retenida va
    // tras la activa en el DOM e inert/aria-hidden: hasta el idle,
    // getElementById y labels resuelven a la activa, que va antes.
    const stripIds = () => {
      if (!node.classList.contains('keepalive-page')) return; // ya activa otra vez
      node.querySelectorAll('[id]').forEach(el=>{el.dataset.kaId=el.id;el.removeAttribute('id');});
    };
    if (window.requestIdleCallback) requestIdleCallback(stripIds, { timeout: 800 });
    else setTimeout(stripIds, 120);
    return node;
  };
  const MAX_KEEPALIVE = 11; // memoria acotada: 4 pestañas + 7 subpantallas
  const trim = () => { while (cache.size > MAX_KEEPALIVE) {
    const k = cache.keys().next().value; cache.get(k)?.remove(); cache.delete(k); } };
  const take = key => {
    const node = cache.get(key) || null;
    if (!node || node.dataset.stale || node.dataset.epoch !== String(epoch)) {
      if (node) { node.remove(); cache.delete(key); }
      return null;
    }
    cache.delete(key); cache.set(key,node); // LRU touch
    node.classList.remove('keepalive-page'); node.classList.add('active-page');
    node.inert = false; node.removeAttribute('aria-hidden');
    // v303: una sola pasada en el tap (ids + texto de sync). El texto
    // de sync no entra en la firma: se refresca al sacar la página.
    node.querySelectorAll('[data-ka-id],[data-sync-text]').forEach(el => {
      if (el.dataset.kaId) { el.id = el.dataset.kaId; delete el.dataset.kaId; }
      if (!el.hasAttribute('data-sync-text')) return;
      el.textContent = syncStatusText();
      // v331: la píldora de una vista retenida no debe sobrevivir a la sincronización.
      if (!el.classList.contains('sync-pill')) return;
      const status = syncAlertState?.().status;
      if (status && !['syncing','pending','offline','error'].includes(status)) el.remove();
      else el.classList.toggle('busy', status === 'syncing');
    });
    return clean(node);
  };
  const put = (key, node) => { if (!key || !node) return;
    node.dataset.epoch = String(epoch); delete node.dataset.stale;
    cache.delete(key); cache.set(key, hostWarm(clean(node))); trim(); };

  function schedulePrewarm(delay = 80) {
    // v295: cada render llamaba aquí y clearTimeout reiniciaba la
    // espera; navegando seguido el prewarm no llegaba nunca.
    if (timer) return;
    const run = deadline => {
      timer = 0;
      if (deadline && deadline.timeRemaining && deadline.timeRemaining() < 4) { schedulePrewarm(80); return; }
      if (document.hidden || document.querySelector('.sheet') ||
          document.body.classList.contains('nav-animating') ||
          performance.now() - lastInteractionAt < 80) {
        schedulePrewarm(120); return;
      }
      refreshSignature(); // idle: fuera del tap
      const ui = getUI();
      const targets = [];
      for (const tab of ['hoy', 'calendario', 'finanzas', 'ajustes'])
        if (tab !== ui.tab) targets.push([tab, null]);
      for (const sub of ['dinero', 'turnos', 'apariencia', 'datos', 'cuenta', 'avanzado'])
        targets.push(['ajustes', sub]);
      targets.push(['finanzas', 'informes']);
      const next = targets.find(([tab, sub]) => !cache.has(keyFor(tab,sub)));
      if (!next) return;
      try {
        const key = keyFor(next[0], next[1]);
        cache.get(key)?.remove(); cache.delete(key);
        const node = makePage(pageHTMLFor(next[0], next[1]), true);
        node.querySelectorAll('details[data-lazy-year],details[data-lazy-fin]').forEach(fillLazyFold);
        node.dataset.epoch = String(epoch); delete node.dataset.stale;
        cache.set(key, hostWarm(node));
        // Paint verificado: dos rAF tras montar en la capa caliente.
        requestAnimationFrame(() => requestAnimationFrame(() => {
          node.dataset.painted = '1';
        }));
      } catch (err) { recordError(err, 'prewarm'); return; }
      trim();
      schedulePrewarm(16);
    };
    timer = window.requestIdleCallback ? requestIdleCallback(run,{timeout:Math.max(120,delay)}) : setTimeout(()=>run(null),delay);
  }
  // v294: tocar no cancela el prewarm. En uso seguido (Adri abriendo
  // pantallas seguidas) cancelar en cada pointerdown dejaba la caché
  // vacía justo cuando hacía falta; solo se pospone si el toque es
  // muy reciente al disparar el slice.
  addEventListener('pointerdown', () => {
    lastInteractionAt = performance.now();
  }, { capture: true, passive: true });
  addEventListener('click', () => { lastInteractionAt = performance.now(); }, true);

  // Plegables pesados (resumen del año, gráfico/categorías de
  // Finanzas): el cuerpo se monta al abrir, no al pintar la página.
  const fillLazyFold = details => {
    const body = details?.querySelector('[data-lazy-body]');
    if (!body || body.dataset.filled) return;
    body.innerHTML = details.hasAttribute('data-lazy-year')
      ? renderYearSummary() : renderFinanzasFold(details.dataset.lazyFin);
    body.dataset.filled = '1';
    preparePage(body);
  };

function preparePage(page) {
  if (!page) return page;
  page.dataset.prepared = '1';
  applyGeometry(page);
  page.querySelectorAll('.segmented').forEach(seg => {
    const btns = [...seg.querySelectorAll('button')];
    const cur = btns.findIndex(b => b.classList.contains('active'));
    if (cur < 0 || btns.length < 2 || seg.querySelector('.seg-thumb')) return;
    const thumb = document.createElement('span');
    thumb.className = 'seg-thumb'; thumb.setAttribute('aria-hidden', 'true');
    thumb.style.width = `calc((100% - 4px) / ${btns.length})`;
    thumb.style.transform = `translateX(${cur * 100}%)`;
    seg.prepend(thumb);
  });
  labelGroups(page);
  page.querySelectorAll('.segmented button, .chip[data-type], .chip[data-v]').forEach(b =>
    b.setAttribute('aria-pressed', String(b.classList.contains('active'))));
  const weekFold = $('#week-details', page);
  if (weekFold) weekFold.ontoggle = () => { getPrefs().weekOpen = weekFold.open; savePrefs(); };
  const yearFold = $('#cal-year-details', page);
  if (yearFold) yearFold.ontoggle = () => { getPrefs().calYearOpen = yearFold.open; savePrefs(); };
  animateFolds(page, (det, opening) => {
    if (det.id === 'week-details') { getPrefs().weekOpen = opening; savePrefs(); }
    if (det.id === 'cal-year-details') { getPrefs().calYearOpen = opening; savePrefs(); }
  }, fillLazyFold, foldHooks);
  bindSwipes(page);
  if (page.querySelector('#cal-track')) bindCalendarSwipe(page);
  page.querySelectorAll('[data-action="day"]').forEach(el =>
    bindLongPress(el, () => openDayContext(el.dataset.date)));
  page.querySelectorAll('[data-action="movement"]').forEach(el =>
    bindLongPress(el, () => openMovementContext(el.dataset.id)));
  page.querySelectorAll('[data-action="edit-payment"][data-period]').forEach(el => {
    if (el.dataset.period) bindLongPress(el, () =>
      openPaymentContext(el.dataset.type, el.dataset.id, el.dataset.period));
  });
  return page;
}
function makePage(html, full = false) {
  const page = document.createElement('div');
  page.className = 'page'; page.innerHTML = html;
  page.dataset.nodes = String(page.getElementsByTagName('*').length);
  // En el tap solo geometría imprescindible; binds/plegables van tras
  // el primer frame. Precalentada en reposo sí va completa.
  if (full) return preparePage(page);
  applyGeometry(page);
  return page;
}
  const prefetch = (tab, sub=null) => {
    const key=keyFor(tab,sub), node=cache.get(key);
    if (node && !node.dataset.stale) { cache.delete(key); cache.set(key,node); return true; }
    schedulePrewarm(0); return false;
  };
  addEventListener('pointerdown', e => {
    const tabEl=/** @type {any} */(e.target).closest?.('[data-tab]');
    if (tabEl && tabEl.dataset.tab !== 'anadir') prefetch(tabEl.dataset.tab,null);
    const act=/** @type {any} */(e.target).closest?.('[data-action="push-view"],[data-action="goto"]');
    if (act?.dataset.v) prefetch(act.dataset.v === 'informes' ? 'finanzas' : 'ajustes',act.dataset.v);
    if (act?.dataset.tab) prefetch(act.dataset.tab,null);
  }, {capture:true,passive:true});
  return { keyFor, take, put, markDirty, invalidateIfDirty, prefetch, ensureHost, refreshSignature,
    schedulePrewarm, fillLazyFold, preparePage, makePage };
}

/** Repintado de sync diferido: el dato ya está guardado; pintar en
 * mitad de push/hoja/plegable roba frames. Coalesce y pinta al
 * asentarse la animación, sin perder el guardado durable. */
export function createDeferredRender(render) {
  let timer = 0;
  return () => {
    const animating = document.body.classList.contains('nav-animating') ||
      document.body.classList.contains('fold-animating') ||
      !!document.querySelector('.sheet.closing');
    if (!animating) { render(); return; }
    clearTimeout(timer);
    timer = setTimeout(() => { timer = 0; render(); }, 420);
  };
}
