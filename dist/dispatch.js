// Capa de comandos: toda mutación pasa por dispatch (foto, save, render, toast).
export function createDispatch(ctx) {
  const { withUndo, save, render, toast, onAction, snapshot, setState } = ctx;
  /**
   * @param {{mutate?: Function, msg?: string, undo?: boolean,
   *   persist?: boolean, renderAfter?: boolean, after?: Function}} action
   * @returns {boolean|undefined} resultado de save() sin deshacer
   */
  function dispatch({ mutate, msg, undo = true, persist = true, renderAfter = true, after } = {}) {
    if (undo) {
      const ok = withUndo(msg, mutate, { persist, renderAfter }) !== false;
      if (!ok) return false; // guardar falló: ni éxito, ni histórico, ni after
      if (msg) onAction?.(msg);
      after?.();
      return true;
    }
    // Sin deshacer también hay red (v11 Fase 5.2): si guardar falla,
    // se restaura la foto previa en vez de rollback a mano por acción
    // (sin sitio: no se finge guardado).
    // v296: navegación/UI persist:false no paga JSON.stringify(state).
    const before = persist && snapshot ? snapshot() : null;
    try { mutate(); } catch (e) {
      if (before !== null && setState) setState(JSON.parse(before));
      throw e;
    }
    const saved = persist ? save() : true;
    if (!saved && before !== null && setState) setState(JSON.parse(before));
    if (renderAfter) render();
    if (!saved) return false;
    if (msg) { toast(msg, null, { kind: 'ok' }); if (persist) onAction?.(msg); }
    after?.();
    return saved;
  }
  return { dispatch };
}
