import * as M from './model.js';
import { createSyncClient, decideSync, hasData } from './sync.js';

const $ = (sel, el = document) => el.querySelector(sel);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const STORE_KEY = 'aine-data-v1';
const PREF_KEY = 'aine-prefs-v1';
const LEGACY_STORE_KEY = 'argent-data-v1';
const LEGACY_PREF_KEY = 'argent-prefs-v1';

const safeGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
let corruptRaw = null;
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
      if (warnCorrupt && parsed && typeof parsed === 'object' &&
          (Number(parsed.version) > M.SCHEMA_VERSION ||
           Number(parsed.schemaVersion) > M.SCHEMA_VERSION) && !corruptRaw)
        corruptRaw = raw;
      return parsed;
    } catch { if (warnCorrupt && !corruptRaw) corruptRaw = raw; /* prueba la siguiente clave */ }
  }
  return null;
};
let state = M.normalizeState(loadJSON([STORE_KEY, LEGACY_STORE_KEY]));
let corruptBackupKey = null;
let corruptDecisionPending = !!corruptRaw;
if (corruptRaw) {
  // Respaldo con marca de tiempo y sin sobrescribir ninguno anterior: si ya
  // existe un respaldo con este mismo texto, se reutiliza esa clave.
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith('aine-corrupt-backup') && localStorage.getItem(k) === corruptRaw) corruptBackupKey = k;
    }
    if (!corruptBackupKey) {
      corruptBackupKey = `aine-corrupt-backup-${new Date().toISOString().replace(/[:.]/g, '-')}`;
      localStorage.setItem(corruptBackupKey, corruptRaw);
    }
  } catch { /* sin sitio ni para el respaldo: el aviso lo dirá */ }
}
// Un estado futuro o parcial se conserva en crudo (corruptRaw bloquea el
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

// ---------- Cuenta y sincronización (Supabase, opcional) ----------
// Sin cuenta, Áine sigue siendo local como siempre. Con cuenta, cada
// guardado sube con debounce; sin conexión queda en cola y reintenta.
const syncClient = createSyncClient();
let syncStatus = syncClient.session ? 'idle' : 'local'; // local|idle|syncing|pending|offline|error
let syncTimer = null, syncRetryMs = 5000, syncRunning = false, syncQueued = false;
let suppressSyncMark = false;
const syncMeta = () => syncClient.meta || {};
function markLocalChange() {
  if (suppressSyncMark) return;
  syncClient.setMeta({ localUpdatedAt: Date.now(), dirty: true });
  if (syncClient.session) { syncStatus = 'pending'; scheduleSync(1500); }
}
function scheduleSync(delay = 1500) {
  if (!syncClient.session) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(() => runSync('auto'), delay);
}
const syncErrorText = e =>
  e?.status === 404 || /aine_data|schema cache|relation/i.test(e?.message || '')
    ? 'Falta crear la tabla en Supabase: pega el SQL de Áine en SQL Editor y vuelve a intentarlo.'
    : /failed to fetch|network|load failed/i.test(e?.message || '')
      ? 'Sin conexión: tus cambios quedan en cola y subirán solos.'
      : (e?.message || 'No se pudo sincronizar.');
async function runSync(reason = 'auto') {
  if (!syncClient.session || corruptDecisionPending) return;
  if (syncRunning) { syncQueued = true; return; }
  syncRunning = true;
  syncStatus = 'syncing';
  if (tab === 'ajustes' && !$('.sheet')) render();
  try {
    const userId = syncClient.session.user.id;
    let meta = syncMeta();
    if (meta.userId && meta.userId !== userId) {
      // Otra cuenta en este aparato: lo local no se da por suyo; manda la
      // nube (con copia automática previa) y solo si está vacía se sube.
      syncClient.setMeta({ userId, localUpdatedAt: 0, lastSyncedAt: 0, dirty: false });
      meta = syncMeta();
    }
    const cloud = await syncClient.fetchCloud();
    const decision = decideSync({
      localHasData: hasData(state), cloudHasData: !!cloud && hasData(cloud.data),
      localUpdatedAt: Number(meta.localUpdatedAt) || 0,
      cloudUpdatedAt: cloud?.updatedAt || 0,
      lastSyncedAt: Number(meta.lastSyncedAt) || 0, dirty: !!meta.dirty,
    });
    if (decision === 'upload') {
      const at = Math.max(Number(meta.localUpdatedAt) || 0, Date.now());
      await syncClient.pushCloud(state, at);
      const stillDirty = (Number(syncMeta().localUpdatedAt) || 0) > at;
      syncClient.setMeta({ userId, lastSyncedAt: at, dirty: stillDirty });
      if (stillDirty) scheduleSync(800);
    } else if (decision === 'download' || decision === 'conflict-download') {
      // Validar antes de tocar nada; copia automática de lo local primero.
      const next = M.importBackup(JSON.stringify(
        { app: 'Áine', version: M.SCHEMA_VERSION, schemaVersion: M.SCHEMA_VERSION, data: cloud.data }));
      if (hasData(state)) {
        try { localStorage.setItem('aine-auto-backup', M.exportBackup(state)); }
        catch { throw new Error('No se pudo guardar la copia automática previa: no se ha sobrescrito nada.'); }
      }
      const before = JSON.stringify(state);
      state = ensureStateShape(next);
      suppressSyncMark = true;
      const ok = save();
      suppressSyncMark = false;
      if (!ok) { state = ensureStateShape(M.normalizeState(JSON.parse(before))); throw new Error('No se pudo guardar lo descargado.'); }
      undoStack = [];
      syncClient.setMeta({ userId, localUpdatedAt: cloud.updatedAt,
        lastSyncedAt: cloud.updatedAt, dirty: false });
      skipTypedOnce = true;
      toast(decision === 'conflict-download'
        ? 'Había cambios más nuevos en la nube y mandan ellos. Lo de este aparato quedó en la copia automática previa (Ajustes).'
        : 'Datos descargados de tu cuenta.', null, { duration: 7000 });
      announce('Datos sincronizados desde tu cuenta.');
      render();
    } else {
      syncClient.setMeta({ userId, lastSyncedAt: Math.max(Number(meta.lastSyncedAt) || 0, cloud?.updatedAt || 0) });
    }
    syncStatus = syncMeta().dirty ? 'pending' : 'idle';
    syncRetryMs = 5000;
    if (reason === 'manual' && decision === 'none') toast('Ya estaba todo sincronizado.');
    if (reason === 'manual' && decision === 'upload') toast('Datos subidos a tu cuenta.');
  } catch (e) {
    syncStatus = /failed to fetch|network|load failed/i.test(e?.message || '') ? 'offline' : 'error';
    if (reason === 'manual' || reason === 'auth') toast(syncErrorText(e), null, { duration: 7000 });
    // Cola: reintento con espera creciente mientras haya sesión.
    scheduleSync(syncRetryMs);
    syncRetryMs = Math.min(syncRetryMs * 3, 60000);
  } finally {
    syncRunning = false;
    if (tab === 'ajustes' && !$('.sheet')) render();
    if (syncQueued) { syncQueued = false; scheduleSync(300); }
  }
}
function openAuthSheet(mode = 'in') {
  const signup = mode === 'up';
  openSheet(`<h2>${signup ? 'Crear tu cuenta' : 'Entrar en tu cuenta'}</h2>
    <p class="muted">Con cuenta, tus datos se guardan también en la nube y Áine los
    sincroniza sola. Sin cuenta, todo sigue solo en este dispositivo.</p>
    ${field('Correo', `<input id="auth-email" type="email" autocomplete="email" inputmode="email" placeholder="tu@correo.es">`)}
    ${field('Contraseña', `<input id="auth-pass" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="${signup ? 'Mínimo 6 caracteres' : 'Tu contraseña'}">`)}
    <p class="muted small" id="auth-error" role="alert" style="color:var(--danger,#e5484d)"></p>
    <button class="btn" id="auth-go">${signup ? 'Crear cuenta' : 'Entrar'}</button>
    <button class="btn secondary" id="auth-toggle" style="margin-top:10px">${signup ? 'Ya tengo cuenta: entrar' : 'No tengo cuenta: crearla'}</button>`, sheet => {
    $('#auth-toggle', sheet).onclick = () => openAuthSheet(signup ? 'in' : 'up');
    const go = async () => {
      const email = $('#auth-email', sheet).value.trim();
      const pass = $('#auth-pass', sheet).value;
      const err = $('#auth-error', sheet);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = 'Pon un correo válido.'; return; }
      if (pass.length < 6) { err.textContent = 'La contraseña necesita al menos 6 caracteres.'; return; }
      const btn = $('#auth-go', sheet);
      btn.disabled = true; btn.textContent = signup ? 'Creando…' : 'Entrando…';
      try {
        if (signup) {
          const r = await syncClient.signUp(email, pass);
          if (r.needsConfirmation) {
            closeSheet(); render();
            toast('Cuenta creada: confirma el correo que te hemos enviado y luego entra con tu contraseña.', null, { duration: 9000 });
            return;
          }
        } else await syncClient.signIn(email, pass);
        syncStatus = 'pending';
        closeSheet(); render();
        toast('Sesión iniciada. Sincronizando…');
        runSync('auth');
      } catch (e) {
        btn.disabled = false; btn.textContent = signup ? 'Crear cuenta' : 'Entrar';
        err.textContent = /invalid login|invalid credentials/i.test(e?.message || '')
          ? 'Correo o contraseña incorrectos.'
          : /already registered|already exists/i.test(e?.message || '')
            ? 'Ese correo ya tiene cuenta: entra con tu contraseña.'
            : /email not confirmed/i.test(e?.message || '')
              ? 'Falta confirmar el correo: mira tu bandeja de entrada.'
              : syncErrorText(e);
      }
    };
    $('#auth-go', sheet).onclick = go;
    $('#auth-pass', sheet).addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
  });
}
const syncStatusText = () => {
  const m = syncMeta();
  const when = m.lastSyncedAt
    ? new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(m.lastSyncedAt))
    : null;
  return syncStatus === 'syncing' ? 'Sincronizando…'
    : syncStatus === 'offline' ? 'Sin conexión: cambios en cola, subirán solos.'
    : syncStatus === 'error' ? 'No se pudo sincronizar: se reintentará solo.'
    : m.dirty ? 'Cambios pendientes de subir…'
    : when ? `Sincronizado · ${when}` : 'Conectado, aún sin sincronizar.';
};
// --- API del modelo con respaldo local (paridad antes/después de model.js) ---
const localHolidayEntries = () => {
  const lh = state.settings.localHolidays;
  if (Array.isArray(lh)) return lh.map(x => Array.isArray(x) ? [x[0], x[1]] : [x?.date, x?.name]).filter(([d, n]) => d && n);
  if (lh && typeof lh === 'object') return Object.entries(lh).filter(([d, n]) => d && n);
  return [];
};
const holidayName = date => {
  // Con el modelo nuevo su respuesta manda, incluido null (festivo suprimido
  // por un local con nombre vacío): no resucitarlo con el respaldo.
  if (M.holidayName) { try { return M.holidayName(date, state.settings) || null; } catch { /* respaldo */ } }
  return localHolidayEntries().find(([d]) => d === date)?.[1] || M.HOLIDAYS_2027?.[date] || null;
};
const holidaysForYear = year => {
  if (M.holidaysForYear) {
    try {
      const r = M.holidaysForYear(year, state.settings);
      const entries = Array.isArray(r)
        ? r.map(x => Array.isArray(x) ? [x[0], x[1]] : [x?.date, x?.name])
        : Object.entries(r || {});
      return entries.filter(([d, n]) => d && n).sort((a, b) => a[0].localeCompare(b[0]));
    } catch { /* respaldo */ }
  }
  const map = new Map(Object.entries(M.HOLIDAYS_2027 || {}).filter(([d]) => d.startsWith(String(year))));
  for (const [d, n] of localHolidayEntries()) if (d.startsWith(String(year))) map.set(d, n);
  return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]));
};
const holidayYearsLoaded = () => {
  const y = M.HOLIDAY_YEARS_LOADED;
  if (Array.isArray(y)) return y.map(Number);
  if (y && typeof y === 'object') return Object.keys(y).map(Number);
  return [2027];
};
const vacMode = () => ['naturales', 'calendar', 'naturales'.toString()].includes(state.settings.vacationCountMode) ? 'naturales' : 'laborables';
const vacUsedCount = year => {
  try { const n = M.vacUsedCount?.(state, year); if (Number.isFinite(n)) return n; } catch { /* respaldo */ }
  return state.shifts.filter(x => x.type === 'vacaciones' && x.date.startsWith(String(year))
    && (vacMode() === 'naturales' || (![0, 6].includes(new Date(x.date + 'T12:00:00').getDay()) && !holidayName(x.date)))).length;
};
const categorySummaryRows = (period, kind) => {
  try {
    const r = M.categorySummary?.(state, period, kind);
    if (r) {
      const rows = Array.isArray(r) ? r : Object.entries(r).map(([category, v]) =>
        typeof v === 'object' ? { category, ...v } : { category, totalCents: v });
      return rows.map(x => ({ category: x.category || x.name || 'Otros',
        totalCents: x.totalCents ?? x.amountCents ?? x.cents ?? 0, count: x.count ?? x.movements ?? null }))
        .filter(x => x.totalCents > 0).sort((a, b) => b.totalCents - a.totalCents);
    }
  } catch { /* respaldo */ }
  const map = new Map();
  for (const m of state.movements)
    if (m.kind === kind && M.monthKey(m.date) === period) {
      const cur = map.get(m.category) || { category: m.category, totalCents: 0, count: 0 };
      cur.totalCents += m.amountCents; cur.count++; map.set(m.category, cur);
    }
  return [...map.values()].sort((a, b) => b.totalCents - a.totalCents);
};
const renameCategoryEverywhere = (kind, oldName, newName) => {
  if (M.renameCategory) { M.renameCategory(state, kind, oldName, newName); return; }
  state.categories = M.normalizeCategories(state.categories);
  state.categories[kind] = state.categories[kind].map(c => c === oldName ? newName : c);
  for (const m of state.movements) if (m.kind === kind && m.category === oldName) m.category = newName;
  for (const r of [...state.recurring, ...state.scheduled]) if ((r.kind || 'gasto') === kind && r.category === oldName) r.category = newName;
};
const deleteCategoryReassignEverywhere = (kind, name, target) => {
  if (M.deleteCategoryReassign) { M.deleteCategoryReassign(state, kind, name, target); return; }
  state.categories = M.normalizeCategories(state.categories);
  state.categories[kind] = state.categories[kind].filter(c => c !== name);
  if (!state.categories[kind].includes(target)) state.categories[kind].push(target);
  for (const m of state.movements) if (m.kind === kind && m.category === name) m.category = target;
  for (const r of [...state.recurring, ...state.scheduled]) if ((r.kind || 'gasto') === kind && r.category === name) r.category = target;
};
const recurringStart = rec =>
  // Ancla del ciclo everyMonths; recurringStartPeriod es el suelo de vencidos.
  (rec.anchorPeriod || rec.createdAt || Object.keys(rec.paidPeriods || {}).sort()[0] || today()).slice(0, 7);
const monthsBetween = (a, b) => {
  const [ay, am] = a.split('-').map(Number), [by, bm] = b.split('-').map(Number);
  return (by - ay) * 12 + (bm - am);
};
const freqLabel = rec => {
  const n = Math.max(1, Number(rec.everyMonths) || 1);
  return n === 1 ? `Día ${rec.day} de cada mes` : `Día ${rec.day} cada ${n} meses`;
};
let prefs = loadJSON([PREF_KEY, LEGACY_PREF_KEY], { warnCorrupt: false }) || {};
if (!prefs || typeof prefs !== 'object' || Array.isArray(prefs)) prefs = {};
if (!['hoy','calendario','finanzas','ajustes'].includes(prefs.tab)) prefs.tab = 'hoy';
if (!['mes','semana'].includes(prefs.calView)) prefs.calView = 'mes';
let tab = prefs.tab || 'hoy';
let calView = prefs.calView || 'mes';
let calMonth = M.todayStr().slice(0, 7);
let calWeekBase = null; // lunes de la semana mostrada (navegable)
let horaShow = 8;
let finCatKind = 'gasto';
let finMonth = M.todayStr().slice(0, 7);
let chartSel = null;
let undoStack = [];
let lastPillIdx = null; // cápsula: desde dónde viene el muelle
let lastPillX = null;   // posición exacta al soltar el arrastre
let prevTabIdx = null;  // dirección de la transición entre pestañas
let monthSlide = 0;     // -1/1 al cambiar de mes deslizando o con flechas
let dayRefreshPending = false;
let skipTypedOnce = false; // importar/deshacer: no resucitar valores tecleados

const save = () => {
  if (corruptDecisionPending) {
    // Nada se sobrescribe hasta que Adri decida qué hacer con el texto dañado.
    setTimeout(() => toast('Tus datos guardados están dañados: decide en el aviso de Hoy o en Ajustes antes de guardar cambios.'), 0);
    return false;
  }
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state));
    localStorage.removeItem(LEGACY_STORE_KEY);
    markLocalChange();
    return true;
  } catch {
    // Avisar siempre: si un guardado anterior falló y otro salió bien, un
    // fallo nuevo no puede quedar en silencio.
    setTimeout(() => toast('No se ha podido guardar: almacenamiento lleno o no disponible.'), 0);
    return false;
  }
};
const savePrefs = () => { try { localStorage.setItem(PREF_KEY, JSON.stringify({ tab, calView, calcOpen: prefs.calcOpen })); localStorage.removeItem(LEGACY_PREF_KEY); } catch { /* preferencias no críticas */ } };
const vibrate = () => { if (state.settings.vibration && navigator.vibrate) navigator.vibrate(10); };
const today = () => M.todayStr();
const fmtDate = (s, opts = { weekday: 'short', day: 'numeric', month: 'short' }) => {
  const d = new Date(s + 'T12:00:00');
  return Number.isNaN(d.getTime()) ? String(s) : new Intl.DateTimeFormat('es-ES', opts).format(d);
};
const monthName = period => {
  const d = new Date(period + '-15T12:00:00');
  return Number.isNaN(d.getTime()) ? String(period)
    : new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' }).format(d);
};
// Navegación de meses dentro de años representables: ni 0000 ni 10000.
const clampPeriod = period =>
  !/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || period < '0001-01' ? '0001-01'
  : period > '9999-12' ? '9999-12' : period;
const shiftPeriod = (period, dir) => clampPeriod(dir > 0 ? M.nextPeriod(period) : M.prevPeriod(period));
const capFirst = text => { const t = String(text ?? ''); return t ? t[0].toLocaleUpperCase('es-ES') + t.slice(1) : t; };
const fmtSignedEUR = (cents, sign) => cents ? `${sign}${M.fmtEUR(Math.abs(cents))}` : M.fmtEUR(0);
const dias = n => `${n} ${n === 1 ? 'día' : 'días'}`;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
// Posición visual actual (a mitad de una animación/transición), para
// re-agarrar un gesto sin salto a la posición destino.
const currentTranslate = el => {
  try { const m = new DOMMatrixReadOnly(getComputedStyle(el).transform); return { x: m.e, y: m.f }; }
  catch { return { x: 0, y: 0 }; }
};
let suppressClickUntil = 0; // tras un swipe, el click fantasma no abre nada
const announce = msg => { const a = $('#announcer'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = msg; }, 30); } };
const scrollTopSmooth = () => window.scrollTo({ top: 0, behavior: reducedMotion() ? 'instant' : 'smooth' });
const ICON_PATHS = {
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
  trisquel: '<path d="M12 12c0-2.2 1.8-4 4-4a4 4 0 1 1-4 4Z"/><path d="M12 12c1.9 1.1 2.5 3.5 1.4 5.4a4 4 0 1 1-1.4-5.4Z"/><path d="M12 12c-1.9 1.1-4.3.5-5.4-1.4a4 4 0 1 1 5.4 1.4Z"/>',
};
const icon = name => `<svg class="svg-ico" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${ICON_PATHS[name] || ''}</svg>`;

function applyTheme() {
  const pref = state.settings.theme || 'dark';
  const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]').content = dark ? '#000000' : '#f2f2f7';
}
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

function toast(msg, undo, opts = {}) {
  const root = $('#toast-root');
  const label = opts.actionLabel || 'Deshacer';
  root.innerHTML = `<div class="toast"><span style="flex:1">${esc(msg)}</span>${undo ? `<button id="toast-undo">${esc(label)}</button>` : ''}</div>`;
  const node = root.firstChild;
  if (undo) $('#toast-undo').onclick = () => {
    chainToken++; skipTypedOnce = true;
    if ($('.sheet') && !opts.keepSheet) closeSheet(false, true);
    if (!undo()) { root.innerHTML = ''; if (!opts.noRender) render(); }
  };
  else if (!opts.keepUndo) undoStack = [];
  // 8 s con deshacer, pausable al tocar/mantener el dedo o con el foco dentro.
  let remaining = opts.duration ?? (undo ? 7000 : 4000);
  let timer = null, startedAt = 0, paused = false;
  const expire = () => {
    if (root.firstChild !== node) return;
    if (undo && !opts.keepUndo) undoStack = [];
    node.classList.add('leaving');
    setTimeout(() => { if (root.firstChild === node) root.innerHTML = ''; }, reducedMotion() ? 0 : 260);
  };
  const arm = () => { startedAt = Date.now(); timer = setTimeout(expire, remaining); };
  const pause = () => {
    if (paused || root.firstChild !== node) return;
    paused = true; clearTimeout(timer);
    remaining = Math.max(1200, remaining - (Date.now() - startedAt));
  };
  const resume = () => { if (!paused) return; paused = false; arm(); };
  node.addEventListener('pointerdown', pause);
  node.addEventListener('pointerup', resume);
  node.addEventListener('pointercancel', resume);
  node.addEventListener('mouseenter', pause);
  node.addEventListener('mouseleave', resume);
  node.addEventListener('focusin', pause);
  node.addEventListener('focusout', resume);
  arm();
}
function snapshot() { return JSON.stringify(state); }
// Deshacer en cadena: cada acción apila su estado previo y «Deshacer»
// retrocede de una en una, en vez de perder la anterior al hacer otra cosa.
function showUndo() {
  const top = undoStack[undoStack.length - 1];
  if (!top) return;
  toast(top.msg, () => {
    const current = snapshot();
    state = JSON.parse(top.before);
    if (!save()) { // sin sitio: memoria y disco deben decir lo mismo
      state = JSON.parse(current); render(); return false;
    }
    undoStack.pop(); render();
    if (undoStack.length) { showUndo(); return true; }
    return false;
  });
}
function pushUndo(msg, before) {
  undoStack.push({ msg, before });
  if (undoStack.length > 20) undoStack.shift();
  showUndo();
}
function withUndo(msg, fn) {
  const before = snapshot();
  try { fn(); } catch (err) { state = JSON.parse(before); throw err; }
  if (!save()) { state = JSON.parse(before); render(); return; }
  vibrate(); render();
  pushUndo(msg, before);
}

// ---------- Hojas ----------
let sheetCleanup = null;
let chainToken = 0; // cancela encadenados si el usuario sale a mitad
let sheetHistoryOpen = false; // una sola entrada de historial por cadena de hojas
const syncPressed = root => root.querySelectorAll(
  '.segmented button,.chip[data-type],.chip[data-method],.quick-amounts button[data-quick],[data-hora-quick]')
  .forEach(b => b.setAttribute('aria-pressed', String(b.classList.contains('active'))));
