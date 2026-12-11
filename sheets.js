// Hojas (sheets.js): escudo anti-ghost-tap + open/close/chain/history
// y arrastre para cerrar, extraídos de app.js (Fase 1, Paso 4) verbatim,
// sin mejorar nada en el mismo paso. Factory con contexto inyectado:
// render para el refresco pendiente al cerrar y consumeDayRefresh para
// leer/limpiar ese aviso sin capturar estado de app.js. chainToken vive
// aquí; fuera solo se invalida con bumpChainToken().
import { $, esc, reducedMotion, icon, currentTranslate } from './util.js';

export function createSheets(ctx) {
  const { render, consumeDayRefresh } = ctx;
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
  let chainToken = 0; // cancela encadenados si el usuario sale a mitad
  let sheetHistoryOpen = false; // una sola entrada de historial por cadena de hojas
  const syncPressed = root => root.querySelectorAll(
    '.segmented button,.chip[data-type],.chip[data-method],.quick-amounts button[data-quick],[data-hora-quick]')
    .forEach(b => b.setAttribute('aria-pressed', String(b.classList.contains('active'))));
  function openSheet(html, onMount, opts = {}) {
    markSheetChangedForActivePointers();
    chainToken++; // abrir otra hoja cancela un encadenado pendiente
    if (sheetClosing) { clearTimeout(sheetClosing); sheetClosing = null; } // que el cierre anterior no borre esta hoja
    const chained = nextSheetChained || !!$('#sheet-root').innerHTML;
    nextSheetChained = false;
    closeSheet(false, true, true); // reutiliza la entrada de historial, no apila otra
    const root = $('#sheet-root');
    let body = html, head = '';
    const m = html.match(/^\s*<h2>([\s\S]*?)<\/h2>/);
    if (m && !opts.context) {
      body = html.slice(m[0].length);
      head = `<div class="sheet-head"><h2>${m[1]}</h2>
        <button type="button" class="sheet-close" data-sheet-close aria-label="Cerrar">${icon('x')}</button></div>`;
      head = head.replace('<h2>', '<h2 tabindex="-1">');
    }
    document.body.classList.add('sheet-open');
    // Fondo inerte de verdad: VoiceOver/teclado no pasean por detrás de la hoja.
    for (const el of [$('#app'), $('#tabbar'), $('#compact-bar')]) if (el) el.inert = true;
    const sheetLabel = opts.label || (m && !opts.context
      ? m[1].replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|#39);/g,
          (x, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e]))
      : 'Menú');
    root.innerHTML = `<div class="scrim"></div><section class="sheet${opts.context ? ' context' : ''}${chained && !opts.context ? ' chained' : ''}" role="dialog" aria-modal="true" aria-label="${esc(sheetLabel)}"><div class="grab"></div>${head}${body}</section>`;
    $('.scrim', root).onclick = () => closeSheet();
    $('.scrim', root).addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    const closeBtn = $('[data-sheet-close]', root);
    // Orden de tabulación cerrado: Tab/Shift+Tab ciclan dentro de la hoja
    // (el fondo ya es inert; sin esto el foco caía al navegador y volvía).
    root.onkeydown = e => {
      if (e.key !== 'Tab') return;
      const focusables = [...root.querySelectorAll(
        'button:not([disabled]),input:not([disabled]),select,textarea,a[href],[tabindex]:not([tabindex="-1"])')]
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
    const prevFocus = document.activeElement;
    const returnDesc = prevFocus?.dataset?.action
      ? Object.fromEntries(['action', 'id', 'date', 'period', 'type', 'c', 'v']
          .filter(k => prevFocus.dataset[k] !== undefined).map(k => [k, prevFocus.dataset[k]]))
      : prevFocus?.dataset?.tab ? { tab: prevFocus.dataset.tab }
      : prevFocus?.id ? { id: prevFocus.id } : null;
    // Foco inicial: buscador si lo hay; en menús, la primera opción; en el resto
    // el título (anuncia la hoja sin abrir el teclado del sistema de golpe).
    const first = opts.context ? $('.sheet .menu-item', root)
      : ($('.sheet .search-input', root) || $('.sheet-head h2', root) || $('.sheet button', root));
    setTimeout(() => {
      // Si el usuario ya tocó un campo, no robarle el foco al título.
      if (!sheetEl.contains(document.activeElement)) first?.focus({ preventScroll: true });
    }, 30);
    if (!sheetHistoryOpen) { history.pushState({ aineSheet: true }, ''); sheetHistoryOpen = true; }
    sheetCleanup = () => {
      // Guardar repinta la página y el nodo de origen muere: se busca su
      // equivalente nuevo (la celda del día, la fila…) en vez de caer a la barra.
      let back = prevFocus?.isConnected ? prevFocus : null;
      if (!back && returnDesc?.action) {
        const sel = Object.entries(returnDesc)
          .map(([k, v]) => `[data-${k}="${String(v).replace(/["\\]/g, '\\$&')}"]`).join('');
        back = $('#app')?.querySelector(sel) || document.querySelector(sel);
      }
      if (!back && returnDesc?.tab) back = $(`#tabbar [data-tab="${returnDesc.tab}"]`);
      if (!back && returnDesc?.id) back = document.getElementById(returnDesc.id);
      if (!back && returnDesc) { back = $('header.top h1'); if (back) back.tabIndex = -1; }
      (back || $('#tabbar .tab.active'))?.focus?.({ preventScroll: true });
    };
    sheetEl.querySelectorAll('.btn').forEach(b => b.addEventListener('click', ev => {
      if (b.dataset.busy) { ev.preventDefault(); ev.stopImmediatePropagation(); return; }
      b.dataset.busy = '1'; setTimeout(() => delete b.dataset.busy, 300);
    }, true));
    // Arrastrar la hoja hacia abajo para cerrar, como iOS.
    const grabZone = sheetEl.querySelector('.grab')?.parentElement === sheetEl ? sheetEl : null;
    if (grabZone) {
      let sy = 0, dy = 0, baseDy = 0, draggingSheet = false, dragT = 0, dragVel = 0, lastY = 0, dragId = null, captured = false;
      const scrimEl = $('.scrim', root);
      sheetEl.addEventListener('pointerdown', e => {
        if (draggingSheet || e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
        if (scrollEl.scrollTop > 0) return;
        // En el menú contextual se arrastra desde cualquier punto (como el
        // action sheet de iOS); en hojas normales, desde el asa/cabecera.
        if (!opts.context && !e.target.closest('.grab,.sheet-head')) return;
        // Sin captura todavía: capturar aquí reasigna el click a la hoja y el
        // botón ✕ de la cabecera dejaría de responder al toque.
        baseDy = Math.max(0, currentTranslate(sheetEl).y);
        sy = e.clientY; dy = baseDy; draggingSheet = true; dragId = e.pointerId; captured = false;
        dragT = performance.now(); lastY = e.clientY; dragVel = 0;
      });
      sheetEl.addEventListener('pointermove', e => {
        if (!draggingSheet || e.pointerId !== dragId) return;
        if (!captured && Math.abs(e.clientY - sy) > 8) {
          captured = true;
          sheetEl.style.transition = 'none'; sheetEl.style.animation = 'none';
          try { sheetEl.setPointerCapture?.(e.pointerId); } catch { /* sin captura sigue */ }
        }
        const now = performance.now();
        if (now > dragT) dragVel = dragVel * .65 + ((e.clientY - lastY) / (now - dragT)) * .35;
        dragT = now; lastY = e.clientY;
        const rawDy = baseDy + e.clientY - sy;
        dy = rawDy >= 0 ? rawDy : -18 * (1 - Math.exp(rawDy / 18)); // goma hacia arriba
        if (!captured) return; // aún puede ser un toque: la hoja no se mueve
        sheetEl.style.transform = `translate3d(0,${dy}px,0)`;
        sheetEl.style.opacity = String(Math.max(.55, 1 - Math.max(0, dy) / 700));
        if (scrimEl) scrimEl.style.opacity = String(Math.max(.25, 1 - Math.max(0, dy) / 520));
      });
      const endDrag = e => {
        if (!draggingSheet || (e.pointerId !== undefined && e.pointerId !== dragId)) return;
        draggingSheet = false; dragId = null;
        if (!captured) { // fue un toque (p. ej. ✕): sin rastro del gesto
          sheetEl.style.transform = ''; sheetEl.style.opacity = '';
          if (scrimEl) scrimEl.style.opacity = '';
          return;
        }
        // Hubo arrastre: el click que sigue a soltar no activa la fila de
        // debajo (en menús contextuales se arrastra desde la propia fila).
        if (e.clientX !== undefined) armGhostClickShield(e.clientX, e.clientY);
        const vel = performance.now() - dragT > 90 ? 0 : dragVel; // flick + pausa no cierra
        if (e.type !== 'pointercancel' && (dy > 110 || (dy > 45 && vel > 0.55))) {
          sheetEl.style.animation = 'none';
          // Cierre rápido y smooth: continúa con la velocidad del dedo,
          // sin cola muerta (140–220 ms según inercia y recorrido).
          const dur = reducedMotion() ? 0 : Math.max(140, Math.min(220, 230 - Math.max(0, vel) * 70 - Math.max(0, dy - 110) * .25));
          const anim = sheetEl.animate(
            [{ transform: `translate3d(0,${dy}px,0)`, opacity: Math.max(.55, 1 - dy / 700) },
             { transform: 'translate3d(0,105%,0)', opacity: .9 }],
            { duration: dur, easing: 'cubic-bezier(.22,.9,.3,1)', fill: 'forwards' });
          if (sheetClosing) clearTimeout(sheetClosing);
          sheetClosing = setTimeout(() => closeSheet(false, true), dur + 30); // si onfinish no llega, no queda retenida
          anim.onfinish = () => closeSheet(false, true);
          if (scrimEl) { scrimEl.style.transition = `opacity ${Math.max(120, dur - 30)}ms ease-out`; scrimEl.style.opacity = '0'; }
          return;
        }
        // Cancelar el arrastre: vuelve sin rebote, duración según recorrido.
        const backMs = reducedMotion() ? 0 : Math.round(Math.min(280, Math.max(180, 190 + Math.abs(dy) * .45)));
        sheetEl.style.transition = `transform ${backMs}ms cubic-bezier(.32,.72,0,1),opacity ${Math.min(backMs, 200)}ms ease-out`;
        sheetEl.style.opacity = '';
        if (scrimEl) { scrimEl.style.transition = `opacity ${Math.min(backMs, 200)}ms ease-out`; scrimEl.style.opacity = ''; }
        sheetEl.style.transform = 'translate3d(0,0,0)';
        setTimeout(() => { sheetEl.style.transition = ''; sheetEl.style.transform = ''; sheetEl.style.animation = '';
          if (scrimEl) scrimEl.style.transition = ''; }, backMs + 20);
      };
      sheetEl.addEventListener('pointerup', endDrag);
      sheetEl.addEventListener('pointercancel', endDrag);
      sheetEl.addEventListener('lostpointercapture', e => { if (draggingSheet) endDrag({ type: 'pointercancel', pointerId: e.pointerId }); });
    }
    sheetEl.querySelectorAll('.segmented').forEach(seg => {
      const btns = [...seg.querySelectorAll('button')];
      const thumb = document.createElement('span');
      thumb.className = 'seg-thumb'; thumb.setAttribute('aria-hidden', 'true');
      seg.prepend(thumb);
      const placeThumb = animate => {
        const cur = btns.findIndex(b => b.classList.contains('active'));
        if (cur < 0) return;
        thumb.style.width = `calc((100% - 8px) / ${btns.length})`;
        if (!animate) thumb.style.transition = 'none';
        thumb.style.transform = `translateX(${cur * 100}%)`;
        if (!animate) requestAnimationFrame(() => requestAnimationFrame(() => { thumb.style.transition = ''; }));
      };
      placeThumb(false);
      btns.forEach(b => b.addEventListener('click', () => {
        btns.forEach(x => x.classList.toggle('active', x === b));
        placeThumb(true);
      }));
    });
    labelGroups(sheetEl);
    bindSignButtons(sheetEl);
    onMount?.(sheetEl);
    syncPressed(sheetEl);
    sheetEl.addEventListener('click', () => setTimeout(() => syncPressed(sheetEl), 0));
  }
  let sheetClosing = null;
  function closeSheet(fromPop = false, immediate = false, keepHistory = false) {
    if (fromPop) chainToken++; // atrás durante un encadenado: no reabrir
    const root = $('#sheet-root');
    if (!root.innerHTML) return;
    markSheetChangedForActivePointers();
    if (sheetClosing) { clearTimeout(sheetClosing); sheetClosing = null; }
    const finish = () => {
      sheetClosing = null;
      root.innerHTML = '';
      document.body.classList.remove('sheet-open');
      // El fondo sigue inerte durante toda la salida: un toque a mitad de
      // cierre no atraviesa la hoja que se va ni activa lo de detrás.
      for (const el of [$('#app'), $('#tabbar'), $('#compact-bar')]) if (el) el.inert = false;
      if (consumeDayRefresh()) render();
      sheetCleanup?.(); sheetCleanup = null;
    };
    if (fromPop) sheetHistoryOpen = false;
    else if (!keepHistory && sheetHistoryOpen) { sheetHistoryOpen = false; history.back(); }
    const sheet = $('.sheet', root), scrim = $('.scrim', root);
    if (immediate || !sheet || reducedMotion()) { finish(); return; }
    sheet.classList.add('closing'); scrim?.classList.add('closing');
    // Cierre rápido y smooth (Cerrar el día, Bote, Turno, Gasto…): parte de
    // la posición visual actual —interrumpir la entrada o la vuelta del
    // arrastre no salta a cero—, arranca ya sin pendiente muerta y el
    // timer dura exactamente la animación: nada retenido al final.
    const context = sheet.classList.contains('context');
    const y = Math.max(0, currentTranslate(sheet).y);
    const dur = context ? 160 : (y > 24 ? 150 : 190);
    if (sheet.animate) {
      sheet.style.animation = 'none';
      const cs = getComputedStyle(sheet);
      const scale = (() => { try { return new DOMMatrixReadOnly(cs.transform).a || 1; } catch { return 1; } })();
      sheet.animate(
        [{ transform: `translate3d(0,${y}px,0) scale(${scale})`, opacity: cs.opacity },
         { transform: `translate3d(0,${y + (context ? 16 : 48)}px,0) scale(${context ? .985 : 1})`, opacity: 0 }],
        { duration: dur, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' });
      if (scrim?.animate) {
        scrim.style.animation = 'none';
        scrim.animate([{ opacity: getComputedStyle(scrim).opacity }, { opacity: 0 }],
          { duration: Math.max(120, dur - 30), easing: 'ease-out', fill: 'forwards' });
      }
    }
    sheetClosing = setTimeout(finish, dur);
  }
  // Un solo listener de historial: atrás cierra la hoja; si no hay hoja pero
  // quedaba la entrada (encadenado a mitad), se limpia sin fantasma.
  addEventListener('popstate', () => {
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
    closeSheet(false, false, true);
    const my = ++chainToken;
    setTimeout(() => {
      if (my !== chainToken) return; // el usuario salió (atrás/Escape) a mitad
      chainToken++;
      nextSheetChained = true;
      fn();
      nextSheetChained = false;
      // Si la acción no abrió otra hoja (p. ej. borrar), se cierra la entrada
      // de historial en vez de dejarla huérfana para el botón atrás.
      if (!$('#sheet-root').innerHTML && sheetHistoryOpen) {
        sheetHistoryOpen = false; history.back();
      }
    }, reducedMotion() ? 0 : 80);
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
    const input = document.getElementById(b.dataset.sign);
    if (!input) return;
    input.value = input.value.trim().startsWith('-') ? input.value.trim().slice(1) : '-' + input.value.trim();
    input.focus({ preventScroll: true });
  });
  const bumpChainToken = () => { chainToken++; };
  return {
    openSheet, closeSheet, openSheetAfterClose, chainSheet, labelGroups,
    armGhostClickShield, markSheetChangedForActivePointers, bumpChainToken,
  };
}
