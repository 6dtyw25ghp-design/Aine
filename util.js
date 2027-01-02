// Utilidades puras de interfaz: sin estado y sin dependencias del resto
// de la app. Extraídas de app.js (Fase 1, Paso 1) tal cual, sin cambio
// de comportamiento; los imports relativos funcionan igual en la raíz
// (aine-plano) y en js/ (argent-pwa).

import { armGhostClick } from './early-tap.js';

export const $ = (sel, el = document) => el.querySelector(sel);
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Formateadores cacheados por opciones: crear un Intl.DateTimeFormat
// por fila (búsqueda, listas) es lo más caro del repintado en el iPhone.
const dateFormatters = new Map();
/** @param {Intl.DateTimeFormatOptions} opts */
const dateFormatter = opts => {
  const key = JSON.stringify(opts);
  if (!dateFormatters.has(key))
    dateFormatters.set(key, new Intl.DateTimeFormat('es-ES', opts));
  return dateFormatters.get(key);
};
// Septiembre se abrevia «sep» en toda la app (v193): Intl es-ES da
// «sept», que no coincidía con el «Sep» de las gráficas.
export const sepCorto = text => String(text ?? '')
  .replace(/\bsept\b/gi, m => m[0] === 'S' ? 'Sep' : 'sep');
/** @param {string} s @param {Intl.DateTimeFormatOptions} [opts] */
export const fmtDate = (s, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => {
  // v206: fecha imposible («2026-02-30») se devuelve tal cual, no se
  // «corrige» desbordando a marzo.
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s));
  if (!m) return String(s);
  const d = new Date(s + 'T12:00:00');
  if (Number.isNaN(d.getTime()) || d.getFullYear() !== +m[1] ||
      d.getMonth() + 1 !== +m[2] || d.getDate() !== +m[3]) return String(s);
  return sepCorto(dateFormatter(opts).format(d));
};
// «1 día natural/laborable», «N días naturales/laborables» (v193):
// el modo llega en plural (vacMode) y concuerda con el número.
export const diasConModo = (n, modo) =>
  `${n} ${n === 1 ? 'día' : 'días'} ${n === 1
    ? ({ naturales: 'natural', laborables: 'laborable' }[modo] || String(modo).replace(/s$/, ''))
    : modo}`;
