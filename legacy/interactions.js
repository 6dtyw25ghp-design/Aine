import { $, announce, reducedMotion } from './util.js';

// iOS mueve el viewport visual sobre el de maquetación al abrir el teclado.
// Sigue ese marco sin forzar el scroll de la página ni interferir con el zoom.
export function watchViewport() {
  const vv = window.visualViewport;
  const root = document.documentElement;
  if (!vv) return;
  let raf;
  const measure = () => {
    raf = 0;
    if (Math.abs(vv.scale - 1) > .02) return;
    const keyboard = window.innerHeight - vv.height > 105;
    root.classList.toggle('has-keyboard', keyboard);
    root.style.setProperty('--visible-top', `${Math.max(0, vv.offsetTop)}px`);
    root.style.setProperty('--visible-height', `${Math.round(vv.height)}px`);
    const field = document.activeElement;
    if (!field?.matches?.('input, select, textarea')) return;
    const panel = field.closest('.sheet-scroll');
    if (!panel) return;
    const box = panel.getBoundingClientRect();
    const r = field.getBoundingClientRect();
    // Solo se mueve el contenedor interno y solo si tapa el control el pie.
    if (r.bottom > box.bottom - 12) panel.scrollTop += r.bottom - box.bottom + 12;
    else if (r.top < box.top + 12) panel.scrollTop -= box.top - r.top + 12;
  };
  const tick = () => { if (!raf) raf = requestAnimationFrame(measure); };
  vv.addEventListener('resize',tick,{passive:true});
  vv.addEventListener('scroll',tick,{passive:true});
  addEventListener('resize',tick,{passive:true});
  addEventListener('pageshow',tick);
  document.addEventListener('focusin', tick);
  measure();
}

/** Ejecuta fn dentro de una View Transition si el navegador y el
 *  usuario lo permiten. Usado para tema, pestañas y cambio de mes. */
export function withViewTransition(fn) {
  if (!document.startViewTransition || reducedMotion() || document.hidden) return fn();
  return document.startViewTransition(() => { fn(); });
}
/** @deprecated alias — prefer withViewTransition */
export function changeTheme(fn) { return withViewTransition(fn); }

export function animateValue(el, previous) {
  if (!el || !previous || reducedMotion() || !el.animate || previous === el.textContent) return;
  el.animate([{opacity:.35,transform:'translateY(4px)'},{opacity:1,transform:'none'}],
    {duration:305, easing:'cubic-bezier(.2,.85,.35,1)'});
}

// Un borrador solo vive en la hoja que lo contiene. Para una escritura de otra
// pestaña, compara los campos relevantes, no fechas técnicas de sincronización.
// Un cambio sin relación no obliga a cerrar o a volver a escribir.
const editors = new WeakMap();
export function watchDraft(sheet, select, options={}) {
  editors.set(sheet,{select,...options});
}
export function guardDraft(sheet, before, after, close) {
  const ctrl=editors.get(sheet);
  if(!ctrl)return false;
  const now=ctrl.select(after);
  if(JSON.stringify(ctrl.select(before))===JSON.stringify(now)){
    announce('Se han actualizado otros registros. Conservas tu borrador.');
    return true;
  }
  const saveBar=$('.sheet-foot',sheet);
  if(!saveBar)return false;
  $('.draft-alert',sheet)?.remove();
  const alert=document.createElement('div');
  alert.className='draft-alert';
  alert.setAttribute('role','alert');
  const copy=document.createElement('p');
  copy.textContent=ctrl.message?.(after)||'Otra pestaña ha cambiado estos datos. Puedes consultar tu borrador o cargar la última versión.';
  const buttons=document.createElement('div');buttons.className='btn-row';
  const action=(label,fn)=>{
    const button=document.createElement('button');button.type='button';button.className='text-link';button.textContent=label;button.onclick=fn;buttons.appendChild(button);
  };
  const load=()=>ctrl.reload?ctrl.reload(after):close();
  action(ctrl.reload?'Ver lo guardado':'Descartar borrador',load);
  if(ctrl.allow?.(after))action('Usar mi versión',()=>{
    alert.remove();saveBar.hidden=false;
    announce('Borrador recuperado. Revisa los cambios y pulsa Guardar para sustituir la versión guardada.');
  });
  alert.append(copy,buttons);saveBar.hidden=true;saveBar.before(alert);
  return true;
}
