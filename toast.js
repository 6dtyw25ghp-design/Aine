// Toasts tipados + deshacer en cadena, extraídos de app.js
// (Fase 1, Paso 3) sin cambio de comportamiento. Factory con contexto
// inyectado: el estado se pide siempre fresco con getState() y se
// sustituye con setState(), nunca se captura el objeto (deshacer,
// importar y la descarga de sync reasignan el estado entero en app.js).
// bumpChain invalida encadenados de hojas y valores tecleados al
// deshacer; vibrate confirma el guardado como hacía app.js.
import { $, esc, reducedMotion } from './util.js';

export function createToast(ctx) {
  const { getState, setState, save, render, closeSheet, bumpChain, vibrate } = ctx;
  let undoStack = [];
  function toast(msg, undo, opts = {}) {
    const root = $('#toast-root');
    const label = opts.actionLabel || 'Deshacer';
    // Un solo sistema: ✓ guardado, i aviso, ! algo que revisar. Nunca un
    // check verde sobre un error.
    // kind explícito en cada llamada (v11 Fase 5.7): el tipo ya no se
    // adivina con una regex sobre el texto. Sin kind = ok (guardado).
    const kind = ['ok', 'info', 'error'].includes(opts.kind) ? opts.kind : 'ok';
    const glyph = kind === 'ok' ? '✓' : kind === 'error' ? '!' : 'i';
    root.innerHTML = `<div class="toast ${kind}" role="${kind === 'error' ? 'alert' : 'status'}"><span class="toast-check ${kind}" aria-hidden="true">${glyph}</span><span class="toast-msg">${esc(msg)}</span>${undo ? `<button id="toast-undo">${esc(label)}</button>` : ''}</div>`;
    const node = root.firstChild;
    if (undo) $('#toast-undo').onclick = () => {
      bumpChain();
      if ($('.sheet') && !opts.keepSheet) closeSheet(false, true);
      if (!undo()) { root.innerHTML = ''; if (undoStack.length) showUndo(); else if (!opts.noRender) render(); }
    };
    // Un aviso sin deshacer no borra el pendiente: al caducar reaparece.
    // 8 s con deshacer, pausable al tocar/mantener el dedo o con el foco dentro.
    let remaining = opts.duration ?? (undo ? 7000 : kind === 'error' ? 5200 : 3600);
    let timer = null, startedAt = 0, paused = false;
    const expire = () => {
      if (root.firstChild !== node) return;
      if (undo && !opts.keepUndo) undoStack = [];
      node.classList.add('leaving');
      // Salida desde la posición visual actual: caducar a mitad de la
      // entrada no salta al reposo para luego irse.
      if (!reducedMotion() && node.animate && typeof getComputedStyle === 'function') {
        const cs = getComputedStyle(node);
        node.style.animation = 'none';
        node.animate(
          [{ transform: cs.transform === 'none' ? 'translate3d(0,0,0) scale(1)' : cs.transform, opacity: cs.opacity },
           { transform: 'translate3d(0,10px,0) scale(.98)', opacity: 0 }],
          { duration: 190, easing: 'cubic-bezier(.3,.7,.4,1)', fill: 'forwards' });
      }
      setTimeout(() => {
        if (root.firstChild !== node) return;
        root.innerHTML = '';
        if (!undo && undoStack.length) showUndo();
      }, reducedMotion() ? 0 : 190);
    };
    const arm = () => { startedAt = Date.now(); timer = setTimeout(expire, remaining); /** @type {{unref?: () => void}} */ (/** @type {unknown} */ (timer))?.unref?.(); };
    const pause = () => {
      if (paused || root.firstChild !== node) return;
      paused = true; clearTimeout(timer);
      remaining = Math.max(1200, remaining - (Date.now() - startedAt));
    };
    const resume = () => { if (!paused) return; paused = false; arm(); };
    if (kind === 'error') vibrate('error');
    node.addEventListener('pointerdown', pause);
    node.addEventListener('pointerup', resume);
    node.addEventListener('pointercancel', resume);
    node.addEventListener('mouseenter', pause);
    node.addEventListener('mouseleave', resume);
    node.addEventListener('focusin', pause);
    node.addEventListener('focusout', resume);
    arm();
  }
  function snapshot() { return JSON.stringify(getState()); }
  // Deshacer en cadena: cada acción apila su estado previo y «Deshacer»
  // retrocede de una en una, en vez de perder la anterior al hacer otra cosa.
  function showUndo() {
    const top = undoStack[undoStack.length - 1];
    if (!top) return;
    toast(top.msg, () => {
      const current = snapshot();
      setState(JSON.parse(top.before));
      if (top.persist !== false && !save()) { // sin sitio: memoria y disco deben decir lo mismo
        setState(JSON.parse(current)); render(); return false;
      }
      undoStack.pop(); if (top.renderAfter !== false) render();
      if (undoStack.length) { showUndo(); return true; }
      return false;
    });
  }
  function pushUndo(msg, before, opts = {}) {
    undoStack.push({ msg, before, persist: opts.persist, renderAfter: opts.renderAfter });
    if (undoStack.length > 20) undoStack.shift();
    showUndo();
  }
  function withUndo(msg, fn, opts = {}) {
    const before = snapshot();
    try { fn(); } catch (err) { setState(JSON.parse(before)); throw err; }
    if (opts.persist !== false && !save()) { setState(JSON.parse(before)); render(); return false; }
    vibrate('ok'); if (opts.renderAfter !== false) render();
    pushUndo(msg, before, opts);
    return true;
  }
  const clearUndo = () => { undoStack = []; };
  return { toast, withUndo, clearUndo, snapshot, pushUndo };
}
