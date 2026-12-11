// Sincronización con Supabase (Auth + PostgREST) sin SDK externo.
// La clave publishable es pública por diseño: la seguridad la ponen las
// políticas RLS de la tabla aine_data (cada usuario solo ve su fila).
export const SUPABASE_URL = 'https://maektudgytoaygyetsoj.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_JeclZ279ShUS7SySpeRhUw_1gKyCE7c';
export const SESSION_KEY = 'aine-supabase-session-v1';
export const SYNC_META_KEY = 'aine-sync-meta-v1';

export const hasData = st => !!st && (st.onboarded === true ||
  ['movements', 'bote', 'shifts', 'recurring', 'scheduled', 'hora']
    .some(k => Array.isArray(st[k]) && st[k].length > 0) ||
  (Array.isArray(st.accounts) && (st.accounts.length > 2 ||
    st.accounts.some(a => a.openingCents || a.confirmed))) ||
  !!(st.settings && (st.settings.salaryCents || st.settings.municipality ||
    (st.settings.budgets && ['gasto','ingreso'].some(k =>
      st.settings.budgets[k] && Object.keys(st.settings.budgets[k]).length)) ||
    (st.settings.vacationDays && st.settings.vacationDays !== 49) ||
    (st.settings.workdayMinutes && st.settings.workdayMinutes !== 480) ||
    (st.settings.localHolidays && Object.keys(st.settings.localHolidays).length))) ||
  !!(st.categories && ['gasto', 'ingreso'].some(k =>
    Array.isArray(st.categories[k]) && (st.categories[k].length > 8 ||
      st.categories[k].some(c => !['Comida','Transporte','Casa','Ocio','Salud','Compras','Suscripciones','Otros','Nómina','Otros ingresos'].includes(c))))));

// Decisión pura de sincronización. Tiempos en ms epoch (0 = desconocido).
// - Sin nube y con datos locales: subir. Sin datos locales y con nube: bajar.
// - Nube más nueva que lo local: bajar (con copia automática previa si hay
//   cambios locales sin subir o marcas desconocidas: conflicto).
// - Local más nuevo o cambios pendientes sin nube más nueva: subir.
export function decideSync({ localHasData, cloudHasData, localUpdatedAt = 0,
  cloudUpdatedAt = 0, lastSyncedAt = 0, dirty = false, now = Date.now() }) {
  if (!cloudHasData) return localHasData ? 'upload' : 'none';
  if (!localHasData) return 'download';
  // Reloj adelantado en otro aparato: la marca futura no puede bloquear
  // para siempre las ediciones de aquí; gana lo local guardando la nube.
  if (dirty && cloudUpdatedAt > now + 300000) return 'conflict-upload';
  if (cloudUpdatedAt > localUpdatedAt)
    return (dirty || !lastSyncedAt) ? 'conflict-download' : 'download';
  // Ambos editaron desde la última sincronización (o no hay base común):
  // conflicto también si lo local es más nuevo; no pisar en silencio.
  if (dirty && (cloudUpdatedAt > lastSyncedAt || !lastSyncedAt)) return 'conflict-upload';
  if (dirty || localUpdatedAt > cloudUpdatedAt) return 'upload';
  return 'none';
}

const errMsg = (body, fallback) =>
  body?.msg || body?.message || body?.error_description || body?.error || fallback;

