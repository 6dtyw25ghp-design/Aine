// Cuenta y sincronización en la interfaz (Fase 1, Paso 7): pegamento
// entre sync.js (cliente Supabase, intacto) y la app —runSync con sus
// conflictos y copia automática previa, hojas de entrar/crear cuenta,
// recuperación de contraseña, borrado de la nube y píldora de estado—,
// extraído de app.js sin cambio de comportamiento. Factory con contexto
// inyectado: el estado se pide fresco con getState() y se sustituye con
// setState() (la descarga lo reasigna entero); render/toast/field y las
// hojas se enlazan tarde porque aún no existen cuando esto se crea, en
// el mismo punto del arranque que antes. sync.js no se toca.
import * as M from './model.js';
import { createSyncClient, decideSync, hasData } from './sync.js';
import { $, esc, announce } from './util.js';

// Igual que en sheets-misc: tras descargar, un estado con problemas graves
// no sobrescribe lo local. Solo se tolera un pago fijo apuntado fuera de
// su ciclo actual (dinero real ya apuntado; rechazarlo bloquearía la sync
// de datos propios creados en otro aparato).
const graveProblems = st =>
  M.assertInvariants(st).filter(p => !/apuntado fuera de ciclo/.test(p));

export function createSyncUI(ctx) {
  const {
    getState, setState, save, ensureStateShape, saveAutoBackup, isCorruptDecisionPending,
    getTab, render, toast, field, openSheet, closeSheet, clearUndo,
    setSkipTypedOnce,
  } = ctx;
  // ---------- Cuenta y sincronización (Supabase, opcional) ----------
  // Sin cuenta, Áine sigue siendo local como siempre. Con cuenta, cada
  // guardado sube con debounce; sin conexión queda en cola y reintenta.
  const syncClient = createSyncClient();
  let syncStatus = syncClient.session ? 'idle' : 'local'; // local|idle|syncing|pending|offline|error
  let syncTimer = null, syncRetryMs = 5000, syncRunning = false, syncQueued = false;
  let suppressSyncMark = false;
  let syncGeneration = 0; // logout/borrado invalidan un sync en vuelo
  const bumpSyncGeneration = () => { syncGeneration++; clearTimeout(syncTimer); };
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
    e?.code === '42501' || /permission denied/i.test(e?.message || '')
      ? 'Falta el permiso de la tabla en Supabase: pega el SQL actualizado de Áine en SQL Editor y vuelve a intentarlo.'
      : e?.status === 404 || e?.code === 'PGRST205' || e?.code === '42P01' || /schema cache|relation .* does not exist/i.test(e?.message || '')
      ? 'Falta crear la tabla en Supabase: pega el SQL de Áine en SQL Editor y vuelve a intentarlo.'
      : /failed to fetch|network|load failed/i.test(e?.message || '')
        ? 'Sin conexión: tus cambios quedan en cola y subirán solos.'
        : (e?.message || 'No se pudo sincronizar.');
  async function runSync(reason = 'auto') {
    if (!syncClient.session || isCorruptDecisionPending()) return;
    if (syncRunning) { syncQueued = true; return; }
    const gen = syncGeneration;
    const startStamp = Number(syncMeta().localUpdatedAt) || 0;
    syncRunning = true;
    syncStatus = 'syncing';
    const typingInSettings = getTab() === 'ajustes' && document.activeElement?.closest?.('#app input,#app select,#app textarea');
    if (getTab() === 'ajustes' && !$('.sheet') && !typingInSettings) render();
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
      if (gen !== syncGeneration || syncClient.session?.user?.id !== userId) return; // sesión cambió en vuelo
      const decision = decideSync({
        localHasData: hasData(getState()), cloudHasData: !!cloud && hasData(cloud.data),
        localUpdatedAt: Number(meta.localUpdatedAt) || 0,
        cloudUpdatedAt: cloud?.updatedAt || 0,
        lastSyncedAt: Number(meta.lastSyncedAt) || 0, dirty: !!meta.dirty,
      });
      if (decision === 'upload' || decision === 'conflict-upload') {
        if (decision === 'conflict-upload' && cloud?.data) {
          // Lo de la nube no se pisa en silencio: queda en la copia automática.
          try { saveAutoBackup(M.exportBackup(M.normalizeState(cloud.data))); }
          catch { throw new Error('No se pudo guardar la copia automática previa: no se ha sobrescrito nada.'); }
        }
        const at = Math.max(Number(meta.localUpdatedAt) || 0, Date.now(), (cloud?.updatedAt || 0) + 1);
        await syncClient.pushCloud(getState(), at, cloud ? cloud.updatedAtRaw : null);
        const stillDirty = (Number(syncMeta().localUpdatedAt) || 0) > at;
        syncClient.setMeta({ userId, localUpdatedAt: at, lastSyncedAt: at, dirty: stillDirty });
        if (stillDirty) scheduleSync(800);
        if (decision === 'conflict-upload')
          toast('Había cambios en la nube y en este aparato: mandan los de aquí. Lo de la nube quedó en la copia automática previa (Ajustes).', null, { duration: 8000 });
      } else if (decision === 'download' || decision === 'conflict-download') {
        // Edición local durante la espera: no pisarla; se redecide enseguida.
        if ((Number(syncMeta().localUpdatedAt) || 0) !== startStamp && syncMeta().dirty) {
          syncQueued = true; return;
        }
        // Validar antes de tocar nada; copia automática de lo local primero.
        const next = M.importBackup(JSON.stringify(
          { app: 'Áine', version: M.SCHEMA_VERSION, schemaVersion: M.SCHEMA_VERSION, data: cloud.data }));
        const grave = graveProblems(next);
        if (grave.length)
          throw new Error(`Los datos de tu cuenta están dañados (${grave[0]}) No se ha sobrescrito nada de este aparato.`);
        if (hasData(getState())) {
          try { saveAutoBackup(M.exportBackup(getState())); }
          catch { throw new Error('No se pudo guardar la copia automática previa: no se ha sobrescrito nada.'); }
        }
        const before = JSON.stringify(getState());
        setState(ensureStateShape(next));
        suppressSyncMark = true;
        const ok = save();
        suppressSyncMark = false;
        if (!ok) { setState(ensureStateShape(M.normalizeState(JSON.parse(before)))); throw new Error('No se pudo guardar lo descargado.'); }
        clearUndo();
        if ($('.sheet')) closeSheet(); // la hoja editaba el estado anterior
        syncClient.setMeta({ userId, localUpdatedAt: cloud.updatedAt,
          lastSyncedAt: cloud.updatedAt, dirty: false });
        setSkipTypedOnce(true);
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
      if (e?.code === 'AINE_SYNC_RACE') {
        // Otro aparato subió entre lectura y escritura: nada se pisó;
        // se redecide enseguida con lo nuevo de la nube.
        syncStatus = 'pending'; scheduleSync(300); return;
      }
      syncStatus = /failed to fetch|network|load failed/i.test(e?.message || '') ? 'offline' : 'error';
      if (reason === 'manual' || reason === 'auth') toast(syncErrorText(e), null, { duration: 7000 });
      // Cola: reintento con espera creciente; errores permanentes
      // (permiso/tabla/datos dañados) no se reintentan en bucle.
      const permanent = e?.code === '42501' || e?.status === 404 ||
        e?.code === 'PGRST205' || e?.code === '42P01' || /dañados|no se ha sobrescrito/.test(e?.message || '');
      if (!permanent) scheduleSync(syncRetryMs);
      syncRetryMs = Math.min(syncRetryMs * 3, 60000);
    } finally {
      syncRunning = false;
      if (syncStatus === 'syncing')
        syncStatus = syncClient.session ? (syncMeta().dirty ? 'pending' : 'idle') : 'local';
      if (getTab() === 'ajustes' && !$('.sheet') && !typingInSettings) render();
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
      <p class="muted small" id="auth-error" role="alert" style="color:var(--danger,#e5484d);margin:0;min-height:1.2em"></p>
      <button class="btn" id="auth-go">${signup ? 'Crear cuenta' : 'Entrar'}</button>
      <button class="btn secondary" id="auth-toggle" style="margin-top:10px">${signup ? 'Ya tengo cuenta: entrar' : 'No tengo cuenta: crearla'}</button>
      ${signup ? '' : '<button class="btn secondary" id="auth-recover" style="margin-top:10px">He olvidado mi contraseña</button>'}`, sheet => {
      $('#auth-toggle', sheet).onclick = () => openAuthSheet(signup ? 'in' : 'up');
      $('#auth-recover', sheet)?.addEventListener('click', async () => {
        const email = $('#auth-email', sheet).value.trim();
        const err = $('#auth-error', sheet);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = 'Pon tu correo y toca de nuevo «He olvidado mi contraseña».'; return; }
        const btn = $('#auth-recover', sheet);
        btn.disabled = true; btn.textContent = 'Enviando…';
        try {
          await syncClient.recoverPassword(email, location.origin + location.pathname);
          closeSheet();
          toast('Te hemos enviado un correo para poner una contraseña nueva.', null, { duration: 9000 });
        } catch (e) {
          btn.disabled = false; btn.textContent = 'He olvidado mi contraseña';
          err.textContent = syncErrorText(e);
        }
      });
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
  function openNewPasswordSheet() {
    openSheet(`<h2>Contraseña nueva</h2>
      <p class="muted">Elige la contraseña con la que entrarás en tu cuenta de Áine.</p>
      ${field('Contraseña nueva', '<input id="np-pass" type="password" autocomplete="new-password" placeholder="Mínimo 6 caracteres">')}
      ${field('Repítela', '<input id="np-pass2" type="password" autocomplete="new-password" placeholder="La misma otra vez">')}
      <p class="muted small" id="np-error" role="alert" style="color:var(--danger,#e5484d);margin:0;min-height:1.2em"></p>
      <button class="btn" id="np-go">Guardar contraseña</button>`, sheet => {
      $('#np-go', sheet).onclick = async () => {
        const pass = $('#np-pass', sheet).value, pass2 = $('#np-pass2', sheet).value;
        const err = $('#np-error', sheet);
        if (pass.length < 6) { err.textContent = 'La contraseña necesita al menos 6 caracteres.'; return; }
        if (pass !== pass2) { err.textContent = 'Las dos contraseñas no coinciden.'; return; }
        const btn = $('#np-go', sheet);
        btn.disabled = true; btn.textContent = 'Guardando…';
        try {
          await syncClient.updatePassword(pass);
          syncStatus = 'pending';
          closeSheet(); render();
          toast('Contraseña cambiada. Sincronizando…');
          runSync('auth');
        } catch (e) {
          btn.disabled = false; btn.textContent = 'Guardar contraseña';
          err.textContent = syncErrorText(e);
        }
      };
    });
  }
  function openDeleteCloudSheet() {
    openSheet(`<h2>Borrar tus datos de la nube</h2>
      <p class="muted">Se borra la copia de tu cuenta en Supabase y se cierra la sesión.
      Tus datos de este dispositivo se quedan como están. Si vuelves a entrar,
      se subirán de nuevo.</p>
      <button class="btn danger" id="dc-yes">Sí, borrar de la nube</button>
      <button class="btn secondary" id="dc-no" style="margin-top:10px">Cancelar</button>`, sheet => {
      $('#dc-no', sheet).onclick = () => closeSheet();
      $('#dc-yes', sheet).onclick = async () => {
        const btn = $('#dc-yes', sheet);
        btn.disabled = true; btn.textContent = 'Borrando…';
        try {
          bumpSyncGeneration();
          await syncClient.deleteCloud();
          await syncClient.signOut();
          syncClient.setMeta({ userId: '', lastSyncedAt: 0, dirty: false });
          syncStatus = 'local';
          closeSheet(); render();
          toast('Datos borrados de la nube. En este dispositivo siguen intactos.', null, { duration: 7000 });
        } catch (e) {
          btn.disabled = false; btn.textContent = 'Sí, borrar de la nube';
          toast(syncErrorText(e), null, { duration: 7000 });
        }
      };
    });
  }
  const syncPill = () => {
    if (!syncClient.session) return '';
    const m = syncMeta();
    const cls = syncStatus === 'error' || syncStatus === 'offline' ? 'bad'
      : syncStatus === 'syncing' || m.dirty ? 'warn' : 'ok';
    const label = syncStatus === 'syncing' ? 'Sincronizando…'
      : syncStatus === 'offline' ? 'Sin conexión · en cola'
      : syncStatus === 'error' ? 'Sync con problemas'
      : m.dirty ? 'Cambios por subir' : 'Sincronizado';
    return `<button class="sync-pill ${cls}" data-action="goto" data-tab="ajustes" aria-label="Estado de sincronización: ${esc(syncStatusText())}. Tocar para ver tu cuenta"><i aria-hidden="true"></i>${label}</button>`;
  };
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
  return {
    syncClient, markLocalChange, scheduleSync, runSync, syncErrorText,
    openAuthSheet, openNewPasswordSheet, openDeleteCloudSheet,
    syncPill, syncStatusText, syncMeta,
    bumpSyncGeneration,
    getSyncStatus: () => syncStatus,
    setSyncStatus: next => { syncStatus = next; },
  };
}
