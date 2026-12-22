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

// v231 · Muelle físico de la cápsula (rediseño de la barra, Adri):
// integración semi-implícita con subpasos; rigidez y amortiguación
// tipo iOS (respuesta ~0,35 s, un pelín de sobrepaso con inercia y
// asentamiento sin rebote visible). La velocidad viaja con el dedo
// al soltar y el muelle es interrumpible: agarrar a mitad parte de
// la posición y velocidad visuales, sin salto. Solo transform.
export function springStep(s, target, dt) {
  const k = 340, c = 2 * 0.86 * Math.sqrt(k);
  let { x, v } = s;
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = Math.min(dt, 0.05) / steps;
  for (let i = 0; i < steps; i++) { v += (-k * (x - target) - c * v) * h; x += v * h; }
  return { x, v };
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
    ajustes: { label: 'Ajustes', ico: 'sliders', icoFill: 'slidersFill' },
  };
  // v211 (Adri): sin nombres visibles en la barra; label queda solo
  // como nombre accesible (aria-label) para VoiceOver.
  const TABS = TAB_ORDER.map(id => ({ id, ...TAB_META[id] }));
  let repositionPill = null;
  // v231 · Barra rediseñada (Adri: «por completo, animación incluida»):
  // DOM persistente (antes se recreaba en cada render y el muelle
  // nacía de cero), cápsula con muelle físico interrumpible que
  // hereda la velocidad del dedo, lente que crece solo con transform
  // (sin tocar width/height/top: cero layout por frame), iconos que
  // se funden/escalan con la cápsula y háptica al cruzar de pestaña
  // arrastrando. Funciones intactas: 5 pestañas sin nombres visibles,
  // Añadir círculo de acento con trisquel, activa en acento, arrastre
  // manteniendo el dedo, re-tocar sube, aria y teclado como siempre.
  const barState = { built: false, pill: null, btns: [], x: null, v: 0,
    raf: 0, target: 0, dragging: false, activeIdx: 0, paintedIdx: -1, geom: null };
  function renderTabbar() {
    const bar = $('#tabbar');
    if (!bar) return;
    const activeIdx = Math.max(0, TABS.findIndex(t => t.id === getTab()));
    barState.activeIdx = activeIdx;
    // v232 (perfil Safari): la geometría se mide una vez y se cachea;
    // leer clientWidth/getBoundingClientRect en cada pointermove y en
    // cada frame del muelle forzaba layout con el dedo encima. Se
    // remide al agarrar, al repintar la barra y al redimensionar.
    const measure = () => {
      const rect = bar.getBoundingClientRect();
      const bw = bar.clientWidth, tw = (bw - 8) / TABS.length;
      barState.geom = { left: rect.left, width: rect.width, bw, tw, pw: Math.max(0, tw - 2) };
      if (barState.pill) barState.pill.style.width = `${barState.geom.pw}px`;
      return barState.geom;
    };
    const geom = () => barState.geom || measure();
    const tabW = () => geom().tw;
    const pillW = () => geom().pw;
    const restingX = idx => 4 + idx * tabW() + (tabW() - pillW()) / 2;
    const paint = (scale = 1) => {
      const pill = barState.pill; if (!pill) return;
      pill.style.transform = scale === 1
        ? `translate3d(${barState.x}px,0,0)`
        : `translate3d(${barState.x}px,0,0) scale(${scale})`;
    };
    const stopSpring = () => { if (barState.raf) cancelAnimationFrame(barState.raf); barState.raf = 0; };
    const springTo = (target, vel = null) => {
      barState.target = target;
      if (vel !== null) barState.v = vel;
      if (reducedMotion() || barState.x === null) {
        stopSpring(); barState.x = target; barState.v = 0; paint();
        bar.classList.remove('moving'); return;
      }
      // v232: el cristal (backdrop-filter) queda apagado durante TODO
      // el viaje, no solo con el dedo: en v231 volvía al soltar y
      // Safari repintaba el blur en cada frame del muelle.
      bar.classList.add('moving');
      if (barState.raf) return; // ya viaja: solo cambia el destino
      let last = performance.now();
      const frame = now => {
        const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
        const s = springStep({ x: barState.x, v: barState.v }, barState.target, dt);
        barState.x = s.x; barState.v = s.v;
        // Nunca fuera de la barra, ni con el sobrepaso del muelle.
        barState.x = clampPillX(barState.x, geom().bw, pillW(), 1, 2);
        paint();
        if (Math.abs(barState.x - barState.target) < 0.15 && Math.abs(barState.v) < 8) {
          barState.x = barState.target; barState.v = 0; barState.raf = 0; paint();
          bar.classList.remove('moving'); return;
        }
        barState.raf = requestAnimationFrame(frame);
      };
      barState.raf = requestAnimationFrame(frame);
    };
    const paintTabs = (focusIdx, force = false) => {
      // v232: solo cuando cambia la pestaña enfocada. Antes se
      // reescribían clases/aria de las cinco en cada pointermove y al
      // cruzar se parseaba un SVG nuevo (innerHTML): estilo y layout
      // por evento en Safari. Ahora outline y fill van precargados
      // apilados (.ico-stack) y el cambio es crossfade por CSS.
      if (!force && focusIdx === barState.paintedIdx) return;
      barState.paintedIdx = focusIdx;
      barState.btns.forEach((el, i) => {
        const on = i === focusIdx;
        el.classList.toggle('active', on);
        el.classList.toggle('focused', on && TABS[i].id === 'anadir');
        if (on && TABS[i].id !== 'anadir') el.setAttribute('aria-current', 'page');
        else el.removeAttribute('aria-current');
      });
      if (barState.pill)
        barState.pill.style.opacity = TABS[focusIdx]?.id === 'anadir' ? '0' : '1';
    };

    if (!barState.built) {
      bar.removeAttribute('role'); bar.setAttribute('aria-label', 'Pestañas de Áine');
      bar.innerHTML = `<div class="pill-bg" aria-hidden="true"></div><div class="tabs">${TABS.map((t, i) =>
        `<button type="button" class="tab ${t.id === 'anadir' ? 'add' : ''} ${i === activeIdx ? 'active' : ''}" data-tab="${esc(t.id)}" data-index="${i}" id="tab-${esc(t.id)}" ${t.id === 'anadir' ? 'aria-haspopup="dialog"' : ''} aria-label="${esc(t.label)}"${i === activeIdx && t.id !== 'anadir' ? ' aria-current="page"' : ''}>
           <span class="ico" aria-hidden="true">${t.icoFill
             ? `<span class="ico-stack">${icon(t.ico)}${icon(t.icoFill)}</span>`
             : icon(t.ico)}</span></button>`).join('')}</div>`;
      if (bar.dataset) bar.dataset.built = '1';
      barState.built = true;
      barState.pill = $('.pill-bg', bar);
      barState.btns = [...bar.querySelectorAll('[data-tab]')];
      barState.paintedIdx = -1; paintTabs(activeIdx);
      measure();
      barState.x = restingX(activeIdx); paint();

      let moved = false, startX = 0, curIdx = activeIdx, grabOffset = 0;
      let downTab = null, downIdx = activeIdx, pointerId = null, barSuppressUntil = 0;
      const track = tracker();
      const indexAt = clientX => {
        const g = geom();
        const x = Math.min(Math.max(clientX - g.left, 0), Math.max(0, g.width - 1));
        return Math.min(TABS.length - 1, Math.max(0, Math.floor((x - 4) / g.tw)));
      };
      const selectTab = (target, vel = 0) => {
        bumpChainToken();
        const cur = barState.activeIdx;
        if (!target) { springTo(restingX(cur), vel); return; }
        if (target === 'anadir') {
          paintTabs(cur, true); springTo(restingX(cur), vel); openAddMenu(); return;
        }
        if (target === getTab()) {
          if (!onRetap?.()) scrollTopSmooth();
          paintTabs(cur, true); springTo(restingX(cur), vel); return;
        }
        setTab(target); savePrefs(); render(); // renderTabbar hereda x/v y sigue el muelle
      };
      bar.onpointerdown = e => {
        if (e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
        const btn = e.target.closest?.('[data-tab]');
        const g = measure(); // una sola lectura de layout, al agarrar
        downIdx = btn ? Number(btn.dataset.index) : indexAt(e.clientX);
        downTab = TABS[downIdx]?.id || null;
        curIdx = downIdx;
        barState.dragging = true; moved = false; startX = e.clientX; pointerId = e.pointerId;
        stopSpring(); // agarrar a mitad: parte de la posición visual
        bar.classList.add('dragging', 'moving');
        track.start(e.clientX, e.clientY);
        grabOffset = (barState.x + g.pw / 2) - (e.clientX - g.left);
        paintTabs(downIdx);
        if (!reducedMotion()) paint(1.07);
        try { bar.setPointerCapture?.(e.pointerId); } catch { /* el toque sigue sin captura */ }
      };
      // v232: Safari entrega pointermove más rápido que el refresco;
      // pintar en cada evento (con layout y DOM) era el tirón. Se
      // guarda la última posición y se pinta una vez por frame, 1:1
      // con el dedo y solo transform/opacity.
      let dragRaf = 0, dragX = 0;
      const paintDrag = () => {
        dragRaf = 0;
        if (!barState.dragging) return;
        const g = geom();
        const x = Math.min(Math.max(dragX - g.left, 0), g.width);
        const scale = reducedMotion() ? 1 : 1.07;
        const px = clampPillX(x + grabOffset - g.pw / 2, g.bw, g.pw, scale);
        barState.x = px;
        paint(scale);
        const next = indexAt(dragX);
        if (next !== curIdx) { curIdx = next; vibrate('tap'); paintTabs(curIdx); }
        if (barState.pill && TABS[curIdx]?.id !== 'anadir') {
          const addCenter = 4 + 2 * g.tw + g.tw / 2;
          barState.pill.style.opacity =
            String(Math.min(1, Math.abs(px + g.pw / 2 - addCenter) / (g.tw * .72)));
        }
      };
      bar.onpointermove = e => {
        if (!barState.dragging || e.pointerId !== pointerId) return;
        if (Math.abs(e.clientX - startX) > 6) moved = true;
        if (!moved) return;
        e.preventDefault();
        track.move(e.clientX, e.clientY);
        dragX = e.clientX;
        if (!dragRaf) dragRaf = requestAnimationFrame(paintDrag);
      };
      const finish = e => {
        if (!barState.dragging || e.pointerId !== pointerId) return;
        if (dragRaf) { cancelAnimationFrame(dragRaf); dragX = e.clientX; paintDrag(); }
        const vel = moved ? track.vel() * 1000 : 0; // px/ms -> px/s
        const projected = moved && Math.abs(track.vel()) > .25
          ? indexAt(e.clientX + track.vel() * 110) : curIdx;
        const target = moved ? TABS[projected]?.id : (downTab || TABS[indexAt(e.clientX)]?.id);
        barState.dragging = false; pointerId = null; bar.classList.remove('dragging');
        barSuppressUntil = Date.now() + 450;
        armGhostClickShield(e.clientX, e.clientY);
        selectTab(target, vel);
      };
      bar.onpointerup = finish;
      bar.onpointercancel = e => {
        if (e.pointerId !== pointerId) return;
        if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
        barState.dragging = false; pointerId = null; bar.classList.remove('dragging');
        paintTabs(barState.activeIdx, true);
        springTo(restingX(barState.activeIdx), 0);
      };
      bar.onclick = e => {
        if (Date.now() < barSuppressUntil) return;
        const btn = e.target.closest?.('[data-tab]');
        if (btn) selectTab(btn.dataset.tab);
      };
      bar.onkeydown = e => {
        if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
        const btns = barState.btns;
        const cur = btns.indexOf(document.activeElement);
        if (cur < 0) return;
        e.preventDefault();
        const next = e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1
          : (cur + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length;
        btns[next].focus();
      };
      bar.onlostpointercapture = () => {};
      bar.oncontextmenu = e => e.preventDefault();
      repositionPill = () => {
        if (barState.dragging) return;
        measure(); // rotación/redimensión: geometría nueva
        springTo(restingX(barState.activeIdx));
      };
      return;
    }
    // Re-render: mismo DOM, solo estado. La cápsula viaja desde donde
    // esté (con su velocidad) hasta la pestaña nueva.
    if (!barState.dragging) {
      paintTabs(activeIdx, true);
      springTo(restingX(activeIdx));
    }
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
