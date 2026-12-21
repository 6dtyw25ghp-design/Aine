// Gestos (gestures.js): barra de pestañas con cápsula, pulsación larga,
// filas deslizables y swipe de calendario, extraídos de app.js
// (Fase 1, Paso 5) sin cambio de comportamiento. De sheets.js solo
// depende por el escudo anti-ghost-tap y bumpChainToken, inyectados;
// la pestaña actual se lee/escribe con getTab/setTab y el swipe de
// calendario avisa con onSwipeMonth, sin capturar estado.
import { $, esc, icon, currentTranslate, scrollTopSmooth, reducedMotion } from './util.js';
import { TAB_ORDER } from './constants.js';

// La lente al arrastrar crece a 1,24× en X: el borde visual crece
// pw·0,12 por lado. Limitar la posición contando ese crecimiento para que
// la burbuja entera quede dentro de la barra al deslizar a los extremos.
// v192: la lente crece por ancho/alto reales y se mueve con un único
// transform. En el iPhone de Adri la composición translate+scale de
// v191 seguía sacándola por Ajustes (en Chromium quedaba dentro):
// sin propiedades individuales no hay orden de composición que valga.
export const PILL_LENS_SCALE_X = 1.24;
export function clampPillX(px, barWidth, pillWidth, scaleX = PILL_LENS_SCALE_X, inset = 2) {
  // Entradas no finitas saneadas (v199): un NaN de geometría a mitad de
  // repintado no debe convertirse en un transform inválido; la lente se
  // queda en el borde interior, nunca fuera. Sin cambio de aspecto.
  const pw = Number.isFinite(pillWidth) && pillWidth > 0 ? pillWidth : 0;
  const ins = Number.isFinite(inset) ? inset : 2;
  const bw = Number.isFinite(barWidth) && barWidth > 0 ? barWidth : pw + ins * 2;
  const scale = Number.isFinite(scaleX) ? scaleX : 1;
  const growth = pw * Math.max(0, scale - 1) / 2;
  const lo = ins + growth;
  const hi = Math.max(lo, bw - ins - pw - growth);
  return Math.min(hi, Math.max(lo, Number.isFinite(px) ? px : lo));
}
// Al soltar en Hoy/Ajustes, la lente tarda 220ms en encogerse mientras el
// muelle lleva la cápsula a su reposo (borde a 5px): con la lente crecida
// asomaba por el lateral. Asentar primero limitado contando el scale
// actual y relajar a reposo cuando la lente ya es 1.
export function settlePillX(resting, barWidth, pillWidth, scaleX = 1) {
  return scaleX > 1.01 || !Number.isFinite(resting)
    ? clampPillX(resting, barWidth, pillWidth, scaleX) : resting;
}

