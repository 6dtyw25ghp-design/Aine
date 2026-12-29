// Toasts tipados + deshacer en cadena. Estado fresco, nunca capturado.
import { $, esc, reducedMotion } from './util.js';

export function createToast(ctx) {
  const { getState, setState, save, render, closeSheet, bumpChain, vibrate } = ctx;
  let undoStack = [];
  // Si el foco estaba en el botón del toast y este caduca o es
  // sustituido, no cae al body: va al botón nuevo o de vuelta a la
  // hoja/pestaña (con hoja, Tab lo alcanza: ver trampa en app/sheets).
  const refocusAfterToast = () => {
    const target = $('#toast-root button') || $('.sheet .sheet-head h2') ||
      $('.sheet button') || $('#tabbar .tab.active');
    target?.focus?.({ preventScroll: true });
  };
  function toast(msg, undo, opts = {}) {
    const root = $('#toast-root');
    const hadFocus = !!root.contains?.(document.activeElement);
    const label = opts.actionLabel || 'Deshacer';
    // Un solo sistema: ✓ guardado, i aviso, ! algo que revisar. Nunca un
    // check verde sobre un error.
    // kind explícito en cada llamada (v11 Fase 5.7): el tipo ya no se
    // adivina con una regex sobre el texto. Sin kind = ok (guardado).
    const kind = ['ok', 'info', 'error'].includes(opts.kind) ? opts.kind : 'ok';
    const glyph = kind === 'ok' ? '✓' : kind === 'error' ? '!' : 'i';
    root.classList?.toggle('toast-top', document.body?.classList?.contains('sheet-open'));
    // v318: el toast va sobre la hoja (toast-top) y nunca inert: un
    // error de validación dentro de una hoja debe anunciarse
    // (role=alert) y «Deshacer» debe poder tocarse; su handler ya
    // cierra la hoja de forma controlada antes de deshacer.
    const modalSafeUndo = !!opts.modalSafeUndo;
    if (root.dataset) root.dataset.modalSafeUndo = modalSafeUndo ? '1' : '';
    root.inert = false;
    root.innerHTML = `<div class="toast ${kind}" role="${kind === 'error' ? 'alert' : 'status'}"><span class="toast-check ${kind}" aria-hidden="true">${glyph}</span><span class="toast-msg">${esc(msg)}</span>${undo ? `<button id="toast-undo">${esc(label)}</button>` : ''}</div>`;
    const node = root.firstChild;
    if (hadFocus) refocusAfterToast();
    let undoBusy = false; // v283: doble toque no deshace dos acciones
    if (undo) $('#toast-undo').onclick = () => {
      if (undoBusy) return; undoBusy = true;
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
      const cs0 = typeof getComputedStyle==='function' ? getComputedStyle(node) : {transform:'none',opacity:'1'};
      // Salida desde la posición visual actual: caducar a mitad de la
      // entrada no salta al reposo para luego irse.
      if (!reducedMotion() && node.animate && typeof getComputedStyle === 'function') {
        const cs = cs0;
        node.style.animation = 'none';
        node.animate(
          [{ transform: cs.transform === 'none' ? 'translate3d(0,0,0)' : cs.transform, opacity: cs.opacity },
           { transform: 'translate3d(0,10px,0)', opacity: 0 }],
          { duration: 250, easing: 'cubic-bezier(0.32, 0.72, 0, 1)', fill: 'forwards' });
      }
      setTimeout(() => {
        if (root.firstChild !== node) return;
        const hadFocus = !!node.contains?.(document.activeElement);
        root.innerHTML = '';
        if (hadFocus && !undoStack.length) refocusAfterToast();
        // v302 UI4: al caducar un toast ajeno a la pila (p. ej. el de
        // actualización con keepUndo) se repone «Deshacer».
        if ((!undo || opts.keepUndo) && undoStack.length) { showUndo(); if (hadFocus) refocusAfterToast(); }
      }, reducedMotion() ? 0 : 250);
    };
    const arm = () => { startedAt = Date.now(); timer = setTimeout(expire, remaining); };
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
    }, { modalSafeUndo: true });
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