function openSheet(html, onMount, opts = {}) {
  chainToken++; // abrir otra hoja cancela un encadenado pendiente
  if (sheetClosing) { clearTimeout(sheetClosing); sheetClosing = null; } // que el cierre anterior no borre esta hoja
  closeSheet(false, true, true); // reutiliza la entrada de historial, no apila otra
  const root = $('#sheet-root');
  let body = html, head = '';
  const m = html.match(/^\s*<h2>([\s\S]*?)<\/h2>/);
  if (m && !opts.context) {
    body = html.slice(m[0].length);
    head = `<div class="sheet-head"><h2>${m[1]}</h2>
      <button type="button" class="sheet-close" data-sheet-close aria-label="Cerrar">${icon('x')}</button></div>`;
    head = head.replace('<h2>', '<h2 tabindex="-1">');
  }
  document.body.classList.add('sheet-open');
  // Fondo inerte de verdad: VoiceOver/teclado no pasean por detrás de la hoja.
  for (const el of [$('#app'), $('#tabbar'), $('#compact-bar')]) if (el) el.inert = true;
  const sheetLabel = opts.label || (m && !opts.context
    ? m[1].replace(/<[^>]+>/g, '').replace(/&(amp|lt|gt|quot|#39);/g,
        (x, e) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[e]))
    : 'Menú');
  root.innerHTML = `<div class="scrim"></div><section class="sheet${opts.context ? ' context' : ''}" role="dialog" aria-modal="true" aria-label="${esc(sheetLabel)}"><div class="grab"></div>${head}${body}</section>`;
  $('.scrim', root).onclick = () => closeSheet();
  $('.scrim', root).addEventListener('touchmove', e => e.preventDefault(), { passive: false });
  const closeBtn = $('[data-sheet-close]', root);
  if (closeBtn) closeBtn.onclick = () => closeSheet();
  // Pie con divisor: envuelve el botón principal final si va suelto en la hoja.
  const sheetEl = $('.sheet', root);
  const primaries = [...sheetEl.children].filter(el => el.classList?.contains('btn') && !el.classList.contains('secondary') && !el.classList.contains('danger'));
  const lastBtn = primaries[primaries.length - 1];
  // Solo es pie si tras el principal solo quedan botones (borrar/cancelar):
  // si hay campos o menú debajo (Ajustar cuenta, día con confirmar), el
  // divisor a mitad de hoja cortaba el contenido en dos.
  const trailing = [];
  if (lastBtn && !opts.context) {
    let el = lastBtn.nextElementSibling;
    while (el && el.classList?.contains('btn')) { trailing.push(el); el = el.nextElementSibling; }
    if (!el) {
      const foot = document.createElement('div');
      foot.className = 'sheet-foot';
      lastBtn.replaceWith(foot); foot.appendChild(lastBtn);
      trailing.forEach(b => foot.appendChild(b));
      lastBtn.style.marginTop = '0';
    }
  }
  const prevFocus = document.activeElement;
  const returnDesc = prevFocus?.dataset?.action
    ? Object.fromEntries(['action', 'id', 'date', 'period', 'type', 'c', 'v']
        .filter(k => prevFocus.dataset[k] !== undefined).map(k => [k, prevFocus.dataset[k]]))
    : prevFocus?.dataset?.tab ? { tab: prevFocus.dataset.tab }
    : prevFocus?.id ? { id: prevFocus.id } : null;
  // Foco inicial: buscador si lo hay; en menús, la primera opción; en el resto
  // el título (anuncia la hoja sin abrir el teclado del sistema de golpe).
  const first = opts.context ? $('.sheet .menu-item', root)
    : ($('.sheet .search-input', root) || $('.sheet-head h2', root) || $('.sheet button', root));
  setTimeout(() => {
    // Si el usuario ya tocó un campo, no robarle el foco al título.
    if (!sheetEl.contains(document.activeElement)) first?.focus({ preventScroll: true });
  }, 60);
  if (!sheetHistoryOpen) { history.pushState({ aineSheet: true }, ''); sheetHistoryOpen = true; }
  sheetCleanup = () => {
    // Guardar repinta la página y el nodo de origen muere: se busca su
    // equivalente nuevo (la celda del día, la fila…) en vez de caer a la barra.
    let back = prevFocus?.isConnected ? prevFocus : null;
    if (!back && returnDesc?.action) {
      const sel = Object.entries(returnDesc)
        .map(([k, v]) => `[data-${k}="${String(v).replace(/["\\]/g, '\\$&')}"]`).join('');
      back = $('#app')?.querySelector(sel) || document.querySelector(sel);
    }
    if (!back && returnDesc?.tab) back = $(`#tabbar [data-tab="${returnDesc.tab}"]`);
    if (!back && returnDesc?.id) back = document.getElementById(returnDesc.id);
    if (!back && returnDesc) { back = $('header.top h1'); if (back) back.tabIndex = -1; }
    (back || $('#tabbar .tab.active'))?.focus?.({ preventScroll: true });
  };
  sheetEl.querySelectorAll('.btn').forEach(b => b.addEventListener('click', ev => {
    if (b.dataset.busy) { ev.preventDefault(); ev.stopImmediatePropagation(); return; }
    b.dataset.busy = '1'; setTimeout(() => delete b.dataset.busy, 600);
  }, true));
  // Arrastrar la hoja hacia abajo para cerrar, como iOS.
  const grabZone = sheetEl.querySelector('.grab')?.parentElement === sheetEl ? sheetEl : null;
  if (grabZone) {
    let sy = 0, dy = 0, baseDy = 0, draggingSheet = false, dragT = 0, dragVel = 0, lastY = 0, dragId = null, captured = false;
    sheetEl.addEventListener('pointerdown', e => {
      if (draggingSheet || e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (sheetEl.scrollTop > 0) return;
      // En el menú contextual se arrastra desde cualquier punto (como el
      // action sheet de iOS); en hojas normales, desde el asa/cabecera.
      if (!opts.context && !e.target.closest('.grab,.sheet-head')) return;
      // Sin captura todavía: capturar aquí reasigna el click a la hoja y el
      // botón ✕ de la cabecera dejaría de responder al toque.
      baseDy = Math.max(0, currentTranslate(sheetEl).y);
      sy = e.clientY; dy = baseDy; draggingSheet = true; dragId = e.pointerId; captured = false;
      dragT = performance.now(); lastY = e.clientY; dragVel = 0;
    });
    sheetEl.addEventListener('pointermove', e => {
      if (!draggingSheet || e.pointerId !== dragId) return;
      if (!captured && Math.abs(e.clientY - sy) > 8) {
        captured = true;
        sheetEl.style.transition = 'none'; sheetEl.style.animation = 'none';
        try { sheetEl.setPointerCapture?.(e.pointerId); } catch { /* sin captura sigue */ }
      }
      const now = performance.now();
      if (now > dragT) dragVel = (e.clientY - lastY) / (now - dragT);
      dragT = now; lastY = e.clientY;
      dy = Math.max(0, baseDy + e.clientY - sy);
      if (!captured) return; // aún puede ser un toque: la hoja no se mueve
      sheetEl.style.transform = `translateY(${dy}px)`;
      sheetEl.style.opacity = String(Math.max(.55, 1 - dy / 700));
    });
    const endDrag = e => {
      if (!draggingSheet || (e.pointerId !== undefined && e.pointerId !== dragId)) return;
      draggingSheet = false; dragId = null;
      if (!captured) { // fue un toque (p. ej. ✕): sin rastro del gesto
        sheetEl.style.transform = ''; sheetEl.style.opacity = '';
        return;
      }
      const vel = performance.now() - dragT > 90 ? 0 : dragVel; // flick + pausa no cierra
      if (e.type !== 'pointercancel' && (dy > 110 || (dy > 45 && vel > 0.55))) {
        sheetEl.style.animation = 'none';
        const dur = reducedMotion() ? 0 : Math.max(170, Math.min(320, 300 - Math.max(0, vel) * 90));
        const anim = sheetEl.animate(
          [{ transform: `translateY(${dy}px)`, opacity: 1 },
           { transform: 'translateY(105%)', opacity: .85 }],
          { duration: dur, easing: 'cubic-bezier(.32,.72,0,1)', fill: 'forwards' });
        anim.onfinish = () => closeSheet(false, true);
        const scr = $('.scrim', root); if (scr) { scr.style.transition = 'opacity .24s ease'; scr.style.opacity = '0'; }
        return;
      }
      sheetEl.style.transition = 'transform .45s cubic-bezier(.34,1.25,.4,1),opacity .3s ease'; sheetEl.style.opacity = '';
      const scr2 = $('.scrim', root); if (scr2) scr2.style.opacity = '';
      sheetEl.style.transform = 'translateY(0)';
      setTimeout(() => { sheetEl.style.transition = ''; sheetEl.style.transform = ''; sheetEl.style.animation = ''; }, 480);
    };
    sheetEl.addEventListener('pointerup', endDrag);
    sheetEl.addEventListener('pointercancel', endDrag);
    sheetEl.addEventListener('lostpointercapture', e => { if (draggingSheet) endDrag({ type: 'pointercancel', pointerId: e.pointerId }); });
  }
  sheetEl.querySelectorAll('.segmented').forEach(seg => {
    const btns = [...seg.querySelectorAll('button')];
    const thumb = document.createElement('span');
    thumb.className = 'seg-thumb'; thumb.setAttribute('aria-hidden', 'true');
    seg.prepend(thumb);
    const placeThumb = animate => {
      const cur = btns.findIndex(b => b.classList.contains('active'));
      if (cur < 0) return;
      thumb.style.width = `calc((100% - 8px) / ${btns.length})`;
      if (!animate) thumb.style.transition = 'none';
      thumb.style.transform = `translateX(${cur * 100}%)`;
      if (!animate) requestAnimationFrame(() => { thumb.style.transition = ''; });
    };
    placeThumb(false);
    btns.forEach(b => b.addEventListener('click', () => {
      btns.forEach(x => x.classList.toggle('active', x === b));
      placeThumb(true);
    }));
  });
  labelGroups(sheetEl);
  bindSignButtons(sheetEl);
  onMount?.(sheetEl);
  syncPressed(sheetEl);
  sheetEl.addEventListener('click', () => setTimeout(() => syncPressed(sheetEl), 0));
}
let sheetClosing = null;
function closeSheet(fromPop = false, immediate = false, keepHistory = false) {
  if (fromPop) chainToken++; // atrás durante un encadenado: no reabrir
  const root = $('#sheet-root');
  if (!root.innerHTML) return;
  if (sheetClosing) { clearTimeout(sheetClosing); sheetClosing = null; }
  const finish = () => {
    sheetClosing = null;
    root.innerHTML = '';
    document.body.classList.remove('sheet-open');
    if (dayRefreshPending) { dayRefreshPending = false; render(); }
  };
  for (const el of [$('#app'), $('#tabbar'), $('#compact-bar')]) if (el) el.inert = false;
  sheetCleanup?.(); sheetCleanup = null;
  if (fromPop) sheetHistoryOpen = false;
  else if (!keepHistory && sheetHistoryOpen) { sheetHistoryOpen = false; history.back(); }
  const sheet = $('.sheet', root), scrim = $('.scrim', root);
  if (immediate || !sheet || reducedMotion()) { finish(); return; }
  sheet.classList.add('closing'); scrim?.classList.add('closing');
  sheetClosing = setTimeout(finish, 270);
}
// Un solo listener de historial: atrás cierra la hoja; si no hay hoja pero
// quedaba la entrada (encadenado a mitad), se limpia sin fantasma.
addEventListener('popstate', () => {
  chainToken++;
  if ($('#sheet-root').innerHTML) closeSheet(true);
  else sheetHistoryOpen = false;
});
function openSheetAfterClose(fn) {
  if ($('#sheet-root').innerHTML) chainSheet(fn); else fn();
}
// Encadenar hojas (menú -> formulario) reutilizando la entrada de historial.
function chainSheet(fn) {
  if (!$('#sheet-root').innerHTML) { fn(); return; }
  closeSheet(false, false, true);
  const my = ++chainToken;
  setTimeout(() => {
    if (my !== chainToken) return; // el usuario salió (atrás/Escape) a mitad
    chainToken++;
    fn();
    // Si la acción no abrió otra hoja (p. ej. borrar), se cierra la entrada
    // de historial en vez de dejarla huérfana para el botón atrás.
    if (!$('#sheet-root').innerHTML && sheetHistoryOpen) {
      sheetHistoryOpen = false; history.back();
    }
  }, reducedMotion() ? 0 : 285);
}
// Segmentados/chips: grupo con nombre para VoiceOver (la etiqueta visible
// del campo no se asocia sola a un div de botones).
function labelGroups(root) {
  root.querySelectorAll('.segmented,.chips').forEach(g => {
    if (g.getAttribute('aria-label')) return;
    const label = g.closest('.field')?.querySelector(':scope > label')?.textContent.trim()
      || g.closest('section')?.querySelector('h2')?.textContent.trim();
    g.setAttribute('role', 'group');
    if (label) g.setAttribute('aria-label', label);
  });
}
const signField = (label, id, attrs = '') => field(label,
  `<span class="suffix-wrap" style="display:block"><input id="${id}" inputmode="decimal" ${attrs}>` +
  `<button type="button" class="sign-btn" data-sign="${id}" aria-label="Cambiar el signo de ${label}">±</button></span>`);
const bindSignButtons = sheet => sheet.querySelectorAll('[data-sign]').forEach(b => b.onclick = () => {
  const input = document.getElementById(b.dataset.sign);
  if (!input) return;
  input.value = input.value.trim().startsWith('-') ? input.value.trim().slice(1) : '-' + input.value.trim();
  input.focus({ preventScroll: true });
});
const field = (label, inner) => {
  const id = inner.match(/id="([^"]+)"/)?.[1];
  return `<div class="field"><label${id ? ` for="${id}"` : ''}>${label}</label>${inner}</div>`;
};
const accountOptions = sel => state.accounts.map(a =>
  `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
const categoryOptions = (sel, kind = 'gasto') => {
  const cats = M.categoriesFor(state, kind);
  const list = sel && !cats.includes(sel) ? [sel, ...cats] : cats;
  return list.map(c => `<option ${c === sel ? 'selected' : ''}>${esc(c)}</option>`).join('');
};

// ---------- Teclado de importe (Bote, Movimiento, Cerrar el día) ----------
// Importe gigante + rápidos aprendidos + teclado propio, como Argent:
// sin teclado del sistema tapando la hoja y con cifras es-ES inmediatas.
const centsToText = cents => cents ? (cents / 100).toFixed(2).replace('.', ',') : '';
function amountKeypadHTML(prefix, { label = '', compact = false } = {}) {
  return `${label ? `<div class="field" style="margin-bottom:0"><label>${label}</label></div>` : ''}
    <div class="amount-display${compact ? ' compact' : ''}" role="status" aria-live="off" aria-label="Importe: 0 euros"><span class="amt" id="${prefix}-display" aria-hidden="true">0</span><span class="eur" aria-hidden="true">€</span></div>
    <div class="quick-amounts" id="${prefix}-quick" role="group" aria-label="Importes rápidos"></div>
    <div class="keypad${compact ? ' compact' : ''}" id="${prefix}-keypad" role="group" aria-label="Teclado de importe">
      ${['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'del'].map(k =>
        `<button type="button" data-key="${k}" aria-label="${k === 'del' ? 'Borrar último dígito' : k === ',' ? 'Coma decimal' : `Dígito ${k}`}">${k === 'del' ? icon('backspace') : k}</button>`).join('')}
    </div>`;
}
function bindAmountKeypad(sheet, prefix, { initialCents = 0, source = 'bote' } = {}) {
  let text = centsToText(initialCents);
  let quickSource = source;
  const display = $(`#${prefix}-display`, sheet);
  const quickBox = $(`#${prefix}-quick`, sheet);
  const paint = () => {
    const [int, dec] = (text || '0').split(',');
    const grouped = (int || '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const nextText = dec !== undefined ? `${grouped},${dec}` : grouped;
    if (display.textContent !== nextText && !reducedMotion() && display.animate) {
      display.getAnimations?.().forEach(a => a.cancel()); // sin latidos apilados
      display.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.022)', offset: .35 }, { transform: 'scale(1)' }],
        { duration: 220, easing: 'ease-out' });
    }
    display.textContent = nextText;
    display.parentElement.setAttribute('aria-label', `Importe: ${display.textContent} euros`);
    const cents = M.parseEUR(text);
    quickBox.querySelectorAll('[data-quick]').forEach(b => {
      const on = cents !== null && Number(b.dataset.quick) === cents;
      b.classList.toggle('active', on); b.setAttribute('aria-pressed', String(on));
    });
  };
  const paintQuick = () => {
    quickBox.innerHTML = M.quickAmountsFor(state, quickSource).map(c =>
      `<button type="button" data-quick="${c}">${M.fmtEURCell(c)}</button>`).join('');
    quickBox.querySelectorAll('[data-quick]').forEach(b => b.onclick = () => {
      text = centsToText(Number(b.dataset.quick)); paint(); vibrate();
    });
    paint();
  };
  const pressKey = k => {
    if (k === 'del') text = text.slice(0, -1);
    else if (k === ',') { if (!text.includes(',')) text = (text || '0') + ','; }
    else {
      const [, decimals] = text.split(',');
      if (decimals !== undefined && decimals.length >= 2) return;
      if (text.replace(',', '').length >= 9) return;
      text = text === '0' ? k : text + k;
    }
    paint();
  };
  sheet.querySelectorAll(`#${prefix}-keypad [data-key]`).forEach(b => {
    let repeatTimer = null, repeated = false;
    b.onclick = () => { if (repeated) { repeated = false; return; } pressKey(b.dataset.key); };
    if (b.dataset.key === 'del') { // mantener para borrar en cadena
      const stop = () => { clearTimeout(repeatTimer); clearInterval(repeatTimer); repeatTimer = null;
        setTimeout(() => { repeated = false; }, 350); };
      b.addEventListener('pointerdown', () => {
        repeated = false;
        repeatTimer = setTimeout(() => {
          repeatTimer = setInterval(() => { repeated = true; pressKey('del'); }, 60);
        }, 420);
      });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => b.addEventListener(ev, stop));
    }
  });
  // Teclado físico: dígitos, coma y retroceso sin tabular tecla a tecla.
  sheet.addEventListener('keydown', e => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target.closest('input,select,textarea,[contenteditable="true"]')) return;
    if (/^[0-9]$/.test(e.key)) { pressKey(e.key); e.preventDefault(); }
    else if (e.key === ',' || e.key === '.') { pressKey(','); e.preventDefault(); }
    else if (e.key === 'Backspace') { pressKey('del'); e.preventDefault(); }
  });
  paintQuick();
  return {
    cents: () => M.parseEUR(text),
    entered: () => text !== '',
    setSource: next => { quickSource = next; paintQuick(); },
  };
}

