// Restauración tras el repintado por innerHTML (v196, fase 4):
// foco, scroll y valores tecleados sin guardar, encapsulados fuera
// de renderInner() y con tests de comportamiento. El orden y los
// tiempos son los de siempre: scroll de pestaña/subpantalla al
// pintar (con rAF en la subpantalla, que gana al repintado), valores
// tecleados, foco y por último scroll de misma página o destino.
// Todo entra inyectado (document/window/app): ningún módulo captura
// el estado global ni el DOM al importarse.
export const FOCUS_DATASET_KEYS = Object.freeze([
  'action', 'id', 'v', 'date', 'period', 'd', 'c', 'i', 'tab', 'type',
  'scroll', 'kind',
]);

/**
 * Foto de lo que el repintado destruiría: foco, valores y scroll.
 * @param {{ activeElement: any, app: any, scrollY: number,
 *   skipTyped?: boolean }} args
 */
export function captureRenderState({ activeElement: ae, app, scrollY, skipTyped = false }) {
  const focusKey = ae?.dataset?.action ? Object.fromEntries(
    FOCUS_DATASET_KEYS
      .filter(k => ae.dataset[k] !== undefined).map(k => [k, ae.dataset[k]])) : null;
  // La barra y la cabecera compacta también se repintan: sin esto,
  // activar una pestaña con teclado dejaba el foco en el body.
  const focusTab = ae?.closest?.('#tabbar') ? ae.dataset.tab : null;
  const focusCompact = !!ae?.closest?.('#compact-bar');
  const focusInputId = ae?.id && app?.contains(ae) ? ae.id : null;
  // Valores tecleados sin guardar (ajustes, categoría nueva) sobreviven
  // a un repintado por cambiar tema/vibración/tipo: no se pierden en
  // silencio. Al importar/deshacer no se resucitan (skipTyped).
  const typed = {};
  if (!skipTyped)
    app?.querySelectorAll('input[id]:not([type="file"]),select[id],textarea[id]')
      .forEach(el => { typed[el.id] = el.value; });
  return {
    scrollY, focusKey, focusTab, focusCompact, focusInputId, typed,
    activeWasBody: !ae || ae === ae.ownerDocument?.body || ae.tagName === 'BODY',
  };
}

/** Selector para reencontrar el control enfocado, con comillas escapadas. */
export function focusSelectorFor(focusKey) {
  return Object.entries(focusKey)
    .map(([k, v]) => `[data-${k}="${String(v).replace(/["\\]/g, '\\$&')}"]`).join('');
}

/**
 * Devuelve los valores tecleados a los campos que siguen existiendo.
 * @returns {number} cuántos se restauraron
 */
export function restoreTypedValues({ document: doc, app, typed }) {
  let restored = 0;
  for (const [id, value] of Object.entries(typed || {})) {
    const el = doc.getElementById(id);
    if (el && app.contains(el)) { el.value = value; restored++; }
  }
  return restored;
}

/**
 * Devuelve el foco a donde estaba; si el control desapareció (pago
 * apuntado, categoría borrada) cae en el título de la pestaña en vez
 * de perderse en el body. Con hoja abierta no se toca.
 * @returns {any} elemento enfocado o null
 */
export function restoreFocus({ document: doc, app, snapshot, hasSheet = false }) {
  if (!snapshot || snapshot.activeWasBody || hasSheet) return null;
  const { focusKey, focusTab, focusCompact, focusInputId } = snapshot;
  let restored = null;
  if (focusTab)
    restored = doc.querySelector(`#tabbar [data-tab="${String(focusTab).replace(/["\\]/g, '\\$&')}"]`);
  else if (focusCompact)
    restored = doc.querySelector('#compact-bar [data-action="search"]')
      || doc.querySelector('#compact-bar .cb-title');
  else if (focusInputId) restored = doc.getElementById(focusInputId);
  else if (focusKey) restored = app.querySelector(focusSelectorFor(focusKey));
  if (!restored && (focusKey || focusInputId)) {
    restored = doc.querySelector('header.top h1');
    if (restored) restored.tabIndex = -1;
  }
  restored?.focus({ preventScroll: true });
  return restored || null;
}

/**
 * Scroll justo tras pintar: pestaña nueva a su scroll guardado;
 * subpantalla push arriba y pop a su scroll, repetido en rAF para
 * que gane a cualquier ajuste posterior del repintado.
 * @returns {'tab'|'sub'|'none'}
 */
export function scrollAfterPaint({ window: win, requestAnimationFrame: raf,
  tabChanged, tabScrollY, subAnim, subScroll }) {
  if (tabChanged) { win.scrollTo(0, tabScrollY || 0); return 'tab'; }
  if (subAnim) {
    const y = subAnim === 'pop' ? subScroll || 0 : 0;
    win.scrollTo(0, y);
    raf(() => win.scrollTo(0, y));
    return 'sub';
  }
  return 'none';
}

/**
 * Scroll al final del repintado: destino pendiente (sección) o, en la
 * misma pestaña, la posición que había.
 * @returns {'pending'|'same'|'none'}
 */
export function scrollAfterRestore({ window: win, document: doc, snapshot,
  sameTab, pendingScroll, reducedMotion: isReduced }) {
  if (pendingScroll) {
    const target = doc.getElementById(pendingScroll);
    target?.scrollIntoView({
      behavior: isReduced() ? 'instant' : 'smooth', block: 'start' });
    return 'pending';
  }
  if (sameTab && snapshot?.scrollY) {
    win.scrollTo({ top: snapshot.scrollY, behavior: 'instant' });
    return 'same';
  }
  return 'none';
}
