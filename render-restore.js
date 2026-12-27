// Restauración tras repintado innerHTML (v196): foco, scroll y tecleados.
// Todo inyectado; ningún módulo captura estado global ni DOM al importar.

// v289 · Fundido título↔compacto ligado al scroll: grande 12–48px, compacto 36–72px.
export function compactTitleProgress(scrollY, reduced = false) {
  const y = Number.isFinite(scrollY) ? scrollY : 0;
  if (reduced) return y > 56
    ? { compact: 1, large: 0 } : { compact: 0, large: 1 };
  const ramp = (from, to) => {
    const t = Math.min(1, Math.max(0, (y - from) / (to - from)));
    return t * t * (3 - 2 * t); // smoothstep: entra y asienta suave
  };
  return { compact: ramp(36, 72), large: 1 - ramp(12, 48) };
}

// v289
export function syncCompactTitle({ bar, head, body, scrollY, reduced }) {
  const { compact, large } = compactTitleProgress(scrollY, reduced);
  if (bar) { bar.style.setProperty('--compact-p', compact.toFixed(3));
    const inert = compact < 0.99;
    if (bar.inert !== inert) bar.inert = inert; }
  head?.style.setProperty('--large-p', large.toFixed(3));
  body.classList.toggle('compact-in', compact > 0.01);
  body.classList.toggle('scrolled', compact >= 0.99);
  return { compact, large };
}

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
  const focusTab = ae?.closest?.('#tabbar') ? ae.dataset.tab : null;
  const focusCompact = !!ae?.closest?.('#compact-bar');
  const focusInputId = ae?.id && app?.contains(ae) ? ae.id : null;
  // Tecleados sin guardar sobreviven al repintado (no al importar).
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
    // v280: aterrizar en un plegable lo abre (y ancestros).
    for (let el = target; el; el = el.parentElement)
      if (el.tagName === 'DETAILS') el.open = true;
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