export function createSyncClient({ fetchFn = (...a) => fetch(...a),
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

  const saveSession = s => {
    session = s;
    if (s) store.set(SESSION_KEY, JSON.stringify(s)); else store.del(SESSION_KEY);
  };
  const saveMeta = () => store.set(SYNC_META_KEY, JSON.stringify(meta));

  async function request(path, { method = 'GET', body, token, headers: extra } = {}) {
    const headers = { apikey: key, 'Content-Type': 'application/json', ...extra };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetchFn(url + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      signal: typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined,
    });
    const text = await res.text().catch(() => '');
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* respuesta no JSON */ }
    if (!res.ok) {
      const e = new Error(errMsg(data, `Error ${res.status}`));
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
      if (stored?.access_token && stored?.user?.id &&
          stored.refresh_token && stored.refresh_token !== session?.refresh_token) {
        session = stored;
        if (session.expires_at - now() >= 60000) return session;
      }
      if (!session?.refresh_token) throw new Error('Sesión caducada: vuelve a entrar.');
      const usedRefresh = session.refresh_token;
      try {
        const data = await request('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST', body: { refresh_token: usedRefresh },
        });
        const s = sessionFrom(data);
        if (!s?.user?.id) throw new Error('Sesión caducada: vuelve a entrar.');
        s.user.email ||= session.user.email;
        saveSession(s);
        return s;
      } catch (e) {
        if (e.status === 400 || e.status === 401) {
          const cur = readJSON(SESSION_KEY);
          if (!cur || cur.refresh_token === usedRefresh) saveSession(null);
          else if (cur.access_token && cur.user?.id) { session = cur; return session; }
        }
        throw e;
      }
    })().finally(() => { refreshInFlight = null; });
    return refreshInFlight;
  }
  async function token() {
    if (!session) throw new Error('Sin sesión.');
    if (session.expires_at - now() < 60_000) await refresh();
    return session.access_token;
  }
  // Petición autenticada con un reintento tras refrescar si da 401.
  async function authed(path, opts = {}) {
    try { return await request(path, { ...opts, token: await token() }); }
    catch (e) {
      if (e.status !== 401 || !session?.refresh_token) throw e;
      await refresh();
      return request(path, { ...opts, token: session.access_token });
    }
  }

  return {
    get session() { return session; },
    get meta() { return meta; },
    setMeta(patch) { meta = { ...meta, ...patch }; saveMeta(); },
    async signUp(email, password) {
      const data = await request('/auth/v1/signup', {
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
      await authed('/auth/v1/user', { method: 'PUT', body: { password } });
    },
    async deleteCloud() {
      if (!session?.user?.id) throw new Error('Sin sesión.');
      await authed(
        `/rest/v1/aine_data?user_id=eq.${encodeURIComponent(session.user.id)}`,
        { method: 'DELETE', headers: { Prefer: 'return=minimal' } });
    },
    async signOut() {
      const t = session?.access_token;
      saveSession(null);
      if (t) {
        try { await request('/auth/v1/logout', { method: 'POST', token: t }); }
        catch { /* la sesión local ya está cerrada */ }
      }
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
    async pushCloud(state, updatedAt = now(), expectedUpdatedAtRaw = undefined) {
      if (!session?.user?.id) throw new Error('Sin sesión.');
      const iso = new Date(updatedAt).toISOString();
      const race = () => { const e = new Error('La nube cambió mientras sincronizabas.'); e.code = 'AINE_SYNC_RACE'; return e; };
      if (expectedUpdatedAtRaw === undefined) { // llamante antiguo: upsert
        await authed('/rest/v1/aine_data?on_conflict=user_id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: { user_id: session.user.id, data: state, updated_at: iso },
        });
        return updatedAt;
      }
      if (expectedUpdatedAtRaw === null) { // no había fila: insertar, no fusionar
        try {
          await authed('/rest/v1/aine_data', {
            method: 'POST', headers: { Prefer: 'return=minimal' },
            body: { user_id: session.user.id, data: state, updated_at: iso },
          });
        } catch (e) { if (e.status === 409) throw race(); throw e; }
        return updatedAt;
      }
      const rows = await authed(
        `/rest/v1/aine_data?user_id=eq.${encodeURIComponent(session.user.id)}` +
        `&updated_at=eq.${encodeURIComponent(expectedUpdatedAtRaw)}`, {
          method: 'PATCH', headers: { Prefer: 'return=representation' },
          body: { data: state, updated_at: iso },
        });
      if (!Array.isArray(rows) || !rows.length) throw race();
      return updatedAt;
    },
  };
}
