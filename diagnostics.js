// Diagnóstico local: registro circular de errores sin datos
// financieros y el interruptor interno de gestos avanzados. Todo vive
// solo en este aparato; exportar es decisión de la persona.
export const ERROR_LOG_KEY = 'aine-error-log-v1';
export const GESTURES_KEY = 'aine-gestures-v1';
const MAX_ROWS = 50;

const clean = value => String(value ?? '')
  .replace(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[correo]')
  .replace(/(?:access_token|refresh_token|token|password|contraseña)\s*[=:]\s*\S+/gi, '$1=[oculto]')
  .replace(/\d{1,3}(?:\.\d{3})*(?:,\d{1,2})?\s*€/g, '[importe]')
  .replace(/\s+/g, ' ').trim().slice(0, 240);

/** @param {{storage?: Pick<Storage, "getItem"|"setItem"|"removeItem">, version?: string, now?: () => string}} [opts] */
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