export const monthName = period => {
  const d = new Date(period + '-15T12:00:00');
  return Number.isNaN(d.getTime()) ? String(period)
    : dateFormatter({ month: 'long', year: 'numeric' }).format(d);
};
export const capFirst = text => { const t = String(text ?? ''); return t ? t[0].toLocaleUpperCase('es-ES') + t.slice(1) : t; };
let reducedMotionQuery = null;
export const reducedMotion = () => (reducedMotionQuery ||= matchMedia('(prefers-reduced-motion: reduce)')).matches;
export const announce = msg => { const a = $('#announcer'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = msg; }, 30); } };
export const ICON_PATHS = {
  // v232 (Adri: «rediseña los iconos de la barra», trisquel intacto):
  // set propio y coherente — esquinas muy redondas, trazo uniforme y
  // un detalle que distingue cada pestaña de un vistazo (puerta en
  // Hoy, puntos de día en Calendario, bolsillo con moneda en
  // Finanzas, mandos en Ajustes). Outline en reposo y fill macizo en
  // la activa, precargados ambos en la barra (crossfade, sin parsear
  // SVG al cruzar de pestaña: era parte del tirón en Safari).
  // v246 (Adri: «mismo iconos que iOS»): glifos SF Symbols en
  // contorno en la barra YouTube — house, calendar, creditcard y
  // slider.horizontal.3. Fuera la casa maciza de YouTube (v243) y
  // los puntos del calendario; trisquel intacto.
  home: '<path d="M3.6 10.8 12 3.4l8.4 7.4"/><path d="M5.8 9.2v10a1.8 1.8 0 0 0 1.8 1.8h8.8a1.8 1.8 0 0 0 1.8-1.8v-10"/><path d="M9.8 21v-5.2a2.2 2.2 0 0 1 4.4 0V21"/>',
  homeFill: '<path class="sf-fill" fill-rule="evenodd" d="M12 2.8 21.2 11a1.7 1.7 0 0 1-2.3 2.5l-1-.9v6.2a2.7 2.7 0 0 1-2.7 2.7H8.8a2.7 2.7 0 0 1-2.7-2.7v-6.2l-1 .9A1.7 1.7 0 0 1 2.8 11zM10.2 21.2v-4.8a1.8 1.8 0 0 1 3.6 0v4.8z"/>',
  calendar: '<path d="M7.5 3v3M16.5 3v3"/><rect x="3.2" y="5" width="17.6" height="15.8" rx="3.4"/><path d="M3.2 10.2h17.6"/>',
  calendarFill: '<path d="M8 3v3.2M16 3v3.2"/><path class="sf-fill" fill-rule="evenodd" d="M7 5h10a3.6 3.6 0 0 1 3.6 3.6v8.4A3.6 3.6 0 0 1 17 20.6H7A3.6 3.6 0 0 1 3.4 17V8.6A3.6 3.6 0 0 1 7 5zM3.4 9.2h17.2v1.8H3.4zM8 15.45a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5zM12 15.45a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5zM16 15.45a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5zM8 18.85a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5zM12 18.85a1.25 1.25 0 1 0 0-2.5 1.25 1.25 0 0 0 0 2.5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  wallet: '<path d="M4.6 7.2A2.8 2.8 0 0 1 7.4 4.4h9.4a2.8 2.8 0 0 1 2.8 2.8v1.4"/><path d="M4.6 7.2v9.6a2.8 2.8 0 0 0 2.8 2.8h10.4a2.8 2.8 0 0 0 2.8-2.8v-4.2a2.8 2.8 0 0 0-2.8-2.8H7.4a2.8 2.8 0 0 1-2.8-2.6z"/><circle class="sf-fill" cx="16.6" cy="14.7" r="1.35"/>',
  walletFill: '<path class="sf-fill" fill-rule="evenodd" d="M7.4 4.6h9.4a2.8 2.8 0 0 1 2.8 2.8v9.4a2.8 2.8 0 0 1-2.8 2.8H7.4a2.8 2.8 0 0 1-2.8-2.8V7.4a2.8 2.8 0 0 1 2.8-2.8zM4.6 9.3h15v1.7h-15zM16.6 16.35a1.35 1.35 0 1 0 0-2.7 1.35 1.35 0 0 0 0 2.7z"/>',
  // v236 (Adri: «iconos de iOS en la barra»): creditcard de SF
  // Symbols para Finanzas (sustituye al bolsillo v232 en la barra;
  // wallet sigue para otros usos). Outline y .fill precargados.
  card: '<rect x="2.8" y="5.2" width="18.4" height="13.6" rx="2.8"/><path d="M2.8 9.6h18.4"/><path d="M6 15.2h4"/>',
  cardFill: '<path class="sf-fill" fill-rule="evenodd" d="M5.6 5.2h12.8a2.8 2.8 0 0 1 2.8 2.8v8a2.8 2.8 0 0 1-2.8 2.8H5.6A2.8 2.8 0 0 1 2.8 16V8a2.8 2.8 0 0 1 2.8-2.8zM2.8 9.6h18.4v1.8H2.8zM6 16.1h4v-1.8H6z"/>',
  sliders: '<path d="M3.6 6.4h9M17.6 6.4h2.8"/><circle cx="15.1" cy="6.4" r="2.5"/><path d="M3.6 12h3.4M12 12h8.4"/><circle cx="9.5" cy="12" r="2.5"/><path d="M3.6 17.6h7.2M15.8 17.6h4.6"/><circle cx="13.3" cy="17.6" r="2.5"/>',
  slidersFill: '<path d="M3.6 6.4h9M17.6 6.4h2.8"/><circle class="sf-fill" cx="15.1" cy="6.4" r="2.9"/><path d="M3.6 12h3.4M12 12h8.4"/><circle class="sf-fill" cx="9.5" cy="12" r="2.9"/><path d="M3.6 17.6h7.2M15.8 17.6h4.6"/><circle class="sf-fill" cx="13.3" cy="17.6" r="2.9"/>',
  search: '<circle cx="10.8" cy="10.8" r="6.3"/><path d="m15.6 15.6 4.4 4.4"/>',
  check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
  euro: '<path d="M17.5 6.2A7 7 0 1 0 17.5 17.8"/><path d="M4 10h8M4 14h7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  bolt: '<path d="M13 2.5 4.5 13.5H11L9.8 21.5 18.5 10H12z"/>',
  // v217 (V7): bolt solo para «Cerrar el día»; Apariencia, vibración y
  // avisos críticos tienen icono propio, mismo trazo 24x24 del set.
  palette: '<path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.2 0 1.8-.8 1.8-1.7 0-.7-.5-1.2-.5-1.9 0-.8.7-1.4 1.6-1.4H17a4.5 4.5 0 0 0 4.5-4.5C21.5 6.6 17.2 3.5 12 3.5z"/><circle cx="7.5" cy="10" r="1.1"/><circle cx="12" cy="7.5" r="1.1"/><circle cx="16.5" cy="10" r="1.1"/>',
  vibrate: '<rect x="9" y="4" width="6" height="16" rx="2"/><path d="M5.5 8.5v7M18.5 8.5v7M2.8 10.5v3M21.2 10.5v3"/>',
  alert: '<path d="M12 4 21 20H3z"/><path d="M12 10v4.5M12 17.2h.01"/>',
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
  ellipsis: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 7.8h.01"/>',
  backspace: '<path d="M9 5.5h10a1.5 1.5 0 0 1 1.5 1.5v10A1.5 1.5 0 0 1 19 18.5H9L3.5 12z"/><path d="m11.5 9.5 5 5M16.5 9.5l-5 5"/>',
  download: '<path d="M12 4v11M7 10.5l5 5 5-5"/><path d="M4.5 19.5h15"/>',
  upload: '<path d="M12 15V4M7 8.5l5-5 5 5"/><path d="M4.5 19.5h15"/>',
  user: '<circle cx="12" cy="8" r="3.8"/><path d="M4.5 20c.9-3.6 3.8-5.4 7.5-5.4s6.6 1.8 7.5 5.4"/>',
  cloud: '<path d="M7.5 18.5h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.4 9.6a4.5 4.5 0 0 0 1.1 8.9z"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.4"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  chart: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  tag: '<path d="M3.5 12.5v-9h9L21 12l-8.5 8.5z"/><circle cx="8" cy="8" r="1.4"/>',
  pin: '<path d="M12 21s7-5.6 7-11a7 7 0 1 0-14 0c0 5.4 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/>',
  plane: '<path d="M3 11.5 21 3l-4.5 18-4-7.5z"/><path d="m12.5 13.5 4-4"/>',
  pulse: '<path d="M3 12h4l2.5-6 4 12 2.5-6H21"/>',
  trisquel: '<path d="M15.01 10.29C14.72 10.41 13.85 10.87 13.24 10.99C12.63 11.1 11.95 11.1 11.34 10.98C10.73 10.86 10.09 10.61 9.58 10.26C9.07 9.91 8.59 9.4 8.29 8.87C7.98 8.34 7.79 7.67 7.75 7.05C7.71 6.44 7.81 5.74 8.07 5.19C8.32 4.63 8.77 4.07 9.26 3.72C9.76 3.38 10.44 3.13 11.04 3.11C11.64 3.08 12.38 3.23 12.87 3.56C13.35 3.89 13.79 4.52 13.93 5.09C14.07 5.65 14.01 6.52 13.69 6.94C13.38 7.37 12.45 7.78 12.03 7.67C11.62 7.55 11.34 6.51 11.21 6.28M5.55 17.62C5.72 17.4 6.61 16.75 6.55 16.34C6.48 15.93 5.7 15.27 5.17 15.16C4.65 15.06 3.82 15.34 3.39 15.71C2.95 16.09 2.61 16.81 2.54 17.4C2.47 17.99 2.65 18.73 2.95 19.25C3.26 19.77 3.81 20.26 4.36 20.53C4.9 20.8 5.62 20.92 6.24 20.87C6.85 20.83 7.53 20.61 8.05 20.28C8.57 19.95 9.06 19.43 9.38 18.9C9.69 18.37 9.9 17.7 9.96 17.08C10.02 16.45 9.94 15.77 9.75 15.17C9.56 14.58 9.21 13.99 8.8 13.51C8.39 13.04 7.55 12.51 7.3 12.31M12.94 17.79C12.99 17.47 13.03 16.49 13.25 15.91C13.47 15.33 13.83 14.75 14.26 14.3C14.69 13.85 15.26 13.47 15.83 13.23C16.4 13 17.08 12.86 17.69 12.88C18.31 12.9 18.99 13.07 19.53 13.37C20.06 13.67 20.59 14.14 20.92 14.65C21.25 15.17 21.47 15.84 21.5 16.45C21.53 17.06 21.39 17.77 21.09 18.29C20.79 18.8 20.23 19.32 19.69 19.54C19.14 19.76 18.35 19.81 17.82 19.62C17.28 19.43 16.63 18.88 16.46 18.38C16.28 17.87 16.45 16.85 16.76 16.59C17.07 16.33 18.05 16.78 18.31 16.82"/>',
};
export const icon = name => `<svg class="svg-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICON_PATHS[name] || ''}</svg>`;
// Posición visual actual (a mitad de una animación/transición), para
// re-agarrar un gesto sin salto a la posición destino.
export const currentTranslate = el => {
  try {
    const cs = getComputedStyle(el);
    const m = new DOMMatrixReadOnly(cs.transform);
    // La cápsula de la barra se mueve con la propiedad translate (con
    // transform, el scale de la lente multiplicaría la traslación).
    const [tx, ty] = String(cs.translate || '').split(/\s+/).map(v => parseFloat(v) || 0);
    return { x: m.e + (tx || 0), y: m.f + (ty || 0) };
  } catch { return { x: 0, y: 0 }; }
};
export const scrollTopSmooth = () => window.scrollTo({ top: 0, behavior: reducedMotion() ? 'instant' : 'smooth' });

