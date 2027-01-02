// Hojas (sheets.js): escudo anti-ghost-tap + open/close/chain/history
// y arrastre para cerrar, extraídos de app.js (Fase 1, Paso 4) verbatim,
// sin mejorar nada en el mismo paso. Factory con contexto inyectado:
// render para el refresco pendiente al cerrar y consumeDayRefresh para
// leer/limpiar ese aviso sin capturar estado de app.js. chainToken vive
// aquí; fuera solo se invalida con bumpChainToken().
import { $, esc, reducedMotion, icon, currentTranslate, applyGeometry, animateFolds } from './util.js';
import { MOTION } from './motion.js';

export function createSheets(ctx) {
  const { render, consumeDayRefresh, gesturesOff = () => false, frameProbe } = ctx;
  // Escudo anti-ghost-tap: si una hoja se abre/cambia durante un gesto de
  // puntero (soltar en la barra, pulsación larga, arrastrar para cerrar), el
  // navegador aún despacha después el click sintético de ese mismo dedo. Sin
  // escudo, ese click cae sobre la fila de la hoja recién abierta que queda
  // bajo el dedo (p. ej. Ingreso/Transferencia bajo el +) y encadena otra hoja
  // sin que Adri la toque. Se consume solo ese primer click, en captura y
  // antes que cualquier handler, si llega pronto y cerca del punto de suelta.
  let sheetGeneration = 0;
  const activePointers = new Map();
  let ghostClickShield = null;
  const armGhostClickShield = (x, y) => {
    ghostClickShield = { x, y, until: performance.now() + 400 }; // el click sintético llega a <50 ms; 800 se comía toques legítimos
  };
  const markSheetChangedForActivePointers = () => {
    sheetGeneration++;
    for (const p of activePointers.values()) p.sheetChanged = true;
  };
  document.addEventListener('pointerdown', e => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    activePointers.set(e.pointerId, {
      x: e.clientX, y: e.clientY, sheetGeneration, sheetChanged: false,
    });
  }, true);
  document.addEventListener('pointermove', e => {
    const p = activePointers.get(e.pointerId);
    if (p) { p.x = e.clientX; p.y = e.clientY; }
  }, { capture: true, passive: true });
  // En burbuja a propósito: los handlers del objetivo (barra, hoja) ya han
  // podido abrir/cerrar la hoja cuando este listener arma el escudo.
  document.addEventListener('pointerup', e => {
    const p = activePointers.get(e.pointerId);
    activePointers.delete(e.pointerId);
    if (p && (p.sheetChanged || p.sheetGeneration !== sheetGeneration))
      armGhostClickShield(e.clientX, e.clientY);
  });
  document.addEventListener('pointercancel', e => {
    activePointers.delete(e.pointerId);
  }, true);
  document.addEventListener('click', e => {
    if (!ghostClickShield) return;
    if (performance.now() > ghostClickShield.until) { ghostClickShield = null; return; }
    if (e.detail === 0) return; // teclado / lector de pantalla: no es el fantasma
    if (Math.hypot(e.clientX - ghostClickShield.x, e.clientY - ghostClickShield.y) > 56) return;
    ghostClickShield = null;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  // ---------- Hojas ----------
  let sheetCleanup = null;
  let nextSheetChained = false; // menú -> formulario: entrada corta, sin espera muerta
  let chainToken = 0;
  let ignoreNextPop = false;
  let sheetHistoryOpen = false; // una sola entrada de historial por cadena de hojas
  const syncPressed = root => root.querySelectorAll(
    '.segmented button,.chip[data-type],.chip[data-method],.quick-amounts button[data-quick],[data-hora-quick]')
    .forEach(b => b.setAttribute('aria-pressed', String(b.classList.contains('active'))));
  // v292: entrada WAAPI lanzada al FINAL del montaje. Antes era CSS
  // animation desde el innerHTML: el reloj corría mientras JS ataba
  // gestos y montaba el formulario, y el primer frame pintado ya iba
  // a mitad de recorrido (lag/salto al abrir, vídeo de Adri). Ahora
  // el primer frame es el inicio exacto, solo transform/opacity.
  // sheet-animating es de UNA hoja: la promesa de la anterior
  // (encadenada/cerrada a mitad) resolvía después y apagaba la clase
  // de la que seguía animando (will-change/blur a destiempo).
  let animatingFor = null;
  const setAnimating = el => { animatingFor = el;
    document.body.classList.add('sheet-animating'); };
  const clearAnimating = el => { if (animatingFor !== el) return;
    animatingFor = null; document.body.classList.remove('sheet-animating'); };
  const isCurrentSheet = el => !!el?.isConnected &&
    $('.sheet', $('#sheet-root')) === el;
  function animateSheetIn(sheetEl, root, { chained, slide, context }) {
    if (reducedMotion() || slide || !sheetEl.animate) return;
    const scrim = $('.scrim', root);
    const dur = context ? MOTION.contextMs : chained ? 300 : MOTION.sheetMs;
    const from = context ? 'translate3d(0,8px,0) scale(.95)'
      : chained ? 'translate3d(0,24px,0)' : 'translate3d(0,100%,0)';
    const to = context ? 'translate3d(0,0,0) scale(1)' : 'translate3d(0,0,0)';
    setAnimating(sheetEl);
    sheetEl.style.transform = from;
    if (scrim && !chained) scrim.style.opacity = '0';
    const anims = [sheetEl.animate([{ transform: from, opacity: context || chained ? 0 : 1 }, { transform: to, opacity: 1 }],
      { duration: dur, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' })];
    // v330: cancelar al terminar; con fill:forwards la animación pisaba
    // el transform en línea y la hoja no seguía al dedo al arrastrarla.
    anims[0].finished.then(() => { sheetEl.style.transform = ''; anims[0].cancel?.(); clearAnimating(sheetEl); },
        () => clearAnimating(sheetEl));
    if (scrim && !chained && scrim.animate) {
      const scrimAnim = scrim.animate([{ opacity: 0 }, { opacity: 1 }],
        { duration: dur, easing: 'ease-out', fill: 'forwards' });
      anims.push(scrimAnim);
      scrimAnim.finished.then(() => { scrim.style.opacity = ''; scrimAnim.cancel?.(); }, () => {});
    }
    // v328: reloj desde el primer frame pintado (montaje síncrono
    // posterior no se come el arranque de la hoja).
    anims.forEach(a => a.pause());
    requestAnimationFrame(() => requestAnimationFrame(() => { if (sheetEl.isConnected) anims.forEach(a => a.play()); }));
  }
  function openSheet(html, onMount, opts = {}) {
    markSheetChangedForActivePointers();
    chainToken++; // abrir otra hoja cancela un encadenado pendiente
    if (sheetClosing) { clearTimeout(sheetClosing); sheetClosing = null; } // que el cierre anterior no borre esta hoja
    const chained = nextSheetChained || !!$('#sheet-root').innerHTML;
    // v224: cambiar de día reutiliza la hoja y cambia al instante,
    // sin slide ni morph de altura; scrim fijo, sin parpadeo.
    const slide = opts.slide && chained ? opts.slide : 0;
    nextSheetChained = false;
    closeSheet(false, true, true); // reutiliza la entrada de historial, no apila otra
    const root = $('#sheet-root');
    let body = html, head = '';
    const m = html.match(/^\s*<h2>([\s\S]*?)<\/h2>/);
    if (m && !opts.context) {
      body = html.slice(m[0].length);
      head = opts.nav === 'close'
        ? `<div class="sheet-head sheet-nav"><span class="sheet-nav-side"></span><h2>${m[1]}</h2>
          <button type="button" class="sheet-nav-btn sheet-nav-side" data-sheet-close aria-label="${esc(opts.closeLabel || 'Cerrar')}">${esc(opts.closeLabel || 'Cerrar')}</button></div>`
        : opts.nav === 'cancel'
        ? `<div class="sheet-head sheet-nav"><button type="button" class="sheet-nav-btn sheet-nav-side" data-sheet-close aria-label="Cancelar">Cancelar</button><h2>${m[1]}</h2>
          <span class="sheet-nav-side"></span></div>`
        : opts.nav === 'day'
        ? `<div class="sheet-head sheet-nav day-nav-head"><button type="button" class="sheet-nav-btn sheet-nav-side" data-sheet-prev aria-label="Día anterior">‹ Anterior</button><h2>${m[1]}</h2>
          <button type="button" class="sheet-nav-btn sheet-nav-side" data-sheet-next aria-label="Día siguiente">Siguiente ›</button></div>`
        : `<div class="sheet-head"><h2>${m[1]}</h2>
        <button type="button" class="sheet-close" data-sheet-close aria-label="Cerrar">${icon('x')}</button></div>`;
      head = head.replace('<h2>', '<h2 tabindex="-1">');
    }
    document.body.classList.add('sheet-open');
    document.body.classList.toggle('sheet-medium', opts.detent === 'medium');
    document.body.classList.toggle('sheet-tall', opts.detent === 'tall' || opts.detent === 'day');
    // Fondo inerte de verdad: VoiceOver/teclado no pasean por detrás de la hoja.
    for (const el of [$('#app'), $('#tabbar'), $('#compact-bar')]) if (el) el.inert = true;
    // v318: toast sobre la hoja, nunca inert (errores anunciables).
    { const tr = $('#toast-root'); if (tr) tr.inert = false; }
    const sheetLabel = opts.label || (m && !opts.context
      ? m[1].replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|#39);/g,
          (x, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e]))
      : 'Menú');
    root.innerHTML = `<div class="scrim${slide || chained ? ' static' : ''}"></div><section class="sheet${/^[a-z][a-z-]*$/.test(opts.className || '') ? ' ' + opts.className : ''}${opts.context ? ' context' : ''}${opts.detent ? ` detent-${opts.detent}` : ''}${opts.nav ? ' nav-sheet' : ''}${slide ? ` day-swap day-swap-${slide > 0 ? 'next' : 'prev'}` : chained && !opts.context ? ' chained' : ''}" role="dialog" aria-modal="true" aria-label="${esc(sheetLabel)}"><div class="grab"></div>${head}${body}</section>`;
    applyGeometry(root);
    frameProbe?.dom({ cache: 'na', nodes: root.getElementsByTagName('*').length });
    $('.scrim', root).onclick = () => closeSheet();
    $('.scrim', root).addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    const closeBtn = $('[data-sheet-close]', root);
    // Orden de tabulación cerrado: Tab/Shift+Tab ciclan dentro de la hoja
    // (el fondo ya es inert; sin esto el foco caía al navegador y volvía).
    root.onkeydown = e => {
      if (e.key !== 'Tab') return;
      // El toast va sobre la hoja y su botón (Deshacer/Actualizar)
      // forma parte del ciclo: fuera, Tab nunca lo alcanzaba.
      const toastBtn = document.querySelector('#toast-root button');
      const focusables = [...root.querySelectorAll(
        'button:not([disabled]),input:not([disabled]),select,textarea,summary,a[href],[tabindex]:not([tabindex="-1"])'),
        ...(toastBtn ? [toastBtn] : [])]
        .filter(el => el.offsetParent !== null || el === document.activeElement);
      if (!focusables.length) return;
      const firstEl = focusables[0], lastEl = focusables[focusables.length - 1];
      if (e.shiftKey && (document.activeElement === firstEl || !root.contains(document.activeElement))) {
        e.preventDefault(); lastEl.focus({ preventScroll: true });
      } else if (!e.shiftKey && document.activeElement === lastEl) {
        e.preventDefault(); firstEl.focus({ preventScroll: true });
      }
    };
    if (closeBtn) closeBtn.onclick = () => closeSheet();
    // Pie con divisor: envuelve el botón principal final si va suelto en la hoja.
    const sheetEl = $('.sheet', root);
    const primaries = [...sheetEl.children].filter(el => el.classList?.contains('btn') && !el.classList.contains('secondary') && !el.classList.contains('danger'));
    const lastBtn = primaries[primaries.length - 1];
    // Solo es pie si tras el principal solo quedan botones (borrar/cancelar):
    // si hay campos o menú debajo (Ajustar cuenta, día con confirmar), el
    // divisor a mitad de hoja cortaba el contenido en dos.
    const trailing = [];
    if (lastBtn && !opts.context) {
      let el = lastBtn.nextElementSibling;
      while (el && el.classList?.contains('btn')) { trailing.push(el); el = el.nextElementSibling; }
      if (!el) {
        const foot = document.createElement('div');
        foot.className = 'sheet-foot';
        lastBtn.replaceWith(foot); foot.appendChild(lastBtn);
        trailing.forEach(b => foot.appendChild(b));
        lastBtn.style.marginTop = '0';
      }
    }
    // Cuerpo desplazable propio: asa, cabecera y pie quedan fuera del
    // scroll, en el flujo (flex), así el botón de guardar reserva su
    // espacio y nunca tapa el contenido (antes el pie sticky se pegaba
    // sobre el selector de método al abrir Bote/Cerrar el día).
    let scrollEl = sheetEl;
    if (!opts.context) {
      scrollEl = document.createElement('div');
      scrollEl.className = 'sheet-scroll';
      const footEl = sheetEl.querySelector(':scope > .sheet-foot');
      for (const el of [...sheetEl.children]) {
        if (el.classList.contains('grab') || el.classList.contains('sheet-head') || el === footEl) continue;
        scrollEl.appendChild(el);
      }
      if (footEl) sheetEl.insertBefore(scrollEl, footEl);
      else sheetEl.appendChild(scrollEl);
    }
    const lastFocused = /** @type {HTMLElement|null} */ (document.activeElement);
    const returnDesc = lastFocused?.dataset?.action
      ? Object.fromEntries(['action', 'id', 'date', 'period', 'type', 'c', 'v']
          .filter(k => lastFocused.dataset[k] !== undefined).map(k => [k, lastFocused.dataset[k]]))
      : lastFocused?.dataset?.tab ? { tab: lastFocused.dataset.tab }
      : lastFocused?.id ? { id: lastFocused.id } : null;
    // Foco inicial: buscador si lo hay; en menús, la primera opción; en el resto
    // el título (anuncia la hoja sin abrir el teclado del sistema de golpe).
    const first = opts.context ? $('.sheet .menu-item', root)
      : ($('.sheet .search-input', root) || $('.sheet-head h2', root) || $('.sheet button', root));
    setTimeout(() => {
      // Si el usuario ya tocó un campo, no robarle el foco al título;
      // y si esta hoja ya fue encadenada por otra, no robar el suyo.
      if (isCurrentSheet(sheetEl) && !sheetEl.contains(document.activeElement))
        first?.focus({ preventScroll: true });
    }, 30);
    if (!sheetHistoryOpen) { history.pushState({ aineSheet: true }, ''); sheetHistoryOpen = true; }
    sheetCleanup = () => {
      // Guardar repinta la página y el nodo de origen muere: se busca su
      // equivalente nuevo (la celda del día, la fila…) en vez de caer a la barra.
      let back = lastFocused?.isConnected ? lastFocused : null;
      if (!back && returnDesc?.action) {
        const sel = Object.entries(returnDesc)
          .map(([k, v]) => `[data-${k}="${String(v).replace(/["\\]/g, '\\$&')}"]`).join('');
        back = $('#app')?.querySelector(`:scope > .page.active-page ${sel}`)
          || [...document.querySelectorAll(sel)]
            .find(el => !el.closest?.('.nav-keepalive')) || null;
      }
      if (!back && returnDesc?.tab) back = $(`#tabbar [data-tab="${returnDesc.tab}"]`);
      if (!back && returnDesc?.id) { const byId = document.getElementById(returnDesc.id);
        back = byId && !byId.closest?.('.nav-keepalive') ? byId : null; }
      if (!back && returnDesc) { back = $('#app > .page.active-page header.top h1') || $('header.top h1'); if (back) /** @type {HTMLElement} */ (back).tabIndex = -1; }
      (back || $('#tabbar .tab.active'))?.focus?.({ preventScroll: true });
    };
    /** @type {NodeListOf<HTMLElement>} */ (sheetEl.querySelectorAll('.btn')).forEach(b => b.addEventListener('click', ev => {
      if (b.dataset.busy) { ev.preventDefault(); ev.stopImmediatePropagation(); return; }
      b.dataset.busy = '1'; setTimeout(() => delete b.dataset.busy, 300);
    }, true));
    // Arrastrar la hoja hacia abajo para cerrar, como iOS: desde el asa,
    // la cabecera Y el cuerpo (menú del +, hoja del día, formularios…).
    // Antes solo nacía en asa/cabecera y el dedo, que cae en el cuerpo,
    // lo capturaba el scroll: parecía que no se podía cerrar con gesto.
    // Táctil va por touch events: con touch-action:pan-y el navegador
    // manda pointercancel en cuanto decide hacer scroll, pero el
    // touchmove no pasivo permite reclamar el gesto cuando el cuerpo
    // está arriba del todo y el dedo tira hacia abajo; si el cuerpo
    // está desplazado o el dedo sube, manda el scroll interno intacto.
    // Ratón/lápiz va por pointer events con la misma máquina.
    {
      let sx = 0, sy = 0, dy = 0, baseDy = 0, draggingSheet = false,
        dragT = 0, dragVel = 0, lastY = 0, dragId = null, captured = false,
        dragSource = null, dragAbandoned = false, sheetRaf = 0;
      const scrimEl = $('.scrim', root);
      // Controles con gesto propio: campos, teclado, segmentados, chips,
      // interruptores, rápidos y botones principales. Las filas de menú
      // y el resto del cuerpo sí arrastran (el toque sigue funcionando:
      // solo se captura tras superar el umbral y el click fantasma se
      // consume con el escudo).
      const DRAG_EXCLUDE = 'input,select,textarea,[contenteditable="true"],' +
        '.keypad button,.segmented button,.chip,.switch,' +
        '.quick-amounts button,[data-sign],summary,.btn';
      const canStartDrag = target => {
        if (!target?.closest || target.closest(DRAG_EXCLUDE)) return false;
        // Con el cuerpo desplazado manda el scroll interno; asa y
        // cabecera (fuera del scroll) siempre pueden cerrar.
        if (scrollEl.scrollTop > 0 && target.closest('.sheet-scroll')) return false;
        // Menú contextual con texto grande: la lista desplaza dentro;
        // con scroll interno manda él, no el arrastre de cierre.
        const ctxMenu = target.closest('.context-menu');
        if (ctxMenu && ctxMenu.scrollTop > 0) return false;
        // Interruptor interno (Fase 7.5): si el gesto de cuerpo falla en
        // iPhone, solo asa y cabecera cierran arrastrando.
        if (gesturesOff() && target.closest('.sheet-scroll')) return false;
        return true;
      };
      const startDrag = (x, y, id, source) => {
        baseDy = Math.max(0, currentTranslate(sheetEl).y);
        sx = x; sy = y; dy = baseDy; draggingSheet = true;
        dragId = id; dragSource = source; captured = false; dragAbandoned = false;
        dragT = performance.now(); lastY = y; dragVel = 0;
      };
      // Devuelve true si el gesto ya es de la hoja (hay que reclamarlo).
      const moveDrag = (x, y) => {
        const mx = x - sx, my = y - sy;
        if (!captured) {
          if (dragAbandoned) return false;
          // Dirección clara hacia abajo: se captura. Hacia arriba u
          // horizontal: se abandona y manda scroll/otro gesto.
          if (my > 8 && my > Math.abs(mx)) {
            captured = true;
            sheetEl.style.transition = 'none'; sheetEl.getAnimations?.().forEach(a => a.cancel()); document.body.classList.add('sheet-dragging'); sheetEl.style.animation = 'none'; const sc0 = $('.scrim', root); if (sc0) sc0.style.animation = 'none';
          } else if (my < -8 || Math.abs(mx) > 12) {
            dragAbandoned = true; return false;
          } else return false;
        }
        const now = performance.now();
        if (now > dragT) dragVel = dragVel * .65 + ((y - lastY) / (now - dragT)) * .35;
        dragT = now; lastY = y;
        const rawDy = baseDy + my - 8; // v291: sin salto de enganche
        dy = rawDy >= 0 ? rawDy : -18 * (1 - Math.exp(rawDy / 18)); // goma hacia arriba
        if (!sheetRaf) sheetRaf = requestAnimationFrame(() => { sheetRaf = 0;
          sheetEl.style.transform = `translate3d(0,${dy}px,0)`;
          if (scrimEl) scrimEl.style.opacity = String(Math.max(.25, 1 - Math.max(0, dy) / 520)); });
        return true;
      };
      const endDrag = (type, x, y) => {
        if (!draggingSheet) return;
        if (sheetRaf) { cancelAnimationFrame(sheetRaf); sheetRaf = 0;
          sheetEl.style.transform = `translate3d(0,${dy}px,0)`; }
        draggingSheet = false; dragId = null; dragSource = null;
        document.body.classList.remove('sheet-dragging');
        if (!captured) { // fue un toque (p. ej. ✕ o fila): sin rastro
          sheetEl.style.transform = ''; sheetEl.style.opacity = '';
          if (scrimEl) scrimEl.style.opacity = '';
          return;
        }
        // Hubo arrastre: el click que sigue a soltar no activa la fila
        // de debajo (se arrastra desde la propia fila del menú).
        if (x !== undefined) armGhostClickShield(x, y);
        const vel = performance.now() - dragT > 90 ? 0 : dragVel; // flick + pausa no cierra
        if (type !== 'cancel' && vel > -0.35 && (dy + vel * 160 > Math.min(180, sheetEl.offsetHeight * .35) || (dy > 45 && vel > 0.55))) { // v291: proyección iOS
          // v283: en salida ya no es tocable (antes Guardar/Borrar del
          // pie respondían durante el flick de descarte).
          setAnimating(sheetEl);
          sheetEl.classList.add('closing'); scrimEl?.classList.add('closing');
          sheetEl.style.animation = 'none';
          // Cierre rápido y smooth: continúa con la velocidad del dedo,
          // sin cola muerta (140–220 ms según inercia y recorrido).
          const dur = reducedMotion() ? 0 : Math.round(Math.max(200, Math.min(300, 360 - Math.max(0, vel) * 90 - Math.max(0, dy - 110) * .3)));
          const anim = sheetEl.animate(
            [{ transform: `translate3d(0,${dy}px,0)` },
             { transform: 'translate3d(0,105%,0)' }],
            { duration: dur, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' });
          if (sheetClosing) clearTimeout(sheetClosing);
          sheetClosing = setTimeout(() => { if (isCurrentSheet(sheetEl)) closeSheet(false, true); }, dur + 30); // si onfinish no llega, no queda retenida
          anim.onfinish = () => { if (sheetEl.isConnected && isCurrentSheet(sheetEl)) closeSheet(false, true); };
          if (scrimEl) { scrimEl.style.transition = `opacity ${Math.max(120, dur - 30)}ms ease-out`; scrimEl.style.opacity = '0'; }
          return;
        }
        // Cancelar el arrastre: vuelve sin rebote, duración según recorrido.
        const backMs = reducedMotion() ? 0 : Math.round(Math.min(350, Math.max(220, 220 + Math.abs(dy) * .45)));
        sheetEl.style.transition = `transform ${backMs}ms cubic-bezier(0.32, 0.72, 0, 1)`;
        sheetEl.style.opacity = '';
        if (scrimEl) { scrimEl.style.transition = `opacity ${Math.min(backMs, 200)}ms ease-out`; scrimEl.style.opacity = ''; }
        sheetEl.style.transform = 'translate3d(0,0,0)';
        setTimeout(() => { if (draggingSheet) return; sheetEl.style.transition = ''; sheetEl.style.transform = ''; sheetEl.style.animation = '';
          if (scrimEl) scrimEl.style.transition = ''; }, backMs + 20);
      };
      // Táctil: touch events (ver cabecera del bloque).
      sheetEl.addEventListener('touchstart', e => {
        if (draggingSheet || e.touches.length !== 1) return;
        if (!canStartDrag(e.target)) return;
        const t = e.changedTouches[0];
        startDrag(t.clientX, t.clientY, t.identifier, 'touch');
      }, { passive: true });
      sheetEl.addEventListener('touchmove', e => {
        if (!draggingSheet || dragSource !== 'touch') return;
        if (e.touches.length > 1) { endDrag('cancel'); return; }
        const t = [...e.changedTouches].find(x => x.identifier === dragId);
        if (!t) return;
        if (moveDrag(t.clientX, t.clientY)) e.preventDefault(); // gesto de la hoja, no scroll
      }, { passive: false });
      const endTouch = e => {
        if (!draggingSheet || dragSource !== 'touch') return;
        const t = [...e.changedTouches].find(x => x.identifier === dragId);
        if (!t) return;
        endDrag(e.type === 'touchcancel' ? 'cancel' : 'end', t.clientX, t.clientY);
      };
      sheetEl.addEventListener('touchend', endTouch, { passive: true });
      sheetEl.addEventListener('touchcancel', endTouch, { passive: true });
      // Ratón y lápiz: pointer events (el táctil ya va por touch; si
      // también entrara por aquí, el gesto se contaría dos veces).
      sheetEl.addEventListener('pointerdown', e => {
        if (draggingSheet || e.pointerType === 'touch' || e.isPrimary === false ||
            (e.pointerType === 'mouse' && e.button !== 0)) return;
        if (!canStartDrag(e.target)) return;
        // Sin captura todavía: capturar aquí reasigna el click a la hoja
        // y la ✕/filas dejarían de responder al toque.
        startDrag(e.clientX, e.clientY, e.pointerId, 'pointer');
      });
      sheetEl.addEventListener('pointermove', e => {
        if (!draggingSheet || dragSource !== 'pointer' || e.pointerId !== dragId) return;
        const wasCaptured = captured;
        if (moveDrag(e.clientX, e.clientY) && !wasCaptured) {
          try { sheetEl.setPointerCapture?.(e.pointerId); } catch { /* sin captura sigue */ }
        }
      });
      const endPointer = e => {
        if (!draggingSheet || dragSource !== 'pointer' || e.pointerId !== dragId) return;
        endDrag(e.type === 'pointercancel' ? 'cancel' : 'end', e.clientX, e.clientY);
      };
      sheetEl.addEventListener('pointerup', endPointer);
      sheetEl.addEventListener('pointercancel', endPointer);
      sheetEl.addEventListener('lostpointercapture', e => {
        if (draggingSheet && dragSource === 'pointer') endDrag('cancel');
      });
    }
    sheetEl.querySelectorAll('.segmented').forEach(seg => {
      const btns = [...seg.querySelectorAll('button')];
      const thumb = document.createElement('span');
      thumb.className = 'seg-thumb'; thumb.setAttribute('aria-hidden', 'true');
      seg.prepend(thumb);
      const placeThumb = animate => {
        const cur = btns.findIndex(b => b.classList.contains('active'));
        if (cur < 0) return;
        thumb.style.width = `calc((100% - 4px) / ${btns.length})`;
        if (!animate) thumb.style.transition = 'none';
        thumb.style.transform = `translateX(${cur * 100}%)`;
        if (!animate) requestAnimationFrame(() => { thumb.style.transition = ''; });
      };
      placeThumb(false);
      btns.forEach(b => b.addEventListener('click', () => {
        btns.forEach(x => x.classList.toggle('active', x === b));
        placeThumb(true);
      }));
    });
    bindSignButtons(sheetEl);
    // v303: plegables, labels y aria-pressed ya (accesibilidad y
    // pointerdown desde el primer toque); onMount tras el frame.
    animateFolds(sheetEl, null, null, {
      onActivate: (det, origin) => frameProbe?.handler('plegable', origin || 'puntero'),
      onDomReady: (det, wrap) => {
        frameProbe?.dom({ cache: 'na', nodes: wrap.getElementsByTagName('*').length });
        frameProbe?.handlerEnd();
      },
    });
    labelGroups(sheetEl);
    syncPressed(sheetEl);
    animateSheetIn(sheetEl, root, { chained, slide, context: !!opts.context });
    // v294: montar binds pesados tras el primer frame; la hoja ya se
    // mueve por compositor y el tap no espera a todo el formulario.
    requestAnimationFrame(() => {
      if (!sheetEl.isConnected) return;
      onMount?.(sheetEl);
      syncPressed(sheetEl);
    });
    sheetEl.addEventListener('click', () => setTimeout(() => syncPressed(sheetEl), 0));
  }
  let sheetClosing = null;
  function closeSheet(fromPop = false, immediate = false, keepHistory = false, fast = false, opts = {}) {
    if (fromPop) chainToken++; // atrás durante un encadenado: no reabrir
    const root = $('#sheet-root');
    if (!root.innerHTML) return;
    markSheetChangedForActivePointers();
    if (sheetClosing) { clearTimeout(sheetClosing); sheetClosing = null; }
    const finish = () => {
      sheetClosing = null;
      const closingEl = $('.sheet', root);
      root.innerHTML = '';
      document.body.classList.remove('sheet-open', 'sheet-medium', 'sheet-tall', 'sheet-dragging');
      clearAnimating(closingEl);
      if (!animatingFor) document.body.classList.remove('sheet-animating');
      // El fondo sigue inerte durante toda la salida: un toque a mitad de
      // cierre no atraviesa la hoja que se va ni activa lo de detrás.
      for (const el of [$('#app'), $('#tabbar'), $('#compact-bar')]) if (el) el.inert = false;
      { const tr = $('#toast-root'); if (tr) tr.inert = false; }
      consumeDayRefresh(); render();
      const cleanup = sheetCleanup; sheetCleanup = null;
      // afterClose (p. ej. foco a Categorías desde Buscar) manda sobre
      // devolver el foco al origen: si no, el cierre lo pisaba.
      if (typeof opts.afterClose === 'function') opts.afterClose();
      else cleanup?.();
    };
    if (fromPop) sheetHistoryOpen = false;
    else if (!keepHistory && sheetHistoryOpen) { sheetHistoryOpen = false; ignoreNextPop = true; history.back(); }
    const sheet = $('.sheet', root), scrim = $('.scrim', root);
    if (immediate || !sheet || reducedMotion()) { finish(); return; }
    const y0 = Math.max(0, currentTranslate(sheet).y); const o0 = scrim ? getComputedStyle(scrim).opacity : '1'; const cs0 = getComputedStyle(sheet);
    setAnimating(sheet);
    sheet.classList.add('closing'); scrim?.classList.add('closing');
    // Cierre rápido y smooth (Cerrar el día, Bote, Turno, Gasto…): parte de
    // la posición visual actual —interrumpir la entrada o la vuelta del
    // arrastre no salta a cero—, arranca ya sin pendiente muerta y el
    // timer dura exactamente la animación: nada retenido al final.
    const context = sheet.classList.contains('context');
    const y = y0;
    const dur = context ? MOTION.contextCloseMs : fast ? 250 : MOTION.sheetCloseMs;
    if (sheet.animate) {
      sheet.style.animation = 'none';
      const cs = cs0;
      const scale = (() => { try { return new DOMMatrixReadOnly(cs.transform).a || 1; } catch { return 1; } })();
      sheet.animate(
        [{ transform: `translate3d(0,${y}px,0) scale(${scale})`, opacity: cs.opacity },
         { transform: context ? `translate3d(0,${y + 16}px,0) scale(.95)` : `translate3d(0,calc(100% + ${y + 24}px),0)`, opacity: context ? 0 : 1 }],
        { duration: dur, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' });
      if (scrim?.animate && !fast) {
        scrim.style.animation = 'none';
        scrim.animate([{ opacity: o0 }, { opacity: 0 }],
          { duration: Math.max(120, dur - 30), easing: 'ease-out', fill: 'forwards' });
      }
    }
    sheetClosing = setTimeout(finish, dur);
  }
  // Un solo listener de historial: atrás cierra la hoja; si no hay hoja pero
  // quedaba la entrada (encadenado a mitad), se limpia sin fantasma.
  addEventListener('popstate', () => {
    if (ignoreNextPop) { ignoreNextPop = false; return; }
    chainToken++;
    if ($('#sheet-root').innerHTML) closeSheet(true);
    else sheetHistoryOpen = false;
  });
  function openSheetAfterClose(fn) {
    if ($('#sheet-root').innerHTML) chainSheet(fn); else fn();
  }
  // Encadenar hojas (menú -> formulario) reutilizando la entrada de historial.
  function chainSheet(fn) {
    if (!$('#sheet-root').innerHTML) { fn(); return; }
    const my = ++chainToken;
    const beforeSheet = $('.sheet', $('#sheet-root'));
    nextSheetChained = true;
    const afterClose = fn(); // encadenada inmediata, sin espera muerta
    nextSheetChained = false;
    if ($('.sheet', $('#sheet-root')) === beforeSheet)
      closeSheet(false, false, false, false,
        { afterClose: typeof afterClose === 'function' ? afterClose : null });
    if (my !== chainToken) return;
    if (!$('#sheet-root').innerHTML && sheetHistoryOpen) {
      sheetHistoryOpen = false; history.back();
    }
  }
  // Segmentados/chips: grupo con nombre para VoiceOver (la etiqueta visible
  // del campo no se asocia sola a un div de botones).
  function labelGroups(root) {
    root.querySelectorAll('.segmented,.chips').forEach(g => {
      if (g.getAttribute('aria-label')) return;
      const label = g.closest('.field')?.querySelector(':scope > label')?.textContent.trim()
        || g.closest('section')?.querySelector('h2')?.textContent.trim();
      g.setAttribute('role', 'group');
      if (label) g.setAttribute('aria-label', label);
    });
  }
  const bindSignButtons = sheet => sheet.querySelectorAll('[data-sign]').forEach(b => b.onclick = () => {
    const input = /** @type {HTMLInputElement|null} */ (document.getElementById(b.dataset.sign));
    if (!input) return;
    input.value = input.value.trim().startsWith('-') ? input.value.trim().slice(1) : '-' + input.value.trim();
    input.focus({ preventScroll: true });
  });
  const bumpChainToken = () => { chainToken++; };
  // v283: cerrar solo si sigue siendo ESA hoja. Una acción async
  // (importar, elección sync) que termina tarde cerraba la hoja
  // siguiente que Adri hubiera abierto, con lo tecleado dentro.
  const closeSheetIfCurrent = sheetEl => {
    if (sheetEl?.isConnected && $('.sheet', $('#sheet-root')) === sheetEl) closeSheet();
  };
  return {
    openSheet, closeSheet, closeSheetIfCurrent, openSheetAfterClose, chainSheet, labelGroups,
    armGhostClickShield, markSheetChangedForActivePointers, bumpChainToken,
  };
}
