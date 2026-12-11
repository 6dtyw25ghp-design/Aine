// Almacén local (Fase 1, Paso 6): carga/guardado de aine-data-v1,
// flujo de datos dañados, preferencias y el estado con getState/setState,
// extraídos de app.js sin cambio de comportamiento. El orden de arranque
// se conserva: crear el store carga el estado y respalda el texto dañado
// antes que nada; las preferencias se cargan cuando app.js llama a
// loadPrefs(), en el mismo punto de antes. save() sigue bloqueado
// mientras la decisión sobre datos dañados esté pendiente.
// onLocalChange (sync) y notify (toast) se inyectan con enlace tardío:
// ninguno existe aún cuando el store se crea, y save() solo se llama
// después, como antes. getTab/getCalView leen la navegación de app.js
// sin capturarla.
import * as M from './model.js';

export function createStore(ctx) {
  const { onLocalChange, notify, getTab, getCalView } = ctx;
  const STORE_KEY = 'aine-data-v1';
  const PREF_KEY = 'aine-prefs-v1';
  const LEGACY_STORE_KEY = 'argent-data-v1';
  const LEGACY_PREF_KEY = 'argent-prefs-v1';

  const safeGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const corrupt = { raw: null, backupKey: null, decisionPending: false };
  const loadJSON = (keys, { warnCorrupt = true } = {}) => {
    for (const k of keys) {
      const raw = safeGet(k);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        // Datos de una versión futura: se conserva el texto original antes de
        // que el guardado de arranque lo sobrescriba con el formato de hoy.
        // La versión actual (schemaVersion 2) NO es futura: marcarla dañada
        // bloqueaba todos los guardados tras la primera recarga.
        // Parseable pero dañado (escalar, lista, colección que no es lista,
        // settings/categories que no son objeto): también es decisión de
        // Adri, no saneamiento silencioso que pise el texto al arrancar.
        const damaged = warnCorrupt && (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
          ['accounts','movements','bote','shifts','recurring','scheduled','hora']
            .some(k => k in parsed && parsed[k] !== undefined && !Array.isArray(parsed[k])) ||
          ('settings' in parsed && parsed.settings != null &&
            (typeof parsed.settings !== 'object' || Array.isArray(parsed.settings))) ||
          ('categories' in parsed && parsed.categories != null &&
            (typeof parsed.categories !== 'object' || Array.isArray(parsed.categories))));
        if (warnCorrupt && !corrupt.raw && (damaged ||
            (parsed && typeof parsed === 'object' &&
             (Number(parsed.version) > M.SCHEMA_VERSION ||
              Number(parsed.schemaVersion) > M.SCHEMA_VERSION))))
          corrupt.raw = raw;
        return parsed;
      } catch { if (warnCorrupt && !corrupt.raw) corrupt.raw = raw; /* prueba la siguiente clave */ }
    }
    return null;
  };
  let state = M.normalizeState(loadJSON([STORE_KEY, LEGACY_STORE_KEY]));
  corrupt.decisionPending = !!corrupt.raw;
  if (corrupt.raw) {
    // Respaldo con marca de tiempo y sin sobrescribir ninguno anterior: si ya
    // existe un respaldo con este mismo texto, se reutiliza esa clave.
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && k.startsWith('aine-corrupt-backup') && localStorage.getItem(k) === corrupt.raw) corrupt.backupKey = k;
      }
      if (!corrupt.backupKey) {
        corrupt.backupKey = `aine-corrupt-backup-${new Date().toISOString().replace(/[:.]/g, '-')}`;
        localStorage.setItem(corrupt.backupKey, corrupt.raw);
      }
    } catch { /* sin sitio ni para el respaldo: el aviso lo dirá */ }
  }
  // Un estado futuro o parcial se conserva en crudo (corrupt.raw bloquea el
  // guardado), pero la pantalla necesita la forma completa para no caer a
  // la pantalla de rescate solo por una colección que aún no existe.
  const ensureStateShape = st => {
    const base = M.emptyState();
    for (const k of ['accounts', 'movements', 'bote', 'shifts', 'recurring', 'scheduled', 'hora'])
      if (!Array.isArray(st[k])) st[k] = base[k];
    if (!st.accounts.length) st.accounts = base.accounts;
    if (!st.settings || typeof st.settings !== 'object') st.settings = base.settings;
    if (!st.categories || typeof st.categories !== 'object') st.categories = base.categories;
    st.settings.localHolidays ??= {};
    st.settings.municipality ??= '';
    st.settings.vacationCountMode ??= 'naturales';
    return st;
  };
  ensureStateShape(state);
  let lastSaved = JSON.stringify(state); // arranque: guardar sin cambios no marca dirty (pisaba la nube nueva)
  let prefs = {};
  const loadPrefs = () => {
    prefs = loadJSON([PREF_KEY, LEGACY_PREF_KEY], { warnCorrupt: false }) || {};
    if (!prefs || typeof prefs !== 'object' || Array.isArray(prefs)) prefs = {};
    if (!['hoy','calendario','finanzas','ajustes'].includes(prefs.tab)) prefs.tab = 'hoy';
    if (!['mes','semana'].includes(prefs.calView)) prefs.calView = 'mes';
    return prefs;
  };
  const save = () => {
    if (corrupt.decisionPending) {
      // Nada se sobrescribe hasta que Adri decida qué hacer con el texto dañado.
      setTimeout(() => notify('Tus datos guardados están dañados: decide en el aviso de Hoy o en Ajustes antes de guardar cambios.'), 0);
      return false;
    }
    try {
      const serialized = JSON.stringify(state);
      localStorage.setItem(STORE_KEY, serialized);
      localStorage.removeItem(LEGACY_STORE_KEY);
      if (serialized !== lastSaved) { lastSaved = serialized; onLocalChange(); }
      return true;
    } catch {
      // Avisar siempre: si un guardado anterior falló y otro salió bien, un
      // fallo nuevo no puede quedar en silencio.
      setTimeout(() => notify('No se ha podido guardar: almacenamiento lleno o no disponible.'), 0);
      return false;
    }
  };
  // Copia automática con rotación de dos huecos: la anterior pasa a
  // aine-auto-backup-prev antes de escribir la nueva, para que un segundo
  // conflicto/importación no destruya el salvavidas del primero.
  const saveAutoBackup = text => {
    const prev = safeGet('aine-auto-backup');
    if (prev && prev !== text) localStorage.setItem('aine-auto-backup-prev', prev);
    localStorage.setItem('aine-auto-backup', text);
  };
  const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify({ tab: getTab(), calView: getCalView(), calcOpen: prefs.calcOpen })); localStorage.removeItem(LEGACY_PREF_KEY); } catch { /* preferencias no críticas */ } };
  return {
    STORE_KEY, LEGACY_STORE_KEY, safeGet, loadJSON, ensureStateShape, saveAutoBackup,
    corrupt, loadPrefs, save, savePrefs,
    getState: () => state,
    setState: next => { state = next; return state; },
  };
}
