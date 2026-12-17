// Adaptador Auth/E2E de Fase E, aislado y apagado por defecto.
//
// No lo importan app.js ni sync-ui.js, no está en ASSETS/modulepreload y
// no escribe en red, almacenamiento ni cola. Su único trabajo futuro será
// observar la decisión de rollout de la cuenta autenticada antes de que
// exista una integración autorizada; `enforced` es siempre false aquí.
//
// El ciclo Auth se alimenta con eventos explícitos y tokens de generación:
// una respuesta tardía de login/refresh/E2E no puede resucitar una sesión
// cerrada ni desbloquear el cifrado de otra cuenta. Si la configuración o
// los contadores no se pueden leer, la observación se bloquea; jamás se
// interpreta un fallo como `legacy`. Una decisión pilot/ledger tampoco se
// observa como escribible sin capabilities `ready` exactas para la cuenta,
// ni si config/gates/E2E/pendientes cambian mientras capabilities responde:
// la observación se descarta como obsoleta en vez de autorizar con datos
// viejos. Una config ajena o malformada del adaptador bloquea, no es legacy.
import {
  LEDGER_GATES, LEDGER_PHASES, authLifecycleAllowsSync,
  evaluateLedgerRollout, initialAuthLifecycle, reduceAuthLifecycle,
} from './ledger-rollout.js';

const PROJECT_REF = /^[a-z0-9]{20}$/;
const E2E_STATES = new Set(['local', 'off', 'on', 'locked']);
const CONFIG_KEYS = new Set(['accountKey', 'phase', 'updatedAt', 'revision']);

function frozenResult(fields) {
  return Object.freeze({
    enforced: false,
    decision: null,
    reasons: Object.freeze([...(fields.reasons || [])]),
    ...fields,
  });
}

function blockedDecision(accountKey, reason, phase = null) {
  return Object.freeze({
    accountKey: accountKey || null,
    phase,
    mode: 'blocked',
    canWriteLegacy: false,
    canWriteLedger: false,
    reasons: Object.freeze([reason]),
  });
}

function validObserverConfig(config, accountKey) {
  if (config === null || config === undefined) return true;
  if (!config || typeof config !== 'object' || Array.isArray(config) ||
      Object.keys(config).some(key => !CONFIG_KEYS.has(key)))
    return false;
  return typeof config.accountKey === 'string' &&
    config.accountKey.toLowerCase() === accountKey &&
    LEDGER_PHASES.includes(config.phase) &&
    Number.isSafeInteger(config.updatedAt) && config.updatedAt >= 0 &&
    (config.revision === undefined ||
      (Number.isSafeInteger(config.revision) && config.revision >= 0));
}

function configSnapshot(config) {
  return config === null || config === undefined ? null : [
    config.accountKey.toLowerCase(), config.phase, config.updatedAt,
    config.revision ?? null,
  ];
}

function capabilitiesReason(capabilities) {
  if (!capabilities || typeof capabilities !== 'object' ||
      Array.isArray(capabilities))
    return 'capabilities-invalid';
  if (capabilities.status !== 'ready') {
    return ['not-provisioned', 'protocol-unsupported', 'epoch-changed']
      .includes(capabilities.status)
      ? `capabilities-${capabilities.status}`
      : 'capabilities-invalid';
  }
  return capabilities.protocol === 1 && capabilities.provisioned === true &&
    Number.isSafeInteger(capabilities.accountEpoch) &&
    capabilities.accountEpoch >= 1
    ? null
    : 'capabilities-invalid';
}

/**
 * @param {{enabled?: boolean, projectRef?: string,
 * loadConfig?: (account: {projectRef: string, userId: string}) => Promise<any>,
 * getGates?: () => Record<string, boolean>,
 * getPendingLedgerOps?: () => number,
 * getE2EState?: () => string,
 * getCapabilities?: ((account: {projectRef: string, userId: string}) =>
 *   Promise<any>) | null}} [options]
 */
