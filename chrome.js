// Chrome de la app: tema, banda superior y cabecera de página. color literal de página, status-bar
// «default» en ambos temas (v286, sin degradado iOS) y standalone
// re-marcado en cada aplicación. Cacheado por firma: repintar no
// debe tocar metas ni matchMedia si nada cambió (v293).
export function createApplyTheme({ getPrefs, getState }) {
  let cacheKey = '';
  const applyTheme = () => {
    const prefs = getPrefs(), state = getState();
    const pref = prefs.theme || state.settings.theme || 'dark';
    const key = `${pref}|${prefs.calStyle}|${matchMedia('(prefers-color-scheme: dark)').matches}`;
    if (key === cacheKey && document.documentElement.dataset.theme) return;
    cacheKey = key;
    const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    // v303: splash/manifest sigue al tema elegido.
    document.querySelector('link[rel="manifest"]')?.setAttribute?.('href',
      dark ? 'manifest.webmanifest' : 'manifest-light.webmanifest'); document.documentElement.dataset.cal = prefs.calStyle === 'relleno' ? 'relleno' : 'puntos';
    try { if (/** @type {any} */ (navigator).standalone === true || matchMedia('(display-mode: standalone)').matches) document.documentElement.dataset.standalone = '1'; } catch { /* v288: re-marca standalone además de theme-boot; la banda se pinta igual sin ella */ }
    /** @type {HTMLMetaElement} */ (document.querySelector('meta[name="theme-color"]')).content = dark ? '#000000' : '#f2f2f7'; const statusMeta = document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]'); if (statusMeta) /** @type {HTMLMetaElement} */ (statusMeta).content = 'default'; // v286: default en ambos temas, sin degradado iOS
  };
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
  return applyTheme;
}

import { esc, icon } from './util.js';
export function createChrome() {
const TAB_TITLES = { hoy: 'Hoy', calendario: 'Calendario', finanzas: 'Finanzas', ajustes: 'Ajustes' };
function header(title, { dateLine = '', hoy = false, search = true } = {}) {
  return `<header class="top"><div>${dateLine ? `<p class="date-line">${esc(dateLine)}</p>` : ''}
    <h1${hoy ? ' class="hoy-title"' : ''}>${esc(title)}</h1></div>
    ${search ? `<button class="icon-btn" data-action="search" aria-label="Buscar">${icon('search')}</button>` : ''}</header>`;
}
  return { TAB_TITLES, header };
}
