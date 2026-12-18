// Ciclo Auth/E2E preparado para la integración ledger, aislado.
//
// No lo importan app.js ni sync-ui.js, no está en ASSETS/modulepreload y
// no lee red ni almacenamiento. Cierra en aislamiento los huecos auditados
// del sync-ui actual para que la conexión futura tenga un único dueño de:
// - tokens de generación por hoja Auth (una hoja nueva invalida la vieja);
// - limpieza del secreto E2E al cambiar de cuenta o adoptar recuperación;
// - cambios de sesión de otra pestaña (refresh misma cuenta ≠ identidad);
// - estado visual tras fallar un borrado con la sesión todavía viva.
//
// La integración futura deberá alimentar estos eventos desde sync-ui/app y
// ejecutar el efecto clearE2ESecret sobre la frase/sesión E2E en memoria.
// Hasta entonces no cambia el comportamiento de la app.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const AUTH_KINDS = new Set(['sign-in', 'sign-up', 'recover', 'new-password']);
const DELETE_KINDS = new Set(['cloud', 'account']);

const validUserId = value =>
  typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null;

/**
 * @param {{clearE2ESecret?: () => void}} [options]
 */
export function createLedgerAuthLifecycle({ clearE2ESecret = () => {} } = {}) {
  let status = 'signed-out';
  let userId = null;
  let generation = 0;
  let sheetSequence = 0;
  let activeSheet = null;
  let activeSheetStarted = false;
  let activeDelete = null;
  let e2eUnlocked = false;
  let visualStatus = 'local';

  const snapshot = () => Object.freeze({
    status, userId, generation, e2eUnlocked, visualStatus,
  });
  const clearSecret = () => {
    e2eUnlocked = false;
    clearE2ESecret();
  };
  const invalidateSheets = () => {
    activeSheet = null;
    activeSheetStarted = false;
    activeDelete = null;
    generation++;
  };
  const isActiveSheet = token => !!token && token === activeSheet;
  const isActiveDelete = token => !!token && token === activeDelete;

  return Object.freeze({
    snapshot,

    openAuthSheet(kind) {
      if (!AUTH_KINDS.has(kind)) return null;
      invalidateSheets();
      if (!userId) {
        status = 'signed-out';
        visualStatus = 'local';
      }
      activeSheet = Object.freeze({ id: ++sheetSequence, kind, generation });
      return activeSheet;
    },

    beginAuth(token) {
      if (!isActiveSheet(token) || activeSheetStarted) return false;
      activeSheetStarted = true;
      status = status === 'signed-in' ? 'signed-in' : 'signing-in';
      return true;
    },

    completeAuth(token, nextUserId) {
      const next = validUserId(nextUserId);
      if (!isActiveSheet(token) || !next) return false;
      const identityChanged = userId !== null && userId !== next;
      activeSheet = null;
      activeSheetStarted = false;
      generation++;
      if (identityChanged || e2eUnlocked && userId !== next) clearSecret();
      else e2eUnlocked = userId === next ? e2eUnlocked : false;
      userId = next;
      status = 'signed-in';
      visualStatus = 'pending';
      return true;
    },

    failAuth(token) {
      if (!isActiveSheet(token)) return false;
      activeSheet = null;
      activeSheetStarted = false;
      generation++;
      status = userId ? 'signed-in' : 'signed-out';
      visualStatus = userId ? 'error' : 'local';
      return true;
    },

    adoptRecoverySession(nextUserId) {
      const next = validUserId(nextUserId);
      if (!next) return false;
      invalidateSheets();
      clearSecret();
      userId = next;
      status = 'recovery';
      visualStatus = 'pending';
      return true;
    },

    completePasswordReset(nextUserId) {
      const next = validUserId(nextUserId);
      if (status !== 'recovery' || !next || next !== userId) return false;
      generation++;
      status = 'signed-in';
      visualStatus = 'pending';
      e2eUnlocked = false;
      return true;
    },

    externalSessionChanged(session) {
      if (session === null) {
        if (status === 'signed-out' && !userId)
          return Object.freeze({ changed: false, identityChanged: false });
        invalidateSheets();
        clearSecret();
        userId = null;
        status = 'signed-out';
        visualStatus = 'local';
        return Object.freeze({ changed: true, identityChanged: true });
      }
      const next = validUserId(session?.userId ?? session?.user?.id);
      if (!next) {
        invalidateSheets();
        clearSecret();
        userId = null;
        status = 'blocked';
        visualStatus = 'error';
        return Object.freeze({ changed: true, identityChanged: true });
      }
      if (next === userId && status === 'signed-in')
        return Object.freeze({ changed: false, identityChanged: false });
      invalidateSheets();
      clearSecret();
      userId = next;
      status = 'signed-in';
      visualStatus = 'pending';
      return Object.freeze({ changed: true, identityChanged: true });
    },

    setE2EUnlocked(nextUserId, unlocked) {
      const next = validUserId(nextUserId);
      if (status !== 'signed-in' || !next || next !== userId) return false;
      e2eUnlocked = unlocked === true;
      if (e2eUnlocked && visualStatus === 'locked') visualStatus = 'pending';
      return true;
    },

    beginDelete(kind) {
      if (!DELETE_KINDS.has(kind) || status !== 'signed-in' || !userId)
        return null;
      invalidateSheets();
      clearSecret();
      activeDelete = Object.freeze({
        id: ++sheetSequence, kind, generation, userId,
      });
      status = 'deleting';
      visualStatus = 'deleting';
      return activeDelete;
    },

    completeDelete(token) {
      if (!isActiveDelete(token)) return false;
      activeDelete = null;
      generation++;
      userId = null;
      status = 'signed-out';
      visualStatus = 'local';
      e2eUnlocked = false;
      return true;
    },

    failDelete(token, { sessionAlive = false, e2eEnabled = false,
      dirty = false } = {}) {
      if (!isActiveDelete(token)) return false;
      const deletingUser = token.userId;
      activeDelete = null;
      generation++;
      e2eUnlocked = false;
      if (!sessionAlive) {
        userId = null;
        status = 'signed-out';
        visualStatus = 'local';
        return true;
      }
      userId = deletingUser;
      status = 'signed-in';
      visualStatus = e2eEnabled ? 'locked' : dirty ? 'pending' : 'error';
      return true;
    },

    signOut() {
      invalidateSheets();
      clearSecret();
      userId = null;
      status = 'signed-out';
      visualStatus = 'local';
    },
  });
}