// ---------- Barra de pestañas ----------
const TABS = [
  { id: 'hoy', label: 'Hoy', ico: 'home' },
  { id: 'calendario', label: 'Calendario', ico: 'calendar' },
  { id: 'anadir', label: 'Añadir', ico: 'plus' },
  { id: 'finanzas', label: 'Finanzas', ico: 'wallet' },
  { id: 'ajustes', label: 'Ajustes', ico: 'sliders' },
];
let repositionPill = null;
function renderTabbar() {
  const bar = $('#tabbar');
  const activeIdx = Math.max(0, TABS.findIndex(t => t.id === tab));
  bar.setAttribute('role', 'tablist'); bar.setAttribute('aria-label', 'Pestañas de Áine');
  bar.innerHTML = `<div class="pill-bg" aria-hidden="true"></div><div class="tabs">${TABS.map((t, i) =>
    `<button type="button" class="tab ${t.id === 'anadir' ? 'add' : ''} ${i === activeIdx ? 'active' : ''}" data-tab="${t.id}" data-index="${i}" id="tab-${t.id}" ${t.id === 'anadir' ? 'aria-haspopup="dialog"' : `role="tab" aria-selected="${i === activeIdx}" aria-controls="panel-${t.id}"`} aria-label="${t.label}"${i === activeIdx && t.id !== 'anadir' ? ' aria-current="page"' : ''}>
       <span class="ico">${icon(t.ico)}</span><span>${t.label}</span></button>`).join('')}</div>`;
  const pill = $('.pill-bg', bar);
  // Pista real: clientWidth ya excluye los bordes; se resta el padding (6+6).
  const tabW = () => (bar.clientWidth - 12) / TABS.length;
  const pillW = () => Math.min(72, Math.max(0, tabW() - 14));
  const place = idx => {
    const w = tabW(), pw = pillW();
    pill.style.width = `${pw}px`;
    pill.style.opacity = TABS[idx]?.id === 'anadir' ? '0' : '1';
    pill.style.transform = `translateX(${6 + idx * w + (w - pw) / 2}px)`;
  };
  pill.style.transition = 'none';
  if (lastPillX !== null) {
    const pw = pillW();
    pill.style.width = `${pw}px`;
    pill.style.transform = `translateX(${lastPillX}px)`;
  } else {
    place(lastPillIdx ?? activeIdx);
  }
  // Doble rAF: el navegador pinta la posición de partida y luego el muelle viaja.
  requestAnimationFrame(() => requestAnimationFrame(() => {
    pill.style.transition = '';
    place(activeIdx);
  }));
  lastPillIdx = activeIdx; lastPillX = null;

  let dragging = false, moved = false, startX = 0, curIdx = activeIdx, grabOffset = 0;
  let downTab = null, downIdx = activeIdx, pointerId = null, barSuppressUntil = 0;
  const indexAt = clientX => {
    const rect = bar.getBoundingClientRect();
    const x = Math.min(Math.max(clientX - rect.left, 0), Math.max(0, rect.width - 1));
    return Math.min(TABS.length - 1, Math.max(0, Math.floor((x - 7) / tabW()))); // 1 de borde + 6 de padding
  };
  const selectTab = target => {
    chainToken++;
    if (!target) { place(activeIdx); return; }
    if (target === 'anadir') { lastPillX = null; place(activeIdx); openAddMenu(); return; }
    if (target === tab) { scrollTopSmooth(); place(activeIdx); return; }
    tab = target; savePrefs(); render();
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  bar.onpointerdown = e => {
    if (e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const btn = e.target.closest?.('[data-tab]');
    downIdx = btn ? Number(btn.dataset.index) : indexAt(e.clientX);
    downTab = TABS[downIdx]?.id || null;
    curIdx = downIdx;
    dragging = true; moved = false; startX = e.clientX; pointerId = e.pointerId;
    grabOffset = currentTranslate(pill).x - (e.clientX - bar.getBoundingClientRect().left - 1); // -1: borde, la capsula vive en la caja de padding
    try { bar.setPointerCapture?.(e.pointerId); } catch { /* el toque sigue funcionando sin captura */ }
  };
  bar.onpointermove = e => {
    if (!dragging || e.pointerId !== pointerId) return;
    if (Math.abs(e.clientX - startX) > 6) { moved = true; bar.classList.add('dragging'); }
    if (!moved) return;
    e.preventDefault();
    const rect = bar.getBoundingClientRect();
    const w = tabW(), pw = pillW();
    const x = Math.min(Math.max(e.clientX - rect.left, 0), rect.width);
    pill.style.width = `${pw}px`;
    const px = Math.min(Math.max(x + grabOffset, 6 + (w - pw) / 2), 6 + 4 * w + (w - pw) / 2);
    pill.style.transform = `translateX(${px}px) scale(1.05)`;
    curIdx = indexAt(e.clientX);
    pill.style.opacity = TABS[curIdx]?.id === 'anadir' ? '0' : '1';
    bar.querySelectorAll('.tab').forEach((el, i) => {
      el.classList.toggle('active', i === curIdx);
      el.classList.toggle('focused', i === curIdx && TABS[i].id === 'anadir');
    });
  };
  const finish = e => {
    if (!dragging || e.pointerId !== pointerId) return;
    if (moved) {
      const m = /translateX\(([\d.]+)px\)/.exec(pill.style.transform || '');
      if (m) lastPillX = Number(m[1]);
    }
    const target = moved ? TABS[curIdx]?.id : (downTab || TABS[indexAt(e.clientX)]?.id);
    dragging = false; pointerId = null; bar.classList.remove('dragging');
    barSuppressUntil = Date.now() + 450;
    selectTab(target);
  };
  bar.onpointerup = finish;
  bar.onpointercancel = e => {
    if (e.pointerId !== pointerId) return;
    dragging = false; pointerId = null; bar.classList.remove('dragging');
    bar.querySelectorAll('.tab').forEach((el, i) => {
      el.classList.toggle('active', i === activeIdx); el.classList.remove('focused');
    });
    place(activeIdx);
  };
  // Respaldo para teclado, lectores de pantalla y navegadores sin Pointer Events.
  bar.onclick = e => {
    if (Date.now() < barSuppressUntil) return;
    const btn = e.target.closest?.('[data-tab]');
    if (btn) selectTab(btn.dataset.tab);
  };
  bar.onkeydown = e => {
    if (!['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) return;
    const btns = [...bar.querySelectorAll('[data-tab]')];
    const cur = btns.indexOf(document.activeElement);
    if (cur < 0) return;
    e.preventDefault();
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? btns.length - 1
      : (cur + (e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length;
    btns[next].focus();
  };
  repositionPill = () => { if (!dragging) place(activeIdx); };
  bar.onlostpointercapture = e => { if (dragging && e.pointerId === pointerId) bar.onpointercancel(e); };
  bar.ontouchmove = e => e.preventDefault();
  bar.oncontextmenu = e => e.preventDefault();
}

// ---------- Gestos: pulsación larga y filas deslizables ----------
function bindLongPress(el, fn) {
  let timer = null, sx = 0, sy = 0, fired = false, pid = null;
  const cancel = () => { clearTimeout(timer); timer = null; pid = null; el.classList.remove('pressing'); };
  el.addEventListener('pointerdown', e => {
    if (pid !== null || e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) { cancel(); return; }
    sx = e.clientX; sy = e.clientY; fired = false; pid = e.pointerId;
    el.classList.add('pressing');
    timer = setTimeout(() => {
      fired = true; pid = null; el.classList.remove('pressing');
      if (!el.isConnected || $('.sheet')) return; // la UI cambió bajo el dedo
      vibrate(); fn();
    }, 480);
  });
  el.addEventListener('pointermove', e => {
    if (e.pointerId !== pid) return;
    if (Math.hypot(e.clientX - sx, e.clientY - sy) > 10) cancel();
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev =>
    el.addEventListener(ev, e => { if (e.pointerId === pid) cancel(); }));
  el.addEventListener('click', e => { if (fired) { e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
  el.addEventListener('contextmenu', e => e.preventDefault());
}
function swipeRow(inner, actions) {
  const safe = actions.replace(/<button/g, '<button tabindex="-1" aria-hidden="true"');
  return `<div class="swipe"><div class="actions" aria-hidden="true">${safe}</div><div class="content">${inner}</div></div>`;
}
let openSwipeWrap = null;
function bindSwipes(root) {
  root.querySelectorAll('.swipe').forEach(wrap => {
    const content = $('.content', wrap);
    const width = wrap.querySelectorAll('.actions button').length * 76;
    let sx = 0, sy = 0, dx = 0, baseDx = 0, active = false, horizontal = false, lastX = 0, lastT = 0, vel = 0, pid = null;
    content.addEventListener('pointerdown', e => {
      if (active || e.isPrimary === false || (e.pointerType === 'mouse' && e.button !== 0)) return;
      // Sin captura aún: capturarla aquí reasigna el click a .content y la
      // fila (pago/movimiento) dejaría de responder al toque simple.
      sx = e.clientX; sy = e.clientY; baseDx = currentTranslate(content).x; dx = baseDx;
      active = true; horizontal = false; pid = e.pointerId;
      lastX = e.clientX; lastT = performance.now(); vel = 0; content.style.transition = 'none';
    });
    content.addEventListener('pointermove', e => {
      if (!active || e.pointerId !== pid) return;
      const mx = e.clientX - sx, my = e.clientY - sy;
      if (!horizontal && Math.abs(mx) > 12 && Math.abs(mx) > Math.abs(my)) {
        horizontal = true; wrap.classList.add('dragging');
        try { content.setPointerCapture?.(e.pointerId); } catch { /* sin captura sigue */ }
      }
      if (horizontal) {
        e.preventDefault();
        const now = performance.now();
        if (now > lastT) vel = (e.clientX - lastX) / (now - lastT);
        lastX = e.clientX; lastT = now;
        dx = Math.min(10, Math.max(-(width + 26), baseDx + mx));
        content.style.transform = `translateX(${dx}px)`;
      }
    });
    const end = e => {
      if (!active || (e.pointerId !== undefined && e.pointerId !== pid)) return;
      active = false; pid = null; wrap.classList.remove('dragging');
      content.style.transition = '';
      if (e.type === 'pointercancel') dx = baseDx; // gesto cancelado: como estaba
      // Como Mail: un flick corto abre/cierra sin llegar a la mitad; si el
      // dedo se paró antes de soltar, la velocidad vieja no cuenta.
      const flick = performance.now() - lastT > 90 ? 0 : vel;
      const open = e.type === 'pointercancel' ? baseDx < 0
        : dx < -width / 2 || (flick < -0.5 && dx < -24)
          ? !(flick > 0.5 && dx > -width + 24)
          : false;
      if (open && openSwipeWrap && openSwipeWrap !== wrap) {
        const prev = $('.content', openSwipeWrap);
        if (prev) { prev.style.transition = ''; prev.style.transform = 'translateX(0)'; }
      }
      openSwipeWrap = open ? wrap : (openSwipeWrap === wrap ? null : openSwipeWrap);
      content.style.transform = `translateX(${open ? -width : 0}px)`;
      wrap.querySelector('.actions')?.setAttribute('aria-hidden', String(!open));
      wrap.querySelectorAll('.actions button').forEach(b => {
        b.tabIndex = open ? 0 : -1;
        if (open) b.removeAttribute('aria-hidden'); else b.setAttribute('aria-hidden', 'true');
      });
      if (!open && wrap.querySelector('.actions')?.contains(document.activeElement))
        content.querySelector('button')?.focus({ preventScroll: true });
      dx = open ? -width : 0;
      if (horizontal) {
        const swallow = ev => { ev.preventDefault(); ev.stopPropagation(); };
        content.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => content.removeEventListener('click', swallow, { capture: true }), 350);
      }
    };
    content.addEventListener('pointerup', end);
    content.addEventListener('pointercancel', end);
    // Ratón que sale de la fila sin capturar: sin esto la fila quedaba muerta.
    content.addEventListener('pointerleave', e => {
      if (active && !horizontal && e.pointerId === pid) end({ type: 'pointercancel', pointerId: e.pointerId });
    });
    content.addEventListener('lostpointercapture', e => { if (active && horizontal) end({ type: 'pointercancel', pointerId: e.pointerId }); });
  });
}
document.addEventListener('contextmenu', e => {
  if (!e.target.closest('input,textarea')) e.preventDefault();
});

// ---------- Cabecera ----------
const TAB_TITLES = { hoy: 'Tu dinero', calendario: 'Calendario', finanzas: 'Finanzas', ajustes: 'Ajustes' };
function header(title, { dateLine = '', hoy = false, search = true } = {}) {
  return `<header class="top"><div>${dateLine ? `<p class="date-line">${esc(dateLine)}</p>` : ''}
    <h1${hoy ? ' class="hoy-title"' : ''}>${esc(title)}</h1></div>
    ${search ? `<button class="icon-btn" data-action="search" aria-label="Buscar">${icon('search')}</button>` : ''}</header>`;
}

// ---------- Hoy ----------
function pendingItems(pays = null) {
  const items = [];
  const t = today();
  // Solo lo reciente: un histórico con días trabajados sin bote no puede
  // tapar para siempre los pendientes de verdad en la tarjeta de Hoy.
  const recentFrom = M.addDays(t, -31);
  for (const sh of state.shifts) {
    if (sh.date < recentFrom) continue;
    if (sh.type === 'trabajado' && sh.date < t && !state.bote.some(b => b.date === sh.date)) {
      items.push({ kind: 'bote-falta', date: sh.date, text: `Te falta el bote del ${fmtDate(sh.date)}`, action: () => openBoteSheet(sh.date) });
    }
    if (sh.type === 'previsto' && sh.date < t) {
      items.push({ kind: 'previsto', date: sh.date, text: `Turno previsto sin confirmar: ${fmtDate(sh.date)}`, action: () => openDaySheet(sh.date) });
    }
  }
  for (const b of state.bote) {
    if (b.status === 'pendiente') items.push({ kind: 'bote-pendiente', date: b.date, text: `Bote pendiente de cobrar: ${fmtDate(b.date)}`, action: () => openBoteSheet(b.date) });
  }
  for (const p of pays || M.pendingPayments(state)) {
    if (p.status === 'vencido') items.push({ kind: 'vencido', date: p.date, text: `${p.name} vencido: ${M.fmtEUR(p.amountCents)}`, action: () => { finMonth = p.date.slice(0, 7); tab = 'finanzas'; render(); } });
  }
  return items.sort((a, b) => a.date.localeCompare(b.date));
}
function dayType(date) {
  const sh = state.shifts.find(s => s.date === date);
  if (sh) return sh.type;
  if (holidayName(date)) return 'festivo';
  return null;
}
const TYPE_LABEL = { trabajado: 'Trabajado', libre: 'Libre', vacaciones: 'Vacaciones', baja: 'Baja', festivo: 'Festivo', previsto: 'Previsto' };

function renderHoy() {
  const t = today();
  const pays = M.pendingPayments(state);
  const f = M.forecast(state, t, pays);
  const ms = M.monthSummary(state, t.slice(0, 7));
  const cmp = M.sameSpanComparison(state);
  const pend = pendingItems(pays);
  const nextPay = pays.find(p => p.date >= t) || pays[0];
  const nextShift = state.shifts.filter(s => s.date >= t && (s.type === 'previsto' || s.type === 'trabajado'))
    .sort((a, b) => a.date.localeCompare(b.date))[0];
  const monday = M.addDays(t, -((new Date(t + 'T12:00:00').getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => M.addDays(monday, i));
  const year = M.yearStats(state, Number(t.slice(0, 4)));
  const todayShift = state.shifts.find(s => s.date === t);
  const isFree = todayShift && todayShift.type !== 'trabajado' && todayShift.type !== 'previsto';
  const dateLine = capFirst(fmtDate(t, { weekday: 'long', day: 'numeric', month: 'long' }));
  const bank = M.hoursBankMinutes(state);
  const dayClosed = state.bote.some(b => b.date === t) || todayShift?.type === 'trabajado';
  const balances = state.accounts.map(a => ({ a, bal: M.accountBalance(state, a) }));
  const posTotal = balances.reduce((sum, x) => sum + Math.max(0, x.bal), 0);
  const splitColors = ['var(--chart1)', 'var(--chart2)', 'var(--chart3)', 'var(--chart4)'];
  const [yy, mm, dd] = t.split('-').map(Number);
  const dim = M.daysInMonth(yy, mm);
  const monthPct = Math.round(dd / dim * 100);
  const onlyBote = ms.entra > 0 && ms.entra === ms.bote.totalCents;
  const flowMax = Math.max(1, ms.entra, ms.sale);
  const cmpText = cmp.pct !== null
    ? `${cmp.pct >= 0 ? '+' : '−'}${Math.abs(cmp.pct)} % frente al mes anterior a día ${cmp.day} (${M.fmtEUR(cmp.prevSpan.totalCents)})`
    : 'Sin comparación con el mes anterior todavía';

  const lastExport = Number(safeGet('aine-last-export') || safeGet('argent-last-export') || 0);
  const backupStale = state.onboarded && !syncClient.session && (!lastExport || Date.now() - lastExport > 30 * 864e5);
  const alerts = `${corruptDecisionPending ? `<section class="card alert-card"><h2>Datos guardados dañados</h2>
      <p class="muted">Áine no ha sobrescrito nada: el texto original quedó guardado aparte${corruptBackupKey ? '' : ' (sin sitio para el respaldo, expórtalo ahora)'}
      y lo que ves es lo que se pudo recuperar. Exporta el texto original o importa una copia antes de seguir; si lo recuperado te vale, confírmalo.</p>
      <div class="btn-row"><button class="btn" data-action="export-corrupt">Exportar texto original</button>
      <button class="btn secondary" data-action="import">Importar copia</button></div>
      <button class="btn secondary" style="margin-top:10px" data-action="corrupt-accept">Seguir con lo recuperado</button></section>` : ''}
    ${backupStale ? `<section class="card alert-card"><h2>Copia de seguridad antigua</h2>
      <p class="muted">${lastExport ? `Tu última copia es del ${fmtDate(M.todayStr(new Date(lastExport)))}.` : 'Aún no has exportado ninguna copia en este aparato.'}
      Tus datos viven solo aquí: exporta una y guárdala donde quieras.</p>
      <button class="btn" data-action="export">Exportar copia ahora</button></section>` : ''}`;
  if (!state.onboarded) {
    return `${header('Áine', { dateLine, hoy: true })}${alerts}${onboardingCard()}`;
  }
  const flowBlock = `
    <div class="flow-row"><span class="flabel">Entra</span><span class="fvalue">${fmtSignedEUR(ms.entra, '+')}</span></div>
    <div class="flow-bar"><i style="width:${Math.round(ms.entra / flowMax * 100)}%;background:var(--chart1)"></i></div>
    <div class="flow-row"><span class="flabel">Sale</span><span class="fvalue">${fmtSignedEUR(ms.sale, '−')}</span></div>
    <div class="flow-bar"><i style="width:${Math.round(ms.sale / flowMax * 100)}%;background:var(--chart3)"></i></div>
    <div class="flow-row"><span class="flabel">Queda</span><span class="fvalue" style="font-size:18px;font-weight:800">${M.fmtEUR(ms.queda)}</span></div>
    <div class="month-progress"><i style="width:${monthPct}%"></i></div>
    <div class="muted small" style="margin-top:6px">Día ${dd}/${dim} · ${monthPct} % del mes</div>`;
  const boteBlock = `
    <div class="muted small">Bote de ${new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(new Date(t + 'T12:00:00'))}</div>
    <div class="bote-big">${M.fmtEUR(ms.bote.totalCents)}</div>
    <div class="muted small" style="margin-top:4px">${dias(ms.bote.days)} · ${yy}: ${M.fmtEUR(year.totalCents)}</div>
    <div class="muted small" style="margin-top:2px">${cmpText}</div>
    ${isFree ? '' : `<button class="btn secondary silver-text small-btn" style="margin-top:14px" data-action="bote-hoy">+ Bote de hoy</button>`}`;
  return `
  ${header('Tu dinero', { dateLine, hoy: true })}
  ${alerts}
  <section class="card compact">
    <div class="wealth-head"><span class="label">Tienes en total</span>
      <button class="go" data-action="goto" data-tab="finanzas">Finanzas ›</button></div>
    <div class="big">${M.fmtEUR(f.total)}</div>
    ${posTotal > 0 && balances.length > 1 ? `<div class="split-bar" aria-hidden="true">${balances.map((x, i) =>
      `<i style="width:${Math.max(0, x.bal) / posTotal * 100}%;background:${splitColors[i % splitColors.length]}"></i>`).join('')}</div>` : ''}
    ${balances.map((x, i) => `<button class="balance-row" data-action="adjust" data-id="${esc(x.a.id)}">
      <span class="dot8" style="background:${splitColors[i % splitColors.length]}"></span>
      <span class="bname">${esc(x.a.name)}</span>
      ${x.a.confirmed ? '' : '<span class="unfixed">sin fijar</span>'}
      <span class="bamount">${M.fmtEUR(x.bal)}</span><span class="chev" aria-hidden="true">›</span></button>`).join('')}
    <div class="spend-block">
      <div class="spend-line">Puedes gastar <strong>${M.fmtEUR(f.puedesGastar)}</strong> hasta fin de mes · ${M.fmtEUR(f.perDay)}/día contando hoy</div>
      <div class="close-line">Cierre previsto: ~${M.fmtEUR(f.cierre)}</div>
      <div class="muted small">Estimación: media de bote de este mes × turnos previstos que quedan; no es un dato contable.</div>
      <details class="calc" ${prefs.calcOpen ? 'open' : ''} id="calc-details">
        <summary>Cómo se calcula <span class="chev" aria-hidden="true">›</span></summary>
        <p class="muted small" style="margin:4px 0 0;line-height:1.55">Tu total (${M.fmtEUR(f.total)}) menos los pagos
        pendientes de este mes (${M.fmtEUR(f.pendingCents)}, incluidos los vencidos y los de hoy) da lo que puedes gastar.
        El cierre suma los ingresos ya apuntados con fecha (${M.fmtEUR(f.pendingIncomeCents || 0)}),
        el bote pendiente de cobrar (${M.fmtEUR(f.pendingBoteCents || 0)})
        y el bote estimado de tus turnos previstos (${M.fmtEUR(f.projectedBote)}).
        Sin contar la nómina: cada mes cobras una cantidad distinta.</p>
      </details>
    </div>
  </section>
  ${pend.length ? `<section class="card" style="padding:16px 10px">
    <div class="pending-head" style="padding:0 10px"><h2>Pendientes</h2>
      <span class="count">${pend.length} sin resolver</span></div>
    ${pend.slice(0, 5).map((p, i) =>
    `<button class="row" data-action="pending" data-i="${i}"><span class="dot8" style="background:var(--amber)"></span>
     <span class="grow"><span class="title lg">${esc(p.text)}</span>
     <span class="detail">${capFirst(fmtDate(p.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></span>
     <span class="chev" aria-hidden="true">›</span></button>`).join('')}
    ${pend.length > 5 ? `<p class="muted small" style="padding:8px 10px 2px">Y ${pend.length - 5} más: revísalos en Calendario y Finanzas.</p>` : ''}</section>` : ''}
  <section class="card compact"><div class="pending-head"><h2>Tu semana</h2>
      <span class="count">${fmtDate(monday, { day: 'numeric', month: 'short' })} – ${fmtDate(M.addDays(monday, 6), { day: 'numeric', month: 'short' })}</span></div>
    <div class="week-strip">${week.map(d => dayCell(d, true)).join('')}</div>
    <div class="week-foot">
      <span class="bolsa">Bolsa <strong>${M.fmtHours(bank)}</strong>${bank < 0 ? ' · debes tiempo' : bank > 0 ? ' · te deben tiempo' : ' · estás a cero'}</span>
      ${dayClosed
        ? `<button class="btn secondary" data-action="open-day">Abrir el día</button>`
        : `<button class="btn" data-action="close-day">Cerrar el día</button>`}
    </div>
  </section>
  <section class="card">
    <button class="next-row" data-action="goto" data-tab="finanzas">
      <span class="nicon">${icon('calendarClock')}</span>
      <span class="grow" style="flex:1;min-width:0"><span class="title" style="font-size:14px;font-weight:600">${nextPay ? esc(nextPay.name) : 'Sin pagos pendientes'}</span>
      <span class="detail" style="color:var(--dim);font-size:12px">${nextPay ? `Pago · ${capFirst(fmtDate(nextPay.date, { weekday: 'long', day: 'numeric', month: 'long' }))}` : 'Nada a la vista'}</span></span>
      <span class="amount" style="font-size:16px">${nextPay ? (nextPay.kind === 'ingreso' ? '+' : '−') + M.fmtEUR(nextPay.amountCents) : ''}</span></button>
    <button class="next-row" data-action="goto" data-tab="calendario">
      <span class="nicon">${icon('clock')}</span>
      <span class="grow" style="flex:1;min-width:0"><span class="title" style="font-size:14px;font-weight:600">${nextShift ? (nextShift.type === 'previsto' ? 'Turno previsto' : 'Turno') : 'Sin turnos apuntados'}</span>
      <span class="detail" style="color:var(--dim);font-size:12px">${nextShift ? `${capFirst(fmtDate(nextShift.date, { weekday: 'long', day: 'numeric', month: 'long' }))}${nextShift.start ? ` · ${nextShift.start}–${nextShift.end}` : ''}` : 'Apunta el próximo desde Añadir'}</span></span>
      <span class="chev" aria-hidden="true">›</span></button>
  </section>
  ${onlyBote
    ? `<section class="card"><h2>El mes · ${monthName(t.slice(0, 7))}</h2>${flowBlock}
        <div style="border-top:1px solid var(--hairline);margin-top:16px;padding-top:14px">${boteBlock}</div></section>`
    : `<div class="grid2-cards">
        <section class="card"><h2 style="font-size:16px">El mes</h2>${flowBlock}</section>
        <section class="card"><h2 style="font-size:16px">Bote</h2>${boteBlock}</section>
      </div>`}`;
}
function onboardingCard() {
  return `<section class="card welcome">
    <div class="welcome-mark" aria-hidden="true">${icon('trisquel')}</div>
    <p class="welcome-kicker">Finanzas y calendario laboral</p>
    <h2>Bienvenido a Áine</h2>
    <p class="muted">Tu dinero, tu bote, tus turnos y tu bolsa de horas. Empieza fijando
    tu dinero real, importa tu copia si vienes de Argent en Muse, o entra con tu
    cuenta para recuperar tus datos de la nube.</p>
    <div class="btn-row"><button class="btn" data-action="setup">Fijar mi dinero</button>
    <button class="btn secondary" data-action="import">Importar copia</button></div>
    ${syncClient.session ? '' : '<button class="btn secondary" data-action="sync-login" style="margin-top:10px">Entrar con mi cuenta</button>'}
    <p class="muted small welcome-note">Cada persona usa Áine con sus propios datos: sin cuenta viven solo en este dispositivo; con cuenta se sincronizan en la nube.</p>
  </section>`;
}
function openSetup() {
  const bank = M.bankAccount(state), cash = M.cashAccount(state);
  const sameAccount = bank.id === cash.id; // sin Banco: un solo saldo, no dos que se pisan
  openSheet(`<h2>Puesta en marcha</h2>
    ${sameAccount ? '' : signField('En el banco tienes (€)', 'su-bank', 'placeholder="0,00"')}
    ${signField('En efectivo tienes (€)', 'su-cash', 'placeholder="0,00"')}
    ${field('Tu jornada de referencia (horas)', `<input id="su-work" inputmode="decimal" value="${(state.settings.workdayMinutes / 60).toString().replace('.', ',')}">`)}
    ${field('Días de vacaciones al año', `<input id="su-vac" inputmode="numeric" value="${state.settings.vacationDays}">`)}
    <button class="btn" id="su-save">Guardar y empezar</button>`, sheet => {
    $('#su-save', sheet).onclick = () => {
      const b = sameAccount ? null : M.parseEUR($('#su-bank', sheet).value), c = M.parseEUR($('#su-cash', sheet).value);
      if (b === null && c === null) { toast('Fija al menos tu banco o tu efectivo.'); return; }
      if (b !== null) M.adjustAccount(state, bank.id, b);
      if (c !== null) M.adjustAccount(state, cash.id, c);
      const w = parseFloat(String($('#su-work', sheet).value).replace(',', '.'));
      if (w > 0) state.settings.workdayMinutes = Math.min(1440, Math.max(1, Math.round(w * 60)));
      const v = parseInt($('#su-vac', sheet).value, 10);
      if (v >= 0) state.settings.vacationDays = Math.min(366, v);
      state.onboarded = true;
      if (!save()) return; // sin sitio: la hoja sigue abierta y el aviso ya salió
      closeSheet(); render();
      toast('Áine está lista.');
    };
  });
}
function dayCell(date, strip = false) {
  const type = dayType(date);
  const sh = state.shifts.find(s => s.date === date);
  const bote = state.bote.find(b => b.date === date);
  const isToday = date === today();
  let mark = '';
  if (sh?.start) mark = `${(Math.round(M.shiftMinutes(sh) / 60 * 10) / 10).toString().replace('.', ',')} h`;
  // Importe como en Argent: 58,9 € / 25 € (sin cero final, exacto si hay céntimos).
  const amount = bote
    ? (bote.status === 'pendiente' ? 'pend.' : M.fmtEUR(bote.amountCents).replace(/,([0-9])0 €$/, ',$1 €').replace(/,00 €$/, ' €'))
    : '';
  const weekdayLetter = ['D', 'L', 'M', 'X', 'J', 'V', 'S'][new Date(date + 'T12:00:00').getDay()];
  const aria = [fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' }),
    type ? TYPE_LABEL[type] : 'Sin apuntar', isToday ? 'hoy' : '',
    holidayName(date) ? `festivo: ${holidayName(date)}` : '',
    sh?.start ? `turno ${sh.start} a ${sh.end}` : '',
    bote ? (bote.status === 'pendiente' ? 'bote pendiente de cobrar' : `bote ${M.fmtEUR(bote.amountCents)}`) : '',
  ].filter(Boolean).join(', ');
  // Sin espacio ante el € en importes largos: el importe exacto cabe entero.
  const amountText = amount.length > 6 ? amount.replace(' €', '€') : amount;
  const amtCls = amountText.length > 7 ? ' amt-xxl' : amountText.length > 6 ? ' amt-xl'
    : amount.length > 6 ? ' amt-long' : '';
  return `<button class="day ${type || ''} ${isToday ? 'today' : ''}${mark && amount ? ' both' : ''}" data-action="day" data-date="${date}"
    aria-label="${esc(aria)}">
    ${strip ? `<span class="weekday-letter" aria-hidden="true">${weekdayLetter}</span>` : ''}
    <span class="num">${Number(date.split('-').pop())}</span>
    ${mark ? `<span class="meta">${esc(mark)}</span>` : ''}
    ${amount ? `<span class="meta amt${amtCls}">${esc(amountText)}</span>` : ''}
    ${!mark && !amount && type === 'libre' ? '<span class="meta word">Libre</span>' : ''}
    ${!mark && !amount && type !== 'libre' ? '<span class="state-dot" aria-hidden="true"></span>' : ''}
  </button>`;
}

// ---------- Calendario ----------
const LEGEND = [
  ['trabajado', 'Trabajado', 'var(--p-trab)'], ['previsto', 'Previsto', 'var(--p-prev)'],
  ['libre', 'Día libre', 'var(--p-libre)'], ['vacaciones', 'Vacaciones', 'var(--p-vac)'],
  ['baja', 'Baja', 'var(--p-baja)'], ['festivo', 'Festivo', 'var(--p-fest)'],
];
function monthNav(actionPrefix, period, isCurrent) {
  const fin = actionPrefix === 'fin-';
  return `<div class="month-nav${fin ? ' standalone' : ''}">
    <button class="nav-btn" data-action="${actionPrefix}month" data-d="-1" aria-label="Mes anterior">${icon('chevL')}</button>
    <button class="title" data-action="${actionPrefix}month-jump" aria-label="Ir a un mes. Mes mostrado: ${capFirst(monthName(period))}">${fin ? capFirst(monthName(period)) : monthName(period)} <span class="chev" aria-hidden="true">›</span></button>
    <button class="nav-btn" data-action="${actionPrefix}month" data-d="1" aria-label="Mes siguiente">${icon('chevR')}</button>
    ${fin ? '' : `<button class="today-btn ${isCurrent ? '' : 'away'}" data-action="${actionPrefix}today">Hoy</button>`}
  </div>`;
}
function renderCalendario() {
  const [y, m] = calMonth.split('-').map(Number);
  const first = `${calMonth}-01`;
  const startOffset = (new Date(first + 'T12:00:00').getDay() + 6) % 7;
  const dim = M.daysInMonth(y, m);
  const blanks = n => Array.from({ length: n }, () => '<span class="day-blank" aria-hidden="true"></span>').join('');
  const cellsHtml = blanks(startOffset)
    + Array.from({ length: dim }, (_, i) => dayCell(`${calMonth}-${String(i + 1).padStart(2, '0')}`)).join('')
    + blanks((7 - (startOffset + dim) % 7) % 7);
  const isCurrent = calMonth === today().slice(0, 7);
  const bank = M.hoursBankMinutes(state);
  const vacYear = state.shifts.some(s => s.type === 'vacaciones' && s.date.startsWith(String(y + 1))) && !state.shifts.some(s => s.type === 'vacaciones' && s.date.startsWith(String(y))) ? y + 1 : y;
  const vacUsed = vacUsedCount(vacYear);
  const festivos = holidaysForYear(y).filter(([d]) => d.startsWith(calMonth));
  const yearLoaded = holidayYearsLoaded().includes(y);
  const monthBote = M.boteInRange(state, first, `${calMonth}-${String(M.daysInMonth(y, m)).padStart(2, '0')}`);
  const workedDays = state.shifts.filter(s => s.type === 'trabajado' && s.date.startsWith(calMonth)).length;
  const year = M.yearStats(state, y);
  const sel = chartSel && chartSel.startsWith(String(y)) ? chartSel : (isCurrent ? calMonth : null);
  const selMonth = year.months.find(x => x.period === sel);
  const weeks = isCurrent ? weekBars() : null;
  const wdNames = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
  const cmp = M.sameSpanComparison(state);
  const chartMax = Math.max(1, ...year.months.map(x => x.totalCents));

  let main = '';
  if (calView === 'mes') {
    main = `${monthNav('', calMonth, isCurrent)}
    <section class="card cal-card">
      <div class="weekdays" aria-hidden="true">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<span>${d}</span>`).join('')}</div>
      <div class="cal" id="cal-grid">${cellsHtml}</div>
    </section>
    <div class="legend">
      ${LEGEND.map(([key, label, bg]) => `<span><i class="dot ${key === 'previsto' ? 'previsto' : ''}"${bg ? ` style="background:${bg}"` : ''}></i>${label}</span>`).join('')}
      <span><i class="dot today-dot"></i>Hoy</span>
    </div>`;
  } else {
    const monday = M.addDays(today(), -((new Date(today() + 'T12:00:00').getDay() + 6) % 7));
    if (!calWeekBase) calWeekBase = isCurrent ? monday : M.addDays(first, -startOffset);
    const base = calWeekBase;
    const rows = Array.from({ length: 7 }, (_, i) => {
      const d = M.addDays(base, i);
      const type = dayType(d);
      const sh = state.shifts.find(s => s.date === d);
      const bote = state.bote.find(b => b.date === d);
      const impact = sh ? M.shiftImpact(state, sh) : 0;
      const mini = sh?.start ? miniLine(sh) : '';
      return `<button class="week-row ${type || ''} ${d === today() ? 'today' : ''}" data-action="day" data-date="${d}">
        <span class="wr-main"><span class="wr-title">${capFirst(fmtDate(d, { weekday: 'long', day: 'numeric' }))}</span>${d === today() ? ' · hoy' : ''}
        <br><span class="wr-detail">${sh?.start ? `${TYPE_LABEL[type]} ${sh.start}–${sh.end} · ${(Math.round(M.shiftMinutes(sh) / 60 * 10) / 10).toString().replace('.', ',')} h` : (type ? TYPE_LABEL[type] : 'Sin apuntar')}${holidayName(d) ? ' · ' + esc(holidayName(d)) : ''}</span>${mini}</span>
        <span class="wr-side">${bote ? (bote.status === 'pendiente'
          ? '<span class="amount" style="font-size:14px">Bote pendiente</span><br>'
          : `<span class="amount" style="font-size:16px">${M.fmtEUR(bote.amountCents)}</span><br>`) : ''}
        ${sh?.type === 'trabajado' && sh.start ? `<span class="wr-impact">${M.fmtHours(impact)}</span><br><span class="wr-impact-label">bolsa</span>` : ''}</span></button>`;
    }).join('');
    const weekBote = M.boteInRange(state, base, M.addDays(base, 6));
    const weekTitle = `${fmtDate(base, { day: 'numeric', month: 'short' })} – ${fmtDate(M.addDays(base, 6), { day: 'numeric', month: 'short', year: 'numeric' })}`;
    main = `<div class="month-nav">
        <button class="nav-btn" data-action="week" data-d="-1" aria-label="Semana anterior">${icon('chevL')}</button>
        <span class="title" role="heading" aria-level="2">${esc(capFirst(weekTitle))}</span>
        <button class="nav-btn" data-action="week" data-d="1" aria-label="Semana siguiente">${icon('chevR')}</button>
        <button class="today-btn ${base === monday ? '' : 'away'}" data-action="week-today">Hoy</button>
      </div>
    <section class="card" style="padding:16px" id="week-card">
      <div id="week-rows">${rows}</div>
      <div class="week-foot"><span class="bolsa">Semana: <strong>${M.fmtEUR(weekBote.totalCents)}</strong> de bote en ${dias(weekBote.days)}</span></div>
      <button class="btn secondary silver-text" style="min-height:48px;margin-top:12px" data-action="copy-week" data-base="${base}">Copiar semana a la siguiente</button>
    </section>`;
  }

  const monthShifts = state.shifts.filter(s => s.date.startsWith(calMonth)).sort((a, b) => a.date.localeCompare(b.date));
  const monthBotes = state.bote.filter(b => b.date.startsWith(calMonth)).sort((a, b) => a.date.localeCompare(b.date));
  const horaAll = [...state.hora].sort((a, b) => b.date.localeCompare(a.date));
  const horaRows = horaAll.slice(0, horaShow);
  const fold = (title, count, rowsHtml, emptyText) => `<details class="fold">
    <summary>${title}<span class="fold-count">${count}</span><span class="chev" aria-hidden="true">›</span></summary>
    <div class="fold-body">${rowsHtml || `<div class="fold-empty">${emptyText}</div>`}</div></details>`;

  return `
  ${header('Calendario')}
  <div class="segmented cal-seg">
    <button data-action="calview" data-v="mes" class="${calView === 'mes' ? 'active' : ''}">Mes</button>
    <button data-action="calview" data-v="semana" class="${calView === 'semana' ? 'active' : ''}">Semana</button>
  </div>
  ${main}
  ${!yearLoaded ? `<p class="history-line">No hay calendario oficial de festivos cargado para ${y} (Áine trae 2026–2030): se muestran solo tus festivos locales, que puedes añadir en Ajustes.</p>` : y >= 2028 ? `<p class="history-line">Festivos de ${y} estimados por reglas, pendientes del DOGV oficial; los locales se editan en Ajustes.</p>` : ''}
  ${festivos.length ? `<section class="card list-card">
    <h2 style="padding:12px 12px 0">Festivos de ${esc(state.settings.municipality || 'Benidorm')}</h2>
    ${festivos.map(([d, n]) => `<button class="row" data-action="day" data-date="${d}">
      <span class="dot8" style="background:var(--p-fest-d)"></span>
      <span class="grow"><span class="title lg">${esc(n)}</span>
      <span class="detail lg">${capFirst(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></span>
      <span class="chev" aria-hidden="true">›</span></button>`).join('')}
  </section>` : ''}
  <div class="mini-stats">
    <section class="card"><div class="label">Trabajados</div><div class="value">${workedDays}</div>
      <div class="muted small">en ${new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(new Date(first + 'T12:00:00'))}</div></section>
    <section class="card"><div class="label">Bote del mes</div><div class="value">${M.fmtEUR(monthBote.totalCents)}</div>
      <div class="muted small">${dias(monthBote.days)}</div></section>
    <section class="card"><div class="label">Vacaciones ${vacYear}</div><div class="value">${vacUsed}/${state.settings.vacationDays}</div>
      <div class="muted small">días ${vacMode()} usados</div></section>
  </div>
  <p class="history-line">En ${y} llevas <strong>${M.fmtEUR(year.totalCents)}</strong> de bote en ${dias(year.days)}${year.days ? `, a <strong>${M.fmtEUR(Math.round(year.avgCents))}</strong> de media por día trabajado` : ''}.</p>
  <section class="card">
    <div class="chart-head"><h2>El bote por meses</h2><span class="chart-total">${y} · ${M.fmtEUR(year.totalCents)}</span></div>
    <div class="bars">${year.months.map((mo, bi) => {
      const h = Math.max(2, Math.round(mo.totalCents / chartMax * 100));
      const cls = mo.period === sel ? 'selected' : mo.period === today().slice(0, 7) ? 'current' : '';
      return `<button class="bar-col ${mo.period === sel ? 'selected' : ''}" data-action="chart-month" data-period="${mo.period}" aria-label="${esc(monthName(mo.period))}: ${M.fmtEUR(mo.totalCents)}" aria-pressed="${mo.period === sel}">
        <span class="bar-track"><span class="bar ${cls}" style="height:${h}%;--i:${bi}"></span></span>
        <span class="lab">${new Intl.DateTimeFormat('es-ES', { month: 'short' }).format(new Date(mo.period + '-15T12:00:00')).replace('.', '')}</span></button>`;
    }).join('')}</div>
    <p class="chart-foot">${selMonth
      ? `<strong>${capFirst(monthName(selMonth.period))}</strong>: ${selMonth.days ? `${M.fmtEUR(selMonth.totalCents)} en ${dias(selMonth.days)} · media ${M.fmtEUR(Math.round(selMonth.totalCents / selMonth.days))}` : 'sin bote apuntado.'}${selMonth.period === today().slice(0, 7) && cmp.pct !== null ? ` Comparación justa, mismo tramo: ${cmp.pct >= 0 ? '+' : '−'}${Math.abs(cmp.pct)} % frente al mes anterior a día ${cmp.day}.` : ''}`
      : 'Toca un mes para verlo.'}</p>
  </section>
  ${weeks ? `<section class="card">
    <div class="chart-head"><h2>El bote por semanas</h2><span class="chart-total">${capFirst(monthName(today().slice(0, 7)))}</span></div>
    <div class="bars weeks">${weeks.map((w, bi) => {
      const max = Math.max(1, ...weeks.map(x => x.totalCents));
      return `<div class="bar-col"><span class="bar-value">${w.totalCents ? M.fmtEURCell(w.totalCents) : '·'}</span>
        <span class="bar-track"><span class="bar ${w.current ? 'current' : ''}" style="height:${Math.max(2, Math.round(w.totalCents / max * 100))}%;--i:${bi}"></span></span>
        <span class="lab">${w.label}</span></div>`;
    }).join('')}</div></section>` : ''}
  <section class="card"><h2>El año en cifras</h2>
    ${year.days ? `<div class="grid2">
      <div class="stat"><div class="label">Total de ${y}</div><div class="value xl">${M.fmtEUR(year.totalCents)}</div></div>
      <div class="stat"><div class="label">Media por día trabajado</div><div class="value xl">${M.fmtEUR(Math.round(year.avgCents))}</div>
        <div class="muted small">${dias(year.days)} con bote</div></div>
      <div class="stat"><div class="label">Mejor día</div><div class="value xl">${M.fmtEUR(year.best.amountCents)}</div>
        <button class="muted small" data-action="day" data-date="${year.best.date}" style="padding:0;min-height:44px;text-align:left">${capFirst(fmtDate(year.best.date, { weekday: 'short', day: 'numeric', month: 'short' }))} · ver el día</button></div>
      <div class="stat"><div class="label">Tu mejor día de la semana</div>
        <div class="value xl">${year.bestWeekday ? capFirst(wdNames[year.bestWeekday.weekday]) : '—'}</div>
        <div class="muted small">${year.bestWeekday ? `media de ${M.fmtEUR(Math.round(year.bestWeekday.avg))} en ${dias(year.bestWeekday.days)}` : ''}</div></div>
    </div>` : `<div class="empty"><div class="glyph"><span class="glyph-circle">${icon('calendar')}</span></div>
      <p class="empty-title">Sin bote en ${y} todavía</p><p>Apunta el primer bote y aquí verás tu año.</p>
      <button class="btn" data-action="bote-hoy">Apuntar bote</button></div>`}
  </section>
  <section class="card bolsa-card">
    <div class="bolsa-head"><h2>Tu bolsa de horas · saldo a ${fmtDate(today())}</h2><div class="bolsa-saldo" style="${bank < 0 ? 'color:var(--danger)' : ''}">${M.fmtHours(bank)}</div></div>
    <div class="bolsa-lines">
      ${bank < 0 ? 'Debes tiempo a la empresa.' : bank > 0 ? 'Tiempo a tu favor.' : 'Estás a cero.'}<br>
      Saldo a ${fmtDate(today())} · jornada de referencia ${(state.settings.workdayMinutes / 60).toString().replace('.', ',')} h/día.<br>
      Vacaciones en ${vacYear}: ${vacUsed} de ${dias(state.settings.vacationDays)} ${vacMode()} usados.
    </div>
    <div class="btn-row" style="margin-top:14px">
      <button class="btn secondary small-btn" data-action="hora-adjust">Ajustar bolsa</button>
      <button class="btn secondary small-btn" data-action="vac-range">Vacaciones por rango</button>
    </div>
  </section>
  ${fold(`Turnos de ${monthName(calMonth).split(' de ')[0]}`, `${monthShifts.length} en el mes`, monthShifts.map(sh =>
    `<button class="row" data-action="day" data-date="${sh.date}">
      <span class="dot8" style="background:var(--p-${{ trabajado: 'trab', libre: 'libre', vacaciones: 'vac', baja: 'baja', festivo: 'fest', previsto: 'prev' }[sh.type] || 'prev'}-d)"></span>
      <span class="grow"><span class="title lg">${TYPE_LABEL[sh.type]}</span>
      <span class="detail lg">${capFirst(fmtDate(sh.date, { weekday: 'long', day: 'numeric', month: 'long' }))}${sh.start ? ` · ${sh.start}–${sh.end}` : ''}</span></span>
      <span class="chev" aria-hidden="true">›</span></button>`).join(''), 'Sin turnos este mes.')}
  ${fold('Bote del mes', `${monthBotes.length} en el mes`, monthBotes.map(b =>
    `<button class="row" data-action="day" data-date="${b.date}">
      <span class="grow"><span class="title lg">${capFirst(fmtDate(b.date, { weekday: 'long', day: 'numeric' }))}</span>
      <span class="detail lg">${b.status === 'pendiente' ? 'Pendiente de cobrar' : `Cobrado · ${{ efectivo: 'Efectivo', tarjeta: 'Tarjeta', mixto: 'Mixto' }[b.method || 'efectivo']}`}</span></span>
      <span class="amount">${M.fmtEUR(b.amountCents)}</span></button>`).join(''), 'Sin bote este mes.')}
  ${fold('Ajustes de bolsa', `${horaAll.length} apuntados`, horaRows.map(h =>
    `<button class="row" data-action="hora-edit" data-id="${esc(h.id)}"><span class="grow"><span class="title lg">${esc(h.note || 'Ajuste')}</span>
      <span class="detail lg">${capFirst(fmtDate(h.date, { weekday: 'long', day: 'numeric', month: 'long' }))} · tocar para editar o borrar</span></span>
      <span class="amount">${M.fmtHours(h.minutes)}</span><span class="chev" aria-hidden="true">›</span></button>`).join('')
    + (horaAll.length > horaRows.length ? `<button class="btn secondary small-btn" data-action="hora-more" style="margin:8px">Ver más (${horaAll.length - horaRows.length} restantes)</button>` : ''), 'Sin ajustes de bolsa.')}
  `;
}
function miniLine(sh) {
  const toPct = t => { const [h, m] = t.split(':').map(Number); return (h * 60 + m) / 1440 * 100; };
  const a = toPct(sh.start), b = toPct(sh.end);
  const segs = b > a ? [[a, b]] : [[a, 100], [0, b]];
  return `<span class="mini-line" style="display:block">${segs.map(([x, y2]) =>
    `<i style="left:${x}%;width:${Math.max(2, y2 - x)}%"></i>`).join('')}</span>`;
}
function weekBars() {
  const t = today();
  const [y, m] = t.split('-').map(Number);
  const dim = M.daysInMonth(y, m);
  const weeks = [];
  for (let start = 1; start <= dim; start += 7) {
    const end = Math.min(dim, start + 6);
    const from = `${t.slice(0, 7)}-${String(start).padStart(2, '0')}`;
    const to = `${t.slice(0, 7)}-${String(end).padStart(2, '0')}`;
    weeks.push({ label: `${start}–${end}`, current: t >= from && t <= to, ...M.boteInRange(state, from, to) });
  }
  return weeks;
}
function shiftWeek(dir) {
  const monday = M.addDays(today(), -((new Date(today() + 'T12:00:00').getDay() + 6) % 7));
  calWeekBase = M.addDays(calWeekBase || monday, dir * 7);
  calMonth = calWeekBase.slice(0, 7);
  monthSlide = dir > 0 ? 1 : -1;
  render();
  announce(`Semana del ${fmtDate(calWeekBase, { day: 'numeric', month: 'long' })}`);
}
function bindCalendarSwipe(root) {
  const weekRows = $('#week-rows', root);
  if (weekRows) {
    let sx = 0, sy = 0, active = false, horizontal = false, touchId = null;
    weekRows.addEventListener('touchstart', e => {
      if (e.touches.length > 1) { active = false; return; }
      const t = e.changedTouches[0]; touchId = t.identifier; sx = t.clientX; sy = t.clientY; active = true; horizontal = false;
    }, { passive: true });
    weekRows.addEventListener('touchmove', e => {
      if (!active) return;
      const t = [...e.changedTouches].find(x => x.identifier === touchId); if (!t) return;
      const dx = t.clientX - sx, dy = t.clientY - sy;
      if (!horizontal && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.4) horizontal = true;
      if (horizontal) e.preventDefault(); // Argent: no sigue al dedo, solo blindaje
    }, { passive: false });
    const endW = e => {
      if (!active) return;
      const t = [...e.changedTouches].find(x => x.identifier === touchId); if (!t) return;
      active = false; weekRows.style.transform = ''; weekRows.style.opacity = '';
      if (!horizontal || e.type === 'touchcancel') return;
      suppressClickUntil = Date.now() + 450;
      const dx = t.clientX - sx;
      if (Math.abs(dx) > 42) shiftWeek(dx < 0 ? 1 : -1);
    };
    weekRows.addEventListener('touchend', endW, { passive: true });
    weekRows.addEventListener('touchcancel', endW, { passive: true });
    return;
  }
  const grid = $('#cal-grid', root);
  if (!grid) return;
  let sx = 0, sy = 0, active = false, horizontal = false, touchId = null, baseX = 0;
  const resetGrid = () => { grid.style.transform = ''; grid.style.opacity = ''; grid.style.transition = ''; grid.style.animation = ''; };
  grid.addEventListener('touchstart', e => {
    if (e.touches.length > 1) { active = false; touchId = null; resetGrid(); return; } // pinch: no es swipe
    const t = e.changedTouches[0];
    touchId = t.identifier; sx = t.clientX; sy = t.clientY; active = true; horizontal = false;
    baseX = currentTranslate(grid).x; // re-agarrar a mitad de la vuelta, sin salto
    grid.style.transition = 'none';
  }, { passive: true });
  grid.addEventListener('touchmove', e => {
    if (!active || e.touches.length > 1) { if (e.touches.length > 1) { active = false; resetGrid(); } return; }
    const t = [...e.changedTouches].find(x => x.identifier === touchId);
    if (!t) return;
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (!horizontal && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.4) horizontal = true;
    if (horizontal) {
      e.preventDefault(); // blindado: nunca dispara «volver atrás»
      grid.style.animation = 'none'; // Argent: la rejilla no sigue al dedo
    }
  }, { passive: false });
  const end = e => {
    if (!active) return;
    const t = [...e.changedTouches].find(x => x.identifier === touchId);
    if (!t) return;
    active = false; touchId = null;
    grid.style.transition = '';
    if (!horizontal) { resetGrid(); return; }
    // El click que sigue al swipe no debe abrir el día bajo el dedo. La
    // guarda es global: si el mes cambia, la rejilla vieja ya no existe y
    // un listener sobre ella no atraparía un click reasignado a la nueva.
    suppressClickUntil = Date.now() + 450;
    if (e.type === 'touchcancel') { resetGrid(); return; }
    const dx = t.clientX - sx;
    if (Math.abs(dx) > 42) {
      monthSlide = dx < 0 ? 1 : -1;
      calMonth = shiftPeriod(calMonth, dx < 0 ? 1 : -1);
      render();
      announce(capFirst(monthName(calMonth)));
    } else {
      resetGrid();
    }
  };
  grid.addEventListener('touchend', end, { passive: true });
  grid.addEventListener('touchcancel', end, { passive: true });
}
function openMonthJump() {
  const [y] = calMonth.split('-').map(Number);
  openSheet(`<h2>Ir a un mes</h2>
    ${field('Mes', `<input type="month" id="mj-month" value="${calMonth}" placeholder="AAAA-MM" autocomplete="off">`)}
    <button class="btn" id="mj-go">Ir</button>
    <div class="chips" style="margin-top:14px">${[y - 1, y, y + 1].map(yy =>
      `<button class="chip" data-year="${yy}">${yy}</button>`).join('')}</div>`, sheet => {
    $('#mj-go', sheet).onclick = () => {
      const v = $('#mj-month', sheet).value;
      if (/^\d{4}-(0[1-9]|1[0-2])$/.test(v) && v >= '0001-01') { monthSlide = v > calMonth ? 1 : -1; calMonth = clampPeriod(v); calWeekBase = null; closeSheet(); render(); announce(capFirst(monthName(calMonth))); }
    };
    sheet.querySelectorAll('[data-year]').forEach(b => b.onclick = () => {
      monthSlide = Number(b.dataset.year) > Number(calMonth.slice(0, 4)) ? 1 : -1;
      calMonth = clampPeriod(`${b.dataset.year}-${calMonth.slice(5, 7)}`); calWeekBase = null; closeSheet(); render(); announce(capFirst(monthName(calMonth)));
    });
  });
}

// ---------- Finanzas ----------
function paymentRow(p) {
  const statusPill = p.status === 'pagado' ? '<span class="pill ok">Apuntado ✓</span>'
    : p.status === 'vencido' ? '<span class="pill bad">Vencido</span>'
    : p.status === 'hoy' ? '<span class="pill warn">Vence hoy</span>' : '<span class="pill">Pendiente</span>';
  const freq = p.type === 'recurring' ? freqLabel(state.recurring.find(r => r.id === p.id) || p) : 'Fecha exacta';
  const inner = `<div class="pay-row">
    <button class="row pay-main" data-action="edit-payment" data-type="${p.type}" data-id="${esc(p.id)}" data-period="${p.period || ''}"
      aria-label="Editar ${esc(p.name)}"><span class="grow">
      <span class="title lg">${esc(p.name)}</span>
      <span class="detail lg">${capFirst(fmtDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' }))} · ${esc(freq)}</span></span>
    ${statusPill}<span class="amount">${p.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(p.amountCents)}</span></button>
    ${p.status === 'pagado'
      ? `<button class="pay-btn secondary" data-action="unpay" data-type="${p.type}" data-id="${esc(p.id)}" data-period="${p.period || ''}">Desapuntar</button>`
      : `<button class="pay-btn" data-action="pay" data-type="${p.type}" data-id="${esc(p.id)}" data-period="${p.period || ''}">Apuntar</button>`}
  </div>`;
  const actions = p.status === 'pagado'
    ? `<button data-action="unpay" data-type="${p.type}" data-id="${esc(p.id)}" data-period="${p.period || ''}">Deshacer</button>`
    : `<button class="pay" data-action="pay" data-type="${p.type}" data-id="${esc(p.id)}" data-period="${p.period || ''}">Apuntar</button>
       <button data-action="edit-payment" data-type="${p.type}" data-id="${esc(p.id)}">Editar</button>
       <button class="del" data-action="delete-payment" data-type="${p.type}" data-id="${esc(p.id)}">Borrar</button>`;
  return swipeRow(inner, actions);
}
// La lista del mes sale del modelo: la copia local no miraba el ancla y
// enseñaba como pendiente un pago fijo en meses anteriores a su primer mes.
const allPaymentsForMonth = period => M.allPaymentsForMonth(state, period, today());
function renderFinanzas() {
  const ms = M.monthSummary(state, finMonth);
  const movements = state.movements.filter(m => M.monthKey(m.date) === finMonth)
    .sort((a, b) => b.date.localeCompare(a.date));
  const payments = allPaymentsForMonth(finMonth);
  const upcoming = payments.filter(p => p.status !== 'pagado');
  const done = payments.filter(p => p.status === 'pagado');
  const cuotas = state.scheduled.filter(p => !p.paidMovementId && p.kind !== 'ingreso');
  const cuotasTotal = cuotas.reduce((sum, p) => sum + p.amountCents, 0);
  const isCurrent = finMonth === today().slice(0, 7);
  const monthLabel = new Intl.DateTimeFormat('es-ES', { month: 'long' })
    .format(new Date(finMonth + '-15T12:00:00'));
  // Detalle de Entra: ingresos apuntados frente a bote cobrado, sin mezclar
  // la nomina. El bote que suma en Entra es el cobrado no incomeOff (con
  // patas o historico) y solo si el ajuste esta encendido.
  const boteRows = state.bote.filter(b => b.date.startsWith(finMonth) && b.status !== 'pendiente' && b.amountCents > 0);
  const boteCobrado = boteRows.reduce((s, b) => s + b.amountCents, 0);
  const boteEnEntra = state.settings.boteIncome
    ? boteRows.filter(b => !b.incomeOff).reduce((s, b) => s + b.amountCents, 0) : 0;
  const ingresosApuntados = ms.entra - boteEnEntra;
  const botePendiente = state.bote.filter(b => b.date.startsWith(finMonth) && b.status === 'pendiente' && b.amountCents > 0)
    .reduce((s, b) => s + b.amountCents, 0);
  const entraDetail = !boteCobrado
    ? `Ingresos apuntados ${M.fmtEUR(ingresosApuntados)} · sin bote cobrado este mes${botePendiente ? ` · bote pendiente de cobrar ${M.fmtEUR(botePendiente)}` : ''}`
    : !state.settings.boteIncome
      ? `Ingresos apuntados ${M.fmtEUR(ingresosApuntados)} · bote cobrado ${M.fmtEUR(boteCobrado)} (no suma: el bote no cuenta como ingreso)`
      : boteEnEntra < boteCobrado
        ? `Ingresos apuntados ${M.fmtEUR(ingresosApuntados)} · bote cobrado ${M.fmtEUR(boteCobrado)} (parte cobrada con el ajuste apagado, no suma)`
        : `Ingresos apuntados ${M.fmtEUR(ingresosApuntados)} · bote cobrado ${M.fmtEUR(boteCobrado)} (aparte de tu nómina)`;
  // Prevision de bote: solo mes actual, con media real del mes (bote cobrado
  // por dia con bote) y turnos previstos que quedan. Sin datos, no se pinta.
  const t = today();
  const previstosRestantes = isCurrent ? state.shifts.filter(s => s.type === 'previsto' && s.date >= t && s.date.startsWith(finMonth) &&
    !(s.date === t && state.bote.some(b => b.date === t && b.status !== 'pendiente' && b.amountCents > 0))).length : 0;
  const forecastBote = isCurrent && ms.bote.days > 0 && previstosRestantes > 0
    ? ms.bote.totalCents + Math.round(ms.bote.totalCents / ms.bote.days * previstosRestantes) : null;
  return `
  ${header('Finanzas')}
  <h2 class="section-title" style="margin-top:0">Dinero</h2>
  ${monthNav('fin-', finMonth, isCurrent)}
  <section class="card fin-summary">
    <h3>El mes de ${monthLabel}, en claro</h3>
    <div class="fin-flow"><span class="flabel">Entra</span><span class="fvalue">${fmtSignedEUR(ms.entra, '+')}</span></div>
    <p class="fin-detail">${entraDetail}</p>
    <div class="fin-flow"><span class="flabel">Sale</span><span class="fvalue dim">${fmtSignedEUR(ms.sale, '−')}</span></div>
    <div class="queda-row"><span class="flabel">Queda</span><span class="fvalue">${M.fmtEUR(ms.queda)}</span></div>
    ${forecastBote !== null ? `<p class="fin-forecast">Previsión: a tu media por día trabajado, y si se cumplen los turnos previstos que quedan, ${monthLabel} cerraría con unos ${M.fmtEUR(forecastBote)} de bote.</p>` : ''}
  </section>
  <section class="card">
    <h3>Entre todas tus cuentas</h3>
    <div class="big fin">${M.fmtEUR(M.totalBalance(state))}</div>
    <div style="margin-top:16px">${state.accounts.map(a => `<button class="account-row" data-action="adjust" data-id="${esc(a.id)}">
      <span class="aname">${esc(a.name)} <span class="muted small">· ${M.ACCOUNT_TYPES[a.type] || 'Otra'}</span>${a.confirmed ? '' : ' <span class="unfixed" style="color:var(--amber);font-size:12px;font-weight:600">sin fijar</span>'}</span>
      <span class="abal">${M.fmtEUR(M.accountBalance(state, a))}</span><span class="chev" aria-hidden="true">›</span></button>`).join('')}
    <button class="add-account" data-action="add-account">+ Otra cuenta</button></div>
  </section>
  <div class="quick-actions">
    <button data-action="quick-gasto">${icon('arrowUpRight')}Gasto</button>
    <button data-action="quick-ingreso">${icon('arrowDownLeft')}Ingreso</button>
    <button data-action="transfer">${icon('arrowLeftRight')}Mover</button>
  </div>
  <h2 class="section-title" style="font-size:18px">Por categoría · ${monthLabel}</h2>
  <div class="segmented" style="margin-bottom:12px">
    <button data-action="fin-cat-kind" data-v="gasto" class="${finCatKind === 'gasto' ? 'active' : ''}">Gasto</button>
    <button data-action="fin-cat-kind" data-v="ingreso" class="${finCatKind === 'ingreso' ? 'active' : ''}">Ingreso</button>
  </div>
  <section class="card list-card">${(() => {
    const rows = categorySummaryRows(finMonth, finCatKind);
    const max = Math.max(1, ...rows.map(r => r.totalCents));
    return rows.length ? rows.map(r => `<button class="row cat-row" data-action="category-menu" data-c="${esc(r.category)}" data-kind="${finCatKind}">
      <span class="grow"><span class="title lg">${esc(r.category)}</span>${r.count ? `<br><span class="detail lg">${r.count} ${r.count === 1 ? 'movimiento' : 'movimientos'}</span>` : ''}
      <span class="cat-bar"><i style="width:${Math.round(r.totalCents / max * 100)}%"></i></span></span>
      <span class="amount">${finCatKind === 'ingreso' ? '+' : '−'}${M.fmtEUR(r.totalCents)}</span></button>`).join('')
      : `<div class="fold-empty" style="color:var(--dim);font-size:14px;padding:14px;text-align:center">Sin ${finCatKind === 'gasto' ? 'gastos' : 'ingresos'} por categoría este mes.</div>`;
  })()}</section>
  <h2 class="section-title" style="font-size:18px">Movimientos</h2>
  <section class="card list-card">
    ${movements.length ? movements.map(m => swipeRow(
      `<button class="row" data-action="movement" data-id="${esc(m.id)}"><span class="grow">
         <span class="title lg">${esc(m.note || m.category)}</span>
         <span class="detail lg">${capFirst(fmtDate(m.date, { weekday: 'short', day: 'numeric', month: 'short' }))} · ${esc(m.category)} · ${esc(state.accounts.find(a => a.id === m.accountId)?.name || '')}</span></span>
       <span class="amount ${m.kind === 'gasto' ? 'neg' : 'pos'}">${m.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(m.amountCents)}</span></button>`,
      `<button data-action="movement" data-id="${esc(m.id)}">Editar</button>
       <button class="del" data-action="delete-movement" data-id="${esc(m.id)}">Borrar</button>`)).join('')
    : `<div class="empty"><div class="glyph"><span class="glyph-circle">${icon('wallet')}</span></div>
       <p class="empty-title">Sin movimientos este mes</p>
       <p>${ms.bote.days ? `Aunque sí hay bote: ${M.fmtEUR(ms.bote.totalCents)} en ${dias(ms.bote.days)}.` : 'Apunta el primer gasto o ingreso.'}</p>
       <button class="btn" data-action="add-movement">Apuntar movimiento</button></div>`}
  </section>
  <h2 class="section-title">Pagos</h2>
  <p class="section-hint">Toca un pago para editarlo; «Apuntar» lo apunta con el importe real. También puedes deslizar la fila</p>
  <section class="card list-card">
    ${payments.length || state.recurring.length || cuotas.length ? `
    <div class="pay-group-title">Próximos pagos</div>
    ${upcoming.length ? upcoming.map(paymentRow).join('')
      : '<div class="fold-empty" style="color:var(--dim);font-size:14px;padding:12px;text-align:center">Nada pendiente este mes.</div>'}
    ${done.length ? `<div class="pay-group-title">Ya apuntados</div>${done.map(paymentRow).join('')}` : ''}
    ${state.recurring.length ? `<div class="pay-group-title">Con fecha fija</div>
      ${[...state.recurring].sort((a, b) => a.day - b.day).map(r =>
      `<button class="row" data-action="edit-payment" data-type="recurring" data-id="${esc(r.id)}">
        <span class="grow"><span class="title lg">${esc(r.name)}</span>
        <span class="detail lg">${esc(freqLabel(r))}${r.kind === 'ingreso' ? ' · ingreso' : ''}${r.endDate ? ` · hasta el ${fmtDate(r.endDate)}` : ''}</span></span>
        <span class="amount">${r.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(r.amountCents)}</span>
        <span class="chev" aria-hidden="true">›</span></button>`).join('')}` : ''}
    ${cuotas.length ? `<div class="totals-line"><span>Cuotas con fecha exacta pendientes (${cuotas.length})</span>
      <strong>${M.fmtEUR(cuotasTotal)}</strong></div>` : ''}`
    : `<div class="empty"><div class="glyph"><span class="glyph-circle">${icon('clock')}</span></div>
       <p class="empty-title">Sin pagos este mes</p><p>Añade un pago fijo y Áine te lo recordará aquí.</p>
       <button class="btn" data-action="add-recurring">Añadir pago fijo</button></div>`}
    <div class="btn-row" style="margin:12px 8px 8px">
      <button class="btn secondary small-btn" data-action="add-recurring">+ Pago fijo</button>
      <button class="btn secondary small-btn" data-action="add-scheduled">+ Fecha exacta</button>
    </div>
  </section>`;
}

// ---------- Ajustes ----------
let catKind = 'gasto';
function renderAjustes() {
  const s = state.settings;
  const lastExport = safeGet('aine-last-export') || safeGet('argent-last-export');
  const stale = !lastExport || (Date.now() - Number(lastExport)) > 30 * 864e5;
  return `
  ${header('Ajustes', { search: false })}
  <section class="card settings-card"><h2>Apariencia</h2>
    <p class="desc">Oscuro es el modo principal de Áine; el claro queda a un toque.</p>
    <div class="segmented" style="grid-template-columns:repeat(3,minmax(0,1fr));margin:0">
      ${[['dark', 'Oscuro'], ['light', 'Claro'], ['system', 'Sistema']].map(([v, l]) =>
        `<button data-action="theme" data-v="${v}" class="${s.theme === v ? 'active' : ''}">${l}</button>`).join('')}
    </div>
    <div class="row plain" style="margin-top:8px"><span class="grow"><span class="title lg">Vibración suave</span>
      <span class="detail lg">Al apuntar bote o confirmar turno</span></span>
      <button class="switch ${s.vibration ? 'on' : ''}" data-action="vibration" role="switch" aria-label="Vibración suave" aria-checked="${!!s.vibration}"></button></div>
  </section>
  <section class="card settings-card"><h2>Calendario laboral</h2>
    <p class="desc">Tu jornada de referencia marca cuánto suma o resta cada turno en la bolsa.</p>
    ${field('Jornada de referencia', `<span class="suffix-wrap" style="display:block"><input id="set-work" inputmode="decimal" value="${(s.workdayMinutes / 60).toString().replace('.', ',')}"><span class="suffix">h/día</span></span>`)}
    ${field('Vacaciones al año', `<span class="suffix-wrap" style="display:block"><input id="set-vac" inputmode="numeric" value="${s.vacationDays}"><span class="suffix">días</span></span>`)}
    <div class="field"><label>Cómo cuentan las vacaciones</label>
      <div class="segmented" style="margin:0">
        <button data-action="vac-mode" data-v="laborables" class="${vacMode() === 'laborables' ? 'active' : ''}">Laborables</button>
        <button data-action="vac-mode" data-v="naturales" class="${vacMode() === 'naturales' ? 'active' : ''}">Naturales</button>
      </div>
      <div class="help">Laborables: fines de semana y festivos no gastan vacaciones. Se guarda al momento, como el resto de ajustes.</div></div>
  </section>
  <section class="card settings-card"><h2>Festivos locales</h2>
    <p class="desc">Los de tu municipio, además de los cargados en Áine${holidayYearsLoaded().length ? ` (${holidayYearsLoaded().join(', ')})` : ''}.</p>
    ${field('Municipio', `<input id="set-municipality" value="${esc(s.municipality || '')}" placeholder="Tu municipio">`)}
    ${localHolidayEntries().sort((a, b) => a[0].localeCompare(b[0])).map(([d, n]) =>
      `<div class="row plain"><span class="grow"><span class="title lg">${esc(n)}</span>
        <span class="detail lg">${capFirst(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }))}</span></span>
        <button class="chip-del" data-action="del-local-holiday" data-date="${esc(d)}" aria-label="Quitar ${esc(n)}">${icon('trash')}</button></div>`).join('')
      || '<p class="muted small">Sin festivos locales añadidos.</p>'}
    <div class="grid2" style="margin-top:12px">
      ${field('Fecha', `<input type="date" id="lh-date" value="${today()}">`)}
      ${field('Nombre', `<input id="lh-name" placeholder="Fiestas patronales…">`)}
    </div>
    <button class="btn secondary" data-action="add-local-holiday">Añadir festivo local</button>
  </section>
  <section class="card settings-card"><h2>Dinero</h2>
    <p class="desc">El salario es solo una referencia: la previsión nunca cuenta una nómina media. Las cuentas se ajustan desde Hoy o Finanzas.</p>
    <div style="margin-top:14px">
    ${field('Salario (opcional)', `<span class="suffix-wrap" style="display:block"><input id="set-salary" inputmode="decimal" placeholder="Sin fijar" value="${s.salaryCents ? (s.salaryCents / 100).toFixed(2).replace('.', ',') : ''}"><span class="suffix">€/mes</span></span>
      <div class="help">Solo como referencia tuya. Cada mes cobras una cantidad distinta, así que no entra en la previsión.</div>`)}
    </div>
    <div class="row plain"><span class="grow"><span class="title lg">El bote cuenta como ingreso</span>
      <span class="detail lg">Suma en el resumen del mes y entra en Efectivo</span></span>
      <button class="switch ${s.boteIncome ? 'on' : ''}" data-action="bote-income" role="switch" aria-label="El bote cuenta como ingreso" aria-checked="${!!s.boteIncome}"></button></div>
    <p class="muted small">Los ajustes se guardan al momento al salir de cada campo.</p>
  </section>
  <section class="card settings-card"><h2>Categorías</h2>
    <p class="desc">Las que usas al apuntar gastos e ingresos.</p>
    <div class="segmented" style="margin-bottom:12px">
      <button data-action="cat-kind" data-v="gasto" class="${catKind === 'gasto' ? 'active' : ''}">Gasto</button>
      <button data-action="cat-kind" data-v="ingreso" class="${catKind === 'ingreso' ? 'active' : ''}">Ingreso</button>
    </div>
    <div class="chips">${M.normalizeCategories(state.categories)[catKind].map(c =>
      `<span class="chip"><button data-action="category-menu" data-c="${esc(c)}" data-kind="${catKind}" aria-label="Renombrar o borrar ${esc(c)}" style="min-height:44px">${esc(c)}</button><button class="chip-del" data-action="del-category" data-c="${esc(c)}" aria-label="Borrar ${esc(c)} reasignando sus movimientos">${icon('trash')}</button></span>`).join('')}</div>
    <p class="muted small">Toca una categoría para renombrarla; la papelera la borra reasignando sus movimientos a otra.</p>
    <div class="btn-row" style="margin-top:14px">
      <input id="new-category" class="text-input" aria-label="Nueva categoría de ${catKind}" placeholder="Nueva categoría de ${catKind}">
      <button class="btn secondary" style="flex:none;width:auto;min-height:52px" data-action="add-category">Añadir</button>
    </div>
  </section>
  <section class="card settings-card"><h2>Cuenta y sincronización</h2>
    ${syncClient.session ? `
    <p class="desc">Sesión iniciada como <strong>${esc(syncClient.session.user.email || 'tu cuenta')}</strong>.
    Tus cambios se suben solos a la nube; si entras en otro aparato con la misma cuenta, se descargan allí.</p>
    <p class="desc" aria-live="polite">${esc(syncStatusText())}</p>
    <div class="backup-grid">
      <button class="btn" data-action="sync-now">Sincronizar ahora</button>
      <button class="btn secondary" data-action="sync-logout">Cerrar sesión</button>
    </div>` : `
    <p class="desc">Sin cuenta, tus datos viven solo en este dispositivo. Con cuenta se guardan
    también en la nube y Áine los sincroniza sola entre aparatos. Cada persona ve solo lo suyo.</p>
    <div class="backup-grid">
      <button class="btn" data-action="sync-login">Entrar</button>
      <button class="btn secondary" data-action="sync-signup">Crear cuenta</button>
    </div>`}
  </section>
  <section class="card settings-card"><h2>Copia de seguridad</h2>
    <p class="desc">${stale
      ? 'Tu última copia es antigua o no has exportado ninguna en este aparato. Exporta una y guárdala donde quieras.'
      : `Última copia exportada el ${fmtDate(M.todayStr(new Date(Number(lastExport))))}.`}
    Antes de importar se guarda una copia automática de lo que hay. También acepta copias de Argent.</p>
    <div class="backup-grid">
      <button class="btn" data-action="export">${icon('download')}Exportar</button>
      <button class="btn" data-action="import">${icon('upload')}Importar</button>
    </div>
    <button class="btn secondary" data-action="restore-auto" style="margin-top:10px">Restaurar copia automática previa</button>
    ${corruptRaw ? `<button class="btn secondary" data-action="export-corrupt" style="margin-top:10px">Exportar texto original dañado</button>
    <button class="btn secondary" data-action="corrupt-accept" style="margin-top:10px">Seguir con lo recuperado</button>` : ''}
    <p class="desc" id="storage-usage" style="margin-top:14px">Calculando el espacio que usa Áine…</p>
  </section>
  <p class="footer-counts">${state.movements.length} ${state.movements.length === 1 ? 'movimiento' : 'movimientos'} · ${dias(state.bote.length)} de bote · ${dias(state.shifts.length)} marcados<br>
  ${syncClient.session ? 'Áine guarda tus datos en este dispositivo y los sincroniza con tu cuenta.' : 'Áine guarda tus datos solo en este dispositivo.'}</p>`;
}

// ---------- Hojas de acción ----------
function openAddMenu() {
  const item = (action, ico, label, detail) => `<button class="menu-item" data-menu="${action}">
    <span class="ico">${icon(ico)}</span><span class="grow">${label}<span class="menu-detail">${detail}</span></span><span class="chev" aria-hidden="true">›</span></button>`;
  openSheet(`<h2>¿Qué apuntas?</h2>
    <button class="add-hero" data-menu="close-day"><span class="ico">${icon('bolt')}</span>
      <span class="grow">Cerrar el día<span class="menu-detail">Turno, bote y gasto en un paso</span></span>
      <span class="chev" aria-hidden="true" style="color:inherit">›</span></button>
    ${item('bote', 'coins', 'Bote de hoy', 'Entra en Efectivo')}
    ${item('shift', 'calendarClock', 'Turno', 'Trabajado, libre, vacaciones…')}
    ${item('gasto', 'arrowUpRight', 'Gasto', 'Sale de una cuenta')}
    ${item('ingreso', 'arrowDownLeft', 'Ingreso', 'Entra en una cuenta')}
    ${item('transfer', 'arrowLeftRight', 'Transferencia', 'Mover entre tus cuentas')}
    ${item('hora', 'clock', 'Ajuste de bolsa', 'Horas a favor o que debes')}`, sheet => {
    sheet.querySelectorAll('[data-menu]').forEach(b => b.onclick = () => {
      chainSheet(() => ({
        'close-day': () => openCloseDay(today()),
        bote: () => openBoteSheet(today()),
        shift: () => openShiftSheet(today()),
        gasto: () => openMovementSheet(null, 'gasto'),
        ingreso: () => openMovementSheet(null, 'ingreso'),
        transfer: () => openTransferSheet(),
        hora: () => openHoraAdjust(),
      })[b.dataset.menu]());
    });
  });
}
function openHoraAdjust(existing = null) {
  const bank = M.hoursBankMinutes(state);
  openSheet(`<h2>${existing ? 'Editar ajuste de bolsa' : 'Ajustar bolsa'}</h2>
    <p class="muted">Saldo actual: <strong style="color:var(--text)">${M.fmtHours(bank)}</strong>.
    ${bank < 0 ? 'Debes tiempo.' : bank > 0 ? 'Tiempo a tu favor.' : 'Estás a cero.'}</p>
    <div class="quick-amounts" role="group" aria-label="Atajos de horas">
      ${[[-120, '−2 h'], [-60, '−1 h'], [-30, '−30 min'], [30, '+30 min'], [60, '+1 h'], [120, '+2 h']].map(([v, l]) =>
        `<button type="button" data-hora-quick="${v}">${l}</button>`).join('')}
    </div>
    ${bank !== 0 ? `<button type="button" class="btn secondary" id="h-zero" style="margin-bottom:14px">Dejar la bolsa a cero (${M.fmtHours(-bank)})</button>` : ''}
    ${signField('Horas (+ a tu favor, − debes)', 'h-amount', `placeholder="-1" value="${existing ? (existing.minutes / 60).toString().replace('.', ',') : ''}"`)}
    ${field('Fecha', `<input type="date" id="h-date" value="${existing?.date || today()}">`)}
    ${field('Concepto', `<input id="h-note" placeholder="Hora debida…" value="${esc(existing?.note || '')}">`)}
    <button class="btn" id="h-save">Guardar ajuste</button>
    ${existing ? '<button class="btn danger" id="h-delete" style="margin-top:10px">Borrar ajuste</button>' : ''}`, sheet => {
    const amount = $('#h-amount', sheet);
    const markQuick = () => {
      const v = parseFloat(String(amount.value).replace(',', '.'));
      sheet.querySelectorAll('[data-hora-quick]').forEach(b =>
        b.classList.toggle('active', Number.isFinite(v) && Math.round(v * 60) === Number(b.dataset.horaQuick)));
    };
    sheet.querySelectorAll('[data-hora-quick]').forEach(b => b.onclick = () => {
      amount.value = (Number(b.dataset.horaQuick) / 60).toString().replace('.', ',');
      markQuick(); vibrate();
    });
    amount.oninput = markQuick;
    const zero = $('#h-zero', sheet);
    if (zero) zero.onclick = () => {
      amount.value = (-bank / 60).toString().replace('.', ',');
      if (!$('#h-note', sheet).value.trim()) $('#h-note', sheet).value = 'Puesta a cero';
      markQuick(); vibrate();
    };
    const hDel = $('#h-delete', sheet);
    if (hDel) hDel.onclick = () => {
      withUndo('Ajuste de bolsa borrado.', () => { state.hora = state.hora.filter(h => h.id !== existing.id); });
      closeSheet();
    };
    $('#h-save', sheet).onclick = () => {
      const raw = String(amount.value).trim();
      const v = /^-?\d+([.,]\d{1,2})?$/.test(raw) ? parseFloat(raw.replace(',', '.')) : NaN;
      const date = $('#h-date', sheet).value;
      if (!Number.isFinite(v) || v === 0 || Math.abs(v) > 744) { toast('Importe de horas no válido.'); return; }
      if (!M.isDateStr(date)) { toast('Fecha no válida.'); return; }
      withUndo('Bolsa ajustada.', () => {
        if (existing) Object.assign(existing, { date, minutes: Math.round(v * 60), note: $('#h-note', sheet).value.trim() });
        else state.hora.push({ id: M.uid(), date, minutes: Math.round(v * 60), note: $('#h-note', sheet).value.trim() });
      });
      closeSheet();
    };
  });
}
function openTransferSheet() {
  const [first, second] = state.accounts;
  openSheet(`<h2>Mover dinero</h2>
    ${field('Desde', `<select id="t-from">${accountOptions(first?.id)}</select>`)}
    ${field('Hasta', `<select id="t-to">${accountOptions(second?.id || first?.id)}</select>`)}
    ${field('Importe (€)', `<input id="t-amount" inputmode="decimal" placeholder="0,00">`)}
    ${field('Fecha', `<input type="date" id="t-date" value="${today()}">`)}
    <button class="btn" id="t-save">Mover</button>`, sheet => {
    $('#t-save', sheet).onclick = () => {
      const from = $('#t-from', sheet).value, to = $('#t-to', sheet).value;
      const cents = M.parseEUR($('#t-amount', sheet).value);
      const date = $('#t-date', sheet).value;
      if (from === to) { toast('Elige dos cuentas distintas.'); return; }
      if (!M.isDateStr(date) || !(cents > 0)) { toast('Revisa la fecha y el importe.'); return; }
      const nameOf = id => state.accounts.find(a => a.id === id)?.name || '';
      withUndo('Dinero movido.', () => {
        const linkId = M.uid();
        state.movements.push(
          { id: M.uid(), date, kind: 'gasto', amountCents: cents, accountId: from, category: 'Transferencia', note: `Transferencia a ${nameOf(to)}`, link: { type: 'transfer', id: linkId } },
          { id: M.uid(), date, kind: 'ingreso', amountCents: cents, accountId: to, category: 'Transferencia', note: `Transferencia de ${nameOf(from)}`, link: { type: 'transfer', id: linkId } },
        );
      });
      closeSheet();
    };
  });
}
function openAddAccount() {
  let type = 'tarjeta';
  openSheet(`<h2>Otra cuenta</h2>
    ${field('Nombre', `<input id="ac-name" placeholder="Tarjeta de ahorro, otra tarjeta…">`)}
    <div class="field"><label>Tipo</label><div class="segmented" id="ac-type" style="margin:0">
      ${[['tarjeta', 'Tarjeta'], ['otra', 'Otra']].map(([v, l]) =>
        `<button type="button" data-ac-type="${v}" class="${type === v ? 'active' : ''}">${l}</button>`).join('')}
    </div></div>
    ${field('Saldo de hoy (€)', `<input id="ac-amount" inputmode="decimal" placeholder="0,00">`)}
    <button class="btn" id="ac-save">Añadir cuenta</button>`, sheet => {
    sheet.querySelectorAll('[data-ac-type]').forEach(b => b.onclick = () => {
      type = b.dataset.acType;
      sheet.querySelectorAll('[data-ac-type]').forEach(x => x.classList.toggle('active', x === b));
    });
    $('#ac-save', sheet).onclick = () => {
      const name = $('#ac-name', sheet).value.trim();
      const cents = M.parseEUR($('#ac-amount', sheet).value);
      if (!name) { toast('Ponle un nombre a la cuenta.'); return; }
      if (state.accounts.some(a => M.normalizeText(a.name) === M.normalizeText(name))) {
        toast('Ya tienes una cuenta con ese nombre.'); return;
      }
      withUndo('Cuenta añadida.', () => state.accounts.push({
        id: M.uid(), name, type,
        openingCents: cents || 0, openingDate: cents === null ? null : today(),
        openingBaselineCents: 0, confirmed: cents !== null,
      }));
      closeSheet();
    };
  });
}
function openBoteSheet(date) {
  const existing = state.bote.find(b => b.date === date);
  let pending = existing?.status === 'pendiente';
  let method = existing?.method || 'efectivo';
  openSheet(`<h2>Bote</h2>
    ${amountKeypadHTML('b')}
    ${field('Fecha', `<input type="date" id="b-date" value="${date}">`)}
    <div class="field"><label>Método</label><div class="segmented" id="b-method" style="grid-template-columns:repeat(3,minmax(0,1fr));margin:0">
      ${[['efectivo','Efectivo'],['tarjeta','Tarjeta'],['mixto','Mixto']].map(([v,l]) =>
        `<button type="button" data-method="${v}" class="${method === v ? 'active' : ''}">${l}</button>`).join('')}
    </div></div>
    <div id="b-mixed" ${method === 'mixto' ? '' : 'hidden'}>
      ${field('En efectivo (€)', `<input id="b-cash" inputmode="decimal" placeholder="0,00" value="${(existing?.cashCents != null ? existing.cashCents : Math.round((existing?.amountCents || 0) / 2)) ? ((existing?.cashCents != null ? existing.cashCents : Math.round((existing?.amountCents || 0) / 2))/100).toFixed(2).replace('.',',') : ''}">`)}
      <p class="muted small">El resto entra por tarjeta en Banco.</p>
    </div>
    ${field('Nota (opcional)', `<input id="b-note" value="${esc(existing?.note || '')}" placeholder="Nota del bote…">`)}
    <div class="field"><label>Estado</label><div class="segmented" id="b-status" style="margin:0">
      <button type="button" data-status="cobrado" class="${pending ? '' : 'active'}">Ya cobrado</button>
      <button type="button" data-status="pendiente" class="${pending ? 'active' : ''}">Pendiente</button>
    </div></div>
    <button class="btn" id="b-save">Guardar bote</button>
    ${existing ? '<button class="btn danger" id="b-delete" style="margin-top:10px">Borrar bote</button>' : ''}`, sheet => {
    const amount = bindAmountKeypad(sheet, 'b', { initialCents: existing?.amountCents || 0, source: 'bote' });
    sheet.querySelectorAll('[data-method]').forEach(b => b.onclick = () => {
      method = b.dataset.method;
      sheet.querySelectorAll('[data-method]').forEach(x => x.classList.toggle('active', x === b));
      $('#b-mixed', sheet).hidden = method !== 'mixto';
    });
    sheet.querySelectorAll('[data-status]').forEach(b => b.onclick = () => {
      pending = b.dataset.status === 'pendiente';
      sheet.querySelectorAll('[data-status]').forEach(x => x.classList.toggle('active', x === b));
    });
    $('#b-save', sheet).onclick = () => {
      const d = $('#b-date', sheet).value;
      // Pendiente puede ir sin importe: aún no sabes cuánto te darán.
      const cents = amount.cents() ?? (pending ? 0 : null);
      if (!M.isDateStr(d) || cents === null || cents < 0 || (!pending && cents <= 0)) { toast('Revisa la fecha y el importe.'); return; }
      if (existing && d !== date && state.bote.some(b => b.date === d)) {
        toast('Ese día ya tiene bote: edítalo o bórralo antes de mover este.'); return;
      }
      // Mover un bote que ya tenía movimientos no puede perderlos por el
      // camino: histórico solo si nunca creó dinero.
      const historical = existing?.status !== 'pendiente' && !!existing?.historical && !existing?.movementId && !existing?.movementIds?.length;
      const cashCents = method === 'mixto' ? M.parseEUR($('#b-cash', sheet).value) : null;
      if (method === 'mixto' && (cashCents === null || cashCents < 0 || cashCents > cents)) { toast('Revisa cuánto va en efectivo.'); return; }
      withUndo('Bote apuntado.', () => {
        if (existing && d !== date) M.deleteBote(state, date);
        M.upsertBote(state, { date: d, amountCents: cents, status: pending ? 'pendiente' : 'cobrado',
          method, cashCents, note: $('#b-note', sheet).value.trim() }, { historical });
      });
      closeSheet();
    };
    const del = $('#b-delete', sheet);
    if (del) del.onclick = () => { withUndo('Bote borrado.', () => M.deleteBote(state, date)); closeSheet(); };
  });
}
function openShiftSheet(date) {
  const sh = state.shifts.find(s => s.date === date);
  let type = sh?.type || 'trabajado';
  let shiftMode = sh?.shiftMode || 'seguido';
  openSheet(`<h2>Turno o día</h2>
    ${field('Fecha', `<input type="date" id="s-date" value="${date}">`)}
    <div class="field"><label>Tipo</label><div class="chips" id="s-types">
      ${Object.entries(TYPE_LABEL).map(([v, l]) => `<button class="chip ${v === type ? 'active' : ''}" data-type="${v}">${l}</button>`).join('')}
    </div></div>
    <div id="s-time-fields"><div class="field"><label>Turno</label><div class="segmented" id="s-mode" style="margin:0">
      ${[['seguido','Seguido'],['partido','Partido']].map(([v,l]) =>
        `<button type="button" data-mode="${v}" class="${shiftMode === v ? 'active' : ''}">${l}</button>`).join('')}
    </div></div>
    <div class="grid2">
      ${field('Inicio', `<input type="time" id="s-start" value="${sh?.start || '09:00'}">`)}
      ${field('Fin', `<input type="time" id="s-end" value="${sh?.end || '17:00'}">`)}
    </div>
    <div id="s-second" ${shiftMode === 'partido' ? '' : 'hidden'}><div class="grid2">
      ${field('Segundo tramo · inicio', `<input type="time" id="s-start2" value="${sh?.start2 || '19:00'}">`)}
      ${field('Segundo tramo · fin', `<input type="time" id="s-end2" value="${sh?.end2 || '23:00'}">`)}
    </div></div>
    ${field('Descanso', `<select id="s-break">${[0,15,30,45,60,90,120].map(v => `<option value="${v}" ${(sh?.breakMinutes || 0) === v ? 'selected' : ''}>${v ? v + ' min' : 'Sin descanso'}</option>`).join('')}</select>`)}
    <div class="field"><label>Repetir esta semana</label><div class="chips" id="s-repeat-days">
      ${[['L','lunes'],['M','martes'],['X','miércoles'],['J','jueves'],['V','viernes'],['S','sábado'],['D','domingo']]
        .map(([l,n],i) => `<button type="button" class="chip" data-repeat-day="${i}" aria-pressed="false" aria-label="Repetir el ${n}">${l}</button>`).join('')}
    </div></div>
    </div><p class="muted small">Un turno previsto no cuenta en la bolsa ni se marca trabajado hasta que apuntes el bote o lo confirmes. Al repetir se salta los días ya apuntados.</p>
    <button class="btn" id="s-save">Guardar</button>
    ${sh ? '<button class="btn danger" id="s-delete" style="margin-top:10px">Borrar marca</button>' : ''}`, sheet => {
    const paintType = () => {
      $('#s-time-fields', sheet).hidden = !(type === 'trabajado' || type === 'previsto');
      sheet.querySelectorAll('[data-type]').forEach(x => x.classList.toggle('active', x.dataset.type === type));
    };
    sheet.querySelectorAll('[data-type]').forEach(c => c.onclick = () => { type = c.dataset.type; paintType(); });
    paintType();
    const repeatDays = new Set();
    sheet.querySelectorAll('[data-repeat-day]').forEach(c => c.onclick = () => {
      const i = Number(c.dataset.repeatDay);
      if (repeatDays.has(i)) repeatDays.delete(i); else repeatDays.add(i);
      c.classList.toggle('active', repeatDays.has(i));
      c.setAttribute('aria-pressed', String(repeatDays.has(i)));
    });
    sheet.querySelectorAll('[data-mode]').forEach(c => c.onclick = () => {
      shiftMode = c.dataset.mode;
      sheet.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('active', x === c));
      $('#s-second', sheet).hidden = shiftMode !== 'partido';
    });
    $('#s-save', sheet).onclick = () => {
      const d = $('#s-date', sheet).value;
      if (!M.isDateStr(d)) { toast('Fecha no válida.'); return; }
      const withTime = type === 'trabajado' || type === 'previsto';
      if (state.bote.some(b => b.date === d) && type !== 'trabajado') {
        toast('Ese día tiene bote: queda marcado como trabajado.'); type = 'trabajado';
      }
      if (d !== date && state.shifts.some(x => x.date === d)) {
        toast('Ese día ya tiene una marca: edítala o bórrala antes de mover esta.'); return;
      }
      if (d !== date && state.bote.some(b => b.date === date)) {
        toast('Este día tiene bote: su marca de trabajado no se puede mover.'); return;
      }
      const breakMinutes = Math.min(720, Math.max(0, parseInt($('#s-break', sheet).value, 10) || 0));
      withUndo('Día apuntado.', () => {
        state.shifts = state.shifts.filter(s => s.date !== d && s.date !== date);
        const shift = { ...(sh || {}), id: sh?.id || M.uid(), date: d, type,
          previousType: d === date && type === 'trabajado' ? (sh?.previousType || null) : null,
          convertedFromPrevisto: d === date && type === 'trabajado' ? !!sh?.convertedFromPrevisto : false,
          confirmedFromPrevisto: d === date && type === 'trabajado' ? !!sh?.confirmedFromPrevisto : false,
          start: withTime ? $('#s-start', sheet).value : null, end: withTime ? $('#s-end', sheet).value : null,
          shiftMode: withTime ? shiftMode : 'seguido',
          start2: withTime && shiftMode === 'partido' ? $('#s-start2', sheet).value : null,
          end2: withTime && shiftMode === 'partido' ? $('#s-end2', sheet).value : null,
          breakMinutes: withTime ? breakMinutes : 0, note: sh?.note || '', auto: sh?.auto ?? false };
        state.shifts.push(shift);
        if (withTime && repeatDays.size) {
          const monday = M.addDays(d, -((new Date(d + 'T12:00:00').getDay() + 6) % 7));
          for (const i of repeatDays) {
            const rd = M.addDays(monday, i);
            if (rd === d || state.shifts.some(x => x.date === rd)) continue;
            if (state.bote.some(b => b.date === rd) && type !== 'trabajado') continue;
            state.shifts.push({ ...shift, id: M.uid(), date: rd, auto: false,
              previousType: null, convertedFromPrevisto: false, confirmedFromPrevisto: false });
          }
        }
      });
      closeSheet();
    };
    const del = $('#s-delete', sheet);
    if (del) del.onclick = () => {
      if (state.bote.some(b => b.date === date)) { toast('Ese día tiene bote: no se puede quitar la marca de trabajado.'); return; }
      withUndo('Marca borrada.', () => { state.shifts = state.shifts.filter(s => s.date !== date); });
      closeSheet();
    };
  });
}
function openCloseDay(date) {
  const sh = state.shifts.find(s => s.date === date);
  const isFree = sh && sh.type !== 'trabajado' && sh.type !== 'previsto';
  let shiftMode = sh?.shiftMode || 'seguido';
  let method = state.bote.find(b => b.date === date)?.method || 'efectivo';
  openSheet(`<h2>Cerrar el día</h2>
    ${field('Fecha', `<input type="date" id="c-date" value="${date}">`)}
    <div class="row"><span class="grow"><span class="title">¿Has trabajado?</span></span>
      <button class="switch ${isFree ? '' : 'on'}" id="c-worked" role="switch" aria-checked="${!isFree}" aria-label="¿Has trabajado?"></button></div>
    <div id="c-shift-fields"><div class="field"><label>Turno</label><div class="segmented" id="c-mode" style="margin:0">
      ${[['seguido','Seguido'],['partido','Partido']].map(([v,l]) =>
        `<button type="button" data-cmode="${v}" class="${shiftMode === v ? 'active' : ''}">${l}</button>`).join('')}
    </div></div>
    <div class="grid2">
      ${field('Inicio', `<input type="time" id="c-start" value="${sh?.start || '09:00'}">`)}
      ${field('Fin', `<input type="time" id="c-end" value="${sh?.end || '17:00'}">`)}
    </div>
    <div id="c-second" ${shiftMode === 'partido' ? '' : 'hidden'}><div class="grid2">
      ${field('Segundo tramo · inicio', `<input type="time" id="c-start2" value="${sh?.start2 || '19:00'}">`)}
      ${field('Segundo tramo · fin', `<input type="time" id="c-end2" value="${sh?.end2 || '23:00'}">`)}
    </div></div>
    ${field('Descanso', `<select id="c-break">${[0,15,30,45,60,90,120].map(v => `<option value="${v}" ${(sh?.breakMinutes || 0) === v ? 'selected' : ''}>${v ? v + ' min' : 'Sin descanso'}</option>`).join('')}</select>`)}
    </div>${amountKeypadHTML('c', { label: 'Bote', compact: true })}
    <div class="field"><label>Método del bote</label><div class="segmented" id="c-method" style="grid-template-columns:repeat(3,minmax(0,1fr));margin:0">
      ${[['efectivo','Efectivo'],['tarjeta','Tarjeta'],['mixto','Mixto']].map(([v,l]) =>
        `<button type="button" data-cmethod="${v}" class="${method === v ? 'active' : ''}">${l}</button>`).join('')}
    </div></div>
    <div id="c-mixed" ${method === 'mixto' ? '' : 'hidden'}>
      ${field('En efectivo (€)', `<input id="c-cash" inputmode="decimal" placeholder="0,00" value="${(() => { const b = state.bote.find(x => x.date === date); const c = b?.cashCents != null ? b.cashCents : Math.round((b?.amountCents || 0) / 2); return c ? (c/100).toFixed(2).replace('.',',') : ''; })()}">`)}
    </div>
    ${field('Gasto del día (€, opcional)', `<input id="c-expense" inputmode="decimal" placeholder="0,00" value="${(() => { const g = state.movements.find(m => m.date === date && m.note === 'Gasto del día' && !m.link); return g ? (g.amountCents/100).toFixed(2).replace('.',',') : ''; })()}">`)}
    <div class="grid2">
      ${field('Categoría del gasto', `<select id="c-expense-cat">${categoryOptions(state.movements.find(m => m.date === date && m.note === 'Gasto del día' && !m.link)?.category || 'Otros', 'gasto')}</select>`)}
      ${field('Cuenta del gasto', `<select id="c-expense-account">${accountOptions(state.movements.find(m => m.date === date && m.note === 'Gasto del día' && !m.link)?.accountId || M.cashAccount(state).id)}</select>`)}
    </div>
    <button class="btn" id="c-save">Cerrar el día<span class="chev" aria-hidden="true">›</span></button>`, sheet => {
    const existingBote = state.bote.find(b => b.date === date);
    const amount = bindAmountKeypad(sheet, 'c', { initialCents: existingBote?.amountCents || 0, source: 'bote' });
    let worked = !isFree;
    const paintWorked = () => {
      const sw = $('#c-worked', sheet);
      sw.classList.toggle('on', worked); sw.setAttribute('aria-checked', String(worked));
      $('#c-shift-fields', sheet).hidden = !worked;
    };
    $('#c-worked', sheet).onclick = () => { worked = !worked; paintWorked(); };
    paintWorked();
    sheet.querySelectorAll('[data-cmode]').forEach(c => c.onclick = () => {
      shiftMode = c.dataset.cmode;
      sheet.querySelectorAll('[data-cmode]').forEach(x => x.classList.toggle('active', x === c));
      $('#c-second', sheet).hidden = shiftMode !== 'partido';
    });
    sheet.querySelectorAll('[data-cmethod]').forEach(c => c.onclick = () => {
      method = c.dataset.cmethod;
      sheet.querySelectorAll('[data-cmethod]').forEach(x => x.classList.toggle('active', x === c));
      $('#c-mixed', sheet).hidden = method !== 'mixto';
    });
    $('#c-save', sheet).onclick = () => {
      const d = $('#c-date', sheet).value;
      if (!M.isDateStr(d)) { toast('Fecha no válida.'); return; }
      const bote = amount.entered() ? amount.cents() : null;
      const expense = M.parseEUR($('#c-expense', sheet).value);
      const cashCents = method === 'mixto' && bote !== null ? M.parseEUR($('#c-cash', sheet).value) : null;
      if (method === 'mixto' && bote !== null && bote > 0 && (cashCents === null || cashCents < 0 || cashCents > bote)) {
        toast('Revisa cuánto va en efectivo.'); return;
      }
      if (!worked && bote > 0) { toast('Con bote, el día queda como trabajado: activa «¿Has trabajado?» o quita el bote.'); return; }
      if (!worked && state.bote.some(b => b.date === d)) {
        toast('Ese día tiene bote: queda como trabajado. Borra el bote si no trabajaste.'); return;
      }
      if (d !== date && existingBote) {
        toast('Este día ya tiene bote: muévelo desde su hoja, no desde Cerrar el día.'); return;
      }
      if (d !== date && bote > 0 && state.bote.some(b => b.date === d)) {
        toast('Ese día ya tiene bote: edítalo desde su hoja.'); return;
      }
      const target0 = state.shifts.find(s => s.date === d);
      if (worked && target0 && ['vacaciones', 'baja', 'festivo'].includes(target0.type) && !state.bote.some(b => b.date === d)) {
        toast(`Ese día está como ${TYPE_LABEL[target0.type].toLowerCase()}: cerrar el día no lo pisa. Cámbialo desde «Editar turno o día» si de verdad trabajaste.`);
        return;
      }
      withUndo('Día cerrado.', () => {
        const targetShift = state.shifts.find(s => s.date === d);
        state.shifts = state.shifts.filter(s => s.date !== d);
        state.shifts.push({ ...(targetShift || {}), id: targetShift?.id || M.uid(), date: d,
          // Sin trabajar se conserva vacaciones/baja/festivo; trabajando, el
          // tipo anterior queda para restaurarlo si luego se borra el bote.
          type: worked ? 'trabajado'
            : (targetShift && ['vacaciones', 'baja', 'festivo', 'libre'].includes(targetShift.type) ? targetShift.type : 'libre'),
          previousType: worked && targetShift && !['trabajado', 'previsto'].includes(targetShift.type)
            ? targetShift.type : (worked ? (targetShift?.previousType || null) : null),
          convertedFromPrevisto: worked && (targetShift?.type === 'previsto' || !!targetShift?.convertedFromPrevisto),
          start: worked ? $('#c-start', sheet).value : null, end: worked ? $('#c-end', sheet).value : null,
          shiftMode: worked ? shiftMode : 'seguido',
          start2: worked && shiftMode === 'partido' ? $('#c-start2', sheet).value : null,
          end2: worked && shiftMode === 'partido' ? $('#c-end2', sheet).value : null,
          breakMinutes: worked ? Math.min(720, Math.max(0, parseInt($('#c-break', sheet).value, 10) || 0)) : 0,
          note: targetShift?.note ?? sh?.note ?? '', auto: targetShift?.auto ?? false });
        if (bote !== null && bote >= 0) {
          const prev = state.bote.find(b => b.date === d);
          const historical = !!prev?.historical;
          M.upsertBote(state, { date: d, amountCents: bote, status: 'cobrado', method, cashCents, note: prev?.note || '' }, { historical });
        }
        const prevGasto = state.movements.find(m => m.date === d && m.note === 'Gasto del día' && !m.link);
        if (expense > 0) {
          const data = { date: d, kind: 'gasto', amountCents: expense,
            accountId: $('#c-expense-account', sheet).value, category: $('#c-expense-cat', sheet).value, note: 'Gasto del día' };
          if (prevGasto) Object.assign(prevGasto, data);
          else state.movements.push({ id: M.uid(), ...data, link: null });
        } else if (prevGasto && !$('#c-expense', sheet).value.trim()) {
          state.movements = state.movements.filter(m => m !== prevGasto);
        }
      });
      closeSheet();
    };
  });
}
function openDaySheet(date) {
  const sh = state.shifts.find(s => s.date === date);
  const bote = state.bote.find(b => b.date === date);
  const type = dayType(date);
  const impact = sh ? M.shiftImpact(state, sh) : 0;
  openSheet(`<h2>${capFirst(fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' }))}</h2>
    <div class="day-block ${type || ''}">
      <div class="db-type">${type ? TYPE_LABEL[type] : 'Sin apuntar'}${date === today() ? ' · hoy' : ''}</div>
      <div class="db-detail">${[
        sh?.start ? `${sh.start}–${sh.end}${sh.shiftMode === 'partido' && sh.start2 ? ` y ${sh.start2}–${sh.end2}` : ''}${sh.breakMinutes ? ` · descanso ${sh.breakMinutes} min` : ''} · ${(Math.round(M.shiftMinutes(sh) / 60 * 10) / 10).toString().replace('.', ',')} h` : '',
        sh?.type === 'trabajado' && sh.start ? `Bolsa ${M.fmtHours(impact)}` : '',
        bote ? `Bote ${bote.status === 'pendiente' ? 'pendiente de cobrar' : `${M.fmtEUR(bote.amountCents)} · ${{efectivo:'Efectivo',tarjeta:'Tarjeta',mixto:'Mixto'}[bote.method || 'efectivo']}`}${bote.note ? ` · ${esc(bote.note)}` : ''}` : 'Sin bote',
        holidayName(date) ? `Festivo: ${holidayName(date)}` : '',
      ].filter(Boolean).join('<br>')}</div>
    </div>
    ${sh?.type === 'previsto' ? '<button class="btn" id="d-confirm" style="margin-bottom:10px">Confirmar turno trabajado</button>' : ''}
    <button class="menu-item" id="d-bote"><span class="ico">${icon('euro')}</span><span class="grow">${bote ? 'Editar bote' : 'Apuntar bote'}</span><span class="chev" aria-hidden="true">›</span></button>
    <button class="menu-item" id="d-shift"><span class="ico">${icon('calendar')}</span><span class="grow">Editar turno o día</span><span class="chev" aria-hidden="true">›</span></button>
    <button class="menu-item" id="d-close"><span class="ico">${icon('bolt')}</span><span class="grow">Cerrar el día</span><span class="chev" aria-hidden="true">›</span></button>`, sheet => {
    const go = fn => () => chainSheet(fn);
    $('#d-bote', sheet).onclick = go(() => openBoteSheet(date));
    $('#d-shift', sheet).onclick = go(() => openShiftSheet(date));
    $('#d-close', sheet).onclick = go(() => openCloseDay(date));
    const confirm = $('#d-confirm', sheet);
    if (confirm) confirm.onclick = () => {
      withUndo('Turno confirmado.', () => M.confirmShift(state, date));
      closeSheet();
    };
  });
}
function openContextMenu(title, items) {
  openSheet(`<div class="context-menu">
      <div class="muted small" style="padding:10px 4px 2px;font-weight:700">${esc(title)}</div>
      ${items.map((it, i) => `<button class="menu-item" data-ctx="${i}">
        <span class="ico" ${it.danger ? 'style="color:var(--danger)"' : ''}>${icon(it.ico)}</span><span class="grow" ${it.danger ? 'style="color:var(--danger)"' : ''}>${esc(it.label)}</span></button>`).join('')}
    </div>
    <button class="context-cancel" data-ctx-cancel>Cancelar</button>`, sheet => {
    sheet.querySelectorAll('[data-ctx]').forEach(b => b.onclick = () => {
      const fn = items[Number(b.dataset.ctx)].fn;
      chainSheet(fn);
    });
    $('[data-ctx-cancel]', sheet).onclick = () => closeSheet();
  }, { context: true, label: title });
}
function openDayContext(date) {
  const bote = state.bote.find(b => b.date === date);
  openContextMenu(capFirst(fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' })), [
    { ico: 'calendar', label: 'Ver el día', fn: () => openDaySheet(date) },
    { ico: 'euro', label: bote ? 'Editar bote' : 'Apuntar bote', fn: () => openBoteSheet(date) },
    { ico: 'clock', label: 'Editar turno o día', fn: () => openShiftSheet(date) },
    { ico: 'bolt', label: 'Cerrar el día', fn: () => openCloseDay(date) },
  ]);
}
function openMovementContext(id) {
  const m = state.movements.find(x => x.id === id);
  if (!m) return;
  openContextMenu(m.note || m.category, [
    { ico: 'wallet', label: 'Editar movimiento', fn: () => openMovementSheet(m) },
    { ico: 'trash', label: 'Borrar movimiento', danger: true, fn: () => deleteMovement(id) },
  ]);
}
function deleteMovement(id) {
  const target = state.movements.find(x => x.id === id);
  if (!target) return;
  withUndo('Movimiento borrado.', () => {
    // Borrar una pata de transferencia borra las dos; el movimiento del bote borra el bote.
    if (target?.link?.type === 'transfer') {
      state.movements = state.movements.filter(x => !(x.link?.type === 'transfer' && x.link.id === target.link.id));
      return;
    }
    if (target?.link?.type === 'bote') {
      const b = state.bote.find(x => x.movementId === id || x.movementIds?.includes(id));
      if (b) { M.deleteBote(state, b.date); return; }
    }
    state.movements = state.movements.filter(x => x.id !== id);
    for (const b of state.bote) { if (b.movementId === id) b.movementId = null; if (b.movementIds) b.movementIds = b.movementIds.filter(x => x !== id); }
    for (const r of state.recurring) for (const k in r.paidPeriods) if (r.paidPeriods[k] === id) delete r.paidPeriods[k];
    for (const p of state.scheduled) if (p.paidMovementId === id) p.paidMovementId = null;
  });
}
function openMovementSheet(existing = null, presetKind = 'gasto') {
  // El movimiento del bote se edita desde su hoja, para que nunca se desincronicen.
  if (existing?.link?.type === 'bote') { openBoteSheet(existing.date); return; }
  const m = existing || { date: today(), kind: presetKind, amountCents: 0, accountId: M.bankAccount(state).id, category: 'Otros', note: '' };
  let kind = m.kind;
  openSheet(`<h2>${existing ? 'Editar movimiento' : 'Movimiento'}</h2>
    <div class="segmented"><button type="button" data-kind="gasto" class="${kind === 'gasto' ? 'active' : ''}">Gasto</button>
      <button type="button" data-kind="ingreso" class="${kind === 'ingreso' ? 'active' : ''}">Ingreso</button></div>
    ${amountKeypadHTML('m', { compact: true })}
    ${field('Concepto', `<input id="m-note" value="${esc(m.note)}" placeholder="Nómina, compra…">`)}
    ${field('Fecha', `<input type="date" id="m-date" value="${m.date}">`)}
    ${field('Cuenta', `<select id="m-account">${accountOptions(m.accountId)}</select>`)}
    ${field('Categoría', `<select id="m-category">${categoryOptions(m.category, kind)}</select>`)}
    <button class="btn" id="m-save">Guardar</button>
    ${existing ? '<button class="btn danger" id="m-delete" style="margin-top:10px">Borrar movimiento</button>' : ''}`, sheet => {
    const amount = bindAmountKeypad(sheet, 'm', { initialCents: existing ? m.amountCents : 0, source: kind });
    sheet.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => {
      kind = b.dataset.kind;
      sheet.querySelectorAll('[data-kind]').forEach(x => x.classList.toggle('active', x === b));
      amount.setSource(kind); // rápidos aprendidos de ese tipo
      const catSel = $('#m-category', sheet);
      if (catSel) catSel.innerHTML = categoryOptions(catSel.value, kind);
    });
    const delBtn = $('#m-delete', sheet);
    if (delBtn) delBtn.onclick = () => { deleteMovement(existing.id); closeSheet(); };
    $('#m-save', sheet).onclick = () => {
      const cents = amount.cents();
      const date = $('#m-date', sheet).value;
      if (!M.isDateStr(date) || !(cents > 0)) { toast('Revisa la fecha y el importe.'); return; }
      const linkType = existing?.link?.type;
      if (linkType && kind !== existing.kind) {
        toast('Ese movimiento está enlazado a un pago o transferencia: no puede cambiar de gasto a ingreso.'); return;
      }
      if (linkType === 'transfer' && $('#m-account', sheet).value !== existing.accountId) {
        toast('Para cambiar la cuenta, borra la transferencia y créala de nuevo.'); return;
      }
      withUndo('Movimiento guardado.', () => {
        const data = { date, kind, amountCents: cents, accountId: $('#m-account', sheet).value, category: $('#m-category', sheet).value, note: $('#m-note', sheet).value.trim() };
        if (existing) {
          Object.assign(existing, data);
          if (linkType === 'transfer') {
            // Las dos patas siempre iguales: editar una edita la otra.
            for (const leg of state.movements)
              if (leg !== existing && leg.link?.type === 'transfer' && leg.link.id === existing.link.id) {
                leg.amountCents = cents; leg.date = date;
              }
          }
          if (linkType === 'scheduled') {
            // El pago con fecha es ese pago concreto: si su movimiento se
            // edita, el pago sigue al movimiento (importe, fecha, cuenta),
            // no al revés al abrir su hoja después.
            const pay = state.scheduled.find(x => x.id === existing.link.id);
            if (pay) Object.assign(pay, { amountCents: cents, date,
              accountId: data.accountId, category: data.category, name: data.note || pay.name });
          }
        } else state.movements.push({ id: M.uid(), ...data, link: null });
      });
      closeSheet();
    };
  });
}
function openRecurringSheet(existing = null) {
  const r = existing || { name: '', amountCents: 0, day: 1, kind: 'gasto', accountId: M.bankAccount(state).id, category: 'Otros', endDate: null, everyMonths: 1, anchorPeriod: finMonth };
  let kind = r.kind || 'gasto';
  openSheet(`<h2>${existing ? 'Editar pago fijo' : 'Pago fijo'}</h2>
    <div class="segmented"><button type="button" data-rkind="gasto" class="${kind === 'gasto' ? 'active' : ''}">Gasto</button>
      <button type="button" data-rkind="ingreso" class="${kind === 'ingreso' ? 'active' : ''}">Ingreso</button></div>
    ${field('Nombre', `<input id="r-name" value="${esc(r.name)}" placeholder="Coche, dentista…">`)}
    ${field('Importe (€)', `<input id="r-amount" inputmode="decimal" value="${existing ? (r.amountCents / 100).toFixed(2).replace('.', ',') : ''}">`)}
    <div class="grid2">
      ${field('Día del mes', `<input id="r-day" inputmode="numeric" min="1" max="31" value="${r.day}">`)}
      ${field('Frecuencia', `<select id="r-every">${[[1, 'Cada mes'], [2, 'Cada 2 meses'], [3, 'Cada 3 meses'], [6, 'Cada 6 meses'], [12, 'Cada año']].map(([v, l]) =>
        `<option value="${v}" ${Number(r.everyMonths || 1) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
    </div>
    ${field('Primer mes (ancla)', `<input type="month" id="r-anchor" value="${esc(r.anchorPeriod || recurringStart(r))}">`)}
    ${field('Cuenta', `<select id="r-account">${accountOptions(r.accountId)}</select>`)}
    ${field('Categoría', `<select id="r-category">${categoryOptions(r.category, kind)}</select>`)}
    ${field('Último pago (opcional)', `<input type="date" id="r-end" value="${r.endDate || ''}">`)}
    <button class="btn" id="r-save">Guardar</button>
    ${existing ? '<button class="btn danger" id="r-delete" style="margin-top:10px">Borrar pago fijo</button>' : ''}`, sheet => {
    sheet.querySelectorAll('[data-rkind]').forEach(b => b.onclick = () => {
      kind = b.dataset.rkind;
      sheet.querySelectorAll('[data-rkind]').forEach(x => x.classList.toggle('active', x === b));
      $('#r-category', sheet).innerHTML = categoryOptions($('#r-category', sheet).value, kind);
    });
    const del = $('#r-delete', sheet);
    if (del) del.onclick = () => confirmDeletePayment('recurring', existing.id, existing.name);
    $('#r-save', sheet).onclick = () => {
      const cents = M.parseEUR($('#r-amount', sheet).value);
      const day = Math.min(31, Math.max(1, parseInt($('#r-day', sheet).value, 10) || 1));
      const anchor = $('#r-anchor', sheet).value;
      if (!(cents > 0) || !$('#r-name', sheet).value.trim()) { toast('Revisa el nombre y el importe.'); return; }
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(anchor)) { toast('Revisa el primer mes.'); return; }
      // Cambiar gasto↔ingreso con meses apuntados dejaba esos movimientos
      // del tipo contrario y al recargar se desapuntaban solos: el pago
      // volvía a pendiente y se podía apuntar dos veces.
      if (existing && kind !== (existing.kind || 'gasto') &&
          Object.keys(existing.paidPeriods || {}).length) {
        toast('Ya tiene meses apuntados: desapúntalos antes de cambiarlo de gasto a ingreso.'); return;
      }
      withUndo('Pago fijo guardado.', () => {
        const data = { name: $('#r-name', sheet).value.trim(), amountCents: cents, day, kind, accountId: $('#r-account', sheet).value, category: $('#r-category', sheet).value, endDate: $('#r-end', sheet).value || null, everyMonths: Number($('#r-every', sheet).value) || 1, anchorPeriod: anchor };
        if (existing) Object.assign(existing, data);
        else state.recurring.push({ id: M.uid(), ...data, createdAt: today(), paidPeriods: {} });
      });
      closeSheet();
    };
  });
}
function confirmDeletePayment(type, id, name) {
  openSheetAfterClose(() => openSheet(`<h2>Borrar pago</h2>
    <p class="muted">¿Borrar «${esc(name || 'este pago')}»? Los movimientos ya apuntados se quedan en tu historial.</p>
    <button class="btn danger" id="dp-yes">Sí, borrar</button>
    <button class="btn secondary" id="dp-no" style="margin-top:10px">Cancelar</button>`, sheet => {
    $('#dp-no', sheet).onclick = () => closeSheet();
    $('#dp-yes', sheet).onclick = () => {
      withUndo('Pago borrado.', () => {
        if (type === 'recurring') state.recurring = state.recurring.filter(r => r.id !== id);
        else state.scheduled = state.scheduled.filter(p => p.id !== id);
      });
      closeSheet();
    };
  }));
}
function openPaySheet(type, id, period) {
  const pay = type === 'recurring' ? state.recurring.find(r => r.id === id) : state.scheduled.find(p => p.id === id);
  if (!pay) return;
  const already = type === 'recurring' ? !!pay.paidPeriods?.[period] : !!pay.paidMovementId;
  if (already) return;
  openSheet(`<h2>Apuntar ${esc(pay.name)}</h2>
    <p class="muted">${(pay.kind || 'gasto') === 'ingreso' ? 'Ingreso' : 'Gasto'} previsto de ${M.fmtEUR(pay.amountCents)}. Si este mes ha sido otro importe, pon el real.</p>
    ${field('Importe real (€)', `<input id="pay-amount" inputmode="decimal" value="${(pay.amountCents / 100).toFixed(2).replace('.', ',')}">`)}
    <button class="btn" id="pay-confirm">Apuntar</button>`, sheet => {
    $('#pay-confirm', sheet).onclick = () => {
      const cents = M.parseEUR($('#pay-amount', sheet).value);
      if (!(cents > 0)) { toast('Importe no válido.'); return; }
      try {
        withUndo('Pago apuntado.', () => {
          if (type === 'recurring') {
            M.payRecurring(state, id, period, cents);
            const mv = state.movements.find(m => m.id === pay.paidPeriods?.[period]);
            if (mv && mv.amountCents !== cents) mv.amountCents = cents;
          } else {
            M.payScheduled(state, id);
            const mv = state.movements.find(m => m.id === pay.paidMovementId);
            if (mv && mv.amountCents !== cents) mv.amountCents = cents;
            pay.amountCents = cents; // es un pago concreto: su importe es el real
          }
        });
        closeSheet();
      } catch (err) { toast(err.message); }
    };
  });
}
function openScheduledSheet(existing = null) {
  const p = existing || { name: '', amountCents: 0, date: today(), kind: 'gasto', accountId: M.bankAccount(state).id, category: 'Otros' };
  let kind = p.kind || 'gasto';
  openSheet(`<h2>${existing ? 'Editar pago' : 'Pago con fecha exacta'}</h2>
    <div class="segmented"><button type="button" data-pkind="gasto" class="${kind === 'gasto' ? 'active' : ''}">Gasto</button>
      <button type="button" data-pkind="ingreso" class="${kind === 'ingreso' ? 'active' : ''}">Ingreso</button></div>
    ${field('Nombre', `<input id="p-name" value="${esc(p.name)}" placeholder="Taller, cuota…">`)}
    ${field('Importe (€)', `<input id="p-amount" inputmode="decimal" value="${existing ? (p.amountCents / 100).toFixed(2).replace('.', ',') : ''}">`)}
    ${field('Fecha', `<input type="date" id="p-date" value="${p.date}">`)}
    ${field('Cuenta', `<select id="p-account">${accountOptions(p.accountId)}</select>`)}
    ${field('Categoría', `<select id="p-category">${categoryOptions(p.category, kind)}</select>`)}
    <button class="btn" id="p-save">Guardar</button>
    ${existing ? '<button class="btn danger" id="p-delete" style="margin-top:10px">Borrar pago</button>' : ''}`, sheet => {
    sheet.querySelectorAll('[data-pkind]').forEach(b => b.onclick = () => {
      kind = b.dataset.pkind;
      sheet.querySelectorAll('[data-pkind]').forEach(x => x.classList.toggle('active', x === b));
      $('#p-category', sheet).innerHTML = categoryOptions($('#p-category', sheet).value, kind);
    });
    const del = $('#p-delete', sheet);
    if (del) del.onclick = () => confirmDeletePayment('scheduled', existing.id, existing.name);
    $('#p-save', sheet).onclick = () => {
      const cents = M.parseEUR($('#p-amount', sheet).value);
      const date = $('#p-date', sheet).value;
      if (!M.isDateStr(date) || !(cents > 0) || !$('#p-name', sheet).value.trim()) { toast('Revisa nombre, fecha e importe.'); return; }
      if (existing?.paidMovementId && kind !== (existing.kind || 'gasto')) { toast('Ya está apuntado: desapúntalo antes de cambiarlo de gasto a ingreso.'); return; }
      withUndo('Pago guardado.', () => {
        const data = { name: $('#p-name', sheet).value.trim(), amountCents: cents, date, kind, accountId: $('#p-account', sheet).value, category: $('#p-category', sheet).value };
        if (existing) {
          Object.assign(existing, data);
          const mv = existing.paidMovementId ? state.movements.find(m => m.id === existing.paidMovementId) : null;
          if (mv) Object.assign(mv, { date, amountCents: cents, accountId: data.accountId, category: data.category, note: data.name, kind });
        } else state.scheduled.push({ id: M.uid(), ...data, paidMovementId: null });
      });
      closeSheet();
    };
  });
}
function openAdjustSheet(accountId) {
  const a = state.accounts.find(x => x.id === accountId);
  if (!a) return;
  let type = a.type;
  const blocker = M.accountDeleteBlocker(state, a.id);
  const soleCash = a.type === 'efectivo' &&
    !state.accounts.some(x => x.id !== a.id && x.type === 'efectivo');
  // Efectivo y Banco son papeles únicos (ahí entra el bote por método):
  // convertir otra cuenta en un segundo Efectivo/Banco hacía que las patas
  // del bote cayeran en la cuenta equivocada según el orden de la lista.
  const typeOptions = soleCash ? [['efectivo', 'Efectivo']]
    : [['efectivo', 'Efectivo'], ['banco', 'Banco'], ['tarjeta', 'Tarjeta'], ['otra', 'Otra']]
      .filter(([v]) => v === a.type ||
        !['efectivo', 'banco'].includes(v) ||
        !state.accounts.some(x => x.id !== a.id && x.type === v));
  openSheet(`<h2>${esc(a.name)}</h2>
    <p class="muted">Saldo actual en Áine: <strong style="color:var(--text)">${M.fmtEUR(M.accountBalance(state, a))}</strong>.
    ${a.openingDate ? `Saldo de partida desde el ${fmtDate(a.openingDate)}.` : 'Todavía sin fijar.'}</p>
    ${signField('Tu saldo real hoy (€)', 'a-amount', 'placeholder="0,00"')}
    <button class="btn" id="a-save">Ajustar al saldo real</button>
    ${field('Nombre', `<input id="a-name" value="${esc(a.name)}">`)}
    <div class="field"><label>Tipo</label><div class="segmented" id="a-type" style="grid-template-columns:repeat(${typeOptions.length},1fr);margin:0">
      ${typeOptions.map(([v, l]) =>
        `<button type="button" data-a-type="${v}" class="${type === v ? 'active' : ''}">${l}</button>`).join('')}
    </div></div>
    <button class="btn secondary" id="a-rename" style="margin-bottom:10px">Guardar nombre y tipo</button>
    ${blocker
      ? `<p class="muted small">${esc(blocker)}</p>`
      : '<button class="btn danger" id="a-delete">Borrar cuenta</button>'}`, sheet => {
    sheet.querySelectorAll('[data-a-type]').forEach(b => b.onclick = () => {
      type = b.dataset.aType;
      sheet.querySelectorAll('[data-a-type]').forEach(x => x.classList.toggle('active', x === b));
    });
    $('#a-save', sheet).onclick = () => {
      const cents = M.parseEUR($('#a-amount', sheet).value);
      if (cents === null) { toast('Importe no válido.'); return; }
      withUndo(`${a.name} ajustado.`, () => M.adjustAccount(state, a.id, cents)); announce(`Saldo de ${a.name} ajustado a ${M.fmtEUR(cents)}.`);
      closeSheet();
    };
    $('#a-rename', sheet).onclick = () => {
      const name = $('#a-name', sheet).value.trim();
      if (!name) { toast('Ponle un nombre a la cuenta.'); return; }
      if (state.accounts.some(x => x.id !== a.id && M.normalizeText(x.name) === M.normalizeText(name))) {
        toast('Ya tienes otra cuenta con ese nombre.'); return;
      }
      withUndo('Cuenta actualizada.', () => { a.name = name; a.type = type; });
      closeSheet();
    };
    const del = $('#a-delete', sheet);
    if (del) del.onclick = () => {
      try {
        withUndo('Cuenta borrada.', () => M.deleteAccount(state, a.id));
        closeSheet();
      } catch (err) { toast(err.message); }
    };
  });
}
function openCategoryMenu(kind, name) {
  openContextMenu(`${name} · ${kind === 'gasto' ? 'Gasto' : 'Ingreso'}`, [
    { ico: 'sliders', label: 'Renombrar categoría', fn: () => openSheet(`<h2>Renombrar categoría</h2>
      ${field('Nuevo nombre', `<input id="cat-new" value="${esc(name)}">`)}
      <button class="btn" id="cat-rename">Renombrar en todo</button>`, sheet => {
      $('#cat-rename', sheet).onclick = () => {
        const v = $('#cat-new', sheet).value.trim().slice(0, 80);
        if (!v) { toast('Ponle un nombre.'); return; }
        if (M.normalizeText(v) !== M.normalizeText(name)
          && M.normalizeCategories(state.categories)[kind].some(c => M.normalizeText(c) === M.normalizeText(v))) {
          toast('Ya existe una categoría con ese nombre.'); return;
        }
        withUndo('Categoría renombrada.', () => renameCategoryEverywhere(kind, name, v));
        closeSheet();
      };
    }) },
    { ico: 'trash', label: 'Borrar reasignando…', danger: true, fn: () => openDeleteCategory(kind, name) },
  ]);
}
function openDeleteCategory(kind, name) {
  const others = M.normalizeCategories(state.categories)[kind].filter(c => c !== name);
  const target0 = others.includes('Otros') ? 'Otros' : others[0];
  openSheetAfterClose(() => openSheet(`<h2>Borrar «${esc(name)}»</h2>
    <p class="muted">Sus movimientos y pagos pasan a la categoría que elijas; no se borra dinero.</p>
    ${field('Reasignar a', `<select id="cat-target">${others.map(c => `<option ${c === target0 ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`)}
    <button class="btn danger" id="cat-del">Borrar y reasignar</button>`, sheet => {
    $('#cat-del', sheet).onclick = () => {
      const target = $('#cat-target', sheet).value;
      if (!target) { toast('No queda otra categoría a la que reasignar.'); return; }
      withUndo('Categoría borrada y reasignada.', () => deleteCategoryReassignEverywhere(kind, name, target));
      closeSheet();
    };
  }));
}
function openSearch() {
  openSheet(`<h2>Buscar</h2>
    <input class="search-input" id="q" type="search" aria-label="Buscar en Áine" placeholder="Movimientos, bote, días, pagos…" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="search">
    <p class="sr-only" id="q-status" role="status"></p>
    <div id="q-results"><p class="muted small">Movimientos, bote, días, pagos y categorías. Sin acentos, por importe y por fecha en texto («12 diciembre») también.</p></div>`, sheet => {
    const input = $('#q', sheet), results = $('#q-results', sheet);
    const limits = {};
    input.onkeydown = e => {
      if (e.key === 'Enter') { e.preventDefault(); results.querySelector('[data-go]')?.click(); }
    };
    const dateText = d => `${d} ${fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} ${fmtDate(d, { day: 'numeric', month: 'long' })}`;
    const paint = () => {
      const q = M.normalizeText(input.value.trim());
      if (!q) { $('#q-status', sheet).textContent = ''; results.innerHTML = '<p class="muted small">Escribe para buscar.</p>'; return; }
      const cents = M.parseEUR(input.value);
      const words = q.split(/\s+/).filter(Boolean);
      const match = (text, amountCents) => {
        const hay = M.normalizeText(text);
        return words.every(w => hay.includes(w)) || (cents > 0 && amountCents === Math.abs(cents));
      };
      const byDateDesc = (a, b) => b.date.localeCompare(a.date);
      const groups = [];
      const movs = state.movements.filter(m => match(`${m.note} ${m.category} ${dateText(m.date)}`, m.amountCents)).sort(byDateDesc);
      if (movs.length) groups.push(['Movimientos', movs.map(m =>
        `<button class="row" data-go="movement" data-id="${esc(m.id)}"><span class="grow"><span class="title">${esc(m.note || m.category)}</span><span class="detail">${fmtDate(m.date)}</span></span><span class="amount">${m.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(m.amountCents)}</span></button>`)]);
      const botes = state.bote.filter(b => match(`bote ${dateText(b.date)} ${b.note || ''} ${b.method || ''}`, b.amountCents)).sort(byDateDesc);
      if (botes.length) groups.push(['Bote', botes.map(b =>
        `<button class="row" data-go="day" data-date="${b.date}"><span class="grow"><span class="title">${capFirst(fmtDate(b.date))}</span></span><span class="amount">${M.fmtEUR(b.amountCents)}</span></button>`)]);
      const pays = [
        ...state.recurring.filter(r => match(`${r.name} ${freqLabel(r)}`, r.amountCents))
          .map(r => ({ type: 'recurring', id: r.id, name: r.name, amountCents: r.amountCents, kind: r.kind, detail: freqLabel(r), date: M.recurringDueDate(r, today().slice(0, 7)) })),
        ...state.scheduled.filter(x => match(`${x.name} ${dateText(x.date)}`, x.amountCents))
          .map(x => ({ type: 'scheduled', id: x.id, name: x.name, amountCents: x.amountCents, kind: x.kind, detail: fmtDate(x.date), date: x.date })),
      ].sort(byDateDesc);
      if (pays.length) groups.push(['Pagos', pays.map(x =>
        `<button class="row" data-go="payment" data-type="${x.type}" data-id="${esc(x.id)}"><span class="grow"><span class="title">${esc(x.name)}</span><span class="detail">${esc(x.detail)} · tocar para editar</span></span><span class="amount">${x.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(x.amountCents)}</span></button>`)]);
      const dayMap = new Map();
      for (const sh of state.shifts) dayMap.set(sh.date, sh.type);
      for (const b of state.bote) if (!dayMap.has(b.date)) dayMap.set(b.date, 'trabajado');
      const days = [...dayMap.entries()]
        .filter(([d, type]) => match(`${TYPE_LABEL[type] || ''} ${dateText(d)} ${holidayName(d) || ''}`, 0))
        .sort((a, b) => b[0].localeCompare(a[0]));
      if (days.length) groups.push(['Días', days.map(([d, type]) =>
        `<button class="row" data-go="day" data-date="${d}"><span class="grow"><span class="title">${capFirst(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</span><span class="detail">${TYPE_LABEL[type] || ''}${holidayName(d) ? ' · ' + esc(holidayName(d)) : ''}</span></span></button>`)]);
      const cats = [...M.categoriesFor(state, 'gasto').map(c => [c, 'Gasto']),
        ...M.categoriesFor(state, 'ingreso').map(c => [c, 'Ingreso'])]
        .filter(([c]) => match(c, 0));
      if (cats.length) groups.push(['Categorías', cats.map(([c, k]) =>
        `<button class="row" data-go="ajustes" data-kind="${k.toLowerCase()}"><span class="grow"><span class="title">${esc(c)}</span><span class="detail">De ${k.toLowerCase()}</span></span></button>`)]);
      const total = groups.reduce((n, [, rows]) => n + rows.length, 0);
      $('#q-status', sheet).textContent = groups.length
        ? `${total} ${total === 1 ? 'resultado' : 'resultados'}` : 'Sin resultados';
      results.innerHTML = groups.length
        ? groups.map(([title, rows]) => {
            const limit = limits[title] || 8;
            return `<h3 style="color:var(--muted);font-size:13px;text-transform:uppercase;letter-spacing:.06em">${title}</h3>
              ${rows.slice(0, limit).join('')}
              ${rows.length > limit ? `<button class="btn secondary small-btn" data-more="${title}" style="margin:6px 0 12px">Ver más (${rows.length - limit} restantes)</button>` : ''}`;
          }).join('')
        : '<div class="empty"><p>Sin resultados.</p></div>';
      results.querySelectorAll('[data-more]').forEach(b => b.onclick = () => {
        limits[b.dataset.more] = (limits[b.dataset.more] || 8) + 16; paint();
      });
      results.querySelectorAll('[data-go]').forEach(b => b.onclick = () => {
        chainSheet(() => {
          if (b.dataset.go === 'movement') openMovementSheet(state.movements.find(m => m.id === b.dataset.id));
          else if (b.dataset.go === 'payment') {
            if (b.dataset.type === 'recurring') openRecurringSheet(state.recurring.find(r => r.id === b.dataset.id));
            else openScheduledSheet(state.scheduled.find(x => x.id === b.dataset.id));
          }
          else if (b.dataset.go === 'day') { calMonth = b.dataset.date.slice(0, 7); calWeekBase = null; tab = 'calendario'; render(); openDaySheet(b.dataset.date); }
          else if (b.dataset.go === 'ajustes') { catKind = b.dataset.kind; tab = 'ajustes'; render(); }
        });
      });
    };
    input.oninput = () => { for (const k in limits) delete limits[k]; paint(); };
  });
}

// ---------- Copia de seguridad ----------
let lastExportAt = 0;
async function shareOrDownload(blob, filename) {
  // iPhone: compartir el archivo (Archivos, AirDrop, correo) es lo fiable;
  // si no se puede, descarga con el enlace en el DOM (Safari lo exige).
  try { navigator.storage?.persist?.()?.catch?.(() => {}); } catch { /* sin persistencia */ }
  const file = new File([blob], filename, { type: blob.type || 'application/json' });
  if (navigator.canShare?.({ files: [file] }) && navigator.share) {
    try { await navigator.share({ files: [file], title: filename }); return 'shared'; }
    catch (e) { if (e?.name === 'AbortError') return 'cancelled'; /* otro fallo: cae a descarga */ }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
  return 'downloaded';
}
async function exportBackup() {
  if (Date.now() - lastExportAt < 1200) return;
  lastExportAt = Date.now();
  const blob = new Blob([M.exportBackup(state)], { type: 'application/json' });
  const result = await shareOrDownload(blob, `aine-copia-${today()}.json`);
  if (result === 'cancelled') { toast('Exportación cancelada: no se ha guardado ninguna copia.'); return; }
  try { localStorage.setItem('aine-last-export', String(Date.now())); } catch { /* sin marca */ }
  toast(result === 'shared' ? 'Copia compartida. Guárdala donde quieras.' : 'Copia exportada.'); announce('Copia de seguridad exportada.');
  render();
}
async function exportRawText(raw, filename) {
  if (!raw) { toast('No hay texto original que exportar.'); return; }
  const result = await shareOrDownload(new Blob([raw], { type: 'text/plain' }), filename);
  toast(result === 'cancelled' ? 'Exportación cancelada.' : 'Texto original exportado, tal cual estaba guardado.');
}
function importFromFile(file) {
  if (file.size > 15 * 1024 * 1024) { toast('El archivo es demasiado grande para ser una copia de Áine.'); return; }
  file.text().then(text => {
    let next;
    try { next = M.importBackup(text); }
    catch (e) { toast(e.message || 'No se pudo importar la copia.'); return; }
    try { localStorage.setItem('aine-auto-backup', M.exportBackup(state)); }
    catch { toast('No se pudo guardar la copia automática previa: importación cancelada.'); return; }
    const before = snapshot();
    const wasCorruptPending = corruptDecisionPending;
    state = next;
    corruptDecisionPending = false; // importar una copia válida es la decisión
    if (!save()) {
      state = JSON.parse(before);
      corruptDecisionPending = wasCorruptPending; // no se guardó: la decisión sigue pendiente
      render(); return;
    }
    skipTypedOnce = true; render();
    announce('Copia importada; saldos actualizados.'); pushUndo(`Copia importada: ${next.movements.length} ${next.movements.length === 1 ? 'movimiento' : 'movimientos'}, ${dias(next.bote.length)} de bote.`, before);
  }).catch(() => toast('No se pudo leer el archivo.'));
}
function restoreAutoBackup() {
  const raw = safeGet('aine-auto-backup') || safeGet('argent-auto-backup');
  if (!raw) { toast('No hay copia automática guardada.'); return; }
  let next;
  try { next = M.importBackup(raw); } catch { toast('La copia automática no es válida.'); return; }
  const before = snapshot();
  const wasCorruptPending = corruptDecisionPending;
  state = next;
  corruptDecisionPending = false; // restaurar una copia válida también es la decisión
  if (!save()) {
    state = JSON.parse(before);
    corruptDecisionPending = wasCorruptPending;
    render(); return;
  }
  skipTypedOnce = true; render();
  announce('Copia automática restaurada; saldos actualizados.'); pushUndo('Copia automática restaurada.', before);
}

// ---------- Render y acciones ----------
const seenTabs = new Set();
let rescueShown = false;
function showRescue(err) {
  if (rescueShown) return;
  rescueShown = true;
  const app = $('#app');
  if (!app) return;
  app.innerHTML = `<section class="card alert-card" style="margin-top:24px"><h2>Áine ha tropezado</h2>
    <p class="muted">Algo ha fallado al pintar la pantalla. Tus datos guardados no se han tocado:
    exporta el texto crudo tal cual está en este aparato o recarga la app.</p>
    <div class="btn-row"><button class="btn" id="rescue-export">Exportar datos crudos</button>
    <button class="btn secondary" id="rescue-reload">Recargar</button></div>
    ${err?.message ? `<p class="muted small" style="margin-top:12px">${esc(err.message)}</p>` : ''}</section>`;
  $('#rescue-reload', app).onclick = () => location.reload();
  $('#rescue-export', app).onclick = () =>
    exportRawText(safeGet(STORE_KEY) || safeGet(LEGACY_STORE_KEY) || corruptRaw || '', `aine-datos-crudos-${today()}.json`);
}
function render() {
  try { renderInner(); rescueShown = false; window.__aineBooted = true; clearTimeout(window.__aineBootTimer); }
  catch (err) { console.error(err); showRescue(err); }
}
function renderInner() {
  const ae = document.activeElement;
  const focusKey = ae?.dataset?.action ? Object.fromEntries(
    ['action', 'id', 'v', 'date', 'period', 'd', 'c', 'i', 'tab', 'type']
      .filter(k => ae.dataset[k] !== undefined).map(k => [k, ae.dataset[k]])) : null;
  // La barra y la cabecera compacta también se repintan: sin esto, activar
  // una pestaña con teclado dejaba el foco en el body.
  const focusTab = ae?.closest?.('#tabbar') ? ae.dataset.tab : null;
  const focusCompact = !!ae?.closest?.('#compact-bar');
  const focusInputId = ae?.id && $('#app')?.contains(ae) ? ae.id : null;
  // Valores tecleados sin guardar (ajustes, categoría nueva) sobreviven a un
  // repintado por cambiar tema/vibración/tipo: no se pierden en silencio.
  const typed = {};
  if (skipTypedOnce) skipTypedOnce = false;
  else $('#app')?.querySelectorAll('input[id]:not([type="file"]),select[id],textarea[id]').forEach(el => { typed[el.id] = el.value; });
  applyTheme();
  const app = $('#app');
  const samePage = prevTabIdx === ['hoy','calendario','anadir','finanzas','ajustes'].indexOf(tab);
  const prevSeg = samePage ? [...app.querySelectorAll('.segmented')].map(seg =>
    [...seg.querySelectorAll('button')].findIndex(b => b.classList.contains('active'))) : [];
  const enter = !seenTabs.has(tab);
  seenTabs.add(tab);
  const tabIdx = ['hoy','calendario','anadir','finanzas','ajustes'].indexOf(tab);
  const tabDir = prevTabIdx === null || prevTabIdx === tabIdx ? '' : tabIdx > prevTabIdx ? ' tab-in-right' : ' tab-in-left';
  prevTabIdx = tabIdx;
  const monthCls = monthSlide ? (monthSlide > 0 ? ' month-in-right' : ' month-in-left') : '';
  monthSlide = 0;
  const cb = $('#compact-bar');
  if (cb) cb.innerHTML = `<button type="button" class="cb-title" aria-label="${TAB_TITLES[tab]}. Volver arriba">${TAB_TITLES[tab]}</button>${
    tab === 'ajustes' ? '' : `<button class="icon-btn" data-action="search" aria-label="Buscar">${icon('search')}</button>`}`;
  app.innerHTML = `<div class="page${enter && !tabDir ? ' enter' : ''}${tabDir}${monthCls}" role="tabpanel" id="panel-${tab}" aria-labelledby="tab-${tab}">${
    tab === 'hoy' ? renderHoy()
    : tab === 'calendario' ? renderCalendario()
    : tab === 'finanzas' ? renderFinanzas()
    : renderAjustes()}</div>`;
  document.title = `${TAB_TITLES[tab]} · Áine`;
  openSwipeWrap = null; // las filas abiertas eran del DOM anterior
  for (const [id, value] of Object.entries(typed)) {
    const el = document.getElementById(id);
    if (el && app.contains(el)) el.value = value;
  }
  renderTabbar();
  bindSwipes(app);
  if (tab === 'calendario') bindCalendarSwipe(app);
  app.querySelectorAll('[data-action="day"]').forEach(el => {
    bindLongPress(el, () => openDayContext(el.dataset.date));
  });
  app.querySelectorAll('[data-action="movement"]').forEach(el => {
    bindLongPress(el, () => openMovementContext(el.dataset.id));
  });
  if (ae !== document.body && !$('.sheet')) {
    let restored = null;
    if (focusTab) restored = $(`#tabbar [data-tab="${focusTab}"]`);
    else if (focusCompact) restored = $('#compact-bar [data-action="search"]') || $('#compact-bar .cb-title');
    else if (focusInputId) restored = document.getElementById(focusInputId);
    else if (focusKey) {
      const sel = Object.entries(focusKey)
        .map(([k, v]) => `[data-${k}="${String(v).replace(/["\\]/g, '\\$&')}"]`).join('');
      restored = app.querySelector(sel);
    }
    // Si el control desapareció (pago apuntado, categoría borrada), el foco
    // cae en el título de la pestaña en vez de perderse en el body.
    if (!restored && (focusKey || focusInputId)) {
      restored = $('header.top h1', app);
      if (restored) restored.tabIndex = -1;
    }
    restored?.focus({ preventScroll: true });
  }
  // Segmentados: pastilla que desliza con muelle desde la opción anterior.
  app.querySelectorAll('.segmented').forEach((seg, si) => {
    const btns = [...seg.querySelectorAll('button')];
    const cur = btns.findIndex(b => b.classList.contains('active'));
    if (cur < 0 || btns.length < 2) return;
    const thumb = document.createElement('span');
    thumb.className = 'seg-thumb'; thumb.setAttribute('aria-hidden', 'true');
    seg.prepend(thumb);
    thumb.style.width = `calc((100% - 8px) / ${btns.length})`;
    const from = prevSeg[si] >= 0 && prevSeg[si] < btns.length && prevSeg[si] !== cur ? prevSeg[si] : cur;
    thumb.style.transition = 'none';
    thumb.style.transform = `translateX(${from * 100}%)`;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      thumb.style.transition = '';
      thumb.style.transform = `translateX(${cur * 100}%)`;
    }));
  });
  labelGroups(app);
  // Estado accesible en segmentados y chips
  app.querySelectorAll('.segmented button, .chip[data-type], .chip[data-v]').forEach(b => {
    b.setAttribute('aria-pressed', String(b.classList.contains('active')));
  });
  const calc = $('#calc-details', app);
  if (calc) calc.ontoggle = () => { prefs.calcOpen = calc.open; savePrefs(); };
  const usage = $('#storage-usage', app);
  if (usage) {
    const paintUsage = (used, quota) => {
      if (!usage.isConnected) return;
      const mb = n => (n / 1048576).toFixed(n < 1048576 ? 2 : 1).replace('.', ',');
      if (quota > 0) {
        const pct = Math.round(used / quota * 100);
        usage.innerHTML = `Áine usa unos ${mb(used)} MB de ${mb(quota)} MB disponibles (${pct} %).`
          + (pct >= 70 ? ' <strong style="color:var(--amber)">Ojo: pasa del 70 %; exporta una copia y libera espacio si puedes.</strong>' : '');
      } else usage.textContent = `Áine usa unos ${mb(used)} MB en este aparato.`;
    };
    if (navigator.storage?.estimate) navigator.storage.estimate()
      .then(e => paintUsage(e.usage || 0, e.quota || 0)).catch(() => paintUsage((safeGet(STORE_KEY) || '').length, 0));
    else paintUsage((safeGet(STORE_KEY) || '').length, 0);
  }
}
document.addEventListener('click', e => {
  if (Date.now() < suppressClickUntil && e.target.closest('#cal-grid,#week-rows')) return;
  // Tocar fuera de una fila abierta la cierra, como en Mail.
  if (openSwipeWrap && !openSwipeWrap.contains(e.target)) {
    const prev = $('.content', openSwipeWrap);
    if (prev) { prev.style.transition = ''; prev.style.transform = 'translateX(0)'; }
    openSwipeWrap.querySelector('.actions')?.setAttribute('aria-hidden', 'true');
    openSwipeWrap.querySelectorAll('.actions button').forEach(b => {
      b.tabIndex = -1; b.setAttribute('aria-hidden', 'true');
    });
    openSwipeWrap = null;
  }
  const el = e.target.closest('[data-action]');
  if (!el) return;
  chainToken++;
  const a = el.dataset.action;
  const actions = {
    search: openSearch,
    setup: openSetup,
    import: () => { document.getElementById('import-file')?.click(); },
    export: exportBackup,
    'restore-auto': restoreAutoBackup,
    adjust: () => openAdjustSheet(el.dataset.id),
    'bote-hoy': () => openBoteSheet(today()),
    'close-day': () => openCloseDay(today()),
    'open-day': () => openDaySheet(today()),
    'quick-gasto': () => openMovementSheet(null, 'gasto'),
    'quick-ingreso': () => openMovementSheet(null, 'ingreso'),
    transfer: () => openTransferSheet(),
    'add-account': () => openAddAccount(),
    'cat-kind': () => { catKind = el.dataset.v; render(); },
    'copy-week': () => {
      const base = el.dataset.base;
      const copyable = Array.from({ length: 7 }, (_, i) => i).some(i =>
        state.shifts.some(x => x.date === M.addDays(base, i)) &&
        !state.shifts.some(x => x.date === M.addDays(base, i + 7)) &&
        !state.bote.some(b => b.date === M.addDays(base, i + 7)));
      if (!copyable) { toast('Nada que copiar: la semana siguiente ya está marcada.'); return; }
      let copied = 0;
      withUndo('Semana copiada a la siguiente.', () => {
        for (let i = 0; i < 7; i++) {
          const from = M.addDays(base, i), to = M.addDays(base, i + 7);
          const sh = state.shifts.find(x => x.date === from);
          if (!sh || state.shifts.some(x => x.date === to)) continue;
          if (state.bote.some(b => b.date === to)) continue; // día con bote = trabajado, no se pisa
          state.shifts.push({ id: M.uid(), date: to,
            type: sh.type === 'trabajado' ? 'previsto' : sh.type,
            start: sh.start, end: sh.end, shiftMode: sh.shiftMode || 'seguido',
            start2: sh.start2 || null, end2: sh.end2 || null,
            breakMinutes: sh.breakMinutes || 0, note: sh.note || '', auto: false });
          copied++;
        }
      });
    },
    pending: () => pendingItems()[Number(el.dataset.i)]?.action(),
    goto: () => { tab = el.dataset.tab; savePrefs(); render(); window.scrollTo({ top: 0, behavior: 'instant' }); },
    day: () => openDaySheet(el.dataset.date),
    calview: () => { monthSlide = el.dataset.v === 'semana' ? 1 : -1; calView = el.dataset.v;
      if (calView === 'semana') { const f = calMonth + '-01'; calWeekBase = calMonth === today().slice(0, 7)
        ? M.addDays(today(), -((new Date(today() + 'T12:00:00').getDay() + 6) % 7))
        : M.addDays(f, -((new Date(f + 'T12:00:00').getDay() + 6) % 7)); }
      savePrefs(); render(); },
    week: () => shiftWeek(Number(el.dataset.d)),
    'week-today': () => { const monday = M.addDays(today(), -((new Date(today() + 'T12:00:00').getDay() + 6) % 7));
      monthSlide = (calWeekBase || monday) < monday ? 1 : -1;
      calWeekBase = monday; calMonth = today().slice(0, 7); render(); },
    'hora-more': () => { horaShow += 12; render(); },
    'hora-edit': () => openHoraAdjust(state.hora.find(h => h.id === el.dataset.id)),
    month: () => { monthSlide = Number(el.dataset.d) > 0 ? 1 : -1; calMonth = shiftPeriod(calMonth, Number(el.dataset.d)); calWeekBase = null; render(); announce(capFirst(monthName(calMonth))); },
    'month-jump': openMonthJump,
    today: () => { monthSlide = calMonth < today().slice(0, 7) ? 1 : -1; calMonth = today().slice(0, 7); calWeekBase = null; render(); announce(capFirst(monthName(calMonth))); },
    'chart-month': () => { monthSlide = el.dataset.period > calMonth ? 1 : el.dataset.period < calMonth ? -1 : 0;
      chartSel = el.dataset.period; calMonth = clampPeriod(el.dataset.period); calWeekBase = null; render();
      announce(capFirst(monthName(calMonth))); },
    'hora-adjust': () => openHoraAdjust(),
    'vac-range': () => openSheet(`<h2>Vacaciones por rango</h2>
      ${field('Desde', `<input type="date" id="v-from" value="${today()}">`)}
      ${field('Hasta', `<input type="date" id="v-to" value="${today()}">`)}
      <p class="muted small">Cuentan como días ${vacMode()} (se cambia en Ajustes). Antes de marcar verás el recuento.</p>
      <button class="btn" id="v-save">Revisar y marcar</button>`, sheet => {
      $('#v-save', sheet).onclick = () => {
        const from = $('#v-from', sheet).value, to = $('#v-to', sheet).value;
        if (!M.isDateStr(from) || !M.isDateStr(to) || to < from) { toast('Rango no válido.'); return; }
        const span = Math.round((new Date(to + 'T12:00:00') - new Date(from + 'T12:00:00')) / 86400000) + 1;
        if (span > 366) { toast('El rango no puede superar un año.'); return; }
        let marked = 0, skippedBote = 0, already = 0, countable = 0, weekendHoliday = 0;
        for (let i = 0; i < span; i++) {
          const d = M.addDays(from, i);
          const dow = new Date(d + 'T12:00:00').getDay();
          const isCountable = vacMode() === 'naturales' || (![0, 6].includes(dow) && !holidayName(d));
          if (state.bote.some(b => b.date === d)) { skippedBote++; continue; }
          if (state.shifts.some(x => x.date === d && x.type === 'vacaciones')) already++;
          else marked++;
          if (isCountable) countable++; else weekendHoliday++;
        }
        if (!marked && !already) { toast('Nada que marcar: esos días tienen bote y quedan como trabajados.'); return; }
        const year = Number(from.slice(0, 4));
        openSheetAfterClose(() => openSheet(`<h2>Confirmar vacaciones</h2>
          <p class="muted">Del ${fmtDate(from)} al ${fmtDate(to)}: <strong style="color:var(--text)">${dias(span)}</strong> en total.</p>
          <div class="bolsa-lines">
            Se marcan ${dias(marked)} nuevos${already ? ` · ${dias(already)} ya eran vacaciones` : ''}.<br>
            Gastan <strong style="color:var(--text)">${dias(countable)} ${vacMode()}</strong>${weekendHoliday && vacMode() === 'laborables' ? ` (${dias(weekendHoliday)} de fin de semana o festivo no gastan)` : ''}.<br>
            ${skippedBote ? `${dias(skippedBote)} con bote quedan como trabajados.<br>` : ''}
            En ${year} pasarías a ${vacUsedCount(year) + countable} de ${dias(state.settings.vacationDays)} usados.
          </div>
          <button class="btn" id="v-confirm" style="margin-top:14px">Marcar vacaciones</button>
          <button class="btn secondary" id="v-cancel" style="margin-top:10px">Cancelar</button>`, s2 => {
          $('#v-cancel', s2).onclick = () => closeSheet();
          $('#v-confirm', s2).onclick = () => {
            withUndo(skippedBote ? `Vacaciones marcadas (${skippedBote} con bote quedan trabajados).` : 'Vacaciones marcadas.', () => {
              for (let i = 0; i < span; i++) {
                const d = M.addDays(from, i);
                if (!M.isDateStr(d) || state.bote.some(b => b.date === d)) continue;
                const prev = state.shifts.find(x => x.date === d);
                state.shifts = state.shifts.filter(x => x.date !== d);
                state.shifts.push({ ...(prev || {}), id: prev?.id || M.uid(), date: d, type: 'vacaciones',
                  start: null, end: null, start2: null, end2: null, breakMinutes: 0,
                  note: prev?.note || '', auto: prev?.auto ?? false });
              }
            });
            closeSheet();
          };
        }));
      };
    }),
    'fin-month': () => { monthSlide = Number(el.dataset.d) > 0 ? 1 : -1; finMonth = shiftPeriod(finMonth, Number(el.dataset.d)); render(); announce(capFirst(monthName(finMonth))); },
    'fin-month-jump': () => openSheet(`<h2>Ir a un mes</h2>
      ${field('Mes', `<input type="month" id="fj-month" value="${finMonth}" placeholder="AAAA-MM" autocomplete="off">`)}
      <button class="btn" id="fj-go">Ir</button>`, sheet => {
      $('#fj-go', sheet).onclick = () => {
        const v = $('#fj-month', sheet).value;
        if (/^\d{4}-(0[1-9]|1[0-2])$/.test(v) && v >= '0001-01') { monthSlide = v > finMonth ? 1 : -1; finMonth = clampPeriod(v); closeSheet(); render(); announce(capFirst(monthName(finMonth))); }
      };
    }),
    movement: () => openMovementSheet(state.movements.find(m => m.id === el.dataset.id)),
    'delete-movement': () => deleteMovement(el.dataset.id),
    'add-movement': () => openMovementSheet(),
    'add-recurring': () => openRecurringSheet(),
    'add-scheduled': () => openScheduledSheet(),
    'fin-cat-kind': () => { finCatKind = el.dataset.v; render(); },
    'category-menu': () => openCategoryMenu(el.dataset.kind, el.dataset.c),
    'payment-menu': () => openSheetAfterClose(() => actions['edit-payment']()),
    pay: () => openPaySheet(el.dataset.type, el.dataset.id, el.dataset.period),
    unpay: () => {
      const paid = el.dataset.type === 'recurring'
        ? !!state.recurring.find(r => r.id === el.dataset.id)?.paidPeriods?.[el.dataset.period]
        : !!state.scheduled.find(p => p.id === el.dataset.id)?.paidMovementId;
      if (!paid) return;
      withUndo('Pago desapuntado.', () => el.dataset.type === 'recurring'
        ? M.unpayRecurring(state, el.dataset.id, el.dataset.period)
        : M.unpayScheduled(state, el.dataset.id));
    },
    'edit-payment': () => el.dataset.type === 'recurring'
      ? openRecurringSheet(state.recurring.find(r => r.id === el.dataset.id))
      : openScheduledSheet(state.scheduled.find(p => p.id === el.dataset.id)),
    'delete-payment': () => {
      const pay = el.dataset.type === 'recurring'
        ? state.recurring.find(r => r.id === el.dataset.id)
        : state.scheduled.find(p => p.id === el.dataset.id);
      if (pay) confirmDeletePayment(el.dataset.type, pay.id, pay.name);
    },
    theme: () => { const prev = state.settings.theme; state.settings.theme = el.dataset.v;
      if (!save()) state.settings.theme = prev; render(); },
    vibration: () => { state.settings.vibration = !state.settings.vibration;
      if (!save()) state.settings.vibration = !state.settings.vibration; render(); vibrate(); },
    'bote-income': () => {
      const enabled = !state.settings.boteIncome;
      openContextMenu(enabled ? 'El bote contará como ingreso' : 'El bote dejará de contar como ingreso', [
        { ico: 'check', label: 'Aplicar también a los botes ya apuntados', fn: () => withUndo('Ajuste del bote aplicado a todo.', () => {
            if (M.setBoteIncome) M.setBoteIncome(state, enabled, true); else state.settings.boteIncome = enabled;
          }) },
        { ico: 'clock', label: 'Solo desde ahora', fn: () => withUndo('Ajuste del bote aplicado desde ahora.', () => {
            if (M.setBoteIncome) M.setBoteIncome(state, enabled, false); else state.settings.boteIncome = enabled;
          }) },
      ]);
    },
    'vac-mode': () => { const prev = state.settings.vacationCountMode; state.settings.vacationCountMode = el.dataset.v;
      if (save()) toast('Modo de vacaciones guardado.'); else state.settings.vacationCountMode = prev; render(); },
    'add-local-holiday': () => {
      const d = $('#lh-date')?.value, n = $('#lh-name')?.value.trim().slice(0, 80);
      if (!M.isDateStr(d) || !n) { toast('Pon fecha y nombre del festivo.'); return; }
      $('#lh-name').value = ''; // que el repintado no resucite el nombre ya añadido
      withUndo('Festivo local añadido.', () => {
        const lh = state.settings.localHolidays;
        if (Array.isArray(lh)) {
          const ex = lh.find(x => (Array.isArray(x) ? x[0] : x?.date) === d);
          if (ex) { if (Array.isArray(ex)) ex[1] = n; else ex.name = n; }
          else lh.push({ date: d, name: n });
        } else if (lh && typeof lh === 'object') lh[d] = n;
        else state.settings.localHolidays = { [d]: n };
      });
    },
    'del-local-holiday': () => withUndo('Festivo local quitado.', () => {
      const lh = state.settings.localHolidays, d = el.dataset.date;
      if (Array.isArray(lh)) state.settings.localHolidays = lh.filter(x => (Array.isArray(x) ? x[0] : x?.date) !== d);
      else if (lh && typeof lh === 'object') delete lh[d];
    }),
    'export-corrupt': () => exportRawText(corruptRaw, `aine-texto-original-${today()}.txt`),
    'corrupt-accept': () => {
      corruptDecisionPending = false;
      if (save()) toast('Seguimos con lo recuperado. El texto original queda guardado aparte.');
      render();
    },
    'save-settings': () => {},
    'sync-login': () => openAuthSheet('in'),
    'sync-signup': () => openAuthSheet('up'),
    'sync-now': () => runSync('manual'),
    'sync-logout': async () => {
      await syncClient.signOut();
      syncStatus = 'local';
      toast('Sesión cerrada. Tus datos siguen en este dispositivo.');
      render();
    },
    'add-category': () => {
      const v = $('#new-category').value.trim();
      state.categories = M.normalizeCategories(state.categories);
      if (v && !state.categories[catKind].some(c => M.normalizeText(c) === M.normalizeText(v))) {
        state.categories[catKind].push(v.slice(0, 80));
        if (save()) $('#new-category').value = '';
        else state.categories[catKind].pop(); // sin sitio: no queda a medias en memoria
        render();
      }
      else if (v) toast('Esa categoría ya existe.');
    },
    'del-category': () => openDeleteCategory(catKind, el.dataset.c),
  };
  actions[a]?.();
});
document.addEventListener('change', e => {
  if (e.target.id === 'import-file' && e.target.files[0]) { importFromFile(e.target.files[0]); e.target.value = ''; return; }
  // Ajustes con guardado inmediato al salir del campo, sin botón Guardar.
  const id = e.target.id;
  if (!['set-work', 'set-vac', 'set-salary', 'set-municipality'].includes(id)) return;
  const v = e.target.value;
  const prevSettings = { ...state.settings };
  if (id === 'set-work') {
    const w = parseFloat(String(v).replace(',', '.'));
    if (!(w > 0)) { toast('Jornada no válida: no se ha guardado.'); render(); return; }
    state.settings.workdayMinutes = Math.min(1440, Math.max(1, Math.round(w * 60)));
  } else if (id === 'set-vac') {
    const n = parseInt(v, 10);
    if (!(n >= 0)) { toast('Vacaciones no válidas: no se ha guardado.'); render(); return; }
    state.settings.vacationDays = Math.min(366, n);
  } else if (id === 'set-salary') {
    const cents = v.trim() ? M.parseEUR(v) : null;
    if (v.trim() && (cents === null || cents < 0)) { toast('Salario no válido: no se ha guardado.'); render(); return; }
    state.settings.salaryCents = cents;
  } else {
    state.settings.municipality = v.trim().slice(0, 60);
  }
  if (save()) toast('Ajuste guardado.');
  else Object.assign(state.settings, prevSettings); // sin sitio: no se finge guardado
  render();
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { chainToken++; closeSheet(); }
  if (e.key === 'Enter' && e.target.id === 'new-category') {
    e.preventDefault(); $('[data-action="add-category"]')?.click(); return;
  }
  if (e.key === 'Enter' && ['set-work', 'set-vac', 'set-salary', 'set-municipality'].includes(e.target.id)) {
    e.preventDefault(); e.target.blur(); return; // blur dispara el guardado inmediato
  }
  if (e.key === 'Tab') {
    const sheet = $('.sheet');
    if (!sheet) return;
    const focusables = [...sheet.querySelectorAll('button,input,select,textarea,[tabindex]')]
      .filter(el => !el.disabled && el.tabIndex >= 0 &&
        (el.checkVisibility ? el.checkVisibility() : el.offsetParent !== null));
    if (!focusables.length) return;
    const first = focusables[0], last = focusables[focusables.length - 1];
    const ae = document.activeElement;
    if (!sheet.contains(ae) || ae.tabIndex < 0) {
      e.preventDefault(); (e.shiftKey ? last : first).focus();
    } else if (e.shiftKey && ae === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && ae === last) { e.preventDefault(); first.focus(); }
  }
});

$('#compact-bar')?.addEventListener('click', e => {
  if (!e.target.closest('[data-action="search"]')) scrollTopSmooth();
});
// Al rotar o redimensionar, cápsula y pastillas se recolocan sin re-renderizar
// (re-renderizar perdería el estado de una hoja abierta).
addEventListener('resize', () => {
  repositionPill?.(); // la pastilla segmentada va en %: se recoloca sola
});
const syncScrolled = () => document.body.classList.toggle('scrolled', scrollY > 96);
addEventListener('scroll', syncScrolled, { passive: true });
syncScrolled();
if (!corruptDecisionPending) save(); // con datos dañados, nada se sobrescribe hasta decidir
render();
const openHashShortcut = () => {
  if (location.hash === '#cerrar-dia') openCloseDay(today());
  else if (location.hash === '#bote') openBoteSheet(today());
  else return;
  history.replaceState(null, '', location.pathname + location.search);
};
openHashShortcut();
addEventListener('hashchange', openHashShortcut);
// Errores globales: pantalla de rescate si la app no llegó a pintar; si ya
// funciona, aviso honesto sin tirar la pantalla que Adri está usando.
addEventListener('error', e => {
  if (!window.__aineBooted) showRescue(e.error || new Error(e.message || 'Error de arranque'));
  else toast('Algo ha fallado en segundo plano; tus datos guardados no se han tocado.');
});
addEventListener('unhandledrejection', e => {
  if (!window.__aineBooted) showRescue(e.reason instanceof Error ? e.reason : new Error(String(e.reason || 'Error de arranque')));
});
// Otra pestaña de Áine guarda: esta se pone al día sin recargar.
addEventListener('storage', e => {
  if (![STORE_KEY, LEGACY_STORE_KEY].includes(e.key) || !e.newValue) return;
  if (e.newValue === JSON.stringify(state)) return;
  try {
    const next = M.normalizeState(JSON.parse(e.newValue));
    if (!next) return;
    state = ensureStateShape(next);
    // Lo guardado en otra pestaña manda: el deshacer de esta apuntaba a un
    // estado anterior a ese guardado y lo habría pisado entero.
    undoStack = [];
    corruptDecisionPending = false; corruptRaw = null;
    skipTypedOnce = true;
    if ($('.sheet')) dayRefreshPending = true; else render();
    announce('Datos actualizados desde otra pestaña.');
  } catch { /* texto raro de otra pestaña: se ignora, no se pisa lo de aquí */ }
});
// Si Áine queda abierta de un día para otro (o se reanuda al día siguiente),
// «hoy», el mes en curso y los vencidos se refrescan sin tocar nada.
let lastKnownToday = today();
const refreshIfNewDay = () => {
  const t = today();
  if (t === lastKnownToday) return;
  const prevMonth = lastKnownToday.slice(0, 7);
  lastKnownToday = t;
  if (calMonth === prevMonth) calMonth = t.slice(0, 7);
  if (finMonth === prevMonth) finMonth = t.slice(0, 7);
  if ($('.sheet')) dayRefreshPending = true; else render();
};
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshIfNewDay(); });
addEventListener('pageshow', refreshIfNewDay);
setInterval(refreshIfNewDay, 60000);
// Pedir almacenamiento persistente: que el sistema no desaloje los datos.
try { navigator.storage?.persist?.()?.catch?.(() => {}); } catch { /* sin persistencia */ }
if (syncClient.session) runSync('start');
addEventListener('online', () => scheduleSync(300));
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && syncClient.session && syncMeta().dirty) scheduleSync(300);
});
if (corruptRaw) toast('Tus datos guardados están dañados y no se ha sobrescrito nada: revisa el aviso en Hoy o en Ajustes.', null, { duration: 8000 });
if ('serviceWorker' in navigator) {
  let swUpdating = false, swReloaded = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (swUpdating && !swReloaded) { swReloaded = true; location.reload(); }
  });
  const offerUpdate = worker => {
    if (!worker) return;
    toast('Nueva versión de Áine lista.', () => {
      swUpdating = true;
      worker.postMessage({ type: 'SKIP_WAITING' });
      return false;
    }, { actionLabel: 'Actualizar', duration: 30000, keepUndo: true, noRender: true });
  };
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(reg => {
    if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
    reg.addEventListener('updatefound', () => {
      const worker = reg.installing;
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(worker);
      });
    });
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) reg.update().catch(() => {});
    });
  }).catch(() => {}));
}
