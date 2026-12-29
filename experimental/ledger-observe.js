// Conexión del ledger en modo observación (Fase E, tras Fase C real).
//
// Solo observa: lee la configuración de rollout por cuenta, cuenta
// pendientes de la cola y —únicamente si la decisión sería pilot/ledger
// escribible— consulta capabilities (RPC de solo lectura). Nunca escribe
// en red, almacenamiento ni cola, nunca impone la decisión (`enforced`
// es siempre false) y la ruta legacy sigue siendo la única que escribe.
//
// Feature flag / rollback: `aine-ledger-observe-v1` = 'off' desactiva la
// observación por completo (no se lee sesión, config ni cola). Borrar la
// clave la reactiva. Los gates de activación siguen incompletos a
// propósito (cutover legacy, backup y rollback ensayado pendientes), así
// que ninguna cuenta puede observarse como escribible todavía.
import { createLedgerSyncObserver } from './ledger-sync-observer.js';
import { createLedgerRolloutStore } from './ledger-rollout-store.js';
import { negotiateLedgerCapabilities } from './ledger-capabilities.js';
import { SUPABASE_URL } from '../sync.js';

export const LEDGER_OBSERVE_FLAG = 'aine-ledger-observe-v1';

// Gates verificados hasta hoy; el resto bloquea pilot/ledger.
const OBSERVE_GATES = Object.freeze({
  disposableSupabaseValidated: true, // Fase C real, 19/19 en Aine pruebas
  coordinatorValidated: true,
  authLifecycleValidated: false,
  legacyClientsCutOver: false,
  backupVerified: false,
  rollbackVerified: false,
});

const projectRefOf = url => {
  const match = /^https:\/\/([a-z0-9]{20})\.supabase\.co\/?$/.exec(url || '');
  return match ? match[1] : '';
};

/**
 * @param {{syncClient?:any, storage?:any, getE2EState?:()=>string,
 *   countPending?:(userId:string)=>Promise<number>,
 *   onObserved?:(result:any)=>void, projectRef?:string}} options
 */
export function createLedgerObservation({
  syncClient = null, storage = null, getE2EState = () => 'off',
  countPending = async () => 0, onObserved = null,
  projectRef = projectRefOf(SUPABASE_URL),
} = {}) {
  const store = createLedgerRolloutStore({ storage });
  let pending = 0;
  let last = null;
  const observer = createLedgerSyncObserver({
    enabled: true, projectRef,
    loadConfig: async account => {
      const stored = store.read(account);
      if (stored.status === 'absent') return null;
      if (stored.status !== 'ok') throw new Error(stored.reason);
      return stored.config;
    },
    getGates: () => OBSERVE_GATES,
    getPendingLedgerOps: () => pending,
    getE2EState,
    getCapabilities: account => negotiateLedgerCapabilities(
      { syncClient, userId: account.userId }),
  });

  const enabled = () => {
    try { return storage?.getItem(LEDGER_OBSERVE_FLAG) !== 'off'; }
    catch { return false; } // storage ilegible: no observar
  };

  function syncSession() {
    const userId = syncClient?.session?.user?.id || null;
    const life = observer.lifecycle();
    if (life.userId !== userId || (userId && life.status !== 'signed-in')) {
      observer.signOut();
      if (userId) observer.completeSignIn(observer.beginSignIn(), userId);
    }
    if (userId) observer.setE2EUnlocked(userId, getE2EState() === 'on');
    return userId;
  }

  return Object.freeze({
    async observeNow() {
      if (!enabled()) {
        last = Object.freeze({ enabled: false, enforced: false,
          action: 'disabled', decision: null, reasons: Object.freeze([]) });
        try { onObserved?.(last); } catch { /* repintar nunca rompe */ }
        return last;
      }
      const userId = syncSession();
      if (userId) {
        try { pending = await countPending(userId); }
        catch { pending = -1; } // cola ilegible: observación bloqueada
        if (syncClient?.session?.user?.id !== userId) syncSession();
      }
      last = await observer.observe();
      // Avisar para repintar el diagnóstico: sin esto, Ajustes abierto
      // antes de terminar la observación se queda en «pendiente».
      try { onObserved?.(last); } catch { /* repintar nunca rompe */ }
      return last;
    },
    setEnabled(on) {
      try {
        if (on) storage?.removeItem(LEDGER_OBSERVE_FLAG);
        else storage?.setItem(LEDGER_OBSERVE_FLAG, 'off');
      } catch { /* sin storage no hay flag que guardar */ }
      if (!on) last = null;
    },
    diagnosticText() {
      if (!enabled()) return 'Ledger: observación desactivada (rollback).';
      if (!last) return 'Ledger: observación pendiente de primera lectura.';
      if (last.action === 'disabled')
        return 'Ledger: observación desactivada (rollback).';
      if (!last.decision) return 'Ledger: observación sin sesión.';
      const { mode, reasons } = last.decision;
      return mode === 'blocked'
        ? `Ledger: observación bloqueada (${reasons.join(', ')}); se sigue en legacy.`
        : `Ledger: observación ${mode}; no se escribe por ledger.`;
    },
  });
}