export function createGestures(ctx) {
  const {
    getTab, setTab, savePrefs, render, openAddMenu, vibrate, onRetap,
    armGhostClickShield, bumpChainToken, onSwipeMonth, gesturesOff = () => false,
  } = ctx;
  let lastPillIdx = null; // cápsula: desde dónde viene el muelle
  let lastPillX = null;   // posición exacta al soltar el arrastre
  let suppressClickUntil = 0; // tras un swipe, el click fantasma no abre nada
  // Velocidad suavizada (media exponencial): una sola muestra entre dos
  // eventos táctiles es ruido y hacía que el asentamiento diera un tirón.
  const tracker = () => {
    let x = 0, y = 0, t = 0, vx = 0, vy = 0;
    return {
      start(nx, ny) { x = nx; y = ny; t = performance.now(); vx = 0; vy = 0; },
      move(nx, ny) {
        const now = performance.now(), dt = now - t;
        if (dt > 0) { vx = vx * .65 + ((nx - x) / dt) * .35; vy = vy * .65 + ((ny - y) / dt) * .35; x = nx; y = ny; t = now; }
      },
      vel(axis = 'x') { return performance.now() - t > 90 ? 0 : (axis === 'x' ? vx : vy); },
    };
  };
  // Goma elástica iOS: pasado el límite, cada px extra mueve menos, sin
  // tope seco. Derivada 1 en el límite: no hay cambio de pendiente visible.
  const rubber = (raw, min, max, give = 26) =>
    raw < min ? min - give * (1 - Math.exp((raw - min) / give))
    : raw > max ? max + give * (1 - Math.exp((max - raw) / give)) : raw;
  // Asentamiento según distancia y velocidad al soltar: un flick no espera
  // la duración completa ni un arrastre lento sale disparado.
  const settleMs = (dist, vel) => Math.round(Math.min(320, Math.max(170, 250 + Math.abs(dist) * .35 - Math.min(Math.abs(vel), 1.4) * 80)));
  // ---------- Barra de pestañas ----------
  /** @type {Record<string, {label: string, ico: string, icoFill?: string}>} */
  const TAB_META = {
    hoy: { label: 'Hoy', ico: 'home', icoFill: 'homeFill' },
    calendario: { label: 'Calendario', ico: 'calendar', icoFill: 'calendarFill' },
    anadir: { label: 'Añadir', ico: 'trisquel' },
    finanzas: { label: 'Finanzas', ico: 'wallet', icoFill: 'walletFill' },
    ajustes: { label: 'Ajustes', ico: 'sliders' },
  };
  // v211 (Adri): sin nombres visibles en la barra; label queda solo
  // como nombre accesible (aria-label) para VoiceOver.
  const TABS = TAB_ORDER.map(id => ({ id, ...TAB_META[id] }));
  let repositionPill = null;
  function renderTabbar() {
    const bar = $('#tabbar');
    const oldPill = $('.pill-bg', bar);
    const visualPillX = oldPill ? currentTranslate(oldPill).x : null;
    const visualPillOpacity = oldPill ? getComputedStyle(oldPill).opacity : null;
    // Scale de la lente al repintar (soltar el arrastre): la cápsula nueva
    // nace a scale 1, pero el asentamiento debe contar el crecimiento que
    // aún se está encogiendo para no asomar por Hoy/Ajustes.
    const visualPillW = oldPill ? oldPill.getBoundingClientRect().width : null;
    const visualPillH = oldPill ? oldPill.getBoundingClientRect().height : null;
    const activeIdx = Math.max(0, TABS.findIndex(t => t.id === getTab()));
    bar.removeAttribute('role'); bar.setAttribute('aria-label', 'Pestañas de Áine');
    bar.innerHTML = `<div class="pill-bg" aria-hidden="true"></div><div class="tabs">${TABS.map((t, i) =>
      `<button type="button" class="tab ${t.id === 'anadir' ? 'add' : ''} ${i === activeIdx ? 'active' : ''}" data-tab="${esc(t.id)}" data-index="${i}" id="tab-${esc(t.id)}" ${t.id === 'anadir' ? 'aria-haspopup="dialog"' : ''} aria-label="${esc(t.label)}"${i === activeIdx && t.id !== 'anadir' ? ' aria-current="page"' : ''}>
         <span class="ico" aria-hidden="true">${icon(i === activeIdx && t.icoFill ? t.icoFill : t.ico)}</span></button>`).join('')}</div>`;
    const pill = $('.pill-bg', bar);
    // Pista real: padding de 4 por lado; el indicador en reposo ocupa un tab casi entero (56pt de alto).
    const tabW = () => (bar.clientWidth - 8) / TABS.length;
    const pillW = () => Math.max(0, tabW() - 2);
    let relaxTimer = null;
    const place = (idx, fromScale) => {
      clearTimeout(relaxTimer);
      const w = tabW(), pw = pillW();
      const resting = 4 + idx * w + (w - pw) / 2;
      const scale = reducedMotion() ? 1
        : (fromScale ?? Math.min(PILL_LENS_SCALE_X, Math.max(1,
            (pill.getBoundingClientRect().width || pw) / pw)));
      const x = settlePillX(resting, bar.clientWidth, pw, scale);
      pill.style.width = `${pw}px`;
      pill.style.height = ''; pill.style.top = '';
      pill.style.opacity = TABS[idx]?.id === 'anadir' ? '0' : '1';
      pill.style.transform = `translate3d(${x}px,0,0)`;
      // Limitada por la lente: cuando se encoge (220ms), a reposo exacto.
      if (x !== resting) relaxTimer = setTimeout(() => {
        if (pill.isConnected && !bar.classList.contains('dragging')) place(idx, 1);
      }, 240);
    };
    pill.style.transition = 'none';
    const pillStartX = lastPillX ?? visualPillX;
    if (pillStartX !== null) {
      pill.style.width = `${visualPillW || pillW()}px`;
      if (visualPillH) { pill.style.height = `${visualPillH}px`;
        pill.style.top = `${(64 - visualPillH) / 2}px`; }
      pill.style.transform = `translate3d(${pillStartX}px,0,0)`;
      if (visualPillOpacity !== null && lastPillX === null) pill.style.opacity = visualPillOpacity;
    } else {
      place(lastPillIdx ?? activeIdx);
    }
    if (reducedMotion()) { pill.style.transition = ''; place(activeIdx); }
    else requestAnimationFrame(() => requestAnimationFrame(() => {
      // Doble rAF: pinta la posición de partida y luego el muelle viaja.
      pill.style.transition = '';
      place(activeIdx, visualPillW
        ? Math.min(PILL_LENS_SCALE_X, Math.max(1, visualPillW / pillW())) : 1);
    }));
    lastPillIdx = activeIdx; lastPillX = null;

    let dragging = false, moved = false, startX = 0, curIdx = activeIdx, grabOffset = 0;
    const track = tracker();
    let downTab = null, downIdx = activeIdx, pointerId = null, barSuppressUntil = 0;
    const indexAt = clientX => {
      const rect = bar.getBoundingClientRect();
      const x = Math.min(Math.max(clientX - rect.left, 0), Math.max(0, rect.width - 1));
      return Math.min(TABS.length - 1, Math.max(0, Math.floor((x - 4) / tabW()))); // 4 de padding
    };
    const selectTab = target => {
      bumpChainToken();
      if (!target) { place(activeIdx); return; }
      if (target === 'anadir') { lastPillX = null; place(activeIdx);
        bar.querySelectorAll('.tab').forEach((el, i) => { el.classList.toggle('active', i === activeIdx); el.classList.remove('focused'); });
        openAddMenu(); return; }
      if (target === getTab()) { if (!onRetap?.()) scrollTopSmooth(); place(activeIdx); return; } // v195: re-tocar vuelve al índice
      setTab(target); savePrefs(); render();
    };

    bar.onpointerdown = e => {
      if (e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
      const btn = e.target.closest?.('[data-tab]');
      downIdx = btn ? Number(btn.dataset.index) : indexAt(e.clientX);
      downTab = TABS[downIdx]?.id || null;
      curIdx = downIdx;
      dragging = true; moved = false; startX = e.clientX; pointerId = e.pointerId;
      clearTimeout(relaxTimer); // la relajación a reposo no mueve la cápsula bajo el dedo
      bar.classList.add('dragging'); // la lente Liquid Glass se forma al tocar, como en iOS
      track.start(e.clientX, e.clientY);
      // Al formarse la lente crece: si la pestaña activa es la primera o la
      // última, recolocar dentro de la barra para que no asome por el borde.
      const pw0 = pillW();
      const lensW0 = reducedMotion() ? pw0 : pw0 * PILL_LENS_SCALE_X;
      const center0 = currentTranslate(pill).x
        + (pill.getBoundingClientRect().width || pw0) / 2;
      if (!reducedMotion()) {
        const clamped = clampPillX(center0 - pw0 / 2, bar.clientWidth, pw0);
        pill.style.width = `${lensW0}px`;
        pill.style.transform = `translate3d(${clamped - (lensW0 - pw0) / 2}px,0,0)`;
      }
      grabOffset = center0 - (e.clientX - bar.getBoundingClientRect().left);
      try { bar.setPointerCapture?.(e.pointerId); } catch { /* el toque sigue funcionando sin captura */ }
    };
    bar.onpointermove = e => {
      if (!dragging || e.pointerId !== pointerId) return;
      if (Math.abs(e.clientX - startX) > 6) moved = true;
      if (!moved) return;
      e.preventDefault();
      track.move(e.clientX, e.clientY);
      const rect = bar.getBoundingClientRect();
      const w = tabW(), pw = pillW();
      const x = Math.min(Math.max(e.clientX - rect.left, 0), rect.width);
      // 1:1 con el dedo (centro de la lente) y tope seco dentro de la
      // barra: la goma anterior (14px) más el crecimiento de la lente
      // sacaban la burbuja por los extremos al deslizar hasta Hoy/Ajustes.
      const lensW = reducedMotion() ? pw : pillW() * PILL_LENS_SCALE_X;
      const px = clampPillX(x + grabOffset - pw / 2, bar.clientWidth, pw,
        reducedMotion() ? 1 : PILL_LENS_SCALE_X);
      const lensLeft = px - (lensW - pw) / 2;
      pill.style.width = `${lensW}px`;
      pill.style.transform = `translate3d(${lensLeft}px,0,0)`;
      curIdx = indexAt(e.clientX);
      // Fundido continuo al pasar sobre Añadir, no un corte de opacidad.
      const addCenter = 4 + 2 * w + w / 2;
      pill.style.opacity = String(Math.min(1, Math.abs(px + pw / 2 - addCenter) / (w * .72)));
      bar.querySelectorAll('.tab').forEach((el, i) => {
        el.classList.toggle('active', i === curIdx);
        el.classList.toggle('focused', i === curIdx && TABS[i].id === 'anadir');
      });
    };
    const finish = e => {
      if (!dragging || e.pointerId !== pointerId) return;
      if (moved) lastPillX = currentTranslate(pill).x;
      // Momento iOS: un flick proyecta la cápsula y elige la pestaña de
      // destino con esa inercia, no solo la que hay bajo el dedo al soltar.
      const vel = moved ? track.vel() : 0;
      const projected = moved && Math.abs(vel) > .25
        ? indexAt(e.clientX + vel * 110) : curIdx;
      const target = moved ? TABS[projected]?.id : (downTab || TABS[indexAt(e.clientX)]?.id);
      dragging = false; pointerId = null; bar.classList.remove('dragging');
      barSuppressUntil = Date.now() + 450;
      // La acción va en pointerup y el click sintético llega después: se
      // consume ese click para que no caiga en la hoja/página recién puesta
      // bajo el dedo (el menú de Añadir encadenaba Ingreso/Transferencia).
      armGhostClickShield(e.clientX, e.clientY);
      selectTab(target);
    };
    bar.onpointerup = finish;
    bar.onpointercancel = e => {
      if (e.pointerId !== pointerId) return;
      dragging = false; pointerId = null; bar.classList.remove('dragging');
      bar.querySelectorAll('.tab').forEach((el, i) => {
        el.classList.toggle('active', i === activeIdx); el.classList.remove('focused');
      });
      place(activeIdx);
    };
    // Respaldo para teclado, lectores de pantalla y navegadores sin Pointer Events.
    bar.onclick = e => {
      if (Date.now() < barSuppressUntil) return;
      const btn = e.target.closest?.('[data-tab]');
      if (btn) selectTab(btn.dataset.tab);
    };
    bar.onkeydown = e => {
      if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
      const btns = [...bar.querySelectorAll('[data-tab]')];
      const cur = btns.indexOf(document.activeElement);
      if (cur < 0) return;
      e.preventDefault();
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1
        : (cur + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length;
      btns[next].focus();
    };
    repositionPill = () => { if (!dragging) place(activeIdx); };
    // Perder la captura implícita (botón -> barra en Safari) no cancela
    // el arrastre: los pointermove siguen burbujeando hasta la barra y
    // el dedo puede deslizar entre pestañas hasta soltar.
    bar.onlostpointercapture = () => {};
    bar.ontouchmove = e => e.preventDefault();
    bar.oncontextmenu = e => e.preventDefault();
  }

  // ---------- Gestos: pulsación larga y filas deslizables ----------
  function bindLongPress(el, fn) {
    let timer = null, sx = 0, sy = 0, fired = 0, pid = null;
    const cancel = () => { clearTimeout(timer); timer = null; pid = null; el.classList.remove('pressing'); };
    el.addEventListener('pointerdown', e => {
      if (pid !== null || e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) { cancel(); return; }
      sx = e.clientX; sy = e.clientY; fired = 0; pid = e.pointerId;
      el.classList.add('pressing');
      timer = setTimeout(() => {
        fired = Date.now(); pid = null; el.classList.remove('pressing');
        if (!el.isConnected || $('.sheet')) return; // la UI cambió bajo el dedo
        vibrate(); fn();
      }, 450);
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== pid) return;
      if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) cancel();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev =>
      el.addEventListener(ev, e => { if (e.pointerId === pid) cancel(); }));
    el.addEventListener('click', e => { if (fired && Date.now() - fired < 600) { e.preventDefault(); e.stopPropagation(); } fired = 0; }, true);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  function swipeRow(inner, actions) {
    const safe = actions.replace(/<button/g, '<button tabindex="-1" aria-hidden="true"');
    return `<div class="swipe"><div class="actions" aria-hidden="true">${safe}</div><div class="content">${inner}</div></div>`;
  }
  let openSwipeWrap = null;
  function bindSwipes(root) {
    root.querySelectorAll('.swipe').forEach(wrap => {
      const content = $('.content', wrap);
      const width = wrap.querySelectorAll('.actions button').length * 76;
      let sx = 0, sy = 0, dx = 0, baseDx = 0, active = false, horizontal = false, pid = null;
      const track = tracker();
      content.addEventListener('pointerdown', e => {
        if (gesturesOff() || active || e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
        // Sin captura aún: capturarla aquí reasigna el click a .content y la
        // fila (pago/movimiento) dejaría de responder al toque simple.
        sx = e.clientX; sy = e.clientY; baseDx = currentTranslate(content).x; dx = baseDx;
        active = true; horizontal = false; pid = e.pointerId;
        track.start(e.clientX, e.clientY); content.style.transition = 'none';
      });
      content.addEventListener('pointermove', e => {
        if (!active || e.pointerId !== pid) return;
        const mx = e.clientX - sx, my = e.clientY - sy;
        if (!horizontal && Math.abs(mx) > 12 && Math.abs(mx) > Math.abs(my)) {
          horizontal = true; wrap.classList.add('dragging');
          try { content.setPointerCapture?.(e.pointerId); } catch { /* sin captura sigue */ }
        }
        if (horizontal) {
          e.preventDefault();
          track.move(e.clientX, e.clientY);
          dx = rubber(baseDx + mx, -width, 0, 26); // 1:1 y goma pasado el tope
          content.style.transform = `translate3d(${dx}px,0,0)`;
        }
      });
      const end = e => {
        if (!active || (e.pointerId !== undefined && e.pointerId !== pid)) return;
        active = false; pid = null; wrap.classList.remove('dragging');
        if (e.type === 'pointercancel') dx = baseDx; // gesto cancelado: como estaba
        // Como Mail: un flick corto abre/cierra sin llegar a la mitad; si el
        // dedo se paró antes de soltar, la velocidad vieja no cuenta.
        const flick = track.vel();
        const open = e.type === 'pointercancel' ? baseDx < 0
          : dx < -width / 2 || (flick < -0.5 && dx < -24)
            ? !(flick > 0.5 && dx > -width + 24)
            : false;
        if (open && openSwipeWrap && openSwipeWrap !== wrap) {
          const prev = $('.content', openSwipeWrap);
          if (prev) { prev.style.transition = 'transform .28s cubic-bezier(.28,1.03,.36,1)'; prev.style.transform = 'translate3d(0,0,0)'; }
        }
        openSwipeWrap = open ? wrap : (openSwipeWrap === wrap ? null : openSwipeWrap);
        const targetX = open ? -width : 0;
        content.style.transition = reducedMotion() ? 'none'
          : `transform ${settleMs(targetX - dx, flick)}ms cubic-bezier(.28,1.03,.36,1)`;
        content.style.transform = `translate3d(${targetX}px,0,0)`;
        wrap.querySelector('.actions')?.setAttribute('aria-hidden', String(!open));
        wrap.querySelectorAll('.actions button').forEach(b => {
          b.tabIndex = open ? 0 : -1;
          if (open) b.removeAttribute('aria-hidden'); else b.setAttribute('aria-hidden', 'true');
        });
        if (!open && wrap.querySelector('.actions')?.contains(document.activeElement))
          content.querySelector('button')?.focus({ preventScroll: true });
        dx = open ? -width : 0;
        if (horizontal) {
          const swallow = ev => { ev.preventDefault(); ev.stopPropagation(); };
          content.addEventListener('click', swallow, { capture: true, once: true });
          setTimeout(() => content.removeEventListener('click', swallow, { capture: true }), 350);
        }
      };
      content.addEventListener('pointerup', end);
      content.addEventListener('pointercancel', end);
      // Ratón que sale de la fila sin capturar: sin esto la fila quedaba muerta.
      content.addEventListener('pointerleave', e => {
        if (active && !horizontal && e.pointerId === pid) end({ type: 'pointercancel', pointerId: e.pointerId });
      });
      // Ojo: en táctil hay captura implícita en el botón de la fila; al
      // transferirla a .content llega lostpointercapture del botón y
      // burbujea hasta aquí. Si .content ya tiene la captura, no es una
      // pérdida: es la transferencia (sin esto el swipe táctil se
      // cancelaba solo en el primer movimiento horizontal).
      content.addEventListener('lostpointercapture', e => {
        if (active && horizontal && !content.hasPointerCapture?.(e.pointerId))
          end({ type: 'pointercancel', pointerId: e.pointerId });
      });
    });
  }
  document.addEventListener('contextmenu', e => {
    if (!/** @type {Element} */ (e.target).closest('input,textarea')) e.preventDefault();
  });

  function bindCalendarSwipe(root) {
    // Paginación tipo iOS: el track lleva panel anterior/actual/siguiente
    // dentro de un viewport con overflow:hidden. El dedo mueve el bloque
    // entero 1:1 (letras y rejilla juntas, nada asoma fuera de la tarjeta),
    // al soltar asienta en la página vecina o vuelve exacto a 0, y solo
    // entonces se repinta: el panel nuevo coincide con el vecino ya
    // colocado, sin salto ni restos.
    const GAP = 16; // separación entre paneles, como el padding de la tarjeta
    const bindSwipe = (track, onSwipe) => {
      const viewport = track.parentElement;
      let sx = 0, sy = 0, active = false, horizontal = false, touchId = null;
      let baseX = 0, dx = 0, settleTimer = null;
      const trackVel = tracker();
      const pageW = () => (viewport?.clientWidth || track.clientWidth || 0) + GAP;
      const paint = x => { track.style.transform = `translate3d(${x}px,0,0)`; };
      const clearInline = () => {
        track.style.transform = ''; track.style.transition = ''; track.style.animation = ''; track.style.willChange = '';
        if (viewport) { viewport.style.height = ''; viewport.style.transition = ''; }
      };
      const settleTo = (targetX, dur, done) => {
        clearTimeout(settleTimer);
        if (reducedMotion() || dur <= 0) { clearInline(); done?.(); return; }
        track.style.transition = `transform ${dur}ms cubic-bezier(.32,.72,0,1)`;
        paint(targetX);
        settleTimer = setTimeout(() => { settleTimer = null; done?.(); }, dur);
      };
      // Cancelar o soltar sin llegar: vuelta exacta a la posición de partida.
      const goBack = () => {
        const from = currentTranslate(track).x;
        const dur = Math.round(Math.min(300, Math.max(170, 190 + Math.abs(from) * .35)));
        if (viewport && viewport.style.height) {
          viewport.style.transition = `height ${dur}ms cubic-bezier(.32,.72,0,1)`;
          const current = track.querySelector('.current');
          if (current) viewport.style.height = `${current.offsetHeight}px`;
        }
        settleTo(0, dur, clearInline);
      };
      const commit = dir => {
        const targetX = -dir * pageW();
        const remaining = Math.abs(targetX - dx);
        const dur = Math.round(Math.min(340, Math.max(200, 300 - Math.min(Math.abs(trackVel.vel()), 1.4) * 70 + remaining * .12)));
        // La altura acompaña a la del panel vecino durante la paginación:
        // meses de 5/6 semanas no dan un salto al repintar.
        const side = track.querySelector(dir > 0 ? '.side.next' : '.side.prev');
        if (viewport && side && viewport.style.height) {
          viewport.style.transition = `height ${dur}ms cubic-bezier(.32,.72,0,1)`;
          viewport.style.height = `${side.offsetHeight}px`;
        }
        settleTo(targetX, dur, () => onSwipe(dir, { paged: true })); // repinta ya en su sitio, sin entrada
      };
      track.addEventListener('touchstart', e => {
        if (e.touches.length > 1) {
          if (active && horizontal) goBack();
          active = false; horizontal = false; touchId = null; return;
        }
        const t = e.changedTouches[0];
        // Re-agarrar a mitad de la vuelta o de la paginación: se parte de
        // la posición visual y el asentamiento pendiente se cancela.
        clearTimeout(settleTimer); settleTimer = null;
        touchId = t.identifier; sx = t.clientX; sy = t.clientY;
        active = true; horizontal = false;
        baseX = currentTranslate(track).x; dx = baseX;
        trackVel.start(t.clientX, t.clientY);
        track.style.transition = 'none'; track.style.willChange = 'transform';
      }, { passive: true });
      track.addEventListener('touchmove', e => {
        if (!active) return;
        if (e.touches.length > 1) {
          active = false; touchId = null;
          if (horizontal) goBack();
          horizontal = false; return;
        }
        const t = [...e.changedTouches].find(x => x.identifier === touchId);
        if (!t) return;
        const mx = t.clientX - sx, dy = t.clientY - sy;
        if (!horizontal && Math.abs(mx) > 10 && Math.abs(mx) > Math.abs(dy) * 1.25) {
          horizontal = true; track.style.animation = 'none';
          // Alto explícito desde el primer desplazamiento: la paginación
          // puede animarlo hasta el del panel vecino sin salto inicial.
          if (viewport && !viewport.style.height)
            viewport.style.height = `${viewport.offsetHeight}px`;
        }
        if (horizontal) {
          e.preventDefault(); // blindado: nunca dispara «volver atrás» de iOS
          trackVel.move(t.clientX, t.clientY);
          const page = pageW();
          dx = rubber(baseX + mx, -page, page, 28); // 1:1, goma solo pasado el vecino
          if (!reducedMotion()) paint(dx);
        }
      }, { passive: false });
      const end = e => {
        if (!active) return;
        const t = [...e.changedTouches].find(x => x.identifier === touchId);
        if (!t) return;
        active = false; touchId = null;
        if (!horizontal) { clearInline(); return; }
        horizontal = false;
        // El click que sigue al swipe no debe abrir el día bajo el dedo.
        suppressClickUntil = Date.now() + 450;
        const vel = trackVel.vel();
        const flick = Math.abs(vel) > .35 && Math.abs(dx) > 18 && Math.sign(vel) === Math.sign(dx);
        const projected = dx + vel * 160; // momento iOS al soltar
        if (e.type !== 'touchcancel' && (Math.abs(dx) > 72 || flick || Math.abs(projected) > pageW() * .5))
          commit(dx < 0 ? 1 : -1);
        else goBack();
      };
      track.addEventListener('touchend', end, { passive: true });
      track.addEventListener('touchcancel', end, { passive: true });
    };
    const calTrack = $('#cal-track', root);
    if (calTrack) bindSwipe(calTrack, onSwipeMonth);
  }
  // Swipe desde el borde izquierdo para volver del push (como iOS):
  // la página sigue al dedo y al soltar decide por distancia/velocidad.
  // v206: #app es persistente y render() llamaba aquí en cada repintado:
  // se acumulaban listeners y el segundo onBack leía pushBack ya null
  // (pestaña null). Un solo listener, handler mutable actualizado.
  let edgeBackHandler = null;
  const edgeBackBound = new WeakSet();
  function bindEdgeBack(root, onBack) {
    edgeBackHandler = onBack;
    if (gesturesOff() || reducedMotion() || edgeBackBound.has(root)) return;
    edgeBackBound.add(root);
    root.addEventListener('pointerdown', e => {
      const onBack = edgeBackHandler;
      if (!onBack || gesturesOff() || reducedMotion()) return;
      if (e.pointerType === 'mouse' || e.clientX > 24 || $('.sheet')) return;
      const page = root.firstElementChild;
      if (!page) return;
      const track = tracker(); track.start(e.clientX, e.clientY);
      let dx = 0, active = false;
      const move = ev => {
        if (ev.pointerId !== e.pointerId) return;
        track.move(ev.clientX, ev.clientY);
        dx = Math.max(0, ev.clientX - e.clientX);
        if (!active && dx > 8 && dx > Math.abs(ev.clientY - e.clientY)) active = true;
        if (active) { page.style.transition = 'none'; page.style.transform = `translate3d(${dx}px,0,0)`; }
      };
      const end = ev => {
        if (ev.pointerId !== e.pointerId) return;
        removeEventListener('pointermove', move); removeEventListener('pointerup', end);
        removeEventListener('pointercancel', end);
        if (!active) return;
        suppressClickUntil = Date.now() + 350;
        if (dx > 80 || track.vel() > .45) { page.style.transition = ''; page.style.transform = ''; onBack(); }
        else {
          page.style.transition = 'transform .3s cubic-bezier(.32,.72,0,1)';
          page.style.transform = 'translate3d(0,0,0)';
          setTimeout(() => { page.style.transition = ''; page.style.transform = ''; }, 320);
        }
      };
      addEventListener('pointermove', move, { passive: true });
      addEventListener('pointerup', end, { passive: true });
      addEventListener('pointercancel', end, { passive: true });
    }, { passive: true });
  }
  // Push/pop iOS: entrante desde la derecha con sombra de borde y
  // saliente (clon visual) en paralaje −30%; pop lo invierte.
  function animatePush(page, outgoing, kind) {
    const wrap = document.createElement('div');
    wrap.className = 'push-out'; wrap.setAttribute('aria-hidden', 'true');
    // v206: clon inerte y sin ids duplicados (focables en aria-hidden).
    wrap.inert = true; wrap.style.pointerEvents = 'none';
    outgoing.removeAttribute('id');
    outgoing.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    wrap.append(outgoing); document.body.append(wrap);
    page.classList.add(kind === 'push' ? 'push-in' : 'pop-in');
    const ease = 'cubic-bezier(.32,.72,0,1)';
    page.animate(kind === 'push'
      ? [{ transform: 'translateX(100%)' }, { transform: 'translateX(0)' }]
      : [{ transform: 'translateX(-30%)', opacity: .6 }, { transform: 'translateX(0)', opacity: 1 }],
      { duration: 320, easing: ease });
    const out = wrap.animate(kind === 'push'
      ? [{ transform: 'translateX(0)', opacity: 1 }, { transform: 'translateX(-30%)', opacity: .6 }]
      : [{ transform: 'translateX(0)' }, { transform: 'translateX(100%)' }],
      { duration: 320, easing: ease });
    const done = () => { wrap.remove(); page.classList.remove('push-in', 'pop-in'); };
    out.finished.then(done, done); setTimeout(done, 380);
  }
  const resetOpenSwipe = () => { openSwipeWrap = null; };
  const isClickSuppressed = () => Date.now() < suppressClickUntil;
  // Tocar fuera de una fila abierta la cierra, como en Mail.
  const closeOpenSwipeOutside = target => {
    if (openSwipeWrap && !openSwipeWrap.contains(target)) {
      const prev = $('.content', openSwipeWrap);
      if (prev) { prev.style.transition = 'transform .28s cubic-bezier(.28,1.03,.36,1)'; prev.style.transform = 'translate3d(0,0,0)'; }
      openSwipeWrap.querySelector('.actions')?.setAttribute('aria-hidden', 'true');
      openSwipeWrap.querySelectorAll('.actions button').forEach(b => {
        b.tabIndex = -1; b.setAttribute('aria-hidden', 'true');
      });
      openSwipeWrap = null;
    }
  };
  return {
    renderTabbar, bindLongPress, swipeRow, bindSwipes, bindCalendarSwipe, bindEdgeBack, animatePush,
    repositionPill: () => repositionPill?.(),
    resetOpenSwipe, isClickSuppressed, closeOpenSwipeOutside,
  };
}
