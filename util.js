// Utilidades puras de interfaz: sin estado y sin dependencias del resto
// de la app. Extraídas de app.js tal cual, sin cambio
// de comportamiento; los imports relativos funcionan igual en la raíz
// (aine-plano) y en js/ (argent-pwa).

export const $ = (sel, el = document) => el.querySelector(sel);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const dateFormats=new Map();
/** @param {Intl.DateTimeFormatOptions} [opts] */
const formatter=opts=>{
  const k=JSON.stringify(opts);
  if (!dateFormats.has(k)) dateFormats.set(k,new Intl.DateTimeFormat('es-ES',opts));
  return dateFormats.get(k);
};
/**
 * @param {string} s
 * @param {Intl.DateTimeFormatOptions} [opts]
 */
export const fmtDate = (s, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => {
  const d = new Date(s + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? String(s) : formatter(opts).format(d);
};
export const monthName = period => {
  const d = new Date(period + '-15T12:00:00');
  return Number.isNaN(d.getTime()) ? String(period)
    : new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(d);
};
export const capFirst = text => { const t = String(text ?? ''); return t ? t[0].toLocaleUpperCase('es-ES') + t.slice(1) : t; };
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const announce = msg => { const a = $('#announcer'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = msg; }, 30); } };
import { ICON_PATHS } from './symbols.js';
export { ICON_PATHS };
export const icon = name => `<svg class="svg-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICON_PATHS[name] || ''}</svg>`;
// Posición visual actual (a mitad de una animación/transición), para
// re-agarrar un gesto sin salto a la posición destino.
export const currentTranslate = el => {
  try { const m = new DOMMatrixReadOnly(getComputedStyle(el).transform); return { x: m.e, y: m.f }; }
  catch { return { x: 0, y: 0 }; }
};
export const scrollTopSmooth = () => window.scrollTo({ top: 0, behavior: reducedMotion() ? 'instant' : 'smooth' });

// Geometría dinámica (barras, sobres, mini-líneas): las plantillas llevan
// data-w/data-h/data-left/data-i y aquí se aplica por CSSOM. Así no hace
// falta style="" en el HTML ni 'unsafe-inline' en style-src.
export const applyGeometry = (root = document) => {
  /** @type {NodeListOf<HTMLElement>} */ (root.querySelectorAll?.('[data-w],[data-h],[data-left],[data-i]'))?.forEach(el => {
    if (el.dataset.w !== undefined) el.style.width = `${el.dataset.w}%`;
    if (el.dataset.h !== undefined) el.style.height = `${el.dataset.h}%`;
    if (el.dataset.left !== undefined) el.style.left = `${el.dataset.left}%`;
    if (el.dataset.i !== undefined) el.style.setProperty('--i', el.dataset.i);
  });
};
