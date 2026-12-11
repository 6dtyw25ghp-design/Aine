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
  (Array.isArray(st.accounts) && st.accounts.some(a => a.openingCents || a.confirmed)));

// Decisión pura de sincronización. Tiempos en ms epoch (0 = desconocido).
// - Sin nube y con datos locales: subir. Sin datos locales y con nube: bajar.
// - Nube más nueva que lo local: bajar (con copia automática previa si hay
//   cambios locales sin subir o marcas desconocidas: conflicto).
// - Local más nuevo o cambios pendientes sin nube más nueva: subir.
export function decideSync({ localHasData, cloudHasData, localUpdatedAt = 0,
  cloudUpdatedAt = 0, lastSyncedAt = 0, dirty = false }) {
  if (!cloudHasData) return localHasData ? 'upload' : 'none';
  if (!localHasData) return 'download';
  if (cloudUpdatedAt > localUpdatedAt)
    return (dirty || !lastSyncedAt) ? 'conflict-download' : 'download';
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
    });
    const text = await res.text().catch(() => '');
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* respuesta no JSON */ }
    if (!res.ok) {
      const e = new Error(errMsg(data, `Error ${res.status}`));
      e.status = res.status;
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

  async function refresh() {
    if (!session?.refresh_token) throw new Error('Sesión caducada: vuelve a entrar.');
    try {
      const data = await request('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', body: { refresh_token: session.refresh_token },
      });
      const s = sessionFrom(data);
      if (!s?.user?.id) throw new Error('Sesión caducada: vuelve a entrar.');
      s.user.email ||= session.user.email;
      saveSession(s);
      return s;
    } catch (e) {
      if (e.status === 400 || e.status === 401) saveSession(null);
      throw e;
    }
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
    async signOut() {
      const t = session?.access_token;
      saveSession(null);
      if (t) {
        try { await request('/auth/v1/logout', { method: 'POST', token: t }); }
        catch { /* la sesión local ya está cerrada */ }
      }
    },
    async fetchCloud() {
      const rows = await authed(
        `/rest/v1/aine_data?user_id=eq.${encodeURIComponent(session.user.id)}&select=data,updated_at`);
      const row = Array.isArray(rows) ? rows[0] : null;
      if (!row) return null;
      return { data: row.data, updatedAt: Date.parse(row.updated_at) || 0 };
    },
    async pushCloud(state, updatedAt = now()) {
      const iso = new Date(updatedAt).toISOString();
      await authed('/rest/v1/aine_data?on_conflict=user_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: { user_id: session.user.id, data: state, updated_at: iso },
      });
      return updatedAt;
    },
  };
}