export function createLedgerSyncObserver({
  enabled = false,
  projectRef = '',
  loadConfig = async () => null,
  getGates = () => ({}),
  getPendingLedgerOps = () => 0,
  getE2EState = () => 'off',
  getCapabilities = null,
} = {}) {
  /** @type {{status: string, userId: string|null, generation: number, e2eUnlocked: boolean}} */
  let lifecycle = initialAuthLifecycle();

  const dispatch = event => {
    const before = lifecycle;
    lifecycle = reduceAuthLifecycle(lifecycle, event);
    return lifecycle !== before;
  };

  return Object.freeze({
    lifecycle: () => lifecycle,

    beginSignIn() {
      dispatch({ type: 'sign-in-started' });
      return lifecycle.generation;
    },
    completeSignIn(generation, userId) {
      return dispatch({ type: 'sign-in-succeeded', generation, userId });
    },
    failSignIn(generation) {
      return dispatch({ type: 'sign-in-failed', generation });
    },
    beginRefresh() {
      if (!dispatch({ type: 'refresh-started' })) return null;
      return lifecycle.generation;
    },
    completeRefresh(generation, userId) {
      return dispatch({ type: 'refresh-succeeded', generation, userId });
    },
    failRefresh(generation, userId) {
      return dispatch({ type: 'refresh-failed', generation, userId });
    },
    signOut() {
      dispatch({ type: 'sign-out-started' });
      dispatch({ type: 'signed-out' });
    },
    sessionExpired() {
      dispatch({ type: 'session-expired' });
    },
    setE2EUnlocked(userId, unlocked) {
      return dispatch(unlocked
        ? { type: 'e2e-unlocked', generation: lifecycle.generation, userId }
        : { type: 'e2e-locked' });
    },

    async observe() {
      if (!enabled)
        return frozenResult({ enabled: false, action: 'disabled', lifecycle });
      if (!PROJECT_REF.test(projectRef))
        return frozenResult({ enabled: true, action: 'observe-only', lifecycle,
          decision: blockedDecision(null, 'invalid-project'),
          reasons: ['invalid-project'] });
      if (lifecycle.status !== 'signed-in' || !lifecycle.userId ||
          !authLifecycleAllowsSync(lifecycle, lifecycle.userId))
        return frozenResult({ enabled: true, action: 'observe-only', lifecycle,
          reasons: ['session-required'] });

      const account = { projectRef, userId: lifecycle.userId };
      const generation = lifecycle.generation;
      let config;
      try {
        config = await loadConfig(account);
      } catch {
        if (generation !== lifecycle.generation ||
            lifecycle.userId !== account.userId)
          return frozenResult({ enabled: true, action: 'stale', lifecycle,
            reasons: ['session-changed'] });
        return frozenResult({ enabled: true, action: 'observe-only', lifecycle,
          decision: blockedDecision(`${projectRef}:${account.userId}`,
            'config-unavailable'),
          reasons: ['config-unavailable'] });
      }
      if (generation !== lifecycle.generation ||
          lifecycle.status !== 'signed-in' ||
          lifecycle.userId !== account.userId)
        return frozenResult({ enabled: true, action: 'stale', lifecycle,
          reasons: ['session-changed'] });

      const accountKey = `${projectRef}:${account.userId}`;
      if (!validObserverConfig(config, accountKey)) {
        const phase = typeof config?.phase === 'string' ? config.phase : null;
        return frozenResult({ enabled: true, action: 'observe-only', lifecycle,
          decision: blockedDecision(accountKey, 'invalid-config', phase),
          reasons: ['invalid-config'] });
      }

      const readInputs = currentConfig => {
        let e2eState;
        try { e2eState = getE2EState(); } catch { e2eState = null; }
        if (!E2E_STATES.has(e2eState) || e2eState === 'local')
          return { reason: 'e2e-state-unknown' };
        let pendingLedgerOps;
        try { pendingLedgerOps = getPendingLedgerOps(); }
        catch { pendingLedgerOps = -1; }
        if (!Number.isSafeInteger(pendingLedgerOps) || pendingLedgerOps < 0)
          return { reason: 'pending-ops-unavailable' };
        let gates;
        try { gates = getGates(); } catch { gates = {}; }
        const decision = evaluateLedgerRollout({
          account, config: currentConfig, gates,
          sessionUserId: account.userId, pendingLedgerOps,
          // `off` no es un bloqueo: significa que la cuenta no usa E2E.
          // `on` solo cuenta si el ciclo Auth también lo desbloqueó para
          // esta generación; cualquier discrepancia bloquea la fase ledger.
          e2eLocked: e2eState === 'locked' ||
            (e2eState === 'on' && !lifecycle.e2eUnlocked),
        });
        return { decision, snapshot: JSON.stringify([
          configSnapshot(currentConfig), e2eState, lifecycle.e2eUnlocked,
          pendingLedgerOps, LEDGER_GATES.map(gate => gates?.[gate] === true),
        ]) };
      };

      const inputs = readInputs(config);
      if (inputs.reason)
        return frozenResult({ enabled: true, action: 'observe-only', lifecycle,
          decision: blockedDecision(accountKey, inputs.reason),
          reasons: [inputs.reason] });
      const decision = inputs.decision;
      if (decision.canWriteLedger) {
        let reason = null;
        if (typeof getCapabilities !== 'function') {
          reason = 'capabilities-unavailable';
        } else {
          let capabilities;
          try {
            capabilities = await getCapabilities(account);
          } catch {
            reason = 'capabilities-unavailable';
          }
          if (generation !== lifecycle.generation ||
              lifecycle.status !== 'signed-in' ||
              lifecycle.userId !== account.userId)
            return frozenResult({ enabled: true, action: 'stale', lifecycle,
              reasons: ['session-changed'] });
          reason ??= capabilitiesReason(capabilities);
        }
        if (reason) {
          const blocked = blockedDecision(decision.accountKey, reason,
            decision.phase);
          return frozenResult({ enabled: true, action: 'observe-only',
            lifecycle, decision: blocked, reasons: blocked.reasons });
        }
        // Capabilities es async: config, gates, E2E o pendientes pueden
        // cambiar en otra pestaña mientras responde. Revalidar dos veces
        // (también caza efectos laterales de los getters) y descartar la
        // observación si ya no describe el estado actual; nunca devolver
        // una decisión escribible calculada con entradas obsoletas.
        let freshConfig;
        try {
          freshConfig = await loadConfig(account);
        } catch {
          return frozenResult({ enabled: true, action: 'stale', lifecycle,
            reasons: ['decision-changed'] });
        }
        if (generation !== lifecycle.generation ||
            lifecycle.status !== 'signed-in' ||
            lifecycle.userId !== account.userId)
          return frozenResult({ enabled: true, action: 'stale', lifecycle,
            reasons: ['session-changed'] });
        if (!validObserverConfig(freshConfig, accountKey))
          return frozenResult({ enabled: true, action: 'stale', lifecycle,
            reasons: ['decision-changed'] });
        const fresh = readInputs(freshConfig);
        const confirmed = fresh.reason ? null : readInputs(freshConfig);
        if (fresh.reason || !confirmed || confirmed.reason ||
            fresh.snapshot !== inputs.snapshot ||
            confirmed.snapshot !== inputs.snapshot)
          return frozenResult({ enabled: true, action: 'stale', lifecycle,
            reasons: ['decision-changed'] });
      }
      return frozenResult({ enabled: true, action: 'observe-only', lifecycle,
        decision, reasons: decision.reasons });
    },
  });
}
