// Sincronización con Supabase (Auth + PostgREST) sin SDK externo.
// La clave publishable es pública por diseño: la seguridad la ponen las
// políticas RLS de la tabla aine_data (cada usuario solo ve su fila).
import { PROFILE, DEFAULT_CATEGORIES, emptyState } from './model.js';

/** Error de red/sync con los campos que request() le cuelga.
 * @typedef {Error & {status?: number, code?: string, hint?: string}} SyncError */

export const SUPABASE_URL = 'https://maektudgytoaygyetsoj.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_JeclZ279ShUS7SySpeRhUw_1gKyCE7c';
export const SESSION_KEY = 'aine-supabase-session-v1';
// Tope de la fila en la nube: el CHECK de schema.sql limita
// pg_column_size(data) a 5 MiB; el cliente mide antes de subir para
// avisar en claro en vez de recibir un rechazo del servidor.
export const MAX_CLOUD_BYTES = 5 * 1024 * 1024;
// Huella canónica del estado: claves ordenadas en cada nivel, para que
// el mismo contenido dé el mismo hash aunque jsonb reordene las claves
// al guardarlo. Dos hashes de 32 bits + longitud; solo decide si hace
// falta resubir, nunca sustituye a la comparación de marcas/conflictos.
const canonical = v => Array.isArray(v) ? `[${v.map(canonical).join(',')}]`
  : v && typeof v === 'object'
    ? `{${Object.keys(v).sort().filter(k => v[k] !== undefined)
        .map(k => `${JSON.stringify(k)}:${canonical(v[k])}`).join(',')}}`
    : JSON.stringify(v) ?? 'null';
export function stateHash(state) {
  const text = canonical(state);
  let fnv = 0x811c9dc5, djb = 5381;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    fnv = Math.imul(fnv ^ c, 0x01000193) >>> 0;
    djb = (Math.imul(djb, 33) ^ c) >>> 0;
  }
  return `${text.length.toString(36)}.${fnv.toString(36)}.${djb.toString(36)}`;
}
export const stateBytes = state => {
  const text = JSON.stringify(state) || '';
  return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(text).length : text.length;
};
export const SYNC_META_KEY = 'aine-sync-meta-v1';
// v171: con E2E activo, nube en claro o sobre con seq menor que el mayor
// visto exige decisión; nunca se aplica en silencio.
/** @param {{e2e?: boolean, encrypted?: boolean, cloudExists?: boolean, seq?: number|null, maxSeq?: number, recExpected?: boolean, recPresent?: boolean}} [opts] */
export function e2eCloudProblem({ e2e, encrypted, cloudExists = true, seq = null, maxSeq = 0, recExpected = false, recPresent = false } = {}) {
  if (!e2e || !cloudExists) return null;
  if (!encrypted) return 'plain';
  const max = Number.isSafeInteger(maxSeq) && maxSeq > 0 ? maxSeq : 0;
  if (max && !(Number.isSafeInteger(seq) && seq >= max)) return 'replay';
  // v324 (riesgo 5): `rec` va fuera del cifrado y del AAD; retirarlo
  // no rompía nada y el código dejaba de abrir la nube en silencio.
  // La marca autenticada e2eRec dentro del cifrado lo delata.
  if (recExpected && !recPresent) return 'rec';
  return null;
}

