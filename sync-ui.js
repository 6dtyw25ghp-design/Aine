// Cuenta y sync en la interfaz: pegamento entre sync.js y la app.
// Estado fresco con getState(), nunca capturado; sync.js no se toca.
import * as M from './model.js';
import { createSyncClient, decideSync, hasData, stateHash, passwordProblem, e2eCloudProblem,
  syncRetryDelay, syncErrorInfo, SESSION_KEY, SYNC_META_KEY } from './sync.js';
import { encryptState, unlockState, isEncryptedData, createE2ESession,
  encryptWithSession, generateRecoveryCode, generatePassphrase, passphraseStrength, passphraseBits, MIN_PASSPHRASE,
  createPassphraseVerifier, verifyPassphraseVerifier, recoverPassphraseFromRec } from './crypto.js';
import { $, esc, announce, icon, sepCorto, markInvalid } from './util.js';

// Igual que en sheets-misc: tras descargar, un estado con problemas graves
// no sobrescribe lo local. Solo se tolera un pago fijo apuntado fuera de
// su ciclo actual (dinero real ya apuntado; rechazarlo bloquearía la sync
// de datos propios creados en otro aparato).
const graveProblems = st =>
  M.assertInvariants(st).filter(p => !/apuntado fuera de ciclo/.test(p));

