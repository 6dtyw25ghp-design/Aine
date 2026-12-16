// Utilidades puras de interfaz: sin estado y sin dependencias del resto
// de la app. Extraídas de app.js (Fase 1, Paso 1) tal cual, sin cambio
// de comportamiento; los imports relativos funcionan igual en la raíz
// (aine-plano) y en js/ (argent-pwa).

export const $ = (sel, el = document) => el.querySelector(sel);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/** @param {string} s @param {Intl.DateTimeFormatOptions} [opts] */
export const fmtDate = (s, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => {
  const d = new Date(s + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? String(s) : new Intl.DateTimeFormat('es-ES', opts).format(d);
};
export const monthName = period => {
  const d = new Date(period + '-15T12:00:00');
  return Number.isNaN(d.getTime()) ? String(period)
    : new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(d);
};
export const capFirst = text => { const t = String(text ?? ''); return t ? t[0].toLocaleUpperCase('es-ES') + t.slice(1) : t; };
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const announce = msg => { const a = $('#announcer'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = msg; }, 30); } };
export const ICON_PATHS = {
  home: '<path d="M4 10.5 12 3.5l8 7"/><path d="M6 9.5V20a1.5 1.5 0 0 0 1.5 1.5h9A1.5 1.5 0 0 0 18 20V9.5"/><path d="M10 21.5v-6h4v6"/>',
  calendar: '<path d="M8 2.5v3.5M16 2.5v3.5"/><rect x="3" y="4.5" width="18" height="17" rx="3.5"/><path d="M3 10h18"/><path d="M8 14.5h.01M12 14.5h.01M16 14.5h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  wallet: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M3 10h18"/><path d="M7 15.5h4"/>',
  sliders: '<path d="M4 8h9M17.5 8H20"/><circle cx="15" cy="8" r="2.4"/><path d="M4 16h3.5M12 16h8"/><circle cx="9.5" cy="16" r="2.4"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.6 15.6 4.4 4.4"/>',
  check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
  euro: '<path d="M17.5 6.2A7 7 0 1 0 17.5 17.8"/><path d="M4 10h8M4 14h7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  bolt: '<path d="M13 2.5 4.5 13.5H11L9.8 21.5 18.5 10H12z"/>',
  arrowDown: '<path d="M12 4v13M6 12l6 6 6-6"/>',
  arrowUp: '<path d="M12 20V7M6 12l6-6 6 6"/>',
  transfer: '<path d="M4 8h13M13.5 4.5 17 8l-3.5 3.5"/><path d="M20 16H7M10.5 12.5 7 16l3.5 3.5"/>',
  calendarClock: '<rect x="3.6" y="5.2" width="16.8" height="15.4" rx="3.2"/><path d="M3.6 10h16.8M8 3.2v3.6M16 3.2v3.6"/><circle cx="15.8" cy="16" r="3.4"/><path d="M15.8 14.2V16l1.2.8"/>',
  arrowUpRight: '<path d="M6 18 18 6M9 6h9v9"/>',
  arrowDownLeft: '<path d="M18 6 6 18M15 18H6V9"/>',
  arrowLeftRight: '<path d="M4 8h13M13.5 4.5 17 8l-3.5 3.5M20 16H7M10.5 12.5 7 16l3.5 3.5"/>',
  coins: '<circle cx="9" cy="9" r="5.5"/><path d="M14.5 5.8a5.5 5.5 0 1 1-8.7 8.7"/>',
  trash: '<path d="M4.5 6.5h15M9.5 6V4h5v2M6.5 6.5l.8 13h9.4l.8-13"/><path d="M10 10.5v5M14 10.5v5"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  chevL: '<path d="m14.5 5.5-6.5 6.5 6.5 6.5"/>',
  chevR: '<path d="m9.5 5.5 6.5 6.5-6.5 6.5"/>',
  backspace: '<path d="M9 5.5h10a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 19 18.5H9L3.5 12z"/><path d="m11.5 9.5 5 5M16.5 9.5l-5 5"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5"/><path d="M4.5 19.5h15"/>',
  upload: '<path d="M12 15V4M7 8.5l5-5 5 5"/><path d="M4.5 19.5h15"/>',
  user: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20c.9-3.6 3.8-5.4 7.5-5.4s6.6 1.8 7.5 5.4"/>',
  cloud: '<path d="M7.5 18.5h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.4 9.6a4.5 4.5 0 0 0 1.1 8.9z"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.4"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  trisquel: '<path d="M12 12c0-2.2 1.8-4 4-4a4 4 0 1 1-4 4Z"/><path d="M12 12c1.9 1.1 2.5 3.5 1.4 5.4a4 4 0 1 1-1.4-5.4Z"/><path d="M12 12c-1.9 1.1-4.3.5-5.4-1.4a4 4 0 1 1 5.4 1.4Z"/>',
};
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