// ¿Hay datos de verdad? `onboarded` solo no cuenta: terminar la puesta
// en marcha sin fijar nada no puede pisar la nube de otro aparato.
// Cuenta un movimiento, turno, bote o pago (fijo o a plazos), un ajuste
// de bolsa, una cuenta extra, un saldo ≠ 0 o fijado (ajuste de saldo,
// aunque sea 0), y ajustes/categorías distintos de los de partida
// (PROFILE/DEFAULT_CATEGORIES del modelo, sin duplicarlos aquí).
// C1 activado en v205 con el OK de Adri (H1): también cuenta todo
// ajuste distinto del perfil de partida (emptyState) entre los de
// abajo —boteIncome:false, dayCutoffHour, weeklyContractMinutes,
// spendHorizon, nextPayDate, salaryCents:0, region, vibration— y toda
// cuenta de partida renombrada, de otro tipo, con excludeFromSpendable
// o con openingDate; sin esto, en un aparato nuevo decideSync bajaba
// la nube encima sin preguntar. El tema se excluye: es local de cada
// aparato (v172) y no debe provocar una decisión de sync. Riesgo
// asumido: preguntar alguna vez de más; nunca pisar en silencio.
// v302 M3: exhaustivo — cualquier setting distinto del de partida
// cuenta (freeDaysTarget incluido) salvo preferencias locales (theme).
// Una clave desconocida con valor también cuenta: preferimos preguntar
// de más que pisar la nube en silencio. salaryCents:0 es un dato.
const LOCAL_SETTING_KEYS = new Set(['theme']);
const hasDataSettingsOrAccounts = st => {
  const base = emptyState();
  const s = st.settings || {};
  if (Object.keys(s).some(k => !LOCAL_SETTING_KEYS.has(k) &&
      JSON.stringify(s[k]) !== JSON.stringify(base.settings[k]))) return true;
  const baseAccounts = new Map(base.accounts.map(a => [a.id, a]));
  // v206: borrar/reordenar cuentas o categorías también es un dato.
  if (Array.isArray(st.accounts) &&
      st.accounts.map(a => a?.id).join() !== base.accounts.map(a => a.id).join()) return true;
  if (st.categories && ['gasto', 'ingreso'].some(k => Array.isArray(st.categories[k]) &&
      st.categories[k].join('\u0000') !== (base.categories[k] || []).join('\u0000'))) return true;
  return Array.isArray(st.accounts) && st.accounts.some(a => {
    const b = a && baseAccounts.get(a.id);
    if (!b) return true; // cuenta que no es de partida
    return a.name !== b.name || a.type !== b.type ||
      !!a.excludeFromSpendable !== !!b.excludeFromSpendable ||
      (a.openingDate || null) !== (b.openingDate || null);
  });
};
export const hasData = st => !!st && (
  hasDataSettingsOrAccounts(st) ||
  (Array.isArray(st.tombstones) && st.tombstones.length > 0) ||
  (Array.isArray(st.entryTombstones) && st.entryTombstones.length > 0) ||
  ['movements', 'bote', 'shifts', 'recurring', 'scheduled', 'hora']
    .some(k => Array.isArray(st[k]) && st[k].length > 0) ||
  (Array.isArray(st.accounts) && (st.accounts.length > 2 ||
    st.accounts.some(a => a && (a.confirmed ||
      (Number(a.openingCents) || 0) - (Number(a.openingBaselineCents) || 0) !== 0)))) ||
  !!(st.settings && (st.settings.salaryCents ||
    (st.settings.municipality && st.settings.municipality !== PROFILE.municipality) ||
    (st.settings.budgets && ['gasto', 'ingreso'].some(k =>
      st.settings.budgets[k] && Object.keys(st.settings.budgets[k]).length)) ||
    (st.settings.vacationDays != null && st.settings.vacationDays !== 0) /* v206: 49 != partida 0 */ ||
    st.settings.region === 'nacionales' ||
    (st.settings.vacationCountMode && st.settings.vacationCountMode !== PROFILE.vacationCountMode) ||
    (st.settings.workdayMinutes != null && st.settings.workdayMinutes !== PROFILE.workdayMinutes) ||
    (st.settings.localHolidays && Object.keys(st.settings.localHolidays).length))) ||
  !!(st.categories && ['gasto', 'ingreso'].some(k =>
    Array.isArray(st.categories[k]) &&
    (st.categories[k].length !== DEFAULT_CATEGORIES[k].length ||
      st.categories[k].some(c => !DEFAULT_CATEGORIES[k].includes(c))))));

