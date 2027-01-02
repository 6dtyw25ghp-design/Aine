// Gestos (gestures.js): barra de pestañas con cápsula, pulsación larga,
// filas deslizables y swipe de calendario, extraídos de app.js
// (Fase 1, Paso 5) sin cambio de comportamiento. De sheets.js solo
// depende por el escudo anti-ghost-tap y bumpChainToken, inyectados;
// la pestaña actual se lee/escribe con getTab/setTab y el swipe de
// calendario avisa con onSwipeMonth, sin capturar estado.
import { $, esc, icon, currentTranslate, scrollTopSmooth, reducedMotion } from './util.js';
import { TAB_ORDER } from './constants.js';
import { armGhostClick } from './early-tap.js';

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

// v240 · Burbuja centrada (Adri: «no terminan de estar centradas»).
// .tabs lleva padding lateral (4px; 2px en estrecho), así que los
// centros reales de los iconos no salen de repartir el ancho total
// de la barra entre 5: eso dejaba la burbuja 3,2px corrida en Hoy
// y Ajustes, centrada solo en Añadir. El reposo sale del centro
// medido de cada botón, y el dedo cambia de pestaña en el punto
// medio entre centros reales.
export function restingPillX(centers, idx, pillWidth) {
  const c = centers?.[idx];
  return Number.isFinite(c) ? c - pillWidth / 2 : 0;
}
export function tabIndexAtX(x, centers) {
  if (!centers?.length) return 0;
  let idx = 0;
  for (let i = 1; i < centers.length; i++)
    if (x >= (centers[i - 1] + centers[i]) / 2) idx = i;
  return idx;
}

// v231 · Muelle físico de la cápsula (rediseño de la barra, Adri):
// integración semi-implícita con subpasos; rigidez y amortiguación
// tipo iOS (respuesta ~0,35 s, un pelín de sobrepaso con inercia y
// asentamiento sin rebote visible). La velocidad viaja con el dedo
// al soltar y el muelle es interrumpible: agarrar a mitad parte de
// la posición y velocidad visuales, sin salto. Solo transform.
export function springStep(s, target, dt) {
  const k = 380, c = 2 * 0.92 * Math.sqrt(k);
  let { x, v } = s;
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = Math.min(dt, 0.05) / steps;
  for (let i = 0; i < steps; i++) { v += (-k * (x - target) - c * v) * h; x += v * h; }
  return { x, v };
}

// v234 · El muelle se muestrea a keyframes WAAPI y corre en el
// compositor (Adri: v233 seguía sin ir fluida). Antes un rAF en el
// hilo principal integraba y pintaba cada frame, compitiendo con el
// render completo de la pestaña nueva: el primer tramo del viaje se
// frenaba justo al cambiar. Muestreado a 120 Hz con la misma física
// (springStep), el compositor lo mueve aunque el hilo principal
// esté renderizando; interrumpir lee el estado muestreado en ese
// instante y parte de ahí, sin salto. Solo transform, clamp siempre.
export function springFrames(x0, v0, target, minX, maxX) {
  const clamp = x => Math.min(maxX, Math.max(minX, x));
  const dt = 1 / 120, frames = [], samples = [];
  let s = { x: clamp(x0), v: Number.isFinite(v0) ? v0 : 0 }, t = 0;
  const push = () => {
    samples.push({ t: t * 1000, x: clamp(s.x), v: s.v });
    frames.push({ transform: `translate3d(${clamp(s.x)}px,0,0)`, offset: 0 });
  };
  push();
  while (t < 0.7) {
    s = springStep(s, target, dt); t += dt; push();
    if (Math.abs(s.x - target) < 0.15 && Math.abs(s.v) < 8) break;
  }
  const duration = Math.max(16, Math.round(t * 1000));
  frames.forEach((f, i) => { f.offset = frames.length === 1 ? 1 : i / (frames.length - 1); });
  frames[frames.length - 1] = { transform: `translate3d(${target}px,0,0)`, offset: 1 };
  samples[samples.length - 1] = { t: duration, x: target, v: 0 };
  return { frames, samples, duration };
}

// v290 · Navegación iOS: 350 ms, paralaje 30 %, velo 25 %; el pop
// interactivo decide por proyección y asienta en lo que queda.
export const NAV_MS = 350; // UINavigationController
export const NAV_PARALLAX = 0.30;
export const NAV_DIM = 0.25;
export const NAV_EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
export function navPopDecision(dx, velPxMs, width) {
  const w = Number.isFinite(width) && width > 0 ? width : 402;
  return dx + (Number.isFinite(velPxMs) ? velPxMs : 0) * 180 > w / 2;
}
export function navSettleMs(dx, velPxMs, width) {
  const w = Number.isFinite(width) && width > 0 ? width : 402;
  const remaining = Math.max(0, w - Math.max(0, dx || 0));
  let ms = NAV_MS * remaining / w;
  if (velPxMs > 0.05) ms = Math.min(ms, remaining / velPxMs * 0.8);
  return Math.round(Math.min(NAV_MS, Math.max(120, ms)));
}

