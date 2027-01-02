// Actuación en pointerdown (v303) para controles frecuentes seguros.
//
// En v302 la sonda de Adri enseñó el lag de arranque: el dedo pasaba
// 113-133 ms apoyado (dwell) esperando a que el click disparara la
// acción, con la animación ya a 59 Hz una vez arrancaba. Como en iOS
// (tab bar, segmented), lo seguro e idempotente actúa al apoyar:
// navegación push/pop/goto, buscar, segmentados y chips que fijan un
// valor, y navegación de mes/semana. Nada que guarde datos, borre,
// pague o alterne un switch (no idempotente): eso sigue en click.
//
// Cancelación: si el dedo arrastra fuera (>14 px, scroll incluido),
// hay pointercancel o pulsación larga (>550 ms sin soltar), la
// acción se revierte con el cierre que devuelve activate() y el
// click sintético posterior se suprime (sin doble activación ni
// ghost). Teclado/VoiceOver no pasan por pointerdown: su click
// (detail 0) nunca se suprime y sigue actuando como siempre.
export const EARLY_ACTIONS = new Set([
  'push-view', 'pop-view', 'goto', 'search',
  'cal-view', 'theme', 'fin-cat-kind',
  'month', 'fin-month', 'today', 'cal-week', 'cal-week-today',
  'chart-month', 'fin-chart-month',
  'fin-filters', 'fin-pending', 'fin-clear-filters', 'fin-more', 'hora-more',
]);
export const isEarlyAction = action => EARLY_ACTIONS.has(action);

const DRAG_CANCEL_PX = 14;
const LONG_PRESS_MS = 550;

// Escudo anti-ghost-click compartido (v328). Quien actúa en
// pointerdown (o durante el gesto) cambia la pantalla bajo el dedo;
// al soltar, el navegador despacha el click sintético de ese mismo
// dedo sobre lo que haya quedado debajo —p. ej. push a «Datos y
// copia» y el click caía en «CSV bote»—. Se consume solo ese primer
// click, en captura, si llega pronto y cerca del punto de suelta,
// caiga sobre el elemento que caiga. Un pointerdown nuevo desarma
// el escudo: un toque legítimo posterior nunca se lo come.
// Teclado/VoiceOver (detail 0) intacto.
let ghost = null, ghostDoc = null;
export function armGhostClick(doc, x, y) {
  if (!doc?.addEventListener || x == null || y == null) return;
  if (ghostDoc !== doc) {
    ghostDoc = doc;
    doc.addEventListener('pointerdown', () => { ghost = null; }, true);
    doc.addEventListener('click', e => {
      if (!ghost || e.detail === 0) return;
      const g = ghost; ghost = null;
      if (Date.now() > g.until) return;
      if (Math.hypot(e.clientX - g.x, e.clientY - g.y) > 56) return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation?.();
    }, true);
  }
  ghost = { x, y, until: Date.now() + 400 }; // el click llega a <50 ms
}

/** Elemento que actúa en pointerdown, o null si debe esperar al click. */
export function earlyTargetFor(target) {
  if (!target?.closest) return null;
  if (target.closest('input,select,textarea,a[href]')) return null;
  if (target.closest('.nav-keepalive')) return null; // retenida: inert
  const el = target.closest('[data-action]');
  if (el && isEarlyAction(el.dataset.action) && !el.disabled) return el;
  // Segmentados/chips de hoja sin data-action (método de bote, meses):
  // fijan un valor, idempotentes; el click lo despacha activate().
  const seg = target.closest('.segmented button, .chip');
  if (seg && !seg.disabled && !seg.closest('[data-action]')) return seg;
  return null;
}

/**
 * @param {Document} doc
 * @param {{activate: (el: any, e: any) => (Function|null|false),
 *   onPress?: (el: any) => void}} opts
 * activate devuelve la función de reversión (o null si no hay nada
 * que revertir), o false si no actuó (entonces manda el click).
 */
export function installEarlyTap(doc, opts) {
  const { activate, onPress } = opts;
  let pending = null; // {pointerId, x, y, revert, timer, el, cancelled}

  const cleanup = () => {
    if (pending?.timer) clearTimeout(pending.timer);
    pending?.el?.classList?.remove('early-pressed');
    pending = null;
  };
  // Cancelar revierte, pero pending se queda hasta soltar: el click
  // sintético posterior también hay que consumirlo (v328), caiga
  // sobre la pantalla revertida o sobre lo que quede bajo el dedo.
  const cancel = () => {
    if (!pending || pending.cancelled) return;
    pending.cancelled = true;
    if (pending.timer) clearTimeout(pending.timer);
    pending.el?.classList?.remove('early-pressed');
    try { pending.revert?.(); } catch { /* revertir nunca rompe el gesto */ }
  };

  doc.addEventListener('pointerdown', e => {
    if (pending || e.isPrimary === false ||
        (e.pointerType === 'mouse' && e.button !== 0)) return;
    const el = earlyTargetFor(e.target);
    if (!el) return;
    // Feedback inmediato al apoyar, antes de cualquier render.
    el.classList?.add('early-pressed');
    onPress?.(el);
    let revert;
    try { revert = activate(el, e); } catch { revert = false; }
    if (revert === false) { el.classList?.remove('early-pressed'); return; }
    pending = { pointerId: e.pointerId, x: e.clientX, y: e.clientY,
      revert: typeof revert === 'function' ? revert : null,
      el, cancelled: false,
      timer: setTimeout(cancel, LONG_PRESS_MS) };
  }, { capture: true, passive: true });

  doc.addEventListener('pointermove', e => {
    if (!pending || pending.cancelled || e.pointerId !== pending.pointerId) return;
    if (Math.hypot(e.clientX - pending.x, e.clientY - pending.y) > DRAG_CANCEL_PX)
      cancel(); // arrastrar fuera o empezar scroll: como iOS, no cuenta
  }, { capture: true, passive: true });

  doc.addEventListener('pointerup', e => {
    if (!pending || e.pointerId !== pending.pointerId) return;
    cleanup(); // soltó: la acción (o su reversión) se queda
    armGhostClick(doc, e.clientX, e.clientY); // y su click no activa nada más
  }, { capture: true, passive: true });

  doc.addEventListener('pointercancel', e => {
    if (!pending || e.pointerId !== pending.pointerId) return;
    cancel();
    cleanup();
    armGhostClick(doc, e.clientX, e.clientY);
  }, { capture: true, passive: true });

  return { cancelPending: cancel };
}