// Validación: el toast dice qué falla, pero sin marcar ni enfocar el
// campo la persona (y VoiceOver) no sabe dónde corregirlo; si el
// campo vive en un plegable cerrado (Cerrar el día → Más detalles)
// ni siquiera se ve. Marca aria-invalid, abre ancestros <details>,
// enfoca y se limpia al primer tecleo/cambio.
export function markInvalid(el) {
  if (!el) return null;
  el.setAttribute?.('aria-invalid', 'true');
  for (let d = el.closest?.('details'); d; d = d.parentElement?.closest?.('details'))
    d.open = true;
  const clear = () => el.removeAttribute?.('aria-invalid');
  el.addEventListener?.('input', clear, { once: true });
  el.addEventListener?.('change', clear, { once: true });
  // Importe de teclado propio: el display no es enfocable de serie.
  if (el.tabIndex === undefined || el.tabIndex < 0) el.tabIndex = -1;
  el.focus?.({ preventScroll: false });
  el.scrollIntoView?.({ block: 'center', behavior: reducedMotion() ? 'instant' : 'smooth' });
  return el;
}

// v225 (Adri: «no es del todo fluida cuando cierras la pestaña,
// revisa todas las animaciones»): el cierre instantáneo de v224
// saltaba. Plegables fluidos de verdad: se anima solo la altura del
// cuerpo envuelto (contain layout/paint lo aísla), interrumpible a
// mitad desde la altura visual, chevron y aria-expanded al momento,
// y durante la animación se apaga el backdrop-filter de las barras
// (en Safari repintaba el cristal en cada frame: era el tirón).
// Reduced-motion: nativo instantáneo.
let foldAnimating = 0;
// v303: el plegable actúa en pointerdown (antes esperaba al click y
// el dedo pasaba 113-133 ms apoyado, sonda v302 de Adri). Arrastrar
// fuera/scroll, pointercancel o pulsación larga revierte el toggle;
// el click sintético se suprime y teclado/VoiceOver (click sin
// pointerdown) sigue toggling como siempre. onActivate/onDomReady
// alimentan la sonda: primer frame real, ya no 0 fabricado.
export function animateFolds(root, onToggle, onBeforeOpen, hooks = {}) {
  if (!root?.querySelectorAll) return;
  root.querySelectorAll('details').forEach(det => {
    if (det.dataset.foldBound) return;
    const summary = det.querySelector(':scope > summary');
    if (!summary) return;
    det.dataset.foldBound = '1';
    summary.setAttribute('aria-expanded', String(det.open));
    let wrap = det.querySelector(':scope > .fold-anim');
    if (!wrap) { wrap=document.createElement('div'); wrap.className='fold-anim';
      [...det.childNodes].forEach(n=>{if(n!==summary)wrap.append(n)}); det.append(wrap); }
    let anims=[], target=det.open, progress=det.open?1:0;
    wrap.inert = !det.open; // v302 UI8: cerrado/cerrando no enfocable
    const toggle = (origin = 'puntero') => {
      hooks.onActivate?.(det, origin);
      if (reducedMotion() || !wrap.animate) {
        const opening = !target; target = opening;
        if (opening) onBeforeOpen?.(det);
        det.open = opening; progress = opening ? 1 : 0;
        onToggle?.(det, opening);
        summary.setAttribute('aria-expanded', String(opening));
        wrap.inert = !opening;
        hooks.onDomReady?.(det, wrap);
        return;
      }
      const opening=!target; target=opening;
      if (opening) onBeforeOpen?.(det); // premontado en idle; fallback síncrono solo primera vez
      onToggle?.(det,opening);
      summary.setAttribute('aria-expanded',String(opening));
      wrap.inert = !opening; // cerrando: inert desde el primer frame
      det.classList.toggle('fold-closing',!opening);
      det.classList.toggle('fold-opening',opening);
      if (!opening && wrap.contains(document.activeElement)) summary.focus({preventScroll:true});
      const wasAnimating=det.classList.contains('fold-animating');
      let visual=progress;
      if(wasAnimating){ const cp=getComputedStyle(wrap).clipPath||'';
        const m=cp.match(/inset\([^)]*?([\d.]+)%/); if(m)visual=Math.max(0,Math.min(1,1-Number(m[1])/100)); }
      det.open=true; det.classList.add('fold-animating');
      const full=wrap.scrollHeight;
      const from=wasAnimating?visual:(opening?0:1), to=opening?1:0;
      // Altura final fijada una vez: al cerrar no hay salto al quitar open.
      det.style.height=`${summary.offsetHeight+(opening?full:0)}px`;
      det.style.overflow='visible';
      anims.forEach(a=>a.cancel()); anims=[];
      hooks.onDomReady?.(det, wrap); // DOM listo: la sonda mide paint desde aquí
      if (!full || Math.abs(to-from)<.01) { progress=to; det.open=opening;
        det.classList.remove('fold-closing','fold-opening','fold-animating'); det.style.height=''; det.style.overflow=''; return; }
      foldAnimating++; document.body.classList.add('fold-animating','motion-animating');
      const dur=Math.round(Math.min(350,Math.max(250,250+full*.12)));
      const ease='cubic-bezier(0.32, 0.72, 0, 1)'; // iOS
      const clip=p=>`inset(0 0 ${(1-p)*100}% 0 round 0 0 20px 20px)`;
      // iOS: inserción/fundido con clip; layout final una vez y por
      // frame solo clip/opacity. Hermanos FLIP sin height por frame.
      anims.push(wrap.animate([
        {clipPath:clip(from),opacity:String(from)},
        {clipPath:clip(to),opacity:String(to)}],
        {duration:dur,easing:ease,fill:'forwards'}));
      // FLIP ancestros: hermanos de det y de cada ancestro hasta la
      // raíz de scroll, solo topmost para no transformar dos veces.
      const flipTargets=[]; let node=det;
      while(node && !node.classList?.contains('page') && !node.classList?.contains('sheet-scroll')){
        let sib=node.nextElementSibling;
        while(sib){ if(!flipTargets.some(t=>t.contains(sib)))flipTargets.push(sib); sib=sib.nextElementSibling; }
        node=node.parentElement;
      }
      for(const el of flipTargets){ el.classList.add('fold-flip');
        anims.push(el.animate([
          {transform:`translate3d(0,${(from-to)*full}px,0)`},
          {transform:'translate3d(0,0,0)'}],{duration:dur,easing:ease,fill:'forwards'}));
      }
      progress=to;
      const mine=anims; let settled=false;
      const done=()=>{ if(settled)return; settled=true;
        foldAnimating=Math.max(0,foldAnimating-1);
        if(!foldAnimating)document.body.classList.remove('fold-animating','motion-animating');
        if(anims!==mine)return; anims=[];
        det.classList.remove('fold-closing','fold-opening','fold-animating');
        document.querySelectorAll('.fold-flip').forEach(el=>el.classList.remove('fold-flip'));
        mine.forEach(a=>a.cancel()); det.open=target;
        det.style.height=''; det.style.overflow=''; };
      mine[0].finished.then(done,done); setTimeout(done,dur+80);
    };
    let early = null, suppressClickUntil = 0;
    const cancelEarly = () => {
      if (!early || early.cancelled) return;
      early.cancelled = true; // se queda hasta soltar: escudo v328
      clearTimeout(early.timer);
      summary.classList.remove('early-pressed');
      suppressClickUntil = Date.now() + 700;
      toggle(); // revertir: vuelve a como estaba antes de apoyar
    };
    summary.addEventListener('pointerdown', e => {
      if (early || e.isPrimary === false ||
          (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (e.target.closest('a,button,input,select,textarea')) return;
      summary.classList.add('early-pressed');
      hooks.onPress?.(det);
      toggle();
      suppressClickUntil = Date.now() + 700;
      early = { pointerId: e.pointerId, x: e.clientX, y: e.clientY,
        cancelled: false, timer: setTimeout(cancelEarly, 550) };
    });
    summary.addEventListener('pointermove', e => {
      if (!early || early.cancelled || e.pointerId !== early.pointerId) return;
      if (Math.hypot(e.clientX - early.x, e.clientY - early.y) > 14) cancelEarly();
    });
    const endEarly = e => {
      if (!early || e.pointerId !== early.pointerId) return;
      if (e.type === 'pointercancel') cancelEarly();
      clearTimeout(early.timer);
      summary.classList.remove('early-pressed');
      early = null;
      suppressClickUntil = Date.now() + 700;
      // v328: abrir/cerrar mueve lo de debajo; el click al soltar no
      // debe activar lo que quede bajo el dedo, sea lo que sea.
      armGhostClick(document, e.clientX, e.clientY);
    };
    summary.addEventListener('pointerup', endEarly);
    summary.addEventListener('pointercancel', endEarly);
    summary.addEventListener('click', e => {
      if (e.target.closest('a,button,input,select,textarea')) return;
      e.preventDefault();
      if (e.detail !== 0 && Date.now() < suppressClickUntil) return; // ya actuó en pointerdown
      toggle(e.detail === 0 ? 'teclado' : 'puntero'); // teclado / VoiceOver
    });
  });
}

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

// Entradas numéricas estrictas (v202): parseFloat/parseInt aceptaban
// «7:30» como 7, «8h» como 8, «1e1» como 10 e «Infinity» como jornada
// completa. parseHoursText acepta 7, 7,5, 7.5, 7:30 y 7h30 (también
// 7h30m y 7,5h) y devuelve minutos enteros o null; el rango lo valida
// cada campo como hasta ahora. parseIntStrict solo dígitos.
export function parseHoursText(text) {
  const t = String(text ?? '').trim().toLowerCase().replace(/\s+/g, '');
  if (!t) return null;
  let m = /^(\d+):(\d{1,2})$/.exec(t);
  if (m) return Number(m[2]) < 60 ? Number(m[1]) * 60 + Number(m[2]) : null;
  m = /^(\d+)h(?:(\d{1,2})(?:m|min)?)?$/.exec(t);
  if (m) {
    const mins = m[2] === undefined ? 0 : Number(m[2]);
    return mins < 60 ? Number(m[1]) * 60 + mins : null;
  }
  m = /^(\d+)(?:[.,](\d+))?h?$/.exec(t);
  if (!m) return null;
  const whole = Number(m[1]) * 60;
  if (!m[2]) return whole;
  return whole + Math.round(Number(m[2]) * 60 / 10 ** m[2].length);
}
export function parseIntStrict(text) {
  const t = String(text ?? '').trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return Number.isSafeInteger(n) ? n : null;
}
