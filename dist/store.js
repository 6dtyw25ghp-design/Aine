// Almacén local (Fase 1, Paso 6): carga/guardado de aine-data-v1,
// flujo de datos dañados, preferencias y el estado con getState/setState,
// extraídos de app.js sin cambio de comportamiento. El orden de arranque
// se conserva: crear el store carga el estado y respalda el texto dañado
// antes que nada; las preferencias se cargan cuando app.js llama a
// loadPrefs(), en el mismo punto de antes. save() sigue bloqueado
// mientras la decisión sobre datos dañados esté pendiente.
// onLocalChange (sync) y notify (toast) se inyectan con enlace tardío:
// ninguno existe aún cuando el store se crea, y save() solo se llama
// después, como antes. getTab lee la navegación de app.js
// sin capturarla.
import * as M from './model.js';
import { createStorageAdapter } from './storage-adapter.js';

export function createStore(ctx) {
  const { onLocalChange, notify, getTab } = ctx;
  const STORE_KEY = 'aine-data-v1';
  const PREF_KEY = 'aine-prefs-v1';
  const LEGACY_STORE_KEY = 'argent-data-v1';
  const LEGACY_PREF_KEY = 'argent-prefs-v1';

  const safeGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
  const corrupt = { raw: null, backupKey: null, decisionPending: false, report: null };
  let loadedRawText = null;
  const loadJSON = (keys, { warnCorrupt = true } = {}) => {
    for (const k of keys) {
      const raw = safeGet(k);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (warnCorrupt) loadedRawText = raw;
        // Datos de una versión futura: se conserva el texto original antes de
        // que el guardado de arranque lo sobrescriba con el formato de hoy.
        // La versión actual (schemaVersion 2) NO es futura: marcarla dañada
        // bloqueaba todos los guardados tras la primera recarga.
        // Parseable pero dañado (escalar, lista, colección que no es lista,
        // settings/categories que no son objeto): también es decisión de
        // Adri, no saneamiento silencioso que pise el texto al arrancar.
        const damaged = warnCorrupt && (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
          ['accounts','movements','bote','shifts','recurring','scheduled','hora','tombstones','entryTombstones','categoryRenames']
            .some(k => k in parsed && parsed[k] !== undefined && !Array.isArray(parsed[k])) ||
          ('settings' in parsed && parsed.settings != null &&
            (typeof parsed.settings !== 'object' || Array.isArray(parsed.settings))) ||
          ('categories' in parsed && parsed.categories != null &&
            (typeof parsed.categories !== 'object' || Array.isArray(parsed.categories))) ||
          ('rowFieldUpdatedAt' in parsed && parsed.rowFieldUpdatedAt != null &&
            (typeof parsed.rowFieldUpdatedAt !== 'object' || Array.isArray(parsed.rowFieldUpdatedAt))));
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
  const hadStoredData = !!(safeGet(STORE_KEY) || safeGet(LEGACY_STORE_KEY));
  const loaded = M.normalizeStateWithReport(loadJSON([STORE_KEY, LEGACY_STORE_KEY]));
  let state = loaded.state;
  corrupt.report = loaded.report;
  // Filas descartadas al normalizar: mismo trato que datos dañados
  // (original respaldado, aviso en Hoy y save() bloqueado hasta decidir).
  if (!corrupt.raw && loadedRawText && (M.droppedTotal(loaded.report) > 0 || loaded.report.oversized?.length > 0))
    corrupt.raw = loadedRawText;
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
  let lastSavedState = null; const prevSavedState=()=>lastSavedState??=JSON.parse(lastSaved);
  const initialSaved = lastSaved;
  let primaryReady = false, pendingPrimary = null, primaryRecovered = false, primaryBlocked = false;
  let pendingLocalFailed = false; // el pendiente no entró en el espejo: IndexedDB decide
  // D1 (v219): baseline de sellado por filas tocadas. Solo vale si su
  // texto es exactamente lo último guardado (prev); si IndexedDB falla
  // y la base revierte, la guarda no cuadra y se hace diff completo.
  let stampBaseline = null, stampBaselineText = null;
  // D3 (v219): aviso «el espejo no cabe» para Ajustes › Datos. Se expone
  // en autoBackupInfo().mirrorWarning y dentro de .warning, que la vista
  // ya pinta como pie de Datos: no hace falta tocar view-ajustes.js.
  let mirrorWarning = '';
  const MIRROR_WARNING = 'El espejo local no cabe en este aparato: tus datos se guardan en IndexedDB. Exporta una copia de vez en cuando por seguridad.';
  let pendingPrevSaved = null, pendingPrevSavedState = null;
  // v281: confirmación durable local. save() sigue síncrono para la UI,
  // pero cada texto tiene una promesa que solo resuelve true cuando el
  // espejo localStorage lo confirmó en el acto o IndexedDB confirmó la
  // transacción y la relectura. Sync espera esta promesa antes de
  // sellar «Sincronizado»: antes, con el espejo lleno por cuota, el
  // sello llegaba mientras IndexedDB aún decidía (o ya había fallado).
  let durableSeq = 0, durableText = safeGet(STORE_KEY) === lastSaved ? lastSaved : null;
  let lastDurableAttempt = null;
  const durableAttempts = new Map();
  const createDurableAttempt = text => {
    // v283: reutilizar solo si es el último intento. X→Y→X con la
    // cuota llena devolvía el intento viejo de X sin encolar escritura:
    // IndexedDB quedaba con Y y saveDurable sellaba X sin guardar.
    for (const a of durableAttempts.values())
      if (a.text === text && !a.settled && a === lastDurableAttempt) return a;
    const attempt = { seq: ++durableSeq, text, settled: false, resolve: null, promise: null };
    attempt.promise = new Promise(resolve => { attempt.resolve = resolve; });
    durableAttempts.set(attempt.seq, attempt);
    lastDurableAttempt = attempt;
    if (durableText === text || safeGet(STORE_KEY) === text)
      resolveDurableAttempt(attempt, true);
    return attempt;
  };
  const resolveDurableAttempt = (attempt, ok) => {
    if (!attempt || attempt.settled) return;
    if (ok) {
      durableText = attempt.text;
      // Un texto posterior durable cubre los snapshots anteriores: lo
      // local ya no puede volver atrás de ese punto.
      for (const a of [...durableAttempts.values()])
        if (a.seq <= attempt.seq && !a.settled) {
          a.settled = true; durableAttempts.delete(a.seq); a.resolve(true);
        }
      return;
    }
    const newer = [...durableAttempts.values()]
      .filter(a => a.seq > attempt.seq && !a.settled)
      .sort((a, b) => a.seq - b.seq)[0];
    if (newer) { // manda el intento posterior que lo sustituye
      void newer.promise.then(v => resolveDurableAttempt(attempt, v));
      return;
    }
    attempt.settled = true;
    durableAttempts.delete(attempt.seq);
    attempt.resolve(false);
  };
  let prefs = {};
  const loadPrefs = () => {
    prefs = loadJSON([PREF_KEY, LEGACY_PREF_KEY], { warnCorrupt: false }) || {};
    if (!prefs || typeof prefs !== 'object' || Array.isArray(prefs)) prefs = {};
    if (!['hoy','calendario','finanzas','ajustes'].includes(prefs.tab)) prefs.tab = 'hoy';
    // v217 (S4): Mes|Semana es pref local; instalaciones existentes
    // nacen en Mes (sin pref guardada) y nunca es dato ni sync.
    prefs.calView = prefs.calView === 'semana' ? 'semana' : 'mes';
    // v250 P2-15: última categoría/cuenta por tipo, solo este aparato.
    if (!prefs.lastMovement || typeof prefs.lastMovement !== 'object'
      || Array.isArray(prefs.lastMovement)) prefs.lastMovement = {};
    // Recordatorio de copia (Fase 2): pref local, nunca dato ni sync.
    if (!Number.isFinite(prefs.backupRemindAt) || prefs.backupRemindAt < 0) prefs.backupRemindAt = 0;
    // v213: «Tu semana» abierta por defecto (Adri). La clave antigua
    // weekOpen:false era el defecto viejo guardado sin elegir, así que se
    // ignora; solo cierra quien la cierra desde v213 (weekClosed).
    prefs.weekOpen = prefs.weekClosed !== true; prefs.calcOpen = !!prefs.calcOpen;
    // v309: calendario siempre con relleno; «puntos» guardado se
    // migra en esta pref local (no dato ni sync).
    prefs.calStyle = 'relleno';
    const localTheme = safeGet('aine-theme');
    prefs.theme = ['dark','light','system'].includes(localTheme) ? localTheme
      : ['dark','light','system'].includes(prefs.theme) ? prefs.theme
      : ['dark','light','system'].includes(state.settings?.theme) ? state.settings.theme : 'dark';
    try { localStorage.setItem('aine-theme', prefs.theme); } catch {}
    return prefs;
  };
  // save({stamp:false}) para aplicar lo descargado de la nube tal cual:
  // sellarlo aquí lo haría «más nuevo» que ediciones reales de otro
  // aparato. El resto de guardados sellan filas/tombstones (Fase 3.2).
  const save = ({ stamp = true } = {}) => {
    if (corrupt.decisionPending) {
      // Nada se sobrescribe hasta que Adri decida qué hacer con el texto dañado.
      setTimeout(() => notify('Tus datos guardados están dañados: decide en el aviso de Hoy o en Ajustes antes de guardar cambios.', null, { kind: 'error' }), 0);
      return false;
    }
    let serialized; let touchedHint=null;
    try {
      if (stamp && lastSaved) {
        try {
          const touched = stampBaseline && stampBaselineText === lastSaved
            ? M.touchedSinceStamp(stampBaseline, state) : null; touchedHint=touched;
          M.stampStateChanges(prevSavedState(), state, Date.now(), touched);
        } catch { /* sellar nunca bloquea guardar */ }
      }
      serialized = JSON.stringify(state);
    } catch {
      setTimeout(() => notify('No se ha podido guardar: almacenamiento lleno o no disponible.', null, { kind: 'error' }), 0);
      return false;
    }
    // Doble escritura (v196, fase 4): si el espejo localStorage falla por
    // cuota se sigue intentando IndexedDB y solo se avisa si fallan ambas.
    // El espejo no se retira: cuando cabe, sigue siendo arranque/fallback.
    let localOk = true;
    try { localStorage.setItem(STORE_KEY, serialized); } catch { localOk = false; }
    mirrorWarning = localOk ? '' : MIRROR_WARNING;
    const durableAttempt = createDurableAttempt(serialized);
    if (localOk) resolveDurableAttempt(durableAttempt, true);
    // Baseline para el próximo sellado por tocadas (solo si este
    // guardado se acepta: bloqueado+cuota revierte y no debe contar).
    if (!primaryBlocked || localOk) {
      try {
        stampBaseline = touchedHint&&stampBaseline&&stampBaselineText===lastSaved ? M.updateStampBaseline(stampBaseline,state,touchedHint) : M.createStampBaseline(state);
        stampBaselineText = serialized;
      } catch { stampBaseline = null; stampBaselineText = null; }
    }
    const prevSaved = lastSaved, prevSavedStateValue = lastSavedState;
    const willAttemptIdb = !primaryReady || !primaryBlocked;
    // v171: argent-data-v1 no se borra al guardar; solo desde Ajustes.
    // Sin vía de guardado (bloqueado + cuota) no se marca el cambio.
    if (serialized !== lastSaved && (localOk || willAttemptIdb)) {
      lastSaved = serialized; lastSavedState = null; onLocalChange();
    }
    if (primaryReady && !primaryBlocked) {
      const attempt = primaryStorage.write(serialized);
      void attempt.then(backend => {
        if (backend === 'indexedDB' || safeGet(STORE_KEY) === serialized) {
          resolveDurableAttempt(durableAttempt, true);
          return;
        }
        if (localOk) return; // el espejo ya confirmó
        resolveDurableAttempt(durableAttempt, false);
        if (lastSaved === serialized) { lastSaved = prevSaved; lastSavedState = prevSavedStateValue; }
        notify('No se ha podido guardar: almacenamiento lleno o no disponible.', null, { kind: 'error' });
      }).catch(() => {
        if (localOk || safeGet(STORE_KEY) === serialized) {
          resolveDurableAttempt(durableAttempt, true);
          return;
        }
        resolveDurableAttempt(durableAttempt, false);
        if (lastSaved === serialized) { lastSaved = prevSaved; lastSavedState = prevSavedStateValue; }
        notify('No se ha podido guardar: almacenamiento lleno o no disponible.', null, { kind: 'error' });
      });
      return true;
    }
    if (!primaryReady) {
      // IndexedDB aún no está listo: el texto queda pendiente y
      // initAutoBackups lo escribe (y avisa si tampoco entra ahí).
      pendingPrimary = serialized;
      pendingLocalFailed = !localOk;
      pendingPrevSaved = prevSaved; pendingPrevSavedState = prevSavedStateValue;
      return true;
    }
    // Principal bloqueado (texto de IndexedDB no válido, no se pisa) y
    // espejo sin sitio: no hay vía de guardado, quien llama revierte.
    if (!localOk) {
      resolveDurableAttempt(durableAttempt, false);
      setTimeout(() => notify('No se ha podido guardar: almacenamiento lleno o no disponible.', null, { kind: 'error' }), 0);
      return false;
    }
    return true;
  };
  // Guardar y esperar confirmación durable local (v281). false = ni el
  // espejo ni IndexedDB lo tienen: el estado sigue en memoria y el
  // siguiente save() reintenta, pero nada debe darse por guardado.
  const saveDurable = async (options = {}) => {
    if (!save(options)) return false;
    return lastDurableAttempt ? lastDurableAttempt.promise
      : safeGet(STORE_KEY) === lastSaved;
  };
  // Confirmación de un snapshot ya guardado (sync sube una foto): si su
  // intento sigue en vuelo se espera; si es el estado actual sin intento
  // se guarda sin sellar; un snapshot viejo sin intento no se inventa.
  const awaitDurableState = async snapshot => {
    let text;
    try { text = JSON.stringify(snapshot); } catch { return false; }
    if (durableText === text || safeGet(STORE_KEY) === text) return true;
    const pending = [...durableAttempts.values()]
      .filter(a => a.text === text && !a.settled).sort((a, b) => b.seq - a.seq)[0];
    if (pending) return pending.promise;
    if (text === JSON.stringify(state)) return saveDurable({ stamp: false });
    return false;
  };
  // Copia automática con rotación de tres huecos (v11 Fase 1): vive en
  // IndexedDB para no competir con aine-data-v1 por el tope de
  // localStorage (~5M caracteres: datos + 3 copias lo agotaban con
  // ~6-7k movimientos). La nueva se escribe en temporal y se confirma
  // leyéndola antes de rotar; sin IndexedDB se sigue en localStorage
  // con aviso. Las copias antiguas de localStorage se migran al abrir:
  // leer, escribir en IndexedDB, confirmar y solo entonces borrar.
  const AUTO_BACKUP_KEYS = ['aine-auto-backup', 'aine-auto-backup-prev', 'aine-auto-backup-prev2'];
  let autoBackend = 'localStorage';
  let autoWarning = '';
  let autoCache = []; // [{at, text}] de la más nueva a la más vieja
  let autoInitPromise = null;
  const autoBackupMeta = () => {
    try {
      const rows = JSON.parse(safeGet('aine-auto-backup-meta') || '[]');
      return Array.isArray(rows) ? rows.filter(r => r && typeof r.at === 'string') : [];
    } catch { return []; }
  };
  const localAutoRows = () => {
    const meta = autoBackupMeta();
    return AUTO_BACKUP_KEYS.map((k, i) => ({ text: safeGet(k) || (i === 0 ? safeGet('argent-auto-backup') : null),
      at: meta[i]?.at || '' })).filter(r => r.text);
  };
  const idbOpen = () => new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined' || !indexedDB) return reject(new Error('sin IndexedDB'));
    let req;
    try { req = indexedDB.open('aine-backups', 2); } catch (e) { return reject(e); }
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains('auto'))
        req.result.createObjectStore('auto');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB no disponible'));
    req.onblocked = () => reject(new Error('IndexedDB bloqueado'));
  });
  const idbReq = req => new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB falló'));
  });
  const idbGet = async key => {
    const db = await idbOpen();
    try { return await idbReq(db.transaction('auto', 'readonly').objectStore('auto').get(key)); }
    finally { db.close?.(); }
  };
  // Una petición puede emitir onsuccess antes de que la transacción
  // termine. Solo consideramos persistida la escritura tras oncomplete.
  const idbWrite = async (key, value, method) => {
    const db = await idbOpen();
    try {
      await new Promise((resolve, reject) => {
        let tx;
        try {
          tx = db.transaction('auto', 'readwrite');
          const req = tx.objectStore('auto')[method](...(method === 'put' ? [value, key] : [key]));
          req.onerror = () => reject(req.error || new Error('IndexedDB falló'));
          tx.oncomplete = () => resolve(req.result);
          tx.onerror = () => reject(tx.error || new Error('Transacción IndexedDB falló'));
          tx.onabort = () => reject(tx.error || new Error('Transacción IndexedDB abortada'));
        } catch (e) { reject(e); }
      });
    } finally { db.close?.(); }
  };
  const idbPut = (key, value) => idbWrite(key, value, 'put');
  const primaryStorage = createStorageAdapter({ local: localStorage, idb: { get: idbGet, put: idbPut } });
  const writeIdbSlots = async rows => {
    await idbPut('slots', rows);
    const back = await idbGet('slots');
    if (JSON.stringify(back) !== JSON.stringify(rows))
      throw new Error('copia automática no confirmada');
  };
  // v206: marca más reciente de un estado (filas, ajustes, tombstones)
  // para saber si IndexedDB va por delante del espejo (cuota: el espejo
  // quedó viejo y migrate() lo pisaba todo al arrancar).
  const maxStamp = st => {
    // v271: settingsUpdatedAt es un objeto por clave, no un número.
    let m = 0;
    for (const v of Object.values(st?.settingsUpdatedAt || {}))
      m = Math.max(m, Number(v) || 0);
    for (const k of ['movements','bote','shifts','recurring','scheduled','hora','accounts'])
      for (const r of st?.[k] || []) m = Math.max(m, Number(r?.updatedAt) || 0);
    for (const t of st?.tombstones || []) m = Math.max(m, Number(t?.at) || 0);
    for (const t of st?.entryTombstones || []) m = Math.max(m, Number(t?.at) || 0);
    for (const v of Object.values(st?.entryUpdatedAt || {}))
      m = Math.max(m, Number(v) || 0);
    // v302 B1: todas las marcas, también por campo/renombres/onboarded.
    for (const fields of Object.values(st?.rowFieldUpdatedAt || {}))
      for (const v of Object.values(fields || {}))
        m = Math.max(m, Number(v) || 0);
    for (const r of st?.categoryRenames || [])
      m = Math.max(m, Number(r?.at) || 0);
    m = Math.max(m, Number(st?.onboardedUpdatedAt) || 0);
    m = Math.max(m, Number(st?.categoriesUpdatedAt) || 0);
    return m;
  };
  const initAutoBackups = () => {
    if (autoInitPromise) return autoInitPromise;
    autoInitPromise = (async () => {
      try {
        let recovered = false;
        // v206: recuperar también si el espejo está corrupto o IndexedDB
        // es más nuevo que el espejo; si hubo edición previa sobre un
        // espejo viejo, no pisar IndexedDB (queda bloqueado, ambos a salvo).
        const editedBeforeInit = pendingPrimary !== null && pendingPrimary !== initialSaved;
        const pendingAtInitStart = pendingPrimary;
        if (pendingPrimary === null || pendingPrimary === initialSaved || editedBeforeInit) {
          const text = await primaryStorage.read();
          if (text) {
            try {
              const parsed = JSON.parse(text);
              const check = M.normalizeStateWithReport(parsed);
              if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) ||
                  M.droppedTotal(check.report) > 0 || check.report.oversized?.length ||
                  Number(parsed.version) > M.SCHEMA_VERSION || Number(parsed.schemaVersion) > M.SCHEMA_VERSION)
                throw new Error('IndexedDB principal no válido');
              const idbStamp = maxStamp(check.state), mirrorStamp = maxStamp(JSON.parse(initialSaved));
              const editedDuringInit = pendingPrimary !== pendingAtInitStart;
              const divergent = JSON.stringify(check.state) !==
                JSON.stringify(M.normalizeState(JSON.parse(initialSaved)));
              if (hadStoredData && !corrupt.decisionPending && idbStamp <= mirrorStamp) {
                // v319: marcas iguales/viejas no prueban mismo contenido
                // (importar/descargar conserva marcas): si difiere, no
                // pisar IndexedDB con el espejo; ambos quedan a salvo.
                if (divergent) { mirrorWarning = 'IndexedDB y el espejo difieren: se conservan ambos y no se sobrescribe ninguno.'; throw new Error('IndexedDB y espejo divergentes'); }
                throw new Error('espejo al día');
              }
              if ((editedBeforeInit || editedDuringInit) && idbStamp > mirrorStamp) { primaryBlocked = true; throw new Error('edición previa sobre espejo viejo'); }
              state = ensureStateShape(check.state);
              if (corrupt.decisionPending) { corrupt.decisionPending = false; corrupt.raw = null; }
              lastSaved = JSON.stringify(state);
              lastSavedState = JSON.parse(lastSaved);
              try { localStorage.setItem(STORE_KEY, lastSaved); mirrorWarning = ''; }
              catch { mirrorWarning = MIRROR_WARNING; }
              stampBaseline = null; stampBaselineText = null;
              primaryRecovered = true;
              recovered = true;
              // Lo recuperado ya era durable en IndexedDB.
              resolveDurableAttempt(createDurableAttempt(lastSaved), true);
            } catch (e) {
              // «espejo al día» no bloquea: migrate() sigue como antes.
              // Texto IDB inválido o edición previa sí: no se pisa.
              if (String(e?.message) !== 'espejo al día') primaryBlocked = true;
            }
          }
        }
        if (!recovered && !primaryBlocked) await primaryStorage.migrate();
        primaryReady = true;
        if (!recovered && pendingPrimary) {
          // Guardado anterior a que IndexedDB estuviera listo (v196): si
          // tampoco entró en el espejo por cuota, IndexedDB es la única
          // vía y su fallo se avisa aquí; si el espejo lo tiene, no.
          const pending = pendingPrimary, localFailed = pendingLocalFailed;
          let backend = null;
          if (!primaryBlocked && pending !== safeGet(STORE_KEY))
            backend = await primaryStorage.write(pending);
          if (localFailed && backend !== 'indexedDB' && safeGet(STORE_KEY) !== pending) {
            for (const a of [...durableAttempts.values()])
              if (a.text === pending) resolveDurableAttempt(a, false);
            if (lastSaved === pending && pendingPrevSaved !== null) {
              lastSaved = pendingPrevSaved; lastSavedState = pendingPrevSavedState;
            }
            notify('No se ha podido guardar: almacenamiento lleno o no disponible.', null, { kind: 'error' });
          } else {
            for (const a of [...durableAttempts.values()])
              if (a.text === pending) resolveDurableAttempt(a, true);
          }
        }
        pendingPrimary = null; pendingLocalFailed = false;
        const stored = await idbGet('slots');
        let rows = Array.isArray(stored)
          ? stored.filter(r => r && typeof r.text === 'string').slice(0, 3) : [];
        const legacy = localAutoRows();
        if (legacy.length) {
          const seen = new Set(rows.map(r => r.text));
          const combined = [...rows, ...legacy.filter(r => !seen.has(r.text))];
          // Fechas ISO válidas permiten ordenar ambas fuentes por antigüedad.
          // Las copias sin fecha quedan detrás y conservan su orden relativo:
          // no se inventa una fecha ni se les atribuye prioridad temporal.
          rows = combined.map((row, index) => ({ row, index, time: Date.parse(row.at || '') }))
            .sort((a, b) => {
              const av = Number.isFinite(a.time), bv = Number.isFinite(b.time);
              if (av && bv) return b.time - a.time || a.index - b.index;
              if (av !== bv) return av ? -1 : 1;
              return a.index - b.index;
            }).slice(0, 3).map(x => x.row);
          await writeIdbSlots(rows); // confirmar antes de borrar el origen
          for (const k of [...AUTO_BACKUP_KEYS, 'aine-auto-backup-meta', 'argent-auto-backup'])
            try { localStorage.removeItem(k); } catch { /* ya migrada */ }
        }
        autoCache = rows;
        autoBackend = 'indexedDB';
        autoWarning = '';
      } catch {
        primaryReady = true;
        if (pendingPrimary) {
          const pendingOk = safeGet(STORE_KEY) === pendingPrimary ||
            primaryStorage.backend() === 'indexedDB';
          for (const a of [...durableAttempts.values()])
            if (a.text === pendingPrimary) resolveDurableAttempt(a, pendingOk);
        }
        if (pendingPrimary && pendingLocalFailed && safeGet(STORE_KEY) !== pendingPrimary
            && primaryStorage.backend() !== 'indexedDB')
          notify('No se ha podido guardar: almacenamiento lleno o no disponible.', null, { kind: 'error' });
        pendingPrimary = null; pendingLocalFailed = false;
        autoBackend = 'localStorage';
        autoWarning = 'IndexedDB no está disponible en este aparato: las copias automáticas siguen en el almacenamiento local y ocupan sitio junto a tus datos.';
        autoCache = localAutoRows();
      }
      return autoCache;
    })();
    return autoInitPromise;
  };
  const saveAutoBackupLocal = text => {
    const current = AUTO_BACKUP_KEYS.map(k => safeGet(k));
    if (current[0] === text) return autoBackupMeta()[0] || null;
    const at = new Date().toISOString();
    const tmpKey = `aine-auto-backup-tmp-${at.replace(/[:.]/g, '-')}`;
    try {
      localStorage.setItem(tmpKey, text);
      if (safeGet(tmpKey) !== text) throw new Error('copia automática no confirmada');
      const nextMeta = [{ at }, ...autoBackupMeta()].slice(0, AUTO_BACKUP_KEYS.length);
      for (let i = AUTO_BACKUP_KEYS.length - 1; i >= 1; i--)
        if (current[i - 1] && current[i - 1] !== text)
          localStorage.setItem(AUTO_BACKUP_KEYS[i], current[i - 1]);
      localStorage.setItem(AUTO_BACKUP_KEYS[0], text);
      if (safeGet(AUTO_BACKUP_KEYS[0]) !== text)
        throw new Error('copia automática no confirmada');
      localStorage.setItem('aine-auto-backup-meta', JSON.stringify(nextMeta));
      autoCache = localAutoRows();
      return nextMeta[0];
    } finally {
      try { localStorage.removeItem(tmpKey); } catch { /* temporal huérfano */ }
    }
  };
  // Misma copia aunque cambie exportedAt: no rota ni gasta huecos.
  const sameBackup = (a, b) => a === b ||
    String(a || '').replace(/"exportedAt": "[^"]*",?/, '') ===
    String(b || '').replace(/"exportedAt": "[^"]*",?/, '');
  let autoTail = Promise.resolve(); // v206: copias concurrentes se serializan, no se pierden
  const saveAutoBackup = text => {
    const run = autoTail.then(() => saveAutoBackupNow(text));
    autoTail = run.catch(() => {});
    return run;
  };
  // v325: rotar en UNA transacción de lectura-escritura sobre los
  // huecos frescos de IndexedDB. Rotar desde autoCache (foto de esta
  // pestaña al abrir) borraba la copia previa que otra pestaña había
  // guardado entretanto; las transacciones readwrite sobre el mismo
  // almacén se serializan entre pestañas, así que leer-rotar-escribir
  // dentro de una no pisa la rotación ajena ni a la vez. oncomplete
  // es la confirmación durable (releer después podría ver ya la
  // rotación de otra pestaña y fingir un fallo).
  const rotateIdbSlots = async (text, at) => {
    const db = await idbOpen();
    try {
      return await new Promise((resolve, reject) => {
        let tx, rows = null, existing = null;
        try {
          tx = db.transaction('auto', 'readwrite');
          const store = tx.objectStore('auto');
          const getReq = store.get('slots');
          getReq.onerror = () => reject(getReq.error || new Error('IndexedDB falló'));
          getReq.onsuccess = () => {
            const stored = Array.isArray(getReq.result)
              ? getReq.result.filter(r => r && typeof r.text === 'string').slice(0, 3) : [];
            if (sameBackup(stored[0]?.text, text)) { existing = stored; return; }
            rows = [{ at, text },
              ...stored.filter(r => !sameBackup(r.text, text))].slice(0, 3);
            const putReq = store.put(rows, 'slots');
            putReq.onerror = () => reject(putReq.error || new Error('IndexedDB falló'));
            store.delete('tmp'); // temporal de la rotación anterior a v325
          };
          tx.oncomplete = () => resolve(existing
            ? { rows: existing, at: existing[0].at } : { rows, at });
          tx.onerror = () => reject(tx.error || new Error('Transacción IndexedDB falló'));
          tx.onabort = () => reject(tx.error || new Error('Transacción IndexedDB abortada'));
        } catch (e) { reject(e); }
      });
    } finally { db.close?.(); }
  };
  const saveAutoBackupNow = async text => {
    await initAutoBackups();
    if (autoBackend !== 'indexedDB') {
      if (sameBackup(autoCache[0]?.text, text)) return { at: autoCache[0].at }; // misma: no rota
      return saveAutoBackupLocal(text);
    }
    const at = new Date().toISOString();
    try {
      const rotated = await rotateIdbSlots(text, at);
      autoCache = rotated.rows;
      return { at: rotated.at };
    } catch (e) {
      // Fallback honesto: si IndexedDB falla al escribir, se intenta en
      // localStorage y queda el aviso; si tampoco cabe, quien llama aborta.
      autoBackend = 'localStorage';
      autoWarning = 'IndexedDB falló al guardar la copia automática: se ha guardado en el almacenamiento local, junto a tus datos.';
      autoCache = localAutoRows();
      return saveAutoBackupLocal(text);
    }
  };
  // v325: la caché es de esta pestaña; otra puede haber rotado.
  // Releer los huecos antes de listar/restaurar/medir para no
  // enseñar ni restaurar por índice una foto vieja.
  const refreshAutoCache = async () => {
    if (autoBackend === 'localStorage') { autoCache = localAutoRows(); return; }
    try {
      const stored = await idbGet('slots');
      if (Array.isArray(stored))
        autoCache = stored.filter(r => r && typeof r.text === 'string').slice(0, 3);
    } catch { /* se conserva la última foto conocida */ }
  };
  const getAutoBackups = async () => {
    await initAutoBackups();
    await refreshAutoCache();
    return autoCache.map(r => ({ ...r }));
  };
  const autoBackupInfo = () => ({ backend: autoBackend,
    warning: [autoWarning, mirrorWarning].filter(Boolean).join(' '),
    mirrorWarning,
    rows: autoCache.map(r => ({ at: r.at || '' })) });
  // v251 (P3-26): límite práctico de localStorage ESTIMADO, sin
  // llenarlo. Antes una búsqueda binaria escribía varios MB en una
  // clave sonda (y podía desalojar datos en Safari). Heurística:
  // navigator.storage.estimate() da la cuota de TODO el origen
  // (IndexedDB + caché + localStorage), no la de localStorage; los
  // navegadores capan localStorage en torno a 5M de caracteres
  // (UTF-16, ~10 MB) aunque la cuota del origen sea enorme. Así que
  // el límite práctico es min(5M, quota/2): con cuota pequeña manda
  // la cuota; sin estimate, 5M. Es una estimación para el medidor
  // de Ajustes, no una garantía: guardar sigue fallando en honesto
  // si el navegador dice que no cabe.
  const estimateLocalStorageLimit = estimate => {
    const quota = Number(estimate?.quota);
    if (Number.isFinite(quota) && quota > 0)
      return Math.max(1, Math.min(5_000_000, Math.floor(quota / 2)));
    return 5_000_000;
  };
  const storageUsage = async () => {
    await initAutoBackups();
    await refreshAutoCache();
    let localChars = 0;
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i);
        if (k && (k.startsWith('aine-') || k.startsWith('argent-')))
          localChars += k.length + (localStorage.getItem(k) || '').length;
      }
    } catch { /* sin acceso */ }
    const idbChars = autoBackend === 'indexedDB'
      ? autoCache.reduce((n, r) => n + (r.text?.length || 0) + (r.at?.length || 0), 0) : 0;
    try { localStorage.removeItem('aine-storage-probe-v1');
      localStorage.removeItem('aine-storage-limit-v1'); } catch {}
    let estimate=null;
    try { estimate = await navigator.storage?.estimate?.() || null; } catch {}
    return { localChars, idbChars, backend: autoBackend, primaryBackend: primaryStorage.backend(),
      warning: [autoWarning, mirrorWarning].filter(Boolean).join(' '), mirrorWarning,
      localLimit: Math.max(estimateLocalStorageLimit(estimate), localChars), estimate };
  };
  const savePrefs = () => { try { const theme=['dark','light','system'].includes(prefs.theme)?prefs.theme:'dark'; localStorage.setItem('aine-theme',theme); localStorage.setItem(PREF_KEY, JSON.stringify({ tab: getTab(), calcOpen: prefs.calcOpen, weekClosed: !prefs.weekOpen, calStyle: 'relleno', calView: prefs.calView === 'semana' ? 'semana' : 'mes', backupRemindAt: prefs.backupRemindAt || 0, lastMovement: prefs.lastMovement || {}, theme })); localStorage.removeItem(LEGACY_PREF_KEY); } catch { /* preferencias no críticas */ } };
  return {
    STORE_KEY, LEGACY_STORE_KEY, safeGet, loadJSON, ensureStateShape, saveAutoBackup, autoBackupMeta,
    initAutoBackups, getAutoBackups, autoBackupInfo, storageUsage,
    corrupt, loadPrefs, save, saveDurable, awaitDurableState, savePrefs,
    consumePrimaryRecovery: () => { const r = primaryRecovered; primaryRecovered = false; return r; },
    hasLegacyCopy: () => !!safeGet(LEGACY_STORE_KEY),
    deleteLegacyCopy: () => { try { localStorage.removeItem(LEGACY_STORE_KEY); return !safeGet(LEGACY_STORE_KEY); } catch { return false; } },
    getState: () => state,
    setState: next => { state = next; return state; },
    // Otra pestaña guardó y este estado ya es lo guardado: la base de
    // comparación se pone al día para no re-sellar sus filas como nuevas.
    adoptBaseline: () => { lastSaved = JSON.stringify(state); lastSavedState = JSON.parse(lastSaved);
      if (safeGet(STORE_KEY) === lastSaved)
        resolveDurableAttempt(createDurableAttempt(lastSaved), true);
      try { stampBaseline = M.createStampBaseline(state); stampBaselineText = lastSaved; }
      catch { stampBaseline = null; stampBaselineText = null; } },
  };
}