export function createGestures(ctx) {
  const {
    getTab, setTab, savePrefs, render, openAddMenu, openBoteToday, vibrate, onRetap,
    armGhostClickShield, bumpChainToken, onSwipeMonth, gesturesOff = () => false, frameProbe,
  } = ctx;
  let lastPillIdx = null; // cápsula: desde dónde viene el muelle
  let lastPillX = null;   // posición exacta al soltar el arrastre
  let suppressClickUntil = 0; // tras un swipe, el click fantasma no abre nada
  let navGen = 0; // v328: generación de animación de navegación viva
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
  const settleMs = (dist, vel) => Math.round(Math.min(300, Math.max(170, 250 + Math.abs(dist) * .35 - Math.min(Math.abs(vel), 1.4) * 80)));
  // ---------- Barra de pestañas ----------
  // v237 (Adri: «que los iconos de la barra no cambien cuando estén
  // seleccionados»): un solo icono por pestaña, siempre el mismo;
  // la activa se marca solo con el indicador pastilla y el color.
  /** @type {Record<string, {label: string, ico: string}>} */
  const TAB_META = {
    hoy: { label: 'Hoy', ico: 'home' },
    calendario: { label: 'Calendario', ico: 'calendar' },
    anadir: { label: 'Añadir', ico: 'trisquel' },
    finanzas: { label: 'Finanzas', ico: 'card' },
    ajustes: { label: 'Ajustes', ico: 'sliders' },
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
    anim: null, spring: null, target: 0, dragging: false, activeIdx: 0,
    paintedIdx: -1, geom: null };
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
      const bw = bar.clientWidth;
      // v240: centros reales de cada botón (el padding lateral de
      // .tabs desplaza los iconos respecto al reparto bw/5). Se
      // mide aquí, una vez por agarre/repintado/redimensión, nunca
      // por pointermove: la fluidez de v232 queda intacta.
      const rects = barState.btns.map(b => b.getBoundingClientRect());
      const tw = rects[0]?.width || bw / TABS.length;
      barState.geom = { left: rect.left, width: rect.width, bw, tw,
        centers: rects.map(r => r.left - rect.left + r.width / 2),
        // v245: pastilla ancha como la de YouTube (captura de
        // Adri): segmento + 4, centrada en el icono (v240) con
        // el borde interior a ~1px en Hoy/Ajustes.
        pw: bw / TABS.length + 4 };
      if (barState.pill) barState.pill.style.width = `${barState.geom.pw}px`;
      return barState.geom;
    };
    const geom = () => barState.geom || measure();
    const pillW = () => geom().pw;
    const restingX = idx => restingPillX(geom().centers, idx, pillW());
    const paint = (scale = 1) => {
      const pill = barState.pill; if (!pill) return;
      pill.style.transform = scale === 1
        ? `translate3d(${barState.x}px,0,0)`
        : `translate3d(${barState.x}px,0,0) scale(${scale})`;
    };
    // v234: estado visual del muelle en este instante, desde el
    // muestreo que corre en el compositor (interrumpir sin salto).
    const springNow = () => {
      const sp = barState.spring;
      if (!sp) return { x: barState.x, v: barState.v };
      const el = Math.min(sp.duration, Math.max(0, performance.now() - sp.start));
      let a = sp.samples[0], b = sp.samples[sp.samples.length - 1];
      for (let i = 1; i < sp.samples.length; i++)
        if (sp.samples[i].t >= el) { a = sp.samples[i - 1]; b = sp.samples[i]; break; }
      const f = b.t > a.t ? (el - a.t) / (b.t - a.t) : 1;
      return { x: a.x + (b.x - a.x) * f, v: a.v + (b.v - a.v) * f };
    };
    const stopSpring = () => {
      if (barState.anim) {
        const now = springNow();
        barState.x = now.x; barState.v = now.v;
        barState.anim.cancel(); barState.anim = null; barState.spring = null;
        paint();
      }
    };
    const springTo = (target, vel = null) => {
      // Re-render tras arrancar el viaje (selectTab arranca antes de
      // renderizar): mismo destino y ya viajando, no reiniciar.
      if (barState.anim && vel === null && Math.abs(barState.target - target) < 0.01) return;
      if (reducedMotion() || barState.x === null || !barState.pill?.animate) {
        stopSpring(); barState.target = target; barState.x = target; barState.v = 0;
        paint(); return;
      }
      const now = barState.anim ? springNow() : { x: barState.x, v: barState.v };
      if (barState.anim) { barState.anim.cancel(); barState.anim = null; }
      barState.x = now.x;
      barState.v = vel !== null ? vel : now.v;
      barState.target = target;
      const g = geom();
      const { frames, samples, duration } = springFrames(
        barState.x, barState.v, target, 0, Math.max(0, g.bw - g.pw));
      paint(); // base bajo la animación: al cancelar no hay flash
      const anim = barState.pill.animate(frames,
        { duration, easing: 'linear', fill: 'forwards' });
      barState.anim = anim;
      barState.spring = { samples, duration, start: performance.now() };
      anim.onfinish = () => {
        if (barState.anim !== anim) return;
        barState.anim = null; barState.spring = null;
        barState.x = target; barState.v = 0; paint(); anim.cancel();
      };
    };
    const paintTabs = (focusIdx, force = false) => {
      // v232: solo cuando cambia la pestaña enfocada. Antes se
      // reescribían clases/aria de las cinco en cada pointermove:
      // estilo y layout por evento en Safari. v237: el icono ya no
      // cambia al seleccionar (sin crossfade a .fill); solo cambian
      // clase activa (color) y el indicador.
      if (!force && focusIdx === barState.paintedIdx) return;
      barState.paintedIdx = focusIdx;
      barState.btns.forEach((el, i) => {
        const on = i === focusIdx;
        el.classList.toggle('active', on);
        el.classList.toggle('focused', on && TABS[i].id === 'anadir');
        if (on && TABS[i].id !== 'anadir') el.setAttribute('aria-current', 'page');
        else el.removeAttribute('aria-current');
      });
      if (barState.pill) barState.pill.style.opacity = '1'; // v235: indicador también tras Añadir
    };

    if (!barState.built) {
      bar.removeAttribute('role'); bar.setAttribute('aria-label', 'Pestañas de Áine');
      bar.innerHTML = `<div class="pill-bg" aria-hidden="true"></div><div class="tabs">${TABS.map((t, i) =>
        `<button type="button" class="tab ${t.id === 'anadir' ? 'add' : ''} ${i === activeIdx ? 'active' : ''}" data-tab="${esc(t.id)}" data-index="${i}" id="tab-${esc(t.id)}" ${t.id === 'anadir' ? 'aria-haspopup="dialog"' : ''} aria-label="${esc(t.id === 'anadir' ? 'Añadir. Pulsación larga: bote de hoy' : t.label)}"${i === activeIdx && t.id !== 'anadir' ? ' aria-current="page"' : ''}>
           <span class="ico" aria-hidden="true">${icon(t.ico)}</span></button>`).join('')}</div>`;
      if (bar.dataset) bar.dataset.built = '1';
      barState.built = true;
      barState.pill = $('.pill-bg', bar);
      barState.btns = [...bar.querySelectorAll('[data-tab]')];
      barState.paintedIdx = -1; paintTabs(activeIdx);
      measure();
      barState.x = restingX(activeIdx); paint();

      let moved = false, startX = 0, startY = 0, curIdx = activeIdx, grabOffset = 0;
      let downTab = null, downIdx = activeIdx, pointerId = null, barSuppressUntil = 0;
      let longTimer = null, longFired = false; // v261: pulsación larga en Añadir = Bote de hoy
      // v303: tap cambia al apoyar (pointerdown), sin esperar al dwell
      // del dedo (~120 ms en v302). originTab permite que el drag
      // posterior cambie a otra o cancele volviendo a la de partida.
      let originTab = null, earlySelected = null, earlyCancelled = false;
      const track = tracker();
      const indexAt = clientX => {
        const g = geom();
        const x = Math.min(Math.max(clientX - g.left, 0), Math.max(0, g.width - 1));
        return tabIndexAtX(x, g.centers); // v240: puntos medios reales
      };
      const selectTab = (target, vel = 0) => {
        if (target) frameProbe?.handler(`pestana:${target}`, 'puntero');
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
        // v234: el muelle arranca ANTES del render completo de la
        // vista; al correr en el compositor (WAAPI) el render en el
        // hilo principal ya no frena el viaje. renderTabbar hereda
        // el viaje y no lo reinicia (mismo destino).
        paintTabs(TABS.findIndex(t => t.id === target), true);
        // v292: el muelle arranca ANTES del render (WAAPI compositor);
        // renderTabbar hereda el viaje sin reiniciarlo.
        springTo(restingX(TABS.findIndex(t => t.id === target)), vel);
        setTab(target); savePrefs(); render();
      };
      bar.onpointerdown = e => {
        if (barState.dragging) return;
        if (e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
        const btn = e.target.closest?.('[data-tab]');
        const g = geom(); // v294: geometría cacheada; medir en pointerdown forzaba layout antes del primer frame
        downIdx = btn ? Number(btn.dataset.index) : indexAt(e.clientX);
        downTab = TABS[downIdx]?.id || null;
        curIdx = downIdx;
        barState.dragging = true; moved = false; startX = e.clientX; startY = e.clientY; pointerId = e.pointerId;
        longFired = false; clearTimeout(longTimer);
        originTab = getTab(); earlySelected = null; earlyCancelled = false;
        if (downTab === 'anadir' && openBoteToday) {
          const btnEl = barState.btns[downIdx];
          btnEl?.classList.add('add-pressing');
          longTimer = setTimeout(() => {
            longTimer = null; longFired = true;
            btnEl?.classList.remove('add-pressing');
            vibrate('long');
            paintTabs(barState.activeIdx, true);
            springTo(restingX(barState.activeIdx), 0);
            openBoteToday();
          }, 500);
        }
        stopSpring(); // agarrar a mitad: parte de la posición visual
        bar.classList.add('dragging');
        track.start(e.clientX, e.clientY);
        grabOffset = (barState.x + g.pw / 2) - (e.clientX - g.left);
        paintTabs(downIdx);
        paint(); // v235: el indicador Material no crece
        try { bar.setPointerCapture?.(e.pointerId); } catch { /* el toque sigue sin captura */ }
        // v303 al apoyar: pestaña distinta cambia ya (feedback +
        // render + muelle en el mismo gesto). Añadir no abre nada
        // hasta saber si es tap o pulsación larga: solo feedback
        // (add-pressing) y su timer, intactos. Re-tocar la activa
        // sigue en pointerup (subir/pop no se revierte limpio).
        if (downTab && downTab !== 'anadir' && downTab !== originTab) {
          earlySelected = downTab;
          vibrate('tap');
          selectTab(downTab, 0);
          // Pulsación larga sin mover cancela y vuelve a originTab.
          longTimer = setTimeout(() => {
            longTimer = null;
            if (!barState.dragging || moved) return;
            earlyCancelled = true;
            if (getTab() !== originTab) selectTab(originTab, 0);
            paintTabs(barState.activeIdx, true);
            springTo(restingX(barState.activeIdx), 0);
          }, 550);
        } else if (downTab === 'anadir') {
          vibrate('tap'); // feedback inmediato, sin abrir el menú aún
        }
      };
      // v232: Safari entrega pointermove más rápido que el refresco;
      // pintar en cada evento (con layout y DOM) era el tirón. Se
      // guarda la última posición y se pinta una vez por frame, 1:1
      // con el dedo y solo transform/opacity.
      let dragRaf = 0, dragX = 0;
      const paintDrag = () => {
        dragRaf = 0;
        if (!barState.dragging) return;
        if (barState.anim) stopSpring(); // el dedo manda sobre el muelle temprano
        const g = geom();
        const x = Math.min(Math.max(dragX - g.left, 0), g.width);
        const scale = 1;
        const px = clampPillX(x + grabOffset - g.pw / 2, g.bw, g.pw, scale, 0);
        barState.x = px;
        paint(scale);
        const next = indexAt(dragX);
        if (next !== curIdx) { curIdx = next; vibrate('tap'); paintTabs(curIdx); }
      };
      bar.onpointermove = e => {
        if (!barState.dragging || e.pointerId !== pointerId) return;
        if (longFired) return; // v270: el bote ya abrió; mover no arrastra la barra
        if (Math.abs(e.clientX - startX) > 6 || Math.abs(e.clientY - startY) > 6) {
          if (Math.abs(e.clientX - startX) > 6) moved = true;
          if (longTimer) { clearTimeout(longTimer); longTimer = null;
            barState.btns.forEach(b => b.classList.remove('add-pressing')); }
        }
        if (!moved) return;
        e.preventDefault();
        track.move(e.clientX, e.clientY);
        dragX = e.clientX;
        if (!dragRaf) dragRaf = requestAnimationFrame(paintDrag);
      };
      const finish = e => {
        if (!barState.dragging || e.pointerId !== pointerId) return;
        // v283: tras la pulsación larga no se repinta el arrastre: la
        // barra quedaba marcando la pestaña bajo el dedo sin cambiar.
        if (!longFired && moved && e.clientX != null) { dragX = e.clientX; track.move(e.clientX, e.timeStamp); paintDrag(); } // v303: sin drag, el muelle temprano ya viaja
        clearTimeout(longTimer); longTimer = null;
        barState.btns.forEach(b => b.classList.remove('add-pressing'));
        if (longFired) { // la pulsación larga ya abrió Bote: sin menú ni ghost
          longFired = false; barState.dragging = false; pointerId = null;
          paintTabs(barState.activeIdx, true); springTo(restingX(barState.activeIdx), 0);
          bar.classList.remove('dragging');
          barSuppressUntil = Date.now() + 600;
          armGhostClickShield(e.clientX, e.clientY);
          return;
        }
        if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; if (moved) { dragX = e.clientX; paintDrag(); } }
        const vel = moved ? track.vel() * 1000 : 0; // px/ms -> px/s
        // v270: sin proyección por velocidad (como YouTube): manda la
        // posición del dedo al soltar; proyectar pasaba de pestaña.
        const projected = curIdx;
        // v283: deslizar fuera en vertical cancela el toque, como iOS.
        // v303: si ya cambió al apoyar, cancelar vuelve a originTab.
        if ((!moved && Math.abs(e.clientY - startY) > 44) || earlyCancelled) {
          barState.dragging = false; pointerId = null; bar.classList.remove('dragging');
          barSuppressUntil = Date.now() + 450;
          if (earlySelected && getTab() !== originTab) selectTab(originTab, vel);
          else { paintTabs(barState.activeIdx, true); springTo(restingX(barState.activeIdx), 0); }
          earlySelected = null; earlyCancelled = false;
          armGhostClickShield(e.clientX, e.clientY);
          return;
        }
        const target = moved ? TABS[projected]?.id : (downTab || TABS[indexAt(e.clientX)]?.id);
        barState.dragging = false; pointerId = null; bar.classList.remove('dragging');
        barSuppressUntil = Date.now() + 450;
        armGhostClickShield(e.clientX, e.clientY);
        if (earlySelected && target === getTab()) {
          // Ya cambió al apoyar y el dedo soltó en la misma: solo asentar.
          paintTabs(barState.activeIdx, true);
          springTo(restingX(barState.activeIdx), vel);
        } else if (earlySelected && target === 'anadir') {
          // Drag hasta Añadir: la página vuelve a la de partida y el
          // menú se abre sobre ella, como antes de v303.
          if (getTab() !== originTab) selectTab(originTab, vel);
          selectTab('anadir', vel);
        } else {
          selectTab(target, vel); // drag a otra pestaña, o tap sin temprano
        }
        earlySelected = null;
      };
      bar.onpointerup = finish;
      bar.onpointercancel = e => {
        if (e.pointerId !== pointerId) return;
        clearTimeout(longTimer); longTimer = null; longFired = false;
        barState.btns.forEach(b => b.classList.remove('add-pressing'));
        if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
        barState.dragging = false; pointerId = null; bar.classList.remove('dragging');
        // v303: cancelación del sistema revierte el cambio temprano.
        if (earlySelected && getTab() !== originTab) selectTab(originTab, 0);
        else { paintTabs(barState.activeIdx, true); springTo(restingX(barState.activeIdx), 0); }
        earlySelected = null; earlyCancelled = false;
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
      if (barState.paintedIdx !== activeIdx) paintTabs(activeIdx, true);
      springTo(restingX(activeIdx));
    }
  }

  // ---------- Gestos: pulsación larga y filas deslizables ----------
  function bindLongPress(el, fn) {
    if (el.dataset.longBound) return; el.dataset.longBound = '1';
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
      }, 500);
    });
    el.addEventListener('pointermove', e => {
      if (e.pointerId !== pid) return;
      if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) cancel();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev =>
      el.addEventListener(ev, e => {
        // v328: la pulsación larga ya abrió el menú bajo el dedo; el
        // click al soltar no debe activar una fila del menú.
        if (fired && ev === 'pointerup') armGhostClick(document, e.clientX, e.clientY);
        if (e.pointerId === pid) cancel();
      }));
    el.addEventListener('click', e => { if (fired && Date.now() - fired < 600) { e.preventDefault(); e.stopPropagation(); } fired = 0; }, true);
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  function swipeRow(inner, actions) {
    const safe = actions.replace(/<button/g, '<button tabindex="-1" aria-hidden="true"');
    return `<div class="swipe"><div class="actions" aria-hidden="true">${safe}</div><div class="content">${inner}</div></div>`;
  }
  let openSwipeWrap = null;
  // v302 UI1: cierre/apertura accesible único (aria-hidden, tabIndex y
  // foco), también para la fila anterior al abrir otra.
  const setSwipeOpen = (wrap, open, width = 0) => {
    if (!wrap) return;
    const content = $('.content', wrap);
    if (content) {
      content.style.transition = reducedMotion() ? 'none'
        : 'transform 300ms cubic-bezier(0.32, 0.72, 0, 1)';
      content.style.transform = `translate3d(${open ? -width : 0}px,0,0)`;
    }
    wrap.querySelector('.actions')?.setAttribute('aria-hidden', String(!open));
    wrap.querySelectorAll('.actions button').forEach(b => {
      b.tabIndex = open ? 0 : -1;
      if (open) b.removeAttribute('aria-hidden');
      else b.setAttribute('aria-hidden', 'true');
    });
    if (!open && wrap.querySelector('.actions')?.contains(document.activeElement))
      content?.querySelector('button')?.focus({ preventScroll: true });
  };
  function bindSwipes(root) {
    root.querySelectorAll('.swipe').forEach(wrap => {
      if (wrap.dataset.swipeBound) return; wrap.dataset.swipeBound = '1';
      const content = $('.content', wrap);
      const width = wrap.querySelectorAll('.actions button').length * 76;
      let sx = 0, sy = 0, dx = 0, baseDx = 0, active = false, horizontal = false, pid = null;
      let swipeRaf = 0;
      const track = tracker();
      content.addEventListener('pointerdown', e => {
        if (gesturesOff() || active || e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
        // Sin captura aún: capturarla aquí reasigna el click a .content y la
        // fila (pago/movimiento) dejaría de responder al toque simple.
        sx = e.clientX; sy = e.clientY; baseDx = currentTranslate(content).x; dx = baseDx;
        active = true; horizontal = false; pid = e.pointerId;
        // v280: pintar lo visual antes de quitar la transición.
        content.style.transform = `translate3d(${baseDx}px,0,0)`;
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
          if (!swipeRaf) swipeRaf = requestAnimationFrame(() => { swipeRaf = 0;
            content.style.transform = `translate3d(${dx}px,0,0)`; });
        }
      });
      const end = e => {
        if (!active || (e.pointerId !== undefined && e.pointerId !== pid)) return;
        if (swipeRaf) { cancelAnimationFrame(swipeRaf); swipeRaf = 0; }
        active = false; pid = null; wrap.classList.remove('dragging');
        if (e.type === 'pointercancel') dx = baseDx; // gesto cancelado: como estaba
        // Como Mail: un flick corto abre/cierra sin llegar a la mitad; si el
        // dedo se paró antes de soltar, la velocidad vieja no cuenta.
        const flick = track.vel();
        const open = e.type === 'pointercancel' ? baseDx < 0
          : dx < -width / 2 || (flick < -0.5 && dx < -24)
            ? !(flick > 0.5 && dx > -width + 24)
            : false;
        if (open && openSwipeWrap && openSwipeWrap !== wrap)
          setSwipeOpen(openSwipeWrap, false);
        openSwipeWrap = open ? wrap : (openSwipeWrap === wrap ? null : openSwipeWrap);
        const targetX = open ? -width : 0;
        content.style.transition = reducedMotion() ? 'none'
          : `transform ${settleMs(targetX - dx, flick)}ms cubic-bezier(0.32, 0.72, 0, 1)`;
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
          // v328: sin captura el click puede caer en el botón revelado
          // (Borrar/Editar), fuera de .content: escudo general.
          if (e.clientX != null) armGhostClick(document, e.clientX, e.clientY);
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
      if (track.dataset.calSwipeBound) return; track.dataset.calSwipeBound = '1';
      const viewport = track.parentElement;
      let sx = 0, sy = 0, active = false, horizontal = false, touchId = null;
      let baseX = 0, dx = 0, settleTimer = null, calRaf = 0, cachedPageW = 0;
      const trackVel = tracker();
      const pageW = () => cachedPageW || ((viewport?.clientWidth || track.clientWidth || 0) + GAP);
      const paint = x => { track.style.transform = `translate3d(${x}px,0,0)`; };
      const clearInline = () => {
        track.style.transform = ''; track.style.transition = ''; track.style.animation = ''; track.style.willChange = '';
        if (viewport) { viewport.style.height = ''; viewport.style.transition = ''; }
      };
      const settleTo = (targetX, dur, done) => {
        clearTimeout(settleTimer);
        if (reducedMotion() || dur <= 0) { clearInline(); done?.(); return; }
        track.style.transition = `transform ${dur}ms cubic-bezier(0.32, 0.72, 0, 1)`;
        paint(targetX);
        settleTimer = setTimeout(() => { settleTimer = null; done?.(); }, dur);
      };
      // Cancelar o soltar sin llegar: vuelta exacta a la posición de partida.
      const goBack = () => {
        const from = currentTranslate(track).x;
        const dur = Math.round(Math.min(300, Math.max(170, 190 + Math.abs(from) * .35)));
        if (viewport && viewport.style.height) {
          viewport.style.transition = 'none';
          const current = track.querySelector('.current');
          if (current) viewport.style.height = `${current.offsetHeight}px`;
        }
        settleTo(0, dur, clearInline);
      };
      const commit = dir => {
        const targetX = -dir * pageW();
        const remaining = Math.abs(targetX - dx);
        const dur = Math.round(Math.min(400, Math.max(300, 380 - Math.min(Math.abs(trackVel.vel()), 1.4) * 70 + remaining * .12)));
        // La altura acompaña a la del panel vecino durante la paginación:
        // meses de 5/6 semanas no dan un salto al repintar.
        const side = track.querySelector(dir > 0 ? '.side.next' : '.side.prev');
        if (viewport && side && viewport.style.height) {
          viewport.style.transition = 'none';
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
        cachedPageW = (viewport?.clientWidth || track.clientWidth || 0) + GAP;
        active = true; horizontal = false;
        baseX = currentTranslate(track).x; dx = baseX;
        trackVel.start(t.clientX, t.clientY);
        paint(baseX);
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
          if (!reducedMotion() && !calRaf) calRaf = requestAnimationFrame(() => { calRaf = 0; paint(dx); });
        }
      }, { passive: false });
      const end = e => {
        if (!active) return;
        const t = [...e.changedTouches].find(x => x.identifier === touchId);
        if (!t) return;
        if (calRaf) { cancelAnimationFrame(calRaf); calRaf = 0; paint(dx); }
        active = false; touchId = null;
        if (!horizontal) { clearInline(); return; }
        horizontal = false;
        // El click que sigue al swipe no debe abrir el día bajo el dedo.
        suppressClickUntil = Date.now() + 450;
        armGhostClick(document, t.clientX, t.clientY); // v328: caiga donde caiga
        const vel = trackVel.vel();
        const flick = Math.abs(vel) > .35 && Math.abs(dx) > 18 && Math.sign(vel) === Math.sign(dx);
        const projected = dx + vel * 160; // momento iOS al soltar
        if (e.type !== 'touchcancel' && (flick || Math.abs(projected) > pageW() * .5)) // v290: paging iOS, mitad o velocidad
          commit(dx < 0 ? 1 : -1);
        else goBack();
      };
      track.addEventListener('touchend', end, { passive: true });
      track.addEventListener('touchcancel', end, { passive: true });
    };
    const calTrack = $('#cal-track', root);
    if (calTrack) bindSwipe(calTrack, onSwipeMonth);
  }
  // Borde izquierdo igual que iOS: vista anterior debajo con
  // paralaje/velo, actual 1:1 con sombra; al soltar, proyección.
  // v290: el pop continúa desde el dedo (antes nacía de cero: salto).
  // v206: #app es persistente y render() llamaba aquí en cada repintado:
  // se acumulaban listeners y el segundo onBack leía pushBack ya null
  // (pestaña null). Un solo listener, handler mutable actualizado.
  let edgeBackHandler = null;
  let edgePointerId = null; // v280: un solo puntero manda en el borde
  const edgeBackBound = new WeakSet();
  let navSnapshot = null; // v292: nodo real anterior retenido para el gesto atrás (sin clon)
  // v292: la capa de navegación MUEVE el nodo anterior real, ya
  // rasterizado por Safari. Antes se clonaba el DOM entero en el tap:
  // el clon nacía sin pintar y en el iPhone de Adri el push enseñaba
  // un vacío negro a la izquierda (vídeo v291) además de pagar el
  // clonado antes del primer frame (lag al abrir).
  function createNavLayer(pageNode, scrollY = 0) {
    const wrap = document.createElement('div');
    wrap.className = 'push-out'; wrap.setAttribute('aria-hidden', 'true');
    wrap.inert = true; wrap.style.pointerEvents = 'none';
    const inner = document.createElement('div');
    inner.className = 'push-out-inner';
    if (scrollY) inner.style.transform = `translate3d(0,${-scrollY}px,0)`;
    inner.append(pageNode);
    const dim = document.createElement('div');
    dim.className = 'push-dim'; dim.setAttribute('aria-hidden', 'true');
    wrap.append(inner, dim);
    return { wrap, dim, inner, page: pageNode };
  }
  function buildUnder(snapshot) {
    const layer = createNavLayer(snapshot, Number(snapshot.dataset.scrollY || 0));
    layer.wrap.classList.add('edge-under');
    return layer;
  }
  function bindEdgeBack(root, onBack) {
    edgeBackHandler = onBack;
    if (gesturesOff() || reducedMotion() || edgeBackBound.has(root)) return;
    edgeBackBound.add(root);
    root.addEventListener('pointerdown', e => {
      const onBack = edgeBackHandler;
      if (!onBack || gesturesOff() || reducedMotion()) return;
      if (e.pointerType === 'mouse' || e.clientX > 24 || $('.sheet')) return;
      if (edgePointerId !== null || e.isPrimary === false) return;
      edgePointerId = e.pointerId;
      const page = root.firstElementChild;
      if (!page) { edgePointerId = null; return; }
      const width = page.clientWidth || window.innerWidth || 402;
      const track = tracker(); track.start(e.clientX, e.clientY);
      let dx = 0, active = false, edgeRaf = 0, under = null;
      const paint = () => {
        edgeRaf = 0;
        const p = Math.min(1, dx / width);
        page.style.transform = `translate3d(${dx}px,0,0)`;
        if (under) {
          under.wrap.style.transform = `translate3d(${-width*NAV_PARALLAX*(1-p)}px,0,0)`;
          under.dim.style.opacity = String(NAV_DIM * (1 - p));
        }
      };
      // v330: la vista anterior se monta al apoyar (casi invisible, debajo),
      // así el primer frame del arrastre no paga su layout y pintado.
      let ended = false;
      requestAnimationFrame(() => {
        if (ended || under || !navSnapshot || document.querySelector('.edge-under')) return;
        under = buildUnder(navSnapshot);
        under.wrap.style.opacity = '.01'; under.wrap.style.zIndex = '0';
        document.body.append(under.wrap);
      });
      // v330: ya en horizontal, el scroll nativo no puede robar el gesto.
      const block = ev => { if (active && ev.cancelable) ev.preventDefault(); };
      const stop = () => {
        ended = true; edgePointerId = null;
        removeEventListener('pointermove', move); removeEventListener('pointerup', end);
        removeEventListener('pointercancel', end); removeEventListener('touchmove', block);
        if (edgeRaf) { cancelAnimationFrame(edgeRaf); edgeRaf = 0; }
      };
      const move = ev => {
        if (ev.pointerId !== e.pointerId) return;
        const dy = Math.abs(ev.clientY - e.clientY);
        // v330: si es un scroll vertical, el gesto se descarta del todo.
        if (!active && dy > 12 && dy > ev.clientX - e.clientX) { stop(); under?.wrap.remove(); return; }
        track.move(ev.clientX, ev.clientY);
        dx = Math.min(width, Math.max(0, ev.clientX - e.clientX));
        if (!active && dx > 8 && dx > Math.abs(ev.clientY - e.clientY)) {
          active = true;
          page.classList.add('edge-drag'); document.body.classList.add('nav-animating');
          page.style.transition = 'none';
          if (!under && navSnapshot && !document.querySelector('.edge-under')) {
            under = buildUnder(navSnapshot);
            document.body.append(under.wrap);
          }
          if (under) { under.wrap.style.opacity = ''; under.wrap.style.zIndex = ''; }
        }
        if (active && !edgeRaf) edgeRaf = requestAnimationFrame(paint);
      };
      const end = ev => {
        if (ev.pointerId !== e.pointerId) return;
        stop();
        if (!active) { under?.wrap.remove(); return; }
        paint();
        suppressClickUntil = Date.now() + 350;
        armGhostClick(document, ev.clientX, ev.clientY); // v328
        const velocity = track.vel();
        if (ev.type !== 'pointercancel' && navPopDecision(dx, velocity, width)) {
          under?.wrap.remove();
          // Sin borrar el transform: el render del pop clona esta
          // página ya desplazada y animatePush sigue desde dx.
          onBack({ fromX: dx, velocity });
        } else {
          const dur = Math.round(Math.min(NAV_MS, Math.max(160, 140 + dx / width * NAV_MS)));
          page.style.transition = `transform ${dur}ms ${NAV_EASE}`;
          page.style.transform = 'translate3d(0,0,0)';
          if (under) {
            under.wrap.style.transition = `transform ${dur}ms ${NAV_EASE}`;
            under.wrap.style.transform = `translate3d(${-width*NAV_PARALLAX}px,0,0)`;
            under.dim.style.transition = `opacity ${dur}ms ${NAV_EASE}`;
            under.dim.style.opacity = String(NAV_DIM);
          }
          const u = under;
          const gen = ++navGen;
          setTimeout(() => { if (gen !== navGen) return; // superada por otra navegación
            page.style.transition = ''; page.style.transform = '';
            page.classList.remove('edge-drag'); u?.wrap.remove();
            if (!document.querySelector('.push-out'))
              document.body.classList.remove('nav-animating'); }, dur + 20);
        }
      };
      addEventListener('touchmove', block, { passive: false });
      addEventListener('pointermove', move, { passive: true });
      addEventListener('pointerup', end, { passive: true });
      addEventListener('pointercancel', end, { passive: true });
    }, { passive: true });
  }
  // Push/pop iOS opacos; v290 guarda la foto anterior para el gesto.
  function clearPushGhost() {
    navGen++; // callbacks de la animación anterior ya no mandan
    document.querySelectorAll('.push-out').forEach(el => el.remove());
    document.body.classList.remove('nav-animating');
  }
  function animatePush(page, layer, kind, opts = {}) {
    const gen = ++navGen;
    document.querySelectorAll('.push-out').forEach(el => { if (el !== layer.wrap) el.remove(); });
    page.getAnimations?.().forEach(a => a.cancel());
    layer.wrap.getAnimations?.().forEach(a => a.cancel());
    layer.dim.getAnimations?.().forEach(a => a.cancel());
    const { wrap, dim } = layer;
    // Tras un push, el nodo raíz queda retenido (detached) para que el
    // gesto atrás lo enseñe ya pintado; tras un pop se suelta.
    if (kind === 'push') navSnapshot = layer.page;
    else navSnapshot = null;
    document.body.classList.add('nav-animating');
    if (!wrap.isConnected) document.body.append(wrap);
    page.classList.add(kind === 'push' ? 'push-in' : 'pop-in');
    if (kind === 'pop') wrap.classList.add('pop-out');
    const width = page.clientWidth || window.innerWidth || 402;
    const fromX = kind === 'pop' ? Math.min(width, Math.max(0, opts.fromX || 0)) : 0;
    const progress = fromX / width;
    const dur = fromX ? navSettleMs(fromX, opts.velocity || 0, width) : NAV_MS;
    const pageFrom = kind === 'push' ? width : -width * NAV_PARALLAX * (1 - progress);
    const wrapFrom = kind === 'push' ? 0 : fromX;
    const wrapTo = kind === 'push' ? -width * NAV_PARALLAX : width;
    const dimFrom = kind === 'push' ? 0 : NAV_DIM * (1 - progress);
    const dimTo = kind === 'push' ? NAV_DIM : 0;
    // Posiciones iniciales síncronas: el primer frame pintado ya es el
    // inicio de la animación, nunca la página en reposo ni un vacío.
    page.style.transform = `translate3d(${pageFrom}px,0,0)`;
    wrap.style.transform = `translate3d(${wrapFrom}px,0,0)`;
    if (kind === 'pop') { dim.remove(); page.append(dim); dim.style.position = 'absolute'; }
    dim.style.opacity = String(dimFrom);
    const animOpts = { duration: dur, easing: NAV_EASE, fill: 'forwards' };
    const anims = [
      page.animate([
        { transform:`translate3d(${pageFrom}px,0,0)` },
        { transform:'translate3d(0,0,0)' }], animOpts),
      wrap.animate([
        { transform:`translate3d(${wrapFrom}px,0,0)` },
        { transform:`translate3d(${wrapTo}px,0,0)` }], animOpts),
      dim.animate([{ opacity: dimFrom }, { opacity: dimTo }], animOpts)];
    const out = anims[1];
    // v328: el reloj arranca en el primer frame pintado, no mientras
    // el resto del render síncrono aún ocupa el hilo (si no, la
    // animación nace ya avanzada y se ve el salto inicial).
    anims.forEach(a => a.pause());
    // v330: doble rAF, el primer frame (el caro) se pinta antes de arrancar.
    requestAnimationFrame(() => requestAnimationFrame(() => { if (gen === navGen) anims.forEach(a => a.play()); }));
    let doneFlag = false;
    const done = () => {
      if (doneFlag || gen !== navGen) return; doneFlag = true;
      opts.onDone?.(layer.page); wrap.remove(); dim.remove();
      page.style.transform = '';
      anims.forEach(a => a.cancel?.()); // v330: fill:forwards no debe quedarse vivo
      page.classList.remove('push-in', 'pop-in');
      if (!document.querySelector('.push-out'))
        document.body.classList.remove('nav-animating');
    };
    out.finished.then(done, done); setTimeout(done, dur + 100);
  }
  const resetOpenSwipe = () => { openSwipeWrap = null; };
  const isClickSuppressed = () => Date.now() < suppressClickUntil;
  // Tocar fuera de una fila abierta la cierra, como en Mail.
  const closeOpenSwipeOutside = target => {
    if (openSwipeWrap && !openSwipeWrap.contains(target)) {
      setSwipeOpen(openSwipeWrap, false);
      openSwipeWrap = null;
    }
  };
  return {
    renderTabbar, bindLongPress, swipeRow, bindSwipes, bindCalendarSwipe, bindEdgeBack, animatePush, clearPushGhost, createNavLayer,
    repositionPill: () => repositionPill?.(),
    resetOpenSwipe, isClickSuppressed, closeOpenSwipeOutside,
  };
}
