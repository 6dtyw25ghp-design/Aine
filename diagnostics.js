// Diagnóstico local (v11 Fase 7): registro circular de errores sin datos
// financieros y el interruptor interno de gestos avanzados. Todo vive
// solo en este aparato; exportar es decisión de la persona.
import { $, esc } from './util.js';
export const ERROR_LOG_KEY = 'aine-error-log-v1';
export const GESTURES_KEY = 'aine-gestures-v1';
const MAX_ROWS = 50;

const clean = value => String(value ?? '')
  .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[correo]')
  .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[jwt]')
  .replace(/Bearer\s+\S+/gi, 'Bearer [oculto]')
  .replace(/("?(?:access_token|refresh_token|token|password|contraseña)"?\s*[=:]\s*"?)[^\s",}]+/gi, '$1[oculto]')
  .replace(/\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?\s*€/g, '[importe]')
  .replace(/\s+/g, ' ').trim().slice(0, 240);

/** @param {{storage?: Storage, version?: string, now?: () => string}} [opts] */
export function createErrorLog({ storage, version = '', now = () => new Date().toISOString() } = {}) {
  const read = () => {
    try {
      const rows = JSON.parse(storage?.getItem(ERROR_LOG_KEY) || '[]');
      return Array.isArray(rows) ? rows.filter(r => r && typeof r.message === 'string').slice(-MAX_ROWS) : [];
    } catch { return []; }
  };
  const record = (error, source = '') => {
    const row = {
      at: now(),
      message: clean(error?.message || error || 'Error sin mensaje'),
      source: clean(source || error?.stack?.split('\n')[1] || ''),
      version: clean(version),
    };
    try { storage?.setItem(ERROR_LOG_KEY, JSON.stringify([...read(), row].slice(-MAX_ROWS))); }
    catch { /* diagnóstico opcional: nunca rompe la app */ }
    return row;
  };
  const clear = () => { try { storage?.removeItem(ERROR_LOG_KEY); } catch { /* opcional */ } };
  const exportText = () => [
    `Registro de errores de Áine (${version || 'sin versión'})`,
    'Sin importes, correos ni datos financieros.',
    ...read().map(r => `${r.at} · ${r.version} · ${r.message}${r.source ? ` · ${r.source}` : ''}`),
  ].join('\n');
  return { read, record, clear, exportText };
}

export const gesturesEnabled = storage => {
  try { return storage?.getItem(GESTURES_KEY) !== 'off'; } catch { return true; }
};
export const setGesturesEnabled = (storage, enabled) => {
  try {
    if (enabled) storage?.removeItem(GESTURES_KEY);
    else storage?.setItem(GESTURES_KEY, 'off');
  } catch { /* si no se puede guardar, el gesto sigue como estaba */ }
};

// Aviso global de errores (v174): solo errores del propio origen,
// deduplicados por mensaje y como máximo uno por minuto. El registro
// en diagnóstico sigue completo; esto solo decide el toast.
/** @param {{origin?: string, now?: () => number}} [opts] */
export function createErrorNoticeGate({ origin = '', now = () => Date.now() } = {}) {
  let lastAt = -Infinity;
  const seen = new Map();
  return {
    /** @param {{message?: string, filename?: string}} [event] */
    shouldNotify(event = {}) {
      const filename = String(event.filename || '');
      if (filename && origin && !filename.startsWith(origin)) return false;
      const at = now();
      const key = String(event.message || 'Error');
      if (at - lastAt < 60000) return false;
      if (seen.has(key) && at - seen.get(key) < 60000) return false;
      seen.set(key, at);
      lastAt = at;
      return true;
    },
  };
}

// Pantalla de rescate si pintar falla: datos intactos, exportar crudo o recargar.
export function createShowRescue({ exportRawText, safeGet, STORE_KEY, LEGACY_STORE_KEY, corrupt, today }) {
  return err => {
  const app = $('#app');
  if (!app) return;
  // Sin cerrojo permanente: solo se evita duplicar el rescate que
  // sigue en pantalla. Si la app se recuperó y repintó, un fallo
  // posterior vuelve a mostrarlo (antes rescueShown lo impedía
  // para siempre y el rescate viejo quedaba junto a la página).
  if (String(app.innerHTML || '').includes('data-rescue')) return;
  app.innerHTML = `<section class="card alert-card mt-24" data-rescue="1"><h2>Áine ha tropezado</h2>
    <p class="muted">Algo ha fallado al pintar la pantalla. Tus datos guardados no se han tocado:
    exporta el texto crudo tal cual está en este aparato o recarga la app.</p>
    <div class="btn-row"><button class="btn" id="rescue-export">Exportar datos crudos</button>
    <button class="btn secondary" id="rescue-reload">Recargar</button></div>
    ${err?.message ? `<p class="muted small mt-12">${esc(err.message)}</p>` : ''}</section>`;
  $('#rescue-reload', app).onclick = () => location.reload();
  $('#rescue-export', app).onclick = () =>
    exportRawText(safeGet(STORE_KEY) || safeGet(LEGACY_STORE_KEY) || corrupt.raw || '', `aine-datos-crudos-${today()}.json`);
  };
}
