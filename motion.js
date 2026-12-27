// Sistema de movimiento Android puro / Pixel (Material 3), v296.
// Tokens y patrones: emphasized, shared axis, fade-through,
// container transform y predictive back. Solo transform/opacity/clip.
export const MOTION = Object.freeze({
  emphasized: 'cubic-bezier(0.2, 0, 0, 1)',
  emphasizedDecelerate: 'cubic-bezier(0.05, 0.7, 0.1, 1)',
  emphasizedAccelerate: 'cubic-bezier(0.3, 0, 0.8, 0.15)',
  standard: 'cubic-bezier(0.2, 0, 0, 1)',
  standardDecelerate: 'cubic-bezier(0, 0, 0, 1)',
  standardAccelerate: 'cubic-bezier(0.3, 0, 1, 1)',
  short2: 100, short4: 200, medium1: 250, medium2: 300,
  medium4: 400, long2: 500,
});
export const sharedAxisX = (dir = 1) => ({
  incoming: [{ transform:`translate3d(${30*dir}px,0,0)`, opacity:0 },
    { transform:'translate3d(0,0,0)', opacity:1, offset:.35 },
    { transform:'translate3d(0,0,0)', opacity:1 }],
  outgoing: [{ transform:'translate3d(0,0,0)', opacity:1 },
    { transform:`translate3d(${-30*dir}px,0,0)`, opacity:0 }],
  duration: MOTION.medium2, easing: MOTION.emphasized,
});
export const sharedAxisY = (dir = 1) => ({
  incoming: [{ transform:`translate3d(0,${30*dir}px,0)`, opacity:0 },
    { transform:'translate3d(0,0,0)', opacity:1 }],
  outgoing: [{ transform:'translate3d(0,0,0)', opacity:1 },
    { transform:`translate3d(0,${-30*dir}px,0)`, opacity:0 }],
  duration: MOTION.medium2, easing: MOTION.emphasized,
});
export const sharedAxisZ = (forward = true) => ({
  incoming: [{ transform:`scale(${forward ? .8 : 1.1})`, opacity:0 },
    { transform:'scale(1)', opacity:1 }],
  outgoing: [{ transform:'scale(1)', opacity:1 },
    { transform:`scale(${forward ? 1.1 : .8})`, opacity:0 }],
  duration: MOTION.medium2, easing: MOTION.emphasized,
});
export const fadeThrough = () => ({
  incoming: [{ transform:'scale(.92)', opacity:0 },
    { transform:'scale(1)', opacity:1 }],
  outgoing: [{ transform:'scale(1)', opacity:1 },
    { transform:'scale(1.05)', opacity:0 }],
  duration: MOTION.medium2, easing: MOTION.emphasized,
});
// Predictive back Pixel: la ventana se encoge hacia el borde y
// revela destino; progreso 0..1 ligado al dedo.
export const predictiveBack = (progress, width = 402) => {
  const p = Math.min(1, Math.max(0, progress || 0));
  const scale = 1 - .1 * p;
  const x = Math.max(0,width / 20 - 8) * p;
  return { transform:`translate3d(${x}px,0,0) scale(${scale})`,
    opacity: 1 - .15 * p, borderRadius: `${28*p}px` };
};
export function containerTransform(el, originRect) {
  if (!el?.animate || !originRect) return null;
  const r = el.getBoundingClientRect();
  if (!r.width || !r.height) return null;
  const sx = Math.max(.08, originRect.width / r.width);
  const sy = Math.max(.08, originRect.height / r.height);
  const dx = originRect.left + originRect.width/2 - (r.left + r.width/2);
  const dy = originRect.top + originRect.height/2 - (r.top + r.height/2);
  el.style.transformOrigin = 'center';
  return el.animate([
    { transform:`translate3d(${dx}px,${dy}px,0) scale(${sx},${sy})`, opacity:.65,
      borderRadius:'28px' },
    { transform:'translate3d(0,0,0) scale(1,1)', opacity:1, borderRadius:'28px' },
  ], { duration: MOTION.medium4, easing: MOTION.emphasized, fill:'backwards' });
}
// Ripple Material: un solo listener delegado, capa transform/opacity,
// sin tocar barra YouTube (sus botones quedan fuera) ni campos.
const rippleRoots = new WeakSet();
export function installRipple(root = document) {
  if (rippleRoots.has(root)) return; rippleRoots.add(root);
  root.addEventListener('pointerdown', e => {
    if (matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const host = /** @type {any} */(e.target).closest?.('button,.row,.menu-item,.set-row,summary');
    if (!host || host.closest('#tabbar') || host.disabled || host.matches('.bar-col,.day,.chip,.segmented button')) return;
    const r = host.getBoundingClientRect();
    if (!r.width || !r.height) return;
    host.classList.add('ripple-host');
    const ink = document.createElement('span');
    ink.className = 'ripple-ink'; ink.setAttribute('aria-hidden','true');
    const d = Math.max(r.width, r.height) * 2.2;
    ink.style.width = ink.style.height = `${d}px`;
    ink.style.left = `${e.clientX - r.left - d/2}px`;
    ink.style.top = `${e.clientY - r.top - d/2}px`;
    host.append(ink);
    const anim = ink.animate([{ transform:'scale(0)', opacity:.28 },
      { transform:'scale(1)', opacity:0 }],
      { duration: 450, easing: MOTION.standardDecelerate });
    const cancel = ev => { if (Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)>10){anim.cancel();ink.remove();cleanup();} };
    const cleanup = () => { removeEventListener('pointermove',cancel,true); removeEventListener('pointerup',cleanup,true); };
    addEventListener('pointermove',cancel,{capture:true,passive:true});
    addEventListener('pointerup',cleanup,{capture:true,passive:true});
    anim.finished.then(() => { ink.remove(); cleanup(); }, () => ink.remove());
  }, { capture:true, passive:true });
}