// v250 P2-21: qué hay en cada lado antes de elegir. Solo lee lo ya
// descargado (cloud.data ya descifrado si tocaba) y lo local; no
// sincroniza ni toca producción. Saldo = suma de cuentas en céntimos.
export function syncChoiceSummary(state, at) {
  try {
    const st = M.normalizeState(state);
    const n = st.movements.length;
    const when = at ? sepCorto(new Intl.DateTimeFormat('es-ES',
      { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
      .format(new Date(at))) : 'sin fecha';
    return `${when} · ${n} ${n === 1 ? 'movimiento' : 'movimientos'} · saldo ${M.fmtEUR(M.totalBalance(st))}`;
  } catch { return 'No se pudo resumir esta copia.'; }
}

export function createSyncUI(ctx) {
  const {
    getState, setState, save, ensureStateShape, saveAutoBackup, isCorruptDecisionPending,
    getTab, render, toast, field, openSheet, closeSheet, clearUndo,
    setSkipTypedOnce, shareOrDownload,
  } = ctx;
  // v281: confirmación durable local inyectada desde store.js. Sin ella
  // (tests viejos) se cae a save() síncrono, nunca a dar por durable.
  const closeSheetIfCurrent = ctx.closeSheetIfCurrent || (() => closeSheet());
  const saveDurable = ctx.saveDurable || (async options => save(options));
  const awaitDurableState = ctx.awaitDurableState || (async () => save({ stamp: false }));
  const localSavePendingError = () => {
    const e = /** @type {Error & {code?: string}} */ (new Error(
      'Tus datos están en la nube, pero este aparato aún no ha confirmado el guardado local. No se da por sincronizado.'));
    e.code = 'AINE_LOCAL_SAVE_PENDING';
    return e;
  };
  // Sellar ok exige que la meta persista: si no cabe, dirty en memoria
  // y error reintentable, jamás «Sincronizado» de boquilla.
  const sealMeta = patch => {
    if (syncClient.setMeta(patch) === false) {
      syncClient.setMeta({ dirty: true });
      throw localSavePendingError();
    }
  };
  // ---------- Cuenta y sincronización (Supabase, opcional) ----------
  // Sin cuenta, Áine sigue siendo local como siempre. Con cuenta, cada
  // guardado sube con debounce; sin conexión queda en cola y reintenta.
  const syncClient = createSyncClient();
  // v314 (Fase 4a, OK de Adri): ledger en observación retirado del
  // runtime; los módulos viven fuera del runtime y la sync legacy es
  // la única ruta. Datos locales huérfanos no se borran.
  let syncStatus = syncClient.session ? 'idle' : 'local';
  let lastSyncRetry = true; // v271: el último error, ¿se reintenta solo?
  let syncAlertKind = ''; // cloud-deleted | conflict (aviso crítico de Hoy) // local|idle|syncing|pending|offline|error
  let syncTimer = null, syncRetryAttempt = 0, syncRunning = false, syncQueued = false, syncQueuedManual = false;
  // Cifrado E2E (Fase 3.3): la frase vive solo en memoria; al recargar
  // hay que desbloquear. e2eEnvelope conserva `rec` entre subidas.
  let e2ePassphrase = '', e2eEnvelope = null, e2eSession = null;
  let e2eProvenPassphrase = ''; // v302 A4: frase ya demostrada en memoria
  // v248 (P0-4): la intención de activar/desactivar el cifrado vive en
  // los metadatos locales de sync (aine-sync-meta-v1, no viajan en el
  // formato de datos) hasta que la subida en el nuevo formato se
  // confirma. En memoria se perdía al recargar y la desactivación se
  // revertía sola al ver la nube aún cifrada. El sobre de recuperación
  // (`rec`: la frase cifrada con el código) también persiste hasta
  // subir, o recargar entre activar y subir dejaba el código guardado
  // sin efecto. Ambos se limpian al confirmar la subida.
  let pendingEncryptUpload = !!syncClient.meta?.pendingEncryptUpload;
  let pendingEncryptSeq = 0; // v318: marcas nuevas durante una subida
  const setPendingEncryptUpload = value => {
    if (value) pendingEncryptSeq++;
    pendingEncryptUpload = !!value;
    // v322 (riesgo 2): la intención lleva dueño desde que nace. Sin
    // sello, activar antes de la primera sync dejaba meta sin userId
    // y otra cuenta podía heredar intención/rec/verificador.
    const owner = value ? syncClient.session?.user?.id : '';
    syncClient.setMeta(owner
      ? { pendingEncryptUpload: pendingEncryptUpload, userId: owner }
      : { pendingEncryptUpload: pendingEncryptUpload });
  };
  // v208: el material E2E en memoria tiene dueño. Sin esto, entrar con
  // otra cuenta en el mismo aparato heredaba frase/sobre (y su código
  // de recuperación) de la anterior y podía cifrar lo de B con lo de A.
  let e2eOwnerId = '';
  const clearE2EMemory = () => {
    e2ePassphrase = ''; e2eProvenPassphrase = '';
    e2eSession = null; e2eEnvelope = null;
    e2eOwnerId = '';
    setPendingEncryptUpload(false);
    syncClient.setMeta({ pendingE2ERecovery: null, pendingE2EVerifier: null });
  };
  // v302 A4: antes de reutilizar `rec` hay que demostrar la frase:
  // contra el verificador seguro persistido o recuperándola con el
  // código. Sin demostración no se sube (frase errónea o el propio
  // código tecleado como frase rompían `rec` en silencio). Legacy sin
  // verificador: solo el código demuestra la frase.
  const provePendingPassphrase = async candidate => {
    const rec = e2eEnvelope?.rec || syncMeta().pendingE2ERecovery || null;
    if (!rec) return candidate;
    if (candidate && candidate === e2eProvenPassphrase) return candidate;
    const verifier = syncMeta().pendingE2EVerifier || null;
    const looksCode = /^[A-Za-z0-9]{4}(-[A-Za-z0-9]{4}){5}$/.test(candidate.trim());
    const tryVerifier = async () => verifier &&
      await verifyPassphraseVerifier(verifier, candidate) ? candidate : null;
    const tryCode = async () => {
      try {
        const recovered = await recoverPassphraseFromRec(rec, candidate);
        if (verifier && !await verifyPassphraseVerifier(verifier, recovered))
          return null;
        return recovered;
      } catch { return null; }
    };
    const proven = looksCode
      ? (await tryCode()) || (await tryVerifier())
      : (await tryVerifier()) || (await tryCode());
    if (!proven) {
      const e = /** @type {Error & {code?: string}} */ (new Error(
        'Cifrado bloqueado: esa frase o código no es el de la activación pendiente. No se ha subido nada; pon tu frase o tu código de recuperación.'));
      e.code = 'AINE_E2E_LOCKED';
      throw e;
    }
    return proven;
  };
  const e2eEnabled = () => !!syncMeta().e2e;
  let suppressSyncMark = false;
  let syncChoiceOpen = false; // hoja de decisión sin base común en pantalla
  let choiceBusy = false; // v281: una elección sync en curso, no dos
  const guardChoice = fn => async (...args) => {
    if (choiceBusy) return;
    choiceBusy = true;
    try { return await fn(...args); }
    finally { choiceBusy = false; }
  };
  let syncChoiceDismissedFor = ''; // cancelada: no reabrir sola en auto
  let e2eProblemDismissedFor = '';
  let e2eProblemAcceptedFor = '';
  let syncGeneration = 0; // logout/borrado invalidan un sync en vuelo
  // v322 (riesgo 2): cerrar sesión limpia la memoria, no la intención
  // persistida. Borrar pending/rec/verificador aquí hacía que volver
  // a entrar tras activar mostrara «tu nube dejó de estar cifrada» y
  // el código guardado dejara de abrir la nube; tras desactivar, la
  // desactivación se revertía sola. Solo borrar nube/cuenta con éxito
  // o cambiar de cuenta retiran la intención (clearE2EMemory).
  const bumpSyncGeneration = () => {
    syncGeneration++; clearTimeout(syncTimer);
    syncChoiceOpen = false; syncChoiceDismissedFor = '';
    e2ePassphrase = ''; e2eProvenPassphrase = '';
    e2eSession = null; e2eEnvelope = null; e2eOwnerId = '';
    // Intención legacy sin dueño: sellarla con la sesión que sale.
    const owner = syncClient.session?.user?.id;
    if (pendingEncryptUpload && owner && !syncMeta().userId)
      syncClient.setMeta({ userId: owner });
  };
  // v208: importar/restaurar una copia no la sella como edición nueva
  // que gana a la nube: queda marcada y la siguiente sync pregunta
  // qué copia manda (con copia previa de la que se sustituya), aunque
  // la nube sea justo la base conocida. La marca vive en meta para
  // sobrevivir a cerrar la app entre importar y sincronizar.
  let importSeq = 0; // v318
  // v325: 'begin' marca ANTES de sustituir el estado: guardar la
  // copia disparaba markLocalChange y un sync en esa ventana subía
  // la copia vieja sin hoja de decisión. 'cancel' retira la marca si
  // el guardado durable falla y no se sustituyó nada.
  function markImportedState(phase) {
    if (phase === 'cancel') {
      syncClient.setMeta({ pendingImportDecision: false });
      return;
    }
    importSeq++;
    syncClient.setMeta({ pendingImportDecision: true, dirty: true, localUpdatedAt: Date.now() });
    if (phase !== 'begin' && syncClient.session) {
      syncStatus = 'pending'; scheduleSync(1500);
    }
  }
  // v325: la intención E2E en memoria se refresca desde meta cuando
  // hay sesión de su dueño (logout en otra pestaña + login en esta
  // la dejaba a false y resucitaba el falso aviso / revertía la
  // desactivación).
  const refreshPendingFromMeta = () => {
    const m = syncMeta();
    const ownerOk = !m.userId || !syncClient.session ||
      m.userId === syncClient.session?.user?.id;
    const next = !!m.pendingEncryptUpload && ownerOk &&
      !!syncClient.session;
    if (next && !pendingEncryptUpload) pendingEncryptSeq++;
    pendingEncryptUpload = next;
  };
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
  const syncErrorText = e => syncErrorInfo(e).text;
  async function runSync(reason = 'auto') {
    if (!syncClient.session || isCorruptDecisionPending()) return;
    if (syncRunning) { syncQueued = true; if (reason === 'manual') syncQueuedManual = true; return; }
    const gen = syncGeneration;
    const startStamp = Number(syncMeta().localUpdatedAt) || 0;
    let mergeLimitExceeded = false;
    syncRunning = true;
    syncStatus = 'syncing';
    const typingInSettings = getTab() === 'ajustes' && document.activeElement?.closest?.('#app input,#app select,#app textarea');
    if (getTab() === 'ajustes' && !$('.sheet') && !typingInSettings) render();
    try {
      await ctx.initReady?.(); // v319: no subir el espejo antes de recuperar IndexedDB
      if (gen !== syncGeneration || !syncClient.session) return;
      const userId = syncClient.session.user.id;
      // Una operación asíncrona no puede sobrevivir a un cambio de cuenta:
      // evita que una copia/cifrado iniciado con A termine escribiendo en B.
      const assertCurrentSync = () => {
        if (gen !== syncGeneration || syncClient.session?.user?.id !== userId) {
          const e = /** @type {Error & {code?: string}} */ (new Error('La sesión cambió durante la sincronización.'));
          e.code = 'AINE_SYNC_CANCELLED';
          throw e;
        }
      };
      let meta = syncMeta();
      if (meta.userId && meta.userId !== userId) {
        // Otra cuenta en este aparato: lo local no se da por suyo y no hay
        // base común con su nube; si ambos tienen datos, decide la persona.
        clearE2EMemory();
        syncClient.setMeta({ userId, localUpdatedAt: 0, lastSyncedAt: 0, dirty: false, lastSyncedHash: '', e2eSyncSeqMax: 0, e2e: false, e2eOfferPending: false, pendingImportDecision: false });
        meta = syncMeta();
      }
      refreshPendingFromMeta();
      const cloudRaw = await syncClient.fetchCloud();
      if (gen !== syncGeneration || syncClient.session?.user?.id !== userId) return; // sesión cambió en vuelo
      // Cifrado E2E: lo de la nube puede ser un sobre {v:1,salt,iv,ct}.
      // Sin frase en memoria no se sube ni se baja nada (y jamás se
      // sube en claro por encima de un sobre): se pide desbloquear.
      let cloud = cloudRaw;
      if (cloudRaw && isEncryptedData(cloudRaw.data)) {
        e2eEnvelope = cloudRaw.data; e2eOwnerId = userId;
        // Con una desactivación pendiente de subir, ver la nube aún
        // cifrada no reactiva el cifrado (v248 P0-4).
        if (!syncMeta().e2e && !pendingEncryptUpload)
          syncClient.setMeta({ e2e: true });
        if (!e2ePassphrase) {
          syncStatus = 'locked';
          if (reason === 'manual' || reason === 'auth') openUnlockSheet();
          return;
        }
        const unlocked = await unlockState(cloudRaw.data, e2ePassphrase,
          e2eOwnerId === userId ? e2eSession : null); // v251: reutiliza clave si la sal no cambió
        assertCurrentSync();
        e2ePassphrase = unlocked.passphrase; e2eOwnerId = userId;
        e2eProvenPassphrase = unlocked.passphrase;
        if (!syncMeta().pendingE2EVerifier) {
          try { syncClient.setMeta({ pendingE2EVerifier:
            await createPassphraseVerifier(unlocked.passphrase) }); }
          catch { /* sin verificador, el código sigue demostrando */ }
        }
        e2eSession = unlocked.session || null; // clave derivada una vez
        cloud = { ...cloudRaw, data: unlocked.state };
      } else if (e2eEnabled() && cloudRaw && !pendingEncryptUpload) {
        // Nube en claro con E2E local: decisión abajo, nunca descarga silenciosa.
      } else if (e2eEnabled() && !e2ePassphrase && syncMeta().dirty) {
        // Cifrado activado pero bloqueado y cambios por subir: no se
        // sube en claro; queda en cola hasta desbloquear.
        syncStatus = 'locked';
        if (reason === 'manual' || reason === 'auth') openUnlockSheet();
        return;
      }
      // Mismo contenido que la nube (hash canónico, normalizando lo
      // bajado): no se resube el estado entero ni se pregunta qué manda.
      // Pasa al deshacer un cambio o al entrar en otro aparato ya al día.
      const localHash = stateHash(getState());
      const sameAsCloud = !!cloud?.data &&
        localHash === stateHash(M.normalizeState(cloud.data));
      let decision = sameAsCloud ? 'none' : decideSync({
        localHasData: hasData(getState()), cloudHasData: !!cloud && hasData(cloud.data),
        cloudExists: !!cloudRaw,
        cloudUpdatedAt: cloud?.updatedAt || 0,
        lastSyncedAt: Number(meta.lastSyncedAt) || 0, dirty: !!meta.dirty,
      });
      // v318: timestamptz trae microsegundos; Date.parse los trunca.
      // Mismo ms pero marca raw distinta = la nube se movió.
      if ((decision === 'upload' || decision === 'none') && cloudRaw?.updatedAtRaw &&
          meta.lastSyncedAtRaw && cloudRaw.updatedAtRaw !== meta.lastSyncedAtRaw)
        decision = meta.dirty ? 'conflict' : 'download';
      // v321: hash distinto con base común y sin dirty (edición en otra
      // pestaña cerrada antes de subir, meta revertido…) no puede
      // quedarse en 'none' sin salida: se fusiona por registro y, si
      // hay conflicto real, decide la persona en la hoja.
      if (decision === 'none' && cloud?.data && hasData(cloud.data) &&
          hasData(getState()) && !sameAsCloud && !pendingEncryptUpload &&
          Number(meta.lastSyncedAt) > 0)
        decision = 'conflict';
      // v325: intención E2E vieja (activar/desactivar quedó pendiente)
      // contra una nube que se movió desde la base conocida: aplicar
      // el formato en silencio (bajar/fusionar y resubir en el formato
      // de aquí) revertía sin preguntar lo que otro aparato hubiera
      // hecho entretanto, también con el formato. Decide la persona
      // en la hoja de abajo; el formato se aplica tras su elección.
      // Si la nube ya va en el formato deseado (p. ej. la subida llegó
      // y se perdió la respuesta) no hay intención que imponga nada:
      // manda el flujo normal y la marca se consume al sellar.
      const cloudMovedFromBase = Number(meta.lastSyncedAt) > 0 && !!cloudRaw &&
        ((cloud?.updatedAt || 0) !== Number(meta.lastSyncedAt) ||
         !!(cloudRaw.updatedAtRaw && meta.lastSyncedAtRaw &&
            cloudRaw.updatedAtRaw !== meta.lastSyncedAtRaw));
      const e2eIntentStale = pendingEncryptUpload && cloudMovedFromBase &&
        !!cloud?.data && hasData(cloud.data) && hasData(getState()) &&
        (e2eEnabled() !== isEncryptedData(cloudRaw.data) ||
         (e2eEnabled() && isEncryptedData(cloudRaw.data) &&
          !cloudRaw.data.rec && !!syncMeta().pendingE2ERecovery));
      // Subir/bajar reutilizables: la hoja de decisión sin base común
      // usa los mismos caminos, siempre con copia automática con sello
      // de lo que se va a pisar antes de tocar nada.
      const applyUpload = async (backupCloud, doneMsg, explicit = false) => {
        assertCurrentSync();
        // v208: una copia recién importada solo sube si la persona lo
        // eligió en la hoja de decisión (explicit); si la marca apareció
        // con un sync ya en vuelo, se redecide y se pregunta.
        const assertNotImportedPending = () => {
          // v321: nube sin datos = primera subida; la marca se
          // consume al subir. Bloquearla aquí redecidía cada 300 ms.
          if (!explicit && syncMeta().pendingImportDecision &&
              cloud?.data && hasData(cloud.data)) {
            const e = /** @type {Error & {code?: string}} */ (new Error('Copia importada pendiente de decisión.'));
            e.code = 'AINE_SYNC_RACE';
            throw e;
          }
        };
        assertNotImportedPending();
        if (backupCloud && cloud?.data) {
          const cloudNorm = M.normalizeStateWithReport(cloud.data);
          // Si al normalizar la nube se descartara algo, la copia previa
          // guarda el texto crudo de la nube, no la versión recortada.
          try { await saveAutoBackup(M.droppedTotal(cloudNorm.report) > 0
            ? JSON.stringify(cloud.data) : M.exportBackup(cloudNorm.state)); }
          catch { throw new Error('No se pudo guardar la copia automática previa: no se ha sobrescrito nada.'); }
        }
        assertCurrentSync();
        // v281: foto inmutable de lo que sube y su confirmación durable
        // en paralelo; el sello ok espera a ambas (nube + local).
        const pushedState = JSON.parse(JSON.stringify(getState()));
        const pushedHash = stateHash(pushedState);
        const durablePromise = Promise.resolve()
          .then(() => awaitDurableState(pushedState)).catch(() => false);
        let payload = pushedState;
        let e2eSeq = 0;
        if (e2eEnabled()) {
          if (e2eOwnerId && e2eOwnerId !== userId) {
            clearE2EMemory();
            throw new Error('Cifrado bloqueado: pon tu frase de cifrado para sincronizar. No se ha subido nada en claro.');
          }
          // v208: el seq se calcula pero NO se sella en meta hasta que
          // la subida existe en la nube. Sellarlo antes quemaba el seq
          // si la subida fallaba y la siguiente sync veía la nube
          // (seq anterior) como un replay falso. Si la respuesta se
          // pierde pero la subida llegó, la nube trae seq mayor que el
          // máximo local y se adopta al leerla (abajo).
          e2eSeq = (Number.isSafeInteger(syncMeta().e2eSyncSeqMax) ? syncMeta().e2eSyncSeqMax : 0) + 1;
          payload = { ...pushedState, syncSeq: e2eSeq };
          if (!e2ePassphrase) throw new Error('Cifrado bloqueado: pon tu frase de cifrado para sincronizar. No se ha subido nada en claro.');
          try {
            const proven = await provePendingPassphrase(e2ePassphrase);
            if (proven !== e2ePassphrase) { e2ePassphrase = proven; e2eSession = null; }
            e2eProvenPassphrase = proven;
          } catch (e) {
            e2ePassphrase = ''; e2eProvenPassphrase = ''; e2eSession = null;
            throw e;
          }
          if (!e2eSession || e2eSession.passphrase !== e2ePassphrase)
            e2eSession = await createE2ESession(e2ePassphrase,
              e2eEnvelope || (syncMeta().pendingE2ERecovery
                ? { rec: syncMeta().pendingE2ERecovery } : null));
          // v325: rec que solo vive en meta (respuesta perdida tras
          // activar, sobre sin rec) se reengancha a la sesión ya
          // demostrada; sin esto la subida lo borraba de meta y el
          // código dejaba de abrir la nube en silencio.
          if (!e2eSession.rec && syncMeta().pendingE2ERecovery)
            e2eSession.rec = syncMeta().pendingE2ERecovery;
          // v324 (riesgo 5): marca autenticada de si este sobre debe
          // llevar `rec`; sin ella, retirar rec era indetectable.
          payload = { ...payload, e2eRec: e2eSession.rec ? 1 : 0 };
          payload = await encryptWithSession(e2eSession, payload);
          e2eEnvelope = payload;
        }
        assertCurrentSync();
        assertNotImportedPending();
        const encryptSeqAtPush = pendingEncryptSeq;
        const importSeqAtPush = importSeq;
        const recoveryAtPush = syncMeta().pendingE2ERecovery || null;
        // updated_at lo pone el servidor: su marca devuelta es la base.
        const pushed = await syncClient.pushCloud(payload, Date.now(), cloud ? cloud.updatedAtRaw : null);
        assertCurrentSync();
        const at = pushed.updatedAt;
        const localDurable = await durablePromise;
        assertCurrentSync();
        if (!localDurable) {
          // La nube ya tiene la foto (respaldo), pero este aparato no
          // confirmó su guardado: base actualizada, dirty y sin ok.
          // Al reintentar, el hash casará y se sellará tras durable.
          syncClient.setMeta({ userId, localUpdatedAt: Date.now(),
            lastSyncedAt: at, lastSyncedAtRaw: pushed.updatedAtRaw || null, dirty: true, lastSyncedHash: pushedHash,
            ...(e2eSeq ? { e2eSyncSeqMax: Math.max(e2eSeq, Number(syncMeta().e2eSyncSeqMax) || 0) } : {}) });
          throw localSavePendingError();
        }
        if (pendingEncryptSeq === encryptSeqAtPush) setPendingEncryptUpload(false);
        // v323: setMeta fusiona desde storage y los objetos anidados
        // cambian de identidad; comparar por contenido, no por ===.
        if (payload?.rec &&
            JSON.stringify(syncMeta().pendingE2ERecovery || null) ===
            JSON.stringify(recoveryAtPush))
          syncClient.setMeta({ pendingE2ERecovery: null });
        const stillDirty = stateHash(getState()) !== pushedHash;
        assertCurrentSync();
        sealMeta({ userId, localUpdatedAt: stillDirty ? (Number(syncMeta().localUpdatedAt) || at) : at,
          lastSyncedAt: at, lastSyncedAtRaw: pushed.updatedAtRaw || null, lastSyncOkAt: Date.now(), dirty: stillDirty, lastSyncedHash: pushedHash,
          pendingImportDecision: importSeq !== importSeqAtPush, // v318: solo marca en vuelo
          ...(e2eSeq ? { e2eSyncSeqMax: Math.max(e2eSeq, Number(syncMeta().e2eSyncSeqMax) || 0) } : {}) });
        if (stillDirty) scheduleSync(800);
        if (doneMsg) toast(doneMsg, null, { kind: 'ok', duration: 8000 });
      };
      const applyDownload = async doneMsg => {
        // v208: foto de lo local al empezar; si cambia mientras se
        // guarda la copia previa, la descarga no lo pisa: se redecide.
        const localHashBefore = stateHash(getState());
        // Validar antes de tocar nada; copia automática de lo local primero.
        const next = M.importBackup(JSON.stringify(
          { app: 'Áine', version: M.SCHEMA_VERSION, schemaVersion: M.SCHEMA_VERSION, data: cloud.data }));
        const grave = graveProblems(next);
        if (grave.length)
          throw new Error(`Los datos de tu cuenta están dañados (${grave[0]}) No se ha sobrescrito nada de este aparato.`);
        if (hasData(getState())) {
          try { await saveAutoBackup(M.exportBackup(getState())); }
          catch { throw new Error('No se pudo guardar la copia automática previa: no se ha sobrescrito nada.'); }
        }
        assertCurrentSync();
        if (stateHash(getState()) !== localHashBefore) {
          const e = /** @type {Error & {code?: string}} */ (new Error('Has hecho cambios mientras se preparaba la descarga: no se ha pisado nada.'));
          e.code = 'AINE_SYNC_RACE';
          throw e;
        }
        const before = JSON.stringify(getState());
        setState(ensureStateShape(next));
        const downloadedHash = stateHash(getState());
        suppressSyncMark = true;
        let ok = false;
        try { ok = await saveDurable({ stamp: false }); }
        catch { ok = false; }
        suppressSyncMark = false;
        if (!ok) {
          // Sin durable no se aplica: vuelve lo anterior en memoria y
          // la descarga se reintenta; la nube sigue intacta.
          setState(ensureStateShape(M.normalizeState(JSON.parse(before))));
          syncClient.setMeta({ dirty: true });
          throw localSavePendingError();
        }
        assertCurrentSync();
        const stillDirty = stateHash(getState()) !== downloadedHash;
        clearUndo();
        if ($('.sheet')) closeSheet(); // la hoja editaba el estado anterior
        sealMeta({ userId, localUpdatedAt: stillDirty ? Date.now() : cloud.updatedAt,
          lastSyncedAt: cloud.updatedAt, lastSyncedAtRaw: cloud.updatedAtRaw || null, lastSyncOkAt: Date.now(),
          dirty: stillDirty, lastSyncedHash: downloadedHash,
          pendingImportDecision: false });
        if (stillDirty) scheduleSync(800);
        setSkipTypedOnce(true);
        const droppedCloud = M.droppedTotal(next.normalizeReport);
        toast(droppedCloud > 0
          ? `${doneMsg} Ojo: ${droppedCloud} filas de la nube no se pudieron leer; lo de este aparato quedó en la copia automática previa.`
          : doneMsg, null, { kind: droppedCloud > 0 ? 'error' : 'ok', duration: 7000 });
        announce('Datos sincronizados desde tu cuenta.');
        render();
      };
      const cloudSeq = cloud?.data && Number.isSafeInteger(cloud.data.syncSeq) ? cloud.data.syncSeq : null;
      const recStamp = `${userId}:${cloudRaw?.updatedAtRaw || cloudRaw?.updatedAt || ''}:${cloudSeq ?? ''}`;
      let e2eProblem = pendingEncryptUpload ? null : e2eCloudProblem({
        e2e: e2eEnabled(), encrypted: !!(cloudRaw && isEncryptedData(cloudRaw.data)),
        cloudExists: !!cloudRaw, seq: cloudSeq, maxSeq: syncMeta().e2eSyncSeqMax || 0,
        recExpected: cloud?.data?.e2eRec === 1,
        recPresent: !!(cloudRaw && isEncryptedData(cloudRaw.data) && cloudRaw.data.rec) });
      // Aceptado seguir sin código para este sobre exacto: no repetir.
      if (e2eProblem === 'rec' && syncMeta().e2eRecAcceptedFor === recStamp)
        e2eProblem = null;
      // Sobre viejo sin marca y sin rec: indetectable si se retiró
      // antes de v324; aviso suave una vez por sobre, sin bloquear.
      if (!e2eProblem && !pendingEncryptUpload && e2eEnabled() &&
          cloudRaw && isEncryptedData(cloudRaw.data) && !cloudRaw.data.rec &&
          cloud?.data && cloud.data.e2eRec === undefined &&
          (reason === 'manual' || reason === 'auth') &&
          syncMeta().e2eRecWarnedFor !== recStamp) {
        syncClient.setMeta({ e2eRecWarnedFor: recStamp });
        toast('Tu nube cifrada no lleva código de recuperación: si olvidas la frase, no se podrá abrir. Desactiva y vuelve a activar el cifrado para generar uno nuevo.', null, { kind: 'info', duration: 9000 });
      }
      const e2eProblemKey = `${userId}:${e2eProblem}:${cloudRaw?.updatedAtRaw || cloudRaw?.updatedAt || ''}:${cloudSeq ?? ''}`;
      if (!e2eProblem && cloudSeq && cloudSeq > (syncMeta().e2eSyncSeqMax || 0))
        syncClient.setMeta({ e2eSyncSeqMax: cloudSeq });
      if (e2eProblem && e2eProblemAcceptedFor !== e2eProblemKey) {
        syncAlertKind = 'conflict'; syncStatus = 'pending';
        if (syncChoiceOpen && !$('.sheet')) syncChoiceOpen = false;
        if (!syncChoiceOpen && !(reason === 'auto' && e2eProblemDismissedFor === e2eProblemKey)) {
          syncChoiceOpen = true;
          const plain = e2eProblem === 'plain';
          const recGone = e2eProblem === 'rec';
          const recLocal = !!(e2eSession?.rec || e2eEnvelope?.rec ||
            syncMeta().pendingE2ERecovery);
          openSheet(`<h2>${plain ? 'Tu nube ha dejado de estar cifrada'
            : recGone ? 'Falta tu código de recuperación'
            : 'Tu nube parece una copia antigua'}</h2>
            <p class="muted">${plain
              ? 'En este aparato el cifrado está activado, pero tu cuenta ahora trae los datos en claro. ¿Lo hiciste tú desde otro aparato?'
              : recGone
              ? 'El sobre cifrado de tu cuenta debería llevar tu código de recuperación y ya no lo lleva: el código que guardaste no abriría la nube tal cual está. Tu frase sigue abriéndola.'
              : 'El sobre cifrado de tu cuenta es anterior al último que este aparato ya vio. No se aplicará sin que lo confirmes.'}
            Antes de cualquier cambio se guardará una copia automática.</p>
            <button class="btn" id="e2e-problem-accept">${plain ? 'Sí, desactivar el cifrado aquí'
              : recGone ? 'Seguir sin código de recuperación'
              : 'Sí, aceptar esta copia'}</button>
            <button class="btn secondary mt-10" id="e2e-problem-reencrypt">${recGone
              ? (recLocal ? 'Restaurar el código y subir lo mío'
                : 'Subir lo mío sin código')
              : 'No, volver a cifrar y subir lo mío'}</button>
            <button class="btn secondary mt-10" id="e2e-problem-cancel">Cancelar</button>`, sheet => {
            const backupBoth = async () => {
              await saveAutoBackup(M.exportBackup(getState()));
              if (cloud?.data) await saveAutoBackup(M.exportBackup(M.normalizeState(cloud.data)));
            };
            $('#e2e-problem-cancel', sheet).onclick = guardChoice(() => {
              syncChoiceOpen = false; e2eProblemDismissedFor = e2eProblemKey; closeSheet();
              toast('Sin cambios: no se ha aplicado la nube. «Sincronizar ahora» vuelve a preguntar.', null, { kind: 'info', duration: 7000 });
            });
            $('#e2e-problem-accept', sheet).onclick = guardChoice(async () => {
              try {
                await backupBoth(); assertCurrentSync();
                if (plain) {
                  syncClient.setMeta({ e2e: false, e2eSyncSeqMax: 0 });
                  clearE2EMemory();
                } else if (recGone) {
                  // Seguir sin código: se olvida la copia local para
                  // que la próxima subida marque e2eRec:0 y no
                  // resucite un rec que la persona ya dio por perdido.
                  if (e2eSession) e2eSession.rec = null;
                  if (e2eEnvelope) e2eEnvelope = { ...e2eEnvelope, rec: undefined };
                  syncClient.setMeta({ e2eRecAcceptedFor: recStamp,
                    pendingE2ERecovery: null });
                  e2eProblemAcceptedFor = e2eProblemKey;
                } else {
                  e2eProblemAcceptedFor = e2eProblemKey;
                  syncClient.setMeta({ e2eSyncSeqMax: cloudSeq || 0 });
                }
                syncChoiceOpen = false; closeSheetIfCurrent(sheet); render(); scheduleSync(300);
              } catch (e) { toast(syncErrorText(e), null, { kind: 'error', duration: 7000 }); }
            });
            $('#e2e-problem-reencrypt', sheet).onclick = guardChoice(async () => {
              const doUpload = async (fromSheet = sheet) => {
                await backupBoth(); assertCurrentSync();
                await applyUpload(false, 'Lo de este aparato se ha vuelto a cifrar y subir. Lo anterior quedó en la copia automática previa.', true);
                syncChoiceOpen = false; syncStatus = 'idle'; closeSheetIfCurrent(fromSheet); render();
              };
              try {
                if (e2ePassphrase) await doUpload();
                else openSheet(`<h2>Tu frase de cifrado</h2>
                  <p class="muted">Ponla para volver a cifrar lo de este aparato y subirlo.</p>
                  ${field('Frase de cifrado', '<input id="e2e-reencrypt-pass" type="password" autocomplete="off" placeholder="Tu frase">')}
                  <button class="btn" id="e2e-reencrypt-go">Cifrar y subir lo mío</button>`, sheet2 => {
                  let reencryptBusy = false; // v283: sin doble subida
                  $('#e2e-reencrypt-go', sheet2).onclick = async () => {
                    if (reencryptBusy) return;
                    const pass = $('#e2e-reencrypt-pass', sheet2).value.trim();
                    if (!pass) return;
                    reencryptBusy = true;
                    const goBtn = $('#e2e-reencrypt-go', sheet2);
                    if (goBtn) goBtn.disabled = true;
                    e2ePassphrase = pass; e2eSession = null;
                    try { await doUpload(sheet2); }
                    catch (e) { toast(syncErrorText(e), null, { kind: 'error', duration: 7000 }); }
                    finally { reencryptBusy = false; if (goBtn?.isConnected) goBtn.disabled = false; }
                  };
                });
              } catch (e) { toast(syncErrorText(e), null, { kind: 'error', duration: 7000 }); }
            });
          });
        }
        return;
      }
      // v208: copia importada/restaurada pendiente: ni sube, ni baja,
      // ni se fusiona en silencio contra la nube; decide la persona
      // en la hoja de abajo, con copia previa de lo sustituido. Si la
      // nube no tiene datos, manda el flujo normal (primera subida o
      // aviso de nube borrada) y la marca se consume al subir.
      if (syncMeta().pendingImportDecision && cloud?.data && hasData(cloud.data) &&
          ['upload', 'conflict', 'download'].includes(decision))
        decision = 'needs-decision';
      if (e2eIntentStale &&
          ['upload', 'conflict', 'download', 'none'].includes(decision))
        decision = 'needs-decision';
      // Fusión por registro (Fase 3.2): solo en conflictos con base
      // común. Si se fusiona sin conflictos, resumen sin hoja; si la
      // misma fila se editó en ambos sin desempate, hoja de decisión.
      // Siempre copia automática previa de ambos lados.
      if (decision === 'conflict' && cloud?.data) {
        const merged = M.mergeStates(getState(), M.normalizeState(cloud.data),
          Date.now(), { baseAt: Number(meta.lastSyncedAt) || 0 });
        const mergeTooLarge = merged.oversized?.length > 0;
        if (mergeTooLarge) mergeLimitExceeded = true;
        const grave = graveProblems(merged.state);
        if (!mergeTooLarge && !merged.conflicts.length && !grave.length) {
          if ((Number(syncMeta().localUpdatedAt) || 0) !== startStamp && syncMeta().dirty) {
            syncQueued = true; return;
          }
          // v208: la fusión se calculó sobre esta foto; si lo local
          // cambia mientras se guardan las copias previas, no se aplica
          // la fusión vieja encima: se redecide con la edición dentro.
          const localHashBeforeMerge = stateHash(getState());
          try {
            await saveAutoBackup(M.exportBackup(M.normalizeState(cloud.data)));
            await saveAutoBackup(M.exportBackup(getState()));
          } catch { throw new Error('No se pudo guardar la copia automática previa: no se ha sobrescrito nada.'); }
          assertCurrentSync();
          if (stateHash(getState()) !== localHashBeforeMerge) {
            syncQueued = true; return;
          }
          setState(ensureStateShape(merged.state));
          // v283: como la descarga, la hoja abierta editaba el estado
          // anterior; guardarla pisaría la fusión con valores viejos.
          if ($('.sheet')) closeSheet();
          suppressSyncMark = true;
          let okMerge = false;
          try { okMerge = await saveDurable({ stamp: false }); }
          catch { okMerge = false; }
          suppressSyncMark = false;
          if (!okMerge) {
            syncClient.setMeta({ dirty: true });
            throw localSavePendingError();
          }
          clearUndo();
          // v248 (P0-5): «sin perder nada» solo si ninguna edición
          // coincidente quedó por detrás de la más reciente.
          const discardedNote = merged.discarded > 0
            ? ` Ojo: ${merged.discarded === 1 ? '1 cosa se editó' : `${merged.discarded} cosas se editaron`} en los dos aparatos a la vez y mandó la edición más reciente.`
            : '';
          await applyUpload(false, merged.changed > 0
            ? `Se ${merged.changed === 1 ? 'unió 1 cambio' : `unieron ${merged.changed} cambios`} de tu otro aparato.${discardedNote} Lo de antes quedó en las copias automáticas previas (Ajustes).`
            : merged.discarded > 0
              ? `Cambios de ambos aparatos unidos.${discardedNote} Lo de antes quedó en las copias automáticas previas (Ajustes).`
              : 'Cambios de ambos aparatos unidos sin perder nada. Lo de antes quedó en las copias automáticas previas (Ajustes).');
          render();
          syncStatus = syncMeta().dirty ? 'pending' : 'idle';
          syncRetryAttempt = 0;
          return;
        }
        decision = 'needs-decision'; // misma fila en ambos: decide la persona
      }
      if (decision === 'cloud-deleted') { syncAlertKind = 'cloud-deleted';
        // La nube se borró (o se vació) desde otro aparato y aquí ya
        // había sincronización: no resubir en silencio (v12 Fase 1.3).
        syncStatus = 'pending';
        if (syncChoiceOpen && !$('.sheet')) syncChoiceOpen = false; // v206: cerrada con X/scrim, puede reabrir
        if (!syncChoiceOpen && reason !== 'auto') {
          syncChoiceOpen = true;
          openSheet(`<h2>Tu nube ya no está</h2>
            <p class="muted">La copia de tu cuenta se borró desde otro aparato.
            En este aparato tus datos siguen intactos. ¿Los subimos de nuevo
            o cerramos la sesión sin tocar nada?</p>
            <button class="btn" id="sync-reupload">Subirlos de nuevo</button>
            <button class="btn secondary mt-10" id="sync-signout-keep">Cerrar sesión y no tocar nada</button>
            <button class="btn secondary mt-10" id="sync-cloud-cancel">Cancelar</button>`, sheet => {
            $('#sync-reupload', sheet).onclick = guardChoice(async () => {
              try {
                await applyUpload(false, 'Datos subidos de nuevo a tu cuenta.', true);
                syncChoiceOpen = false; syncStatus = 'idle';
                closeSheetIfCurrent(sheet); render();
              } catch (e) { toast(syncErrorText(e), null, { kind: 'error', duration: 7000 }); }
            });
            $('#sync-signout-keep', sheet).onclick = guardChoice(async () => {
              bumpSyncGeneration();
              await syncClient.signOut();
              // Con una transición E2E pendiente no se resetea dueño
              // ni dirección: al volver a la misma cuenta se pedirá
              // de nuevo y la resubida irá en el formato elegido.
              if (!pendingEncryptUpload)
                syncClient.setMeta({ userId: '', lastSyncedAt: 0, dirty: false, lastSyncedHash: '', e2e: false });
              syncStatus = 'local'; syncChoiceOpen = false;
              closeSheetIfCurrent(sheet); render();
              toast('Sesión cerrada. Tus datos de este aparato no se han tocado.', null, { kind: 'ok', duration: 7000 });
            });
            $('#sync-cloud-cancel', sheet).onclick = guardChoice(() => {
              syncChoiceOpen = false; closeSheet();
              toast('Sin cambios: no se ha subido nada. «Sincronizar ahora» en Ajustes vuelve a preguntar.', null, { kind: 'info', duration: 7000 });
            });
          });
        }
        return;
      }
      if (decision === 'needs-decision') { syncAlertKind = 'conflict';
        // Sin base común, o con una fusión que excede el límite seguro,
        // la persona elige qué copia conservar; ambas se respaldan antes
        // de sustituir nada.
        const choiceKey = `${userId}:${cloud?.updatedAtRaw || cloud?.updatedAt || 0}:${Number(meta.localUpdatedAt) || 0}`;
        syncStatus = 'pending';
        // Cerrada deslizando o con atrás: no queda bloqueada para siempre.
        if (syncChoiceOpen && !$('.sheet')) syncChoiceOpen = false;
        if (!syncChoiceOpen && !(reason === 'auto' && syncChoiceDismissedFor === choiceKey)) {
          syncChoiceOpen = true;
          const sheetTitle = mergeLimitExceeded ? 'La fusión supera el límite seguro' : '¿Qué datos mandan?';
          const sheetMessage = mergeLimitExceeded
            ? 'La unión de ambos aparatos supera el máximo de 200.000 registros en una colección. No se combinarán automáticamente. Elige qué copia conservar.'
            : e2eIntentStale
            ? 'El cambio de cifrado quedó pendiente en este aparato y tu cuenta cambió desde la última sincronización: no se aplicará en silencio sobre datos que no habías visto. Elige qué datos conservar antes de aplicar ese cambio de formato.'
            : 'Este aparato y tu cuenta tienen datos distintos y todavía no hay una base común para saber cuál es la versión más reciente.';
          openSheet(`<h2>${sheetTitle}</h2><div class="sync-choice">
            <p class="muted sync-choice-message">${sheetMessage}</p>
            <div class="sync-choice-options" role="group" aria-label="Elige qué copia conservar">
              <button class="sync-choice-option is-primary" id="sync-choose-cloud" aria-describedby="sync-cloud-detail">
                <span class="sync-choice-icon" aria-hidden="true">${icon('cloud')}</span>
                <span class="sync-choice-copy"><strong>Usar la nube</strong><small id="sync-cloud-detail">Reemplaza los datos de este aparato por los de tu cuenta.<br>${esc(syncChoiceSummary(cloud?.data, cloud?.updatedAt))}</small></span>
                <span class="sync-choice-arrow" aria-hidden="true">›</span>
              </button>
              <button class="sync-choice-option" id="sync-choose-device" aria-describedby="sync-device-detail">
                <span class="sync-choice-icon" aria-hidden="true">${icon('smartphone')}</span>
                <span class="sync-choice-copy"><strong>Usar este aparato</strong><small id="sync-device-detail">Sube estos datos y reemplaza la copia de tu cuenta.<br>${esc(syncChoiceSummary(getState(), Number(meta.localUpdatedAt) || 0))}</small></span>
                <span class="sync-choice-arrow" aria-hidden="true">›</span>
              </button>
            </div>
            <p class="sync-choice-safety">${icon('shield-check')} <span>Antes de sustituir datos, Áine guarda una copia automática de lo que se reemplace. Podrás restaurarla desde Ajustes.</span></p>
            <button class="btn secondary mt-10" id="sync-choose-cancel">Cancelar</button>
          </div>`, sheet => {
            const choose = guardChoice(async apply => {
              if (gen !== syncGeneration || syncClient.session?.user?.id !== userId) return;
              // v208: si se editó con la hoja abierta, la elección se
              // hizo sobre otros datos: cerrar y volver a preguntar.
              if ((Number(syncMeta().localUpdatedAt) || 0) !== (Number(meta.localUpdatedAt) || 0) && syncMeta().dirty) {
                syncChoiceOpen = false; closeSheet();
                syncStatus = 'pending'; scheduleSync(300);
                toast('Has hecho cambios mientras decidías: vuelve a elegir qué copia manda.', null, { kind: 'info', duration: 7000 });
                return;
              }
              try {
                await apply();
                syncChoiceOpen = false;
                syncChoiceDismissedFor = '';
                syncStatus = syncMeta().dirty ? 'pending' : 'idle';
                closeSheetIfCurrent(sheet); render();
                // v325: si al elegir la nube sigue pendiente el cambio
                // de formato ya decidido, se completa sobre la copia
                // elegida (la nube ya es la base: no vuelve a preguntar).
                if (pendingEncryptUpload && (e2ePassphrase || !e2eEnabled()))
                  scheduleSync(300);
              } catch (e) {
                if (e?.code === 'AINE_SYNC_RACE') {
                  // La nube cambió mientras decidías: nada se pisó y se
                  // vuelve a preguntar con lo nuevo.
                  syncChoiceOpen = false; closeSheet();
                  syncStatus = 'pending'; scheduleSync(300); return;
                }
                toast(syncErrorText(e), null, { kind: 'error', duration: 7000 });
              }
            });
            $('#sync-choose-cloud', sheet).onclick = () => choose(() =>
              applyDownload('Datos de tu cuenta en este aparato. Lo que había aquí quedó en la copia automática previa (Ajustes).'));
            $('#sync-choose-device', sheet).onclick = () => choose(() =>
              applyUpload(true, 'Datos de este aparato en tu cuenta. Lo que había en la nube quedó en la copia automática previa (Ajustes).', true));
            $('#sync-choose-cancel', sheet).onclick = guardChoice(() => {
              syncChoiceOpen = false;
              syncChoiceDismissedFor = choiceKey;
              closeSheet();
              toast('Sin cambios: ni la nube ni este aparato se han tocado. Cuando quieras, «Sincronizar ahora» en Ajustes vuelve a preguntar.', null, { kind: 'info', duration: 7000 });
            });
          });
        }
        return;
      }
      if (decision === 'upload' || decision === 'conflict') {
        // 'conflict' sin fusionar (misma fila en ambos) ya se convirtió
        // en needs-decision arriba; si llega aquí es subida con copia.
        await applyUpload(decision === 'conflict',
          decision === 'conflict'
            ? 'Había cambios en la nube y en este aparato: mandan los de aquí. Lo de la nube quedó en la copia automática previa (Ajustes).'
            : null);
      } else if (decision === 'download') {
        // Edición local durante la espera: no pisarla; se redecide enseguida.
        if ((Number(syncMeta().localUpdatedAt) || 0) !== startStamp && syncMeta().dirty) {
          syncQueued = true; return;
        }
        await applyDownload('Datos descargados de tu cuenta.');
        if (pendingEncryptUpload && e2eEnabled() !== isEncryptedData(cloudRaw.data)) {
          await applyUpload(false, e2eEnabled()
            ? 'Cifrado de extremo a extremo activado: lo de la nube ya va cifrado.'
            : 'Cifrado desactivado: lo de la nube vuelve a ir en claro.');
          if (!e2eEnabled()) clearE2EMemory();
        }
      } else if (pendingEncryptUpload && cloud &&
          (e2eEnabled() !== isEncryptedData(cloudRaw.data) ||
           // v325: sobre ya cifrado pero sin rec y rec solo en meta:
           // resubir para reengancharlo, no dar la intención por
           // cumplida dejando el código fuera de la nube.
           (e2eEnabled() && isEncryptedData(cloudRaw.data) &&
            !cloudRaw.data.rec && syncMeta().pendingE2ERecovery))) {
        // Activar/desactivar cifrado con el contenido ya al día: se
        // resube el mismo estado en el nuevo formato.
        await applyUpload(false, e2eEnabled()
          ? 'Cifrado de extremo a extremo activado: lo de la nube ya va cifrado.'
          : 'Cifrado desactivado: lo de la nube vuelve a ir en claro.');
        if (!e2eEnabled()) clearE2EMemory();
      } else if (cloud?.data && !sameAsCloud) {
        // v280: hash ≠ nube: no marcar ok (A1 aparte).
        syncAlertKind = 'conflict';
        syncStatus = 'pending';
      } else {
        // La nube ya está en el formato deseado: intención cumplida.
        // El sobre de recuperación se conserva hasta la primera
        // subida cifrada que lo lleve a la nube.
        // v281: mismo hash no basta; lo local debe estar durable.
        if (!(await Promise.resolve()
            .then(() => awaitDurableState(getState())).catch(() => false))) {
          syncClient.setMeta({ dirty: true });
          throw localSavePendingError();
        }
        assertCurrentSync();
        setPendingEncryptUpload(false);
        sealMeta({ userId, dirty: false, lastSyncedHash: localHash,
          pendingImportDecision: !!syncMeta().pendingImportDecision, // v318: no borrar marca en vuelo
          lastSyncOkAt: Date.now(),
          lastSyncedAt: Math.max(Number(meta.lastSyncedAt) || 0, cloud?.updatedAt || 0),
          lastSyncedAtRaw: cloud?.updatedAtRaw || meta.lastSyncedAtRaw || null });
      }
      if (syncStatus !== 'pending' || decision !== 'none' || sameAsCloud) {
        syncStatus = syncMeta().dirty ? 'pending' : 'idle';
        if (syncStatus==='idle') syncAlertKind='';
      }
      syncRetryAttempt = 0;
      if (reason === 'manual' && decision === 'none' && sameAsCloud) toast('Ya estaba todo sincronizado.', null, { kind: 'ok' });
      if (reason === 'manual' && decision === 'none' && !sameAsCloud && cloud?.data)
        toast('Hay diferencias entre este aparato y tu cuenta sin resolver: no se ha dado por sincronizado.', null, { kind: 'error', duration: 7000 });
      if (reason === 'manual' && decision === 'upload') toast('Datos subidos a tu cuenta.', null, { kind: 'ok' });
      if (reason === 'manual' && decision === 'none' && !sameAsCloud && !cloud?.data)
        toast('Aún no hay datos que sincronizar en este aparato ni en tu cuenta.', null, { kind: 'info' });
    } catch (e) {
      if (e?.code === 'AINE_SYNC_CANCELLED') return;
      if (e?.code === 'AINE_SYNC_RACE') {
        // Otro aparato subió entre lectura y escritura: nada se pisó;
        // se redecide enseguida con lo nuevo de la nube.
        syncStatus = 'pending'; scheduleSync(300); return;
      }
      const info = syncErrorInfo(e);
      lastSyncRetry = !!info.retry;
      syncStatus = /no abre tus datos|cifrado bloqueado/i.test(e?.message || '') ? 'locked'
        : info.kind === 'offline' ? 'offline' : 'error';
      // Una frase que no abre no es un desbloqueo: olvidarla para que
      // el estado siga «locked» (diagnóstico y hoja E2E incluidos) y
      // la siguiente pasada vuelva a pedirla, no reintente con ella.
      if (syncStatus === 'locked') { e2ePassphrase = ''; e2eSession = null; }
      if (reason === 'manual' || reason === 'auth') toast(info.text, null, { kind: 'error', duration: 7000 });
      if (syncStatus === 'locked' && (reason === 'manual' || reason === 'auth') && !$('.sheet'))
        openUnlockSheet();
      // Cola: reintento con espera creciente (5 s → 60 s); los
      // permanentes no se reintentan en bucle.
      if (info.retry) scheduleSync(syncRetryDelay(syncRetryAttempt++));
    } finally {
      syncRunning = false;
      if (syncStatus === 'syncing')
        syncStatus = syncClient.session ? (syncMeta().dirty ? 'pending' : 'idle') : 'local';
      // Bloqueado también repinta con la hoja cerrándose: si no, Ajustes
      // se queda con el botón anterior («Cifrado activado») tras una
      // frase errónea.
      if (getTab() === 'ajustes' && (!$('.sheet') || syncStatus === 'locked')
        && !typingInSettings) render();
      if (syncQueued) { const manual = syncQueuedManual; syncQueued = false; syncQueuedManual = false;
        if (manual) setTimeout(() => runSync('manual'), 300); else scheduleSync(300); }
    }
  }
  function openAuthSheet(mode = 'in') {
    const signup = mode === 'up';
    openSheet(`<h2>${signup ? 'Crear tu cuenta' : 'Entrar en tu cuenta'}</h2>
      <p class="muted">${signup ? `Sin cuenta, tus datos no salen de este aparato. Con cuenta se
      guardan también en Supabase y se sincronizan solos. Las demás cuentas no pueden verlos.` : `Sin cuenta, tus datos no salen de este aparato. Con cuenta se
      guardan también en Supabase y Áine los sincroniza sola. Por defecto sin
      cifrado de extremo a extremo: quien administra el proyecto puede leerlos.
      Puedes activar el cifrado en Ajustes con una frase tuya. Las demás
      cuentas no pueden ver los tuyos.`}</p>
      ${field('Correo', `<input id="auth-email" type="email" aria-describedby="auth-error" autocomplete="email" inputmode="email" placeholder="tu@correo.es">`)}
      ${field('Contraseña', `<input id="auth-pass" type="password" aria-describedby="auth-error" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="${signup ? 'Mínimo 8 caracteres' : 'Tu contraseña'}">`)}
      <p class="muted small auth-error" id="auth-error" role="alert"></p>
      ${signup ? `<label class="check-row"><input type="checkbox" id="auth-e2e" checked aria-label="Activar el cifrado de extremo a extremo (recomendado)">
        <span><strong>Activar el cifrado de extremo a extremo</strong> (recomendado).
        Te pediremos una frase tuya al terminar. Hasta que la pongas, quien administra
        el proyecto puede leer lo que se suba.</span></label>` : ''}
      <button class="btn" id="auth-go">${signup ? 'Crear cuenta' : 'Entrar'}</button>
      <button class="btn secondary mt-10" id="auth-toggle">${signup ? 'Ya tengo cuenta: entrar' : 'No tengo cuenta: crearla'}</button>
      ${signup ? '' : '<button class="btn secondary mt-10" id="auth-recover">He olvidado mi contraseña</button>'}`, sheet => {
      $('#auth-toggle', sheet).onclick = () => openAuthSheet(signup ? 'in' : 'up');
      $('#auth-recover', sheet)?.addEventListener('click', async () => {
        const email = $('#auth-email', sheet).value.trim();
        const err = $('#auth-error', sheet);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = 'Pon tu correo y toca de nuevo «He olvidado mi contraseña».'; markInvalid($('#auth-email', sheet)); return; }
        const btn = $('#auth-recover', sheet);
        btn.disabled = true; btn.textContent = 'Enviando…';
        try {
          await syncClient.recoverPassword(email, location.origin + location.pathname);
          closeSheetIfCurrent(sheet);
          toast('Te hemos enviado un correo para poner una contraseña nueva.', null, { kind: 'info', duration: 9000 });
        } catch (e) {
          btn.disabled = false; btn.textContent = 'He olvidado mi contraseña';
          err.textContent = syncErrorText(e);
        }
      });
      let authBusy = false; // v283: Enter no salta el botón deshabilitado
      const go = async () => {
        if (authBusy) return;
        const email = $('#auth-email', sheet).value.trim();
        const pass = $('#auth-pass', sheet).value;
        const err = $('#auth-error', sheet);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { err.textContent = 'Pon un correo válido.'; markInvalid($('#auth-email', sheet)); return; }
        // Mínimo 8 solo al crear: entrar con una antigua de 6 sigue valiendo.
        if (signup && passwordProblem(pass)) { err.textContent = passwordProblem(pass); markInvalid($('#auth-pass', sheet)); return; }
        if (!pass) { err.textContent = 'Pon tu contraseña.'; markInvalid($('#auth-pass', sheet)); return; }
        const btn = $('#auth-go', sheet);
        authBusy = true;
        btn.disabled = true; btn.textContent = signup ? 'Creando…' : 'Entrando…';
        try {
          const wantE2E = signup && !!$('#auth-e2e', sheet)?.checked;
          if (signup) {
            const r = await syncClient.signUp(email, pass, location.origin + location.pathname);
            if (r.needsConfirmation) {
              if (wantE2E) syncClient.setMeta({ e2eOfferPending: true });
              closeSheetIfCurrent(sheet); render();
              toast('Cuenta creada: confirma el correo que te hemos enviado y luego entra con tu contraseña.', null, { kind: 'info', duration: 9000 });
              return;
            }
          } else await syncClient.signIn(email, pass);
          syncStatus = 'pending';
          closeSheetIfCurrent(sheet); render();
          toast('Sesión iniciada. Sincronizando…', null, { kind: 'info' });
          await runSync('auth');
          // Cifrado ofrecido al crear la cuenta (o pendiente de la
          // confirmación por correo): se activa con su frase ahora.
          if ((wantE2E || syncMeta().e2eOfferPending) && !e2eEnabled()) {
            syncClient.setMeta({ e2eOfferPending: false });
            openE2ESheet();
          }
        } catch (e) {
          authBusy = false;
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
      ${field('Contraseña nueva', '<input id="np-pass" type="password" aria-describedby="np-error" autocomplete="new-password" placeholder="Mínimo 8 caracteres">')}
      ${field('Repítela', '<input id="np-pass2" type="password" autocomplete="new-password" placeholder="La misma otra vez">')}
      <p class="muted small auth-error" id="np-error" role="alert"></p>
      <button class="btn" id="np-go">Guardar contraseña</button>`, sheet => {
      const retryAfterEdit = () => {
        // openSheet bloquea dobles pulsaciones durante 300 ms. Si el envío
        // anterior falló por validación, editar debe habilitar el reintento
        // inmediato y retirar el mensaje que ya ha quedado obsoleto.
        $('#np-error', sheet).textContent = '';
        const button = $('#np-go', sheet);
        if (button) delete button.dataset.busy;
      };
      $('#np-pass', sheet).addEventListener('input', retryAfterEdit);
      $('#np-pass2', sheet).addEventListener('input', retryAfterEdit);
      $('#np-go', sheet).onclick = async () => {
        const pass = $('#np-pass', sheet).value, pass2 = $('#np-pass2', sheet).value;
        const err = $('#np-error', sheet);
        if (passwordProblem(pass)) { err.textContent = passwordProblem(pass); markInvalid($('#np-pass', sheet)); return; }
        if (pass !== pass2) { err.textContent = 'Las dos contraseñas no coinciden.'; markInvalid($('#np-pass2', sheet)); return; }
        const btn = $('#np-go', sheet);
        btn.disabled = true; btn.textContent = 'Guardando…';
        try {
          await syncClient.updatePassword(pass);
          syncStatus = 'pending';
          closeSheetIfCurrent(sheet); render();
          toast('Contraseña cambiada. Sincronizando…', null, { kind: 'info' });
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
      se subirán de nuevo. Esto no borra tu cuenta de acceso: puedes eliminarla
      en Ajustes con «Borrar mi cuenta».</p>
      <button class="btn danger" id="dc-yes">Sí, borrar de la nube</button>
      <button class="btn secondary mt-10" id="dc-no">Cancelar</button>`, sheet => {
      $('#dc-no', sheet).onclick = () => closeSheetIfCurrent(sheet);
      $('#dc-yes', sheet).onclick = async () => {
        const btn = $('#dc-yes', sheet);
        btn.disabled = true; btn.textContent = 'Borrando…';
        try {
          bumpSyncGeneration();
          await syncClient.deleteCloud();
          await syncClient.signOut();
          clearE2EMemory(); // borrado confirmado: la intención ya no aplica
          syncClient.setMeta({ userId: '', lastSyncedAt: 0, dirty: false, lastSyncedHash: '', e2e: false });
          syncStatus = 'local';
          closeSheetIfCurrent(sheet); render();
          toast('Datos borrados de la nube. En este dispositivo siguen intactos.', null, { kind: 'ok', duration: 7000 });
        } catch (e) {
          btn.disabled = false; btn.textContent = 'Sí, borrar de la nube';
          toast(syncErrorText(e), null, { kind: 'error', duration: 7000 });
        }
      };
    });
  }

  function openDeleteAccountSheet() {
    openSheet(`<h2>Borrar tu cuenta</h2>
      <p class="muted">Se borra tu cuenta de acceso y la copia de tus datos en
      Supabase, para siempre. Tus datos de este dispositivo se quedan como
      están, pero ya no se sincronizarán. Exporta una copia antes si quieres
      conservar tus datos. Esto no se puede deshacer.</p>
      <button class="btn danger" id="da-yes">Sí, borrar mi cuenta</button>
      <button class="btn secondary mt-10" id="da-no">Cancelar</button>`, sheet => {
      $('#da-no', sheet).onclick = () => closeSheetIfCurrent(sheet);
      $('#da-yes', sheet).onclick = async () => {
        const btn = $('#da-yes', sheet);
        btn.disabled = true; btn.textContent = 'Borrando…';
        try {
          bumpSyncGeneration();
          await syncClient.deleteAccount();
          await syncClient.signOut().catch(() => {});
          clearE2EMemory(); // borrado confirmado: la intención ya no aplica
          syncClient.setMeta({ userId: '', lastSyncedAt: 0, dirty: false, lastSyncedHash: '', e2e: false });
          syncStatus = 'local';
          closeSheetIfCurrent(sheet); render();
          toast('Cuenta borrada. En este dispositivo tus datos siguen intactos.', null, { kind: 'ok', duration: 7000 });
        } catch (e) {
          btn.disabled = false; btn.textContent = 'Sí, borrar mi cuenta';
          toast(syncErrorText(e), null, { kind: 'error', duration: 7000 });
        }
      };
    });
  }

  // ---------- Cifrado de extremo a extremo (Fase 3.3) ----------
  const e2eState = () => {
    if (syncClient.session) refreshPendingFromMeta();
    return !syncClient.session ? 'local'
    : pendingEncryptUpload ? 'pending'
    : !e2eEnabled() ? 'off' : e2ePassphrase ? 'on' : 'locked';
  };
  function openUnlockSheet() {
    openSheet(`<h2>Desbloquear tus datos cifrados</h2>
      <p class="muted">Lo de tu cuenta va cifrado con tu frase. Ponla aquí o usa tu
      código de recuperación. La frase no sale de este aparato y se olvida al
      cerrar Áine. Sin frase ni código no se pueden recuperar los datos de la nube.</p>
      ${field('Frase de cifrado o código de recuperación', '<input id="e2e-secret" type="password" aria-describedby="e2e-error" autocomplete="off" placeholder="Tu frase o tu código">')}
      <p class="muted small auth-error" id="e2e-error" role="alert"></p>
      <button class="btn" id="e2e-unlock-go">Desbloquear y sincronizar</button>`, sheet => {
      $('#e2e-unlock-go', sheet).onclick = () => {
        const secret = $('#e2e-secret', sheet).value.trim();
        if (!secret) { $('#e2e-error', sheet).textContent = 'Pon tu frase o tu código.'; markInvalid($('#e2e-secret', sheet)); return; }
        e2ePassphrase = secret; e2eSession = null; // frase/código nuevo: sesión vieja fuera
        closeSheetIfCurrent(sheet); render();
        runSync('auth');
      };
    });
  }
  function openE2ESheet() {
    if (pendingEncryptUpload) { // v286: no re-activar sobre una subida pendiente
      toast('El cambio de cifrado aún está pendiente de subir: sincroniza antes de tocarlo.', null, { kind: 'info', duration: 8000 });
      runSync('manual'); return;
    }
    if (e2eEnabled()) {
      openSheet(`<h2>Cifrado de extremo a extremo</h2>
        <p class="muted">Está activado: lo de la nube va cifrado con tu frase y quien
        administra el proyecto no puede leerlo. En este aparato tus datos siguen
        como siempre.</p>
        <p class="muted">Si tu frase la generó Áine antes de la v202, tiene unos
        30 bits (5 palabras de 64); las de ahora tienen ≈60 bits (6 palabras de
        1024). Para cambiarla, desactiva el cifrado y vuelve a activarlo
        generando una frase nueva.</p>
        ${e2ePassphrase ? '' : '<button class="btn" id="e2e-unlock">Desbloquear con mi frase</button>'}
        <button class="btn secondary mt-10" id="e2e-off">Desactivar el cifrado</button>
        <button class="btn secondary mt-10" id="e2e-close">Cerrar</button>`, sheet => {
        $('#e2e-close', sheet).onclick = () => closeSheetIfCurrent(sheet);
        $('#e2e-unlock', sheet)?.addEventListener('click', () => openUnlockSheet());
        $('#e2e-off', sheet).onclick = () => {
          if (!e2ePassphrase) { openUnlockSheet(); return; }
          // Desactivar descifra la nube: se resube en claro y se olvida
          // la frase. La intención persiste hasta confirmar la subida
          // (v248 P0-4): recargar no la revierte.
          syncClient.setMeta({ e2e: false });
          setPendingEncryptUpload(true);
          closeSheetIfCurrent(sheet); render();
          toast('Desactivando el cifrado: lo de la nube se resube en claro…', null, { kind: 'info' });
          runSync('auth');
        };
      });
      return;
    }
    openSheet(`<h2>Activar el cifrado</h2>
      <p class="muted">Con el cifrado, lo que sube a Supabase va cifrado con una frase
      tuya, <strong>distinta de la contraseña de tu cuenta</strong> (esa llega al
      servidor; esta no sale de este aparato). Quien administra el proyecto ya no
      podrá leer tus datos. Al activar te daremos un código de recuperación:
      guárdalo donde guardarías una llave. <strong>Sin frase ni código no se
      pueden recuperar los datos de la nube</strong>, ni siquiera pidiéndolo.</p>
      ${field('Frase de cifrado', '<input id="e2e-pass" type="password" aria-describedby="e2e-error" autocomplete="new-password" placeholder="Una frase larga que recuerdes">')}
      ${field('Repítela', '<input id="e2e-pass2" type="password" autocomplete="new-password" placeholder="La misma otra vez">')}
      <p class="muted small" id="e2e-strength" aria-live="polite">Mínimo 12 caracteres; mejor seis palabras.</p>
      <button class="btn secondary" id="e2e-generate">Generar frase (6 palabras · ≈60 bits)</button>
      <p class="muted small auth-error" id="e2e-error" role="alert"></p>
      <button class="btn mt-10" id="e2e-on-go">Activar el cifrado</button>`, sheet => {
      const strengthText = () => {
        const n = passphraseStrength($('#e2e-pass', sheet).value);
        const bits = passphraseBits($('#e2e-pass', sheet).value);
        $('#e2e-strength', sheet).textContent = ['Muy débil','Débil','Aceptable','Fuerte','Muy fuerte'][n]
          + (bits ? ` · ≈${bits} bits` : '') + ' · mínimo 12 caracteres.';
      };
      $('#e2e-pass', sheet).addEventListener('input', strengthText);
      $('#e2e-generate', sheet).onclick = () => {
        const phrase = generatePassphrase();
        $('#e2e-pass', sheet).value = phrase;
        $('#e2e-pass2', sheet).value = phrase;
        $('#e2e-pass', sheet).type = 'text';
        strengthText();
      };
      let e2eBusy = false;
      $('#e2e-on-go', sheet).onclick = async () => {
        if (e2eBusy) return; e2eBusy = true;
        const goBtn = $('#e2e-on-go', sheet); goBtn.disabled = true; goBtn.textContent = 'Cifrando…';
        const pass = $('#e2e-pass', sheet).value, pass2 = $('#e2e-pass2', sheet).value;
        const err = $('#e2e-error', sheet);
        if (pass.trim().normalize('NFKC').length < MIN_PASSPHRASE) { e2eBusy = false; goBtn.disabled = false; goBtn.textContent = 'Activar el cifrado'; err.textContent = 'La frase necesita al menos 12 caracteres; mejor seis palabras.'; return; }
        if (pass !== pass2) { e2eBusy = false; goBtn.disabled = false; goBtn.textContent = 'Activar el cifrado'; err.textContent = 'Las dos frases no coinciden.'; return; }
        // v248 (P0-3): todavía no se activa nada. La frase y el sobre
        // viven solo en esta hoja hasta que la persona confirma que
        // ha guardado el código tecleando su primer grupo; cerrar la
        // hoja (X, gesto o «Cancelar») cancela la activación y la
        // nube sigue como estaba, sin códigos perdidos.
        const recovery = generateRecoveryCode();
        const passphrase = pass.trim();
        let envelope;
        try {
          envelope = await encryptState(getState(), passphrase, recovery);
        } catch (e) { e2eBusy = false; goBtn.disabled = false; goBtn.textContent = 'Activar el cifrado'; err.textContent = syncErrorText(e); return; }
        openSheet(`<h2>Tu código de recuperación</h2>
          <p class="muted">Apúntalo o expórtalo ahora: solo se muestra esta vez. Con él
          puedes abrir tus datos si olvidas la frase. Sin frase ni código no hay
          forma de recuperar lo de la nube. <strong>El cifrado aún no está
          activado</strong>: se activa cuando confirmes que lo has guardado.</p>
          <p class="recovery-code">${esc(recovery)}</p>
          <button class="btn" id="e2e-rec-export">Exportar el código</button>
          ${field('Para confirmar, escribe el primer grupo del código', '<input id="e2e-rec-confirm" aria-describedby="e2e-rec-error" autocomplete="off" autocapitalize="characters" placeholder="XXXX">')}
          <p class="muted small auth-error" id="e2e-rec-error" role="alert"></p>
          <button class="btn" id="e2e-rec-done">Ya lo he guardado: activar el cifrado</button>
          <button class="btn secondary mt-10" id="e2e-rec-cancel">Cancelar la activación</button>`, sheet2 => {
          $('#e2e-rec-export', sheet2).onclick = async () => {
            // Mismo camino que las copias (sheets-misc shareOrDownload:
            // navigator.share con archivo en iPhone, descarga si no).
            const blob = new Blob([`Áine · código de recuperación del cifrado\n${recovery}\nGuárdalo donde guardarías una llave. Sin frase ni código no se pueden recuperar los datos de la nube.\n`],
              { type: 'text/plain;charset=utf-8' });
            if (shareOrDownload) {
              const result = await shareOrDownload(blob, 'aine-codigo-recuperacion.txt');
              if (result === 'cancelled')
                toast('Exportación cancelada: el código sigue en pantalla, aún sin guardar.', null, { kind: 'error', duration: 7000 });
              return;
            }
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = 'aine-codigo-recuperacion.txt';
            a.style.display = 'none';
            document.body.appendChild(a);
            a.click();
            setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
          };
          $('#e2e-rec-cancel', sheet2).onclick = () => {
            closeSheetIfCurrent(sheet2); render();
            toast('Activación cancelada: el cifrado no se ha activado y tu nube sigue como estaba.', null, { kind: 'info', duration: 7000 });
          };
          $('#e2e-rec-done', sheet2).onclick = async () => {
            const typed = $('#e2e-rec-confirm', sheet2).value.trim().toUpperCase();
            if (typed !== recovery.split('-')[0]) {
              $('#e2e-rec-error', sheet2).textContent =
                'Ese grupo no coincide con el primer grupo del código. Guárdalo y escríbelo tal cual para activar el cifrado.';
              return;
            }
            // Confirmado: ahora sí se activa. Intención y sobre de
            // recuperación persisten en metadatos locales hasta que
            // la primera subida cifrada se confirme (v248 P0-3/4).
            e2ePassphrase = passphrase; e2eSession = null; // frase nueva al activar
            e2eProvenPassphrase = passphrase;
            e2eEnvelope = envelope;
            e2eOwnerId = syncClient.session?.user?.id || '';
            let verifier = null;
            try { verifier = await createPassphraseVerifier(passphrase); }
            catch { verifier = null; }
            syncClient.setMeta({ e2e: true,
              pendingE2ERecovery: envelope.rec || null,
              pendingE2EVerifier: verifier });
            setPendingEncryptUpload(true);
            closeSheetIfCurrent(sheet2); render();
            toast('Cifrando lo de la nube…', null, { kind: 'info' });
            runSync('auth');
          };
        });
      };
    });
  }
  const syncStatusText = () => {
    const m = syncMeta();
    const when = m.lastSyncOkAt
      ? sepCorto(new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(m.lastSyncOkAt)))
      : null;
    const lastOk = when ? ` Última sincronización correcta: ${when}.` : '';
    return syncStatus === 'syncing' ? 'Sincronizando…'
      : syncStatus === 'locked' ? `Cifrado bloqueado: pon tu frase en Ajustes para sincronizar.${lastOk}`
      : syncStatus === 'offline' ? `Sin conexión: cambios en cola, subirán solos.${lastOk}`
      : syncStatus === 'error' ? (lastSyncRetry
          ? `No se pudo sincronizar: se reintentará solo.${lastOk}`
          : `No se pudo sincronizar: revisa tu cuenta en Ajustes.${lastOk}`)
      // v280: pending nunca se lee «Sincronizado».
      : syncStatus === 'pending' ? (syncAlertKind
          ? `Decisión pendiente de sincronización.${lastOk}`
          : `Cambios pendientes de sincronizar…${lastOk}`)
      : m.dirty ? `Cambios pendientes de subir…${lastOk}`
      : when ? `Sincronizado · ${when}` : 'Conectado, aún sin sincronizar.';
  };
  // v323 (riesgo 3): sesión/meta cambiadas en otra pestaña. Se adopta
  // lo guardado; si cambió el usuario se cancela lo en vuelo y se
  // limpia la memoria E2E (la intención persistida no se toca: es de
  // su dueño y el cambio de cuenta la retira al sincronizar). Un
  // evento solo de meta no programa sync: nada de ping-pong de sellos.
  function handleStorageEvent(e) {
    if (!e || (e.key !== null && e.key !== SESSION_KEY &&
        e.key !== SYNC_META_KEY)) return false;
    const wasPending = pendingEncryptUpload;
    const { userChanged } = syncClient.reloadExternal();
    const m = syncMeta();
    const ownerOk = !m.userId ||
      m.userId === syncClient.session?.user?.id;
    pendingEncryptUpload = !!m.pendingEncryptUpload && ownerOk;
    if (pendingEncryptUpload && !wasPending) pendingEncryptSeq++;
    if (e.key === SESSION_KEY || e.key === null) {
      if (userChanged) { bumpSyncGeneration(); syncAlertKind = ''; }
      syncStatus = syncClient.session ? 'pending' : 'local';
      if (syncClient.session) scheduleSync(300);
    }
    render();
    return true;
  }
  return {
    syncClient, markLocalChange, markImportedState, scheduleSync, runSync, syncErrorText,
    handleStorageEvent,
    openAuthSheet, openNewPasswordSheet, openDeleteCloudSheet, openDeleteAccountSheet,
    openE2ESheet, openUnlockSheet, e2eState,
    syncStatusText, syncMeta,
    bumpSyncGeneration,
    getSyncStatus: () => syncStatus,
    syncAlertState: () => ({ status: syncStatus, e2e: e2eState(), cloudDeleted: syncAlertKind==='cloud-deleted', conflict: syncAlertKind==='conflict' }),
    setSyncStatus: next => { syncStatus = next; },
  };
}