// Decisión pura de sincronización (v12 Fase 1.2/1.3). Solo deciden
// las marcas del SERVIDOR (cloudUpdatedAt frente a lastSyncedAt, la
// última marca del servidor que este aparato ya incorporó) y `dirty`
// (cambios locales sin subir). El reloj del móvil ya no decide nada:
// antes, un reloj adelantado ganaba siempre y uno atrasado perdía
// ediciones. localUpdatedAt/now se aceptan por compatibilidad de
// llamada pero se ignoran.
// - Sin fila en la nube y sin sync previa: primera subida.
// - Sin fila (o fila vaciada) CON sync previa: 'cloud-deleted', la
//   persona decide; nunca resubir en silencio sobre un borrado ajeno.
// - Ambos con datos y sin base común: 'needs-decision'.
// - Nube movida desde la base: bajar; con dirty, 'conflict' (fusión
//   por registro en sync-ui, con copia previa).
// - Nube igual que la base: dirty sube, sin dirty nada.
// - Marca del servidor que retrocede: 'needs-decision' (restauración
//   o proyecto cambiado; no pisar a ciegas).
export function decideSync({ localHasData, cloudHasData, cloudExists,
  cloudUpdatedAt = 0, lastSyncedAt = 0, dirty = false }) {
  const exists = cloudExists === undefined ? !!cloudHasData : !!cloudExists;
  if (!exists || !cloudHasData) {
    if (localHasData && lastSyncedAt > 0) return 'cloud-deleted';
    return localHasData ? 'upload' : 'none';
  }
  if (!localHasData) return 'download';
  if (!lastSyncedAt) return 'needs-decision';
  if (cloudUpdatedAt > lastSyncedAt) return dirty ? 'conflict' : 'download';
  if (cloudUpdatedAt < lastSyncedAt) return 'needs-decision';
  return dirty ? 'upload' : 'none';
}

// Solo textos (v199): un `error` en objeto acababa pintando
// «[object Object]» en la hoja de cuenta.
const errMsg = (body, fallback) =>
  [body?.msg, body?.message, body?.error_description, body?.error]
    .find(v => typeof v === 'string' && v) || fallback;

// Contraseña de la cuenta (v11 Fase 3.4): mínimo 8 al crearla o
// cambiarla. Entrar no pasa por aquí: quien ya tiene una de 6 sigue
// entrando igual.
export const MIN_PASSWORD = 8;
export const passwordProblem = password =>
  String(password ?? '').length < MIN_PASSWORD
    ? `La contraseña necesita al menos ${MIN_PASSWORD} caracteres.` : null;

// Espera creciente entre reintentos de sync (3.5): 5 s, 15 s, 45 s y
// techo de 60 s. Pura para poder testearla sin temporizadores.
export const syncRetryDelay = attempt =>
  Math.min(5000 * 3 ** Math.max(0, Math.floor(attempt) || 0), 60000);

// Error de sync accionable (3.5): qué pasó, qué hacer y si merece
// reintento automático. Los permanentes (permiso, tabla, datos
// dañados, límite) no se reintentan en bucle.
export function syncErrorInfo(e) {
  const msg = e?.message || '';
  if (e?.code === '42501' || /permission denied/i.test(msg))
    return { kind: 'permission', retry: false,
      text: 'Falta el permiso de la tabla en Supabase: pega el SQL actualizado de Áine en SQL Editor y vuelve a intentarlo.' };
  if (e?.status === 404 || e?.code === 'PGRST205' || e?.code === '42P01' ||
      /schema cache|relation .* does not exist/i.test(msg))
    return { kind: 'missing-table', retry: false,
      text: 'Falta crear la tabla en Supabase: pega el SQL de Áine en SQL Editor y vuelve a intentarlo.' };
  if (/failed to fetch|network|load failed|sin conexión/i.test(msg) ||
      e?.name === 'TimeoutError' || e?.name === 'AbortError')
    return { kind: 'offline', retry: true,
      text: 'Sin conexión: tus cambios quedan en cola en este aparato y subirán solos cuando vuelva la red.' };
  if (e?.status === 401 || e?.status === 403)
    return { kind: 'auth', retry: false,
      text: 'Tu sesión ha caducado: entra de nuevo en Ajustes > Cuenta y sincronización. Tus datos de este aparato no se han tocado.' };
  if (e?.status === 429)
    return { kind: 'rate', retry: true,
      text: 'Supabase está limitando las peticiones: Áine lo reintentará solo en un rato.' };
  if (e?.status >= 500)
    return { kind: 'server', retry: true,
      text: 'Supabase ha fallado ahora mismo: tus cambios quedan en cola y Áine lo reintentará solo.' };
  // 23514: el CHECK de tamaño de schema.sql. Permanente (v199): el
  // tope cliente mide texto JSON y el servidor pg_column_size(jsonb),
  // así que cerca de 5 MiB puede rechazar lo que el cliente dejó pasar;
  // reintentarlo en bucle no lo arregla.
  if (e?.code === '23514' || /check constraint/i.test(msg))
    return { kind: 'data', retry: false,
      text: 'Tus datos pasan del límite de tamaño de la nube (5 MB): exporta una copia y avisa a quien administra el proyecto. Lo de este aparato no se ha tocado.' };
  if (/dañados|dañada|versión más nueva|no es una lista|no se ha sobrescrito|pasan del límite|no abre tus datos|frase de cifrado/i.test(msg))
    return { kind: 'data', retry: false, text: msg };
  return { kind: 'unknown', retry: true,
    text: msg ? `${msg} Áine lo reintentará solo; si sigue fallando, toca «Sincronizar ahora» en Ajustes.`
      : 'No se pudo sincronizar: Áine lo reintentará solo.' };
}

