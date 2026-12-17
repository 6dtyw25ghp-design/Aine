// Preparación aislada de Fase E: decisión de rollout ledger por cuenta
// y ciclo Auth/E2E modelado sin conectar sync-ui.js ni activar nada.
// Este módulo es puro: no lee red, almacenamiento ni sesión global. La
// integración futura deberá inyectar configuración/gates verificados y
// persistir el resultado por cuenta antes de permitir cualquier escritura.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const PROJECT_REF = /^[a-z0-9]{20}$/;

export const LEDGER_PHASES = Object.freeze([
  'legacy', 'pilot', 'ledger', 'rollback-hold',
]);

export const LEDGER_GATES = Object.freeze([
  'disposableSupabaseValidated',
  'coordinatorValidated',
  'authLifecycleValidated',
  'legacyClientsCutOver',
  'backupVerified',
  'rollbackVerified',
]);

function assertAccount(account) {
  if (!account || typeof account !== 'object' ||
      !PROJECT_REF.test(account.projectRef || '') ||
      !UUID.test(account.userId || ''))
    throw new TypeError('Cuenta ledger inválida: projectRef y userId son obligatorios.');
}

export function ledgerAccountKey(account) {
  assertAccount(account);
  return `${account.projectRef}:${account.userId.toLowerCase()}`;
}

export function defaultLedgerAccountConfig(account) {
  return Object.freeze({
    accountKey: ledgerAccountKey(account),
    phase: 'legacy',
    updatedAt: 0,
    revision: 0,
  });
}

function exactConfig(config, accountKey) {
  return typeof config?.accountKey === 'string' &&
    config.accountKey.toLowerCase() === accountKey ? config : null;
}

function validConfig(config) {
  return Number.isSafeInteger(config.updatedAt) && config.updatedAt >= 0 &&
    (config.revision === undefined ||
      (Number.isSafeInteger(config.revision) && config.revision >= 0));
}

function missingGates(gates) {
  return LEDGER_GATES.filter(gate => gates?.[gate] !== true);
}

function decision(fields) {
  return Object.freeze({
    mode: 'blocked',
    canWriteLegacy: false,
    canWriteLedger: false,
    ...fields,
    reasons: Object.freeze([...(fields.reasons || [])]),
  });
}

/**
 * Decide el único camino de escritura permitido para una cuenta.
 * - Sin configuración exacta de esa cuenta: legacy (estado actual).
 * - Pilot/ledger con gates incompletos: bloqueado, nunca fallback legacy.
 * - Sesión/proyecto distintos o E2E bloqueado en fase ledger: bloqueado.
 * - Operaciones ledger pendientes impiden volver a legacy.
 */
/** @param {{account:any, config?:any, gates?:Record<string,boolean>, sessionUserId?:string|null, pendingLedgerOps?:number, e2eLocked?:boolean}} options */
export function evaluateLedgerRollout({ account, config, gates = {},
  sessionUserId = null, pendingLedgerOps = 0, e2eLocked = false }) {
  const accountKey = ledgerAccountKey(account);
  if (!Number.isSafeInteger(pendingLedgerOps) || pendingLedgerOps < 0)
    throw new TypeError('pendingLedgerOps debe ser un entero no negativo.');
  const sessionMatches = typeof sessionUserId === 'string' &&
    sessionUserId.toLowerCase() === account.userId.toLowerCase();
  if (sessionUserId !== null && sessionUserId !== undefined && !sessionMatches)
    return decision({ accountKey, reasons: ['session-account-mismatch'] });

  const exact = exactConfig(config, accountKey);
  if (exact && !validConfig(exact))
    return decision({ accountKey, phase: exact.phase, reasons: ['invalid-config'] });
  const phase = exact?.phase || 'legacy';
  if (!LEDGER_PHASES.includes(phase))
    return decision({ accountKey, phase, reasons: ['unknown-phase'] });

  if (phase === 'legacy') {
    if (pendingLedgerOps > 0)
      return decision({ accountKey, phase, reasons: ['pending-ledger-ops'] });
    return sessionMatches
      ? decision({ accountKey, phase, mode: 'legacy', canWriteLegacy: true })
      : decision({ accountKey, phase, mode: 'legacy', reasons: ['session-required'] });
  }
  if (!sessionMatches)
    return decision({ accountKey, phase, reasons: ['session-required'] });

  if (phase === 'rollback-hold')
    return decision({ accountKey, phase, reasons: ['rollback-hold'] });

  const missing = missingGates(gates);
  if (missing.length)
    return decision({ accountKey, phase, reasons: missing.map(g => `gate:${g}`) });
  if (e2eLocked)
    return decision({ accountKey, phase, reasons: ['e2e-locked'] });
  return decision({ accountKey, phase, mode: 'ledger', canWriteLedger: true });
}

const TRANSITIONS = Object.freeze({
  legacy: Object.freeze(['pilot']),
  pilot: Object.freeze(['ledger', 'rollback-hold']),
  ledger: Object.freeze(['rollback-hold']),
  'rollback-hold': Object.freeze(['legacy', 'pilot']),
});

/**
 * Transición explícita e inmutable. Rollback a legacy exige cero
 * pendientes y snapshot compatible verificado; restaurar grants legacy
 * es una operación externa separada y nunca se infiere aquí.
 */
/** @param {{account:any, config?:any, nextPhase:string, gates?:Record<string,boolean>, pendingLedgerOps?:number, snapshotCompatibleVerified?:boolean, updatedAt?:number}} options */
export function transitionLedgerPhase({ account, config, nextPhase,
  gates = {}, pendingLedgerOps = 0, snapshotCompatibleVerified = false,
  updatedAt = 0 }) {
  const accountKey = ledgerAccountKey(account);
  const current = exactConfig(config, accountKey) ||
    defaultLedgerAccountConfig(account);
  if (!validConfig(current))
    throw new TypeError('Configuración ledger inválida.');
  if (!LEDGER_PHASES.includes(current.phase) || !LEDGER_PHASES.includes(nextPhase))
    throw new TypeError('Fase ledger desconocida.');
  if (!Number.isSafeInteger(pendingLedgerOps) || pendingLedgerOps < 0 ||
      !Number.isSafeInteger(updatedAt) || updatedAt < 0)
    throw new TypeError('Contadores de transición inválidos.');
  if (current.phase === nextPhase) return Object.freeze({ ...current });
  if (!TRANSITIONS[current.phase].includes(nextPhase))
    throw new Error(`AINE_LEDGER_TRANSITION_DENIED: ${current.phase} -> ${nextPhase}.`);

  if (nextPhase === 'pilot' || nextPhase === 'ledger') {
    const missing = missingGates(gates);
    if (missing.length)
      throw new Error(`AINE_LEDGER_GATES_INCOMPLETE: ${missing.join(',')}.`);
  }
  if (nextPhase === 'legacy') {
    if (pendingLedgerOps > 0)
      throw new Error('AINE_LEDGER_ROLLBACK_PENDING: hay operaciones ledger sin confirmar.');
    if (!snapshotCompatibleVerified)
      throw new Error('AINE_LEDGER_ROLLBACK_UNVERIFIED: snapshot compatible no verificado.');
  }
  return Object.freeze({ accountKey, phase: nextPhase, updatedAt,
    revision: current.revision || 0 });
}

// Ciclo Auth/E2E aislado para sync-ui futuro. La generación invalida
// completaciones tardías tras logout/cambio de cuenta; desbloquear E2E
// nunca sobrevive a un cambio de usuario.
export function initialAuthLifecycle() {
  return Object.freeze({
    status: 'signed-out', userId: null, generation: 0, e2eUnlocked: false,
  });
}

export function reduceAuthLifecycle(state, event) {
  const current = state || initialAuthLifecycle();
  if (!event || typeof event.type !== 'string') return current;
  switch (event.type) {
    case 'sign-in-started':
      return Object.freeze({ status: 'signing-in', userId: null,
        generation: current.generation + 1, e2eUnlocked: false });
    case 'sign-in-succeeded': {
      if (current.status !== 'signing-in' || event.generation !== current.generation ||
          !UUID.test(event.userId || '')) return current;
      return Object.freeze({ status: 'signed-in', userId: event.userId.toLowerCase(),
        generation: current.generation, e2eUnlocked: false });
    }
    case 'refresh-started':
      return current.status === 'signed-in'
        ? Object.freeze({ ...current, status: 'refreshing' }) : current;
    case 'sign-in-failed':
      return current.status === 'signing-in' && event.generation === current.generation
        ? Object.freeze({ status: 'signed-out', userId: null,
          generation: current.generation + 1, e2eUnlocked: false }) : current;
    case 'refresh-succeeded':
      return current.status === 'refreshing' &&
          event.generation === current.generation &&
          event.userId?.toLowerCase() === current.userId
        ? Object.freeze({ ...current, status: 'signed-in' }) : current;
    case 'refresh-failed':
      return current.status === 'refreshing' &&
          event.generation === current.generation &&
          event.userId?.toLowerCase() === current.userId
        ? Object.freeze({ status: 'signed-out', userId: null,
          generation: current.generation + 1, e2eUnlocked: false }) : current;
    case 'e2e-unlocked':
      return current.status === 'signed-in' && event.generation === current.generation &&
          event.userId?.toLowerCase() === current.userId
        ? Object.freeze({ ...current, e2eUnlocked: true }) : current;
    case 'e2e-locked':
      return Object.freeze({ ...current, e2eUnlocked: false });
    case 'sign-out-started':
      return Object.freeze({ status: 'signing-out', userId: current.userId,
        generation: current.generation + 1, e2eUnlocked: false });
    case 'signed-out':
    case 'session-expired':
      return Object.freeze({ status: 'signed-out', userId: null,
        generation: current.generation + 1, e2eUnlocked: false });
    default:
      return current;
  }
}

export function authLifecycleAllowsSync(state, userId) {
  return !!state && state.status === 'signed-in' &&
    typeof userId === 'string' && state.userId === userId.toLowerCase();
}