/** @param {{fetchFn?: typeof fetch, storage?: {get: (k: string) => string|null,
 * set: (k: string, v: string) => void, del: (k: string) => void},
 * now?: () => number, url?: string, key?: string}} [opts] */
export function createSyncClient({ fetchFn = (...a) => fetch(.../** @type {Parameters<typeof fetch>} */ (a)),
  storage, now = () => Date.now(), url = SUPABASE_URL,
  key = SUPABASE_PUBLISHABLE_KEY } = {}) {
  const store = storage || {
    get: k => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* sin sitio */ } },
    del: k => { try { localStorage.removeItem(k); } catch { /* idem */ } },
  };
  const readJSON = k => { try { return JSON.parse(store.get(k)); } catch { return null; } };
  let session = readJSON(SESSION_KEY);
  if (!session?.access_token || !session?.user?.id) session = null;
  let meta = readJSON(SYNC_META_KEY) || {};
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) meta = {};
  // v323 (riesgo 3): foto de lo último que esta pestaña sabe guardado.
  // setMeta fusiona sobre lo guardado ahora (otra pestaña pudo sellar
  // claves ajenas) conservando el diff local aún no persistido (cuota).
  let persistedMeta = { ...meta };
  let knownMetaRaw = (() => { try { return store.get(SYNC_META_KEY); }
    catch { return null; } })();
  // v325: diff local no persistido frente a una escritura externa
  // posterior: solo sobreviven marcas de seguridad/aditivas; los
  // sellos y limpiezas rancios no pisan lo nuevo de otra pestaña.
  const filterStaleDiff = (diff, stored, externalChanged) => {
    if (!externalChanged) return diff;
    const out = {};
    for (const [k, v] of Object.entries(diff)) {
      if ((k === 'dirty' || k === 'pendingImportDecision' ||
           k === 'pendingEncryptUpload') && v === true) out[k] = v;
      else if ((k === 'pendingE2ERecovery' ||
                k === 'pendingE2EVerifier') && v) out[k] = v;
      else if (k === 'e2eSyncSeqMax' &&
               Number(v) > (Number(stored?.[k]) || 0)) out[k] = v;
      else if (k === 'localUpdatedAt' &&
               Number(v) > (Number(stored?.[k]) || 0)) out[k] = v;
    }
    return out;
  };
  const validMeta = v => v && typeof v === 'object' && !Array.isArray(v);
  const validSession = v => v?.access_token && v?.user?.id ? v : null;

  // v323: texto de sesión que esta pestaña ya conoce en storage. Si
  // no cambió, no hay otra pestaña de por medio (también cubre la
  // sesión solo en memoria cuando guardar falló por cuota).
  let knownSessionRaw = (() => { try { return store.get(SESSION_KEY); }
    catch { return null; } })();
  const saveSession = s => {
    session = s;
    if (s) store.set(SESSION_KEY, JSON.stringify(s)); else store.del(SESSION_KEY);
    try { knownSessionRaw = store.get(SESSION_KEY); } catch { /* idem */ }
  };
  const saveMeta = () => {
    store.set(SYNC_META_KEY, JSON.stringify(meta));
    // v281: la marca solo cuenta si persistió; con cuota, setItem
    // falla en silencio y al recargar el sello no estaría.
    try {
      const ok = store.get(SYNC_META_KEY) === JSON.stringify(meta);
      if (ok) { persistedMeta = { ...meta };
        knownMetaRaw = store.get(SYNC_META_KEY); }
      return ok;
    } catch { return false; }
  };
  // v323 (riesgo 3): antes de operar, la sesión guardada manda. Otra
  // pestaña pudo cerrar sesión o entrar con otra cuenta: esta adopta
  // lo guardado y cancela la operación nacida bajo la cuenta anterior
  // (jamás subir datos de B a la nube de A). Token rotado de la misma
  // cuenta se adopta en silencio.
  const adoptStoredSession = () => {
    let raw = null;
    try { raw = store.get(SESSION_KEY); } catch { /* sin storage */ }
    if (raw === knownSessionRaw) return; // nada cambió fuera
    knownSessionRaw = raw;
    const stored = validSession(readJSON(SESSION_KEY));
    const mine = session?.user?.id || '';
    const theirs = stored?.user?.id || '';
    if (mine !== theirs) {
      session = stored;
      const e = /** @type {SyncError} */ (new Error(
        'La sesión cambió en otra pestaña. Vuelve a intentarlo.'));
      e.code = 'AINE_SYNC_CANCELLED';
      throw e;
    }
    if (stored) session = stored;
  };

  /** @param {string} path
   * @param {{method?: string, body?: object, token?: string,
   * headers?: Record<string, string>}} [opts] */
  async function request(path, { method = 'GET', body, token, headers: extra } = {}) {
    /** @type {Record<string, string>} */ const headers = { apikey: key, 'Content-Type': 'application/json', ...extra };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetchFn(url + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
    });
    const text = await res.text().catch(() => '');
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* respuesta no JSON */ }
    if (!res.ok) {
      const e = /** @type {SyncError} */ (new Error(errMsg(data, `Error ${res.status}`)));
      e.status = res.status;
      e.code = data?.code || '';
      e.hint = data?.hint || '';
      throw e;
    }
    return data;
  }
  const sessionFrom = data => data?.access_token ? {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    expires_at: data.expires_at
      ? data.expires_at * 1000
      : now() + (Number(data.expires_in) || 3600) * 1000,
    user: { id: data.user?.id, email: data.user?.email || '' },
  } : null;

  let refreshInFlight = null;
  function refresh() {
    if (refreshInFlight) return refreshInFlight;
    refreshInFlight = (async () => {
      // Otra pestaña pudo refrescar ya: adoptar su sesión en vez de
      // gastar el refresh token viejo (rotación) y borrar la buena.
      const stored = readJSON(SESSION_KEY);
      if (stored?.access_token && stored?.user?.id && stored.refresh_token &&
          stored.refresh_token !== session?.refresh_token) {
        if (stored.user.id !== session?.user?.id)
          throw new Error('La sesión cambió durante la renovación. Vuelve a entrar.');
        session = stored;
        if (session.expires_at - now() >= 60000) return session;
      }
      if (!session?.refresh_token) throw new Error('Sesión caducada: vuelve a entrar.');
      const sessionBefore = session;
      const usedRefresh = session.refresh_token;
      try {
        const data = await request('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', body: { refresh_token: usedRefresh },
        });
        const s = sessionFrom(data);
        if (!s?.user?.id) throw new Error('Sesión caducada: vuelve a entrar.');
        // El refresh puede terminar después de cerrar sesión o de entrar
        // con otra cuenta. Nunca resucitar ni reemplazar esa sesión nueva.
        const current = readJSON(SESSION_KEY);
        if (session !== sessionBefore)
          throw new Error('La sesión cambió durante la renovación. Vuelve a entrar.');
        if (current?.access_token && current?.user?.id &&
            current.refresh_token && current.refresh_token !== usedRefresh) {
          if (current.user.id !== sessionBefore.user?.id)
            throw new Error('La sesión cambió durante la renovación. Vuelve a entrar.');
          session = current;
          return session;
        }
        if (!session || session.user?.id !== sessionBefore.user?.id ||
            session.refresh_token !== usedRefresh) {
          throw new Error('La sesión cambió durante la renovación. Vuelve a entrar.');
        }
        s.user.email ||= sessionBefore.user.email;
        saveSession(s);
        return s;
      } catch (e) {
        if (e.status === 400 || e.status === 401) {
          const cur = readJSON(SESSION_KEY);
          if (!cur || cur.refresh_token === usedRefresh) saveSession(null);
          else if (cur.access_token && cur.user?.id === session?.user?.id) { session = cur; return session; }
        }
        throw e;
      }
    })().finally(() => { refreshInFlight = null; });
    return refreshInFlight;
  }
  async function token(expectedSession = session) {
    if (!expectedSession || session !== expectedSession)
      throw new Error('La sesión cambió durante la petición. Vuelve a intentarlo.');
    if (expectedSession.expires_at - now() < 60_000) {
      const refreshed = await refresh();
      if (session !== refreshed)
        throw new Error('La sesión cambió durante la petición. Vuelve a intentarlo.');
      return refreshed;
    }
    return expectedSession;
  }
  // Cada petición queda ligada a la sesión que la inició: nunca reintentar
  // una operación antigua con el token de una cuenta que acaba de entrar.
  async function authed(path, opts = {}) {
    adoptStoredSession();
    const startedWith = session;
    if (!startedWith?.user?.id) throw new Error('Sin sesión.');
    let active = await token(startedWith);
    try {
      const result = await request(path, { ...opts, token: active.access_token });
      if (session !== active)
        throw new Error('La sesión cambió durante la petición. Vuelve a intentarlo.');
      return result;
    } catch (e) {
      if (session !== active)
        throw new Error('La sesión cambió durante la petición. Vuelve a intentarlo.');
      if (e.status !== 401 || !active.refresh_token) throw e;
      active = await refresh();
      if (session !== active)
        throw new Error('La sesión cambió durante la petición. Vuelve a intentarlo.');
      const result = await request(path, { ...opts, token: active.access_token });
      if (session !== active)
        throw new Error('La sesión cambió durante la petición. Vuelve a intentarlo.');
      return result;
    }
  }

  return {
    get session() { return session; },
    get meta() { return meta; },
    setMeta(patch) {
      const stored = readJSON(SYNC_META_KEY);
      const base = validMeta(stored) ? stored : meta;
      const diff = {};
      for (const k of Object.keys(meta)) {
        if (JSON.stringify(meta[k]) === JSON.stringify(persistedMeta[k]))
          continue;
        // v325: si otra pestaña movió esta clave desde nuestra foto,
        // el diff rancio no la pisa (salvo patch explícito abajo).
        if (validMeta(stored) &&
            JSON.stringify(stored[k]) !== JSON.stringify(persistedMeta[k]))
          continue;
        diff[k] = meta[k];
      }
      let rawNow = null;
      try { rawNow = store.get(SYNC_META_KEY); } catch { /* idem */ }
      const externalChanged = rawNow !== knownMetaRaw;
      if (validMeta(stored)) persistedMeta = { ...stored };
      meta = { ...base,
        ...filterStaleDiff(diff, base, externalChanged), ...patch };
      return saveMeta();
    },
    // v323: otra pestaña cambió sesión/meta (evento storage): adoptar
    // lo guardado sin operar. Devuelve si cambió el usuario.
    reloadExternal() {
      const before = session?.user?.id || '';
      try { knownSessionRaw = store.get(SESSION_KEY); } catch { /* idem */ }
      session = validSession(readJSON(SESSION_KEY));
      const storedMeta = readJSON(SYNC_META_KEY);
      if (validMeta(storedMeta)) {
        // Conserva el diff local no persistido, como setMeta, pero
        // sin pisar claves que otra pestaña movió (v325).
        const diff = {};
        for (const k of Object.keys(meta)) {
          if (JSON.stringify(meta[k]) === JSON.stringify(persistedMeta[k]))
            continue;
          if (JSON.stringify(storedMeta[k]) !==
              JSON.stringify(persistedMeta[k])) continue;
          diff[k] = meta[k];
        }
        let rawNow = null;
        try { rawNow = store.get(SYNC_META_KEY); } catch { /* idem */ }
        meta = { ...storedMeta,
          ...filterStaleDiff(diff, storedMeta, rawNow !== knownMetaRaw) };
        persistedMeta = { ...storedMeta };
        knownMetaRaw = rawNow;
      }
      return { userChanged: before !== (session?.user?.id || ''),
        session, meta };
    },
    async signUp(email, password, redirectTo) {
      const problem = passwordProblem(password);
      if (problem) throw new Error(problem);
      // v247: sin redirect_to, el enlace de confirmación cae en la
      // Site URL del panel; si esa no es la URL pública de Áine, el
      // correo aterriza en un 404 (Adri, 2026-12-22). Como en la
      // recuperación, se pide volver a la página actual; Supabase
      // solo lo honra si está en Redirect URLs (ver SUPABASE.md).
      const q = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
      const data = await request(`/auth/v1/signup${q}`, {
        method: 'POST', body: { email, password },
      });
      const s = sessionFrom(data);
      if (s?.user?.id) { saveSession(s); return { session: s, needsConfirmation: false }; }
      return { session: null, needsConfirmation: true };
    },
    async signIn(email, password) {
      const data = await request('/auth/v1/token?grant_type=password', {
        method: 'POST', body: { email, password },
      });
      const s = sessionFrom(data);
      if (!s?.user?.id) throw new Error('No se pudo iniciar sesión.');
      saveSession(s);
      return s;
    },
    async recoverPassword(email, redirectTo) {
      const q = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : '';
      await request(`/auth/v1/recover${q}`, { method: 'POST', body: { email } });
    },
    // Enlace del correo de recuperación: vuelve con #access_token=…&type=recovery.
    // Se adopta como sesión solo para fijar la contraseña nueva; el usuario
    // se pide a /auth/v1/user porque el hash no trae su id.
    async adoptRecoverySession(params) {
      const access = params.get('access_token');
      if (!access || params.get('type') !== 'recovery') return false;
      const user = await request('/auth/v1/user', { token: access });
      if (!user?.id) throw new Error('El enlace de recuperación no es válido o ha caducado.');
      saveSession({
        access_token: access,
        refresh_token: params.get('refresh_token') || '',
        expires_at: now() + (Number(params.get('expires_in')) || 3600) * 1000,
        user: { id: user.id, email: user.email || '' },
      });
      return true;
    },
    async updatePassword(password) {
      const problem = passwordProblem(password);
      if (problem) throw new Error(problem);
      await authed('/auth/v1/user', { method: 'PUT', body: { password } });
    },
    async deleteCloud() {
      if (!session?.user?.id) throw new Error('Sin sesión.');
      await authed(
        `/rest/v1/aine_data?user_id=eq.${encodeURIComponent(session.user.id)}`,
        { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
    },
    // Borrado de la cuenta de acceso (v12 Fase 1.4): función SQL
    // security definer que borra auth.uid(); la fila de aine_data cae
    // por el ON DELETE CASCADE. Ver schema.sql y SUPABASE.md.
    async deleteAccount() {
      if (!session?.user?.id) throw new Error('Sin sesión.');
      await authed('/rest/v1/rpc/aine_delete_account', {
        method: 'POST', body: {}, headers: { Prefer: 'return=minimal' } });
    },
    // v283: devuelve si el servidor confirmó el cierre (global sin
    // red no cierra los demás aparatos y no debe anunciarse como hecho).
    async signOut(scope = 'local') {
      const t = session?.access_token;
      const mine = session?.user?.id || '';
      session = null;
      // v323: si en storage ya vive otra cuenta, esta pestaña vieja
      // no la cierra: solo olvida la suya y manda su logout.
      let raw = null;
      try { raw = store.get(SESSION_KEY); } catch { /* sin storage */ }
      const stored = validSession(readJSON(SESSION_KEY));
      if (raw === knownSessionRaw || !stored || stored.user.id === mine)
        store.del(SESSION_KEY);
      try { knownSessionRaw = store.get(SESSION_KEY); } catch { /* idem */ }
      if (!t) return true;
      const safeScope = scope === 'global' ? 'global' : 'local';
      try { await request(`/auth/v1/logout?scope=${safeScope}`, { method: 'POST', token: t }); return true; }
      catch { return false; /* la sesión local ya está cerrada */ }
    },
    // Adaptador de protocolo ledger preparado para la transición.
    // No se conecta al flujo sync actual hasta superar los gates de rollout:
    // mientras existan clientes antiguos, la escritura REST no se sustituye.
    ledger: {
      async capabilities() {
        return authed('/rest/v1/rpc/aine_sync_capabilities', {
          method: 'POST', body: {},
        });
      },
      async read({ expectedAccountEpoch = null, afterSeq = 0,
        throughSeq = null, limit = 100 } = {}) {
        return authed('/rest/v1/rpc/aine_sync_read', {
          method: 'POST',
          body: {
            p_expected_account_epoch: expectedAccountEpoch,
            p_after_seq: afterSeq,
            p_through_seq: throughSeq,
            p_limit: limit,
          },
        });
      },
      /** @param {{commitId: string, expectedAccountEpoch: number,
       * expectedSnapshotVersion: number, snapshot: Record<string, unknown>,
       * batches?: Array<{batch_id: string, payload: Record<string, unknown> | unknown[]}>}} args */
      async commit({ commitId, expectedAccountEpoch,
        expectedSnapshotVersion, snapshot, batches = [] }) {
        return authed('/rest/v1/rpc/aine_sync_commit', {
          method: 'POST',
          body: {
            p_commit_id: commitId,
            p_expected_account_epoch: expectedAccountEpoch,
            p_expected_snapshot_version: expectedSnapshotVersion,
            p_snapshot: snapshot,
            p_batches: batches,
          },
        });
      },
      async reset(resetId, expectedAccountEpoch) {
        return authed('/rest/v1/rpc/aine_sync_reset', {
          method: 'POST', body: {
            p_reset_id: resetId,
            p_expected_account_epoch: expectedAccountEpoch,
          },
        });
      },
    },
    async fetchCloud() {
      if (!session?.user?.id) throw new Error('Sin sesión.');
      const rows = await authed(
        `/rest/v1/aine_data?user_id=eq.${encodeURIComponent(session.user.id)}&select=data,updated_at`);
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row) return null;
      return { data: row.data, updatedAt: Date.parse(row.updated_at) || 0, updatedAtRaw: row.updated_at || null };
    },
    // Subida condicionada a lo leído en fetchCloud: si otro aparato subió
    // entre la lectura y esta escritura, no se pisa; se lanza
    // AINE_SYNC_RACE y sync-ui redecide (con su copia automática si toca).
    // expectedUpdatedAtRaw: marca exacta leída; null = no había fila.
    async pushCloud(state, updatedAt = now(), expectedUpdatedAtRaw = null) {
      if (!session?.user?.id) throw new Error('Sin sesión.');
      // El tope mide lo que viaja: con cifrado E2E, el sobre cifrado.
      if (stateBytes(state) > MAX_CLOUD_BYTES)
        throw new Error('Tus datos pasan del límite de 5 MB de la nube: exporta una copia y avisa a quien administra el proyecto. Lo de este aparato no se ha tocado.');
      const race = () => { const e = /** @type {SyncError} */ (new Error('La nube cambió mientras sincronizabas.')); e.code = 'AINE_SYNC_RACE'; return e; };
      // updated_at lo pone el servidor (trigger en schema.sql, Fase
      // 3.1): el cliente ya no manda su reloj y usa la marca devuelta
      // como base exacta del siguiente PATCH condicional.
      const stampOf = rows => {
        const raw = Array.isArray(rows) ? rows[0]?.updated_at : null;
        return raw ? { updatedAt: Date.parse(raw) || updatedAt, updatedAtRaw: raw }
          : { updatedAt, updatedAtRaw: new Date(updatedAt).toISOString() };
      };
      if (expectedUpdatedAtRaw === null) { // no había fila: insertar, no fusionar
        try {
          const rows = await authed('/rest/v1/aine_data', {
            method: 'POST', headers: { Prefer: 'return=representation' },
            body: { user_id: session.user.id, data: state },
          });
          return stampOf(rows);
        } catch (e) { if (e.status === 409) throw race(); throw e; }
      }
      const rows = await authed(
        `/rest/v1/aine_data?user_id=eq.${encodeURIComponent(session.user.id)}` +
        `&updated_at=eq.${encodeURIComponent(expectedUpdatedAtRaw)}`, {
          method: 'PATCH', headers: { Prefer: 'return=representation' },
          body: { data: state },
        });
      if (!Array.isArray(rows) || !rows.length) throw race();
      return stampOf(rows);
    },
  };
}
