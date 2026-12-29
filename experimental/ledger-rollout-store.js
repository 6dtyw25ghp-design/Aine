// Persistencia del rollout ledger por cuenta (Fase E, sin activar).
// La lee ledger-observe.js en modo observación; nadie transiciona fases.
//
// Seguridad ante fallos:
// - Una clave por (projectRef,userId): otra cuenta no hereda fase.
// - Registro versionado con revisión CAS y checksum accidental.
// - Corrupción, versión desconocida o storage inaccesible bloquean;
//   nunca se interpreta como legacy ni se sobrescribe el registro.
// - Mutaciones solo bajo Web Lock por cuenta y con expectedRevision;
//   sin lock no se muta. No hay API de borrado: borrar una fase ledger
//   reactivaría legacy en silencio.
// - El lock serializa pestañas, pero en WebKit la escritura
//   localStorage de la pestaña anterior puede tardar unos ms en
//   verse en la siguiente (procesos distintos, sin orden garantizado
//   entre relevo del lock y propagación del storage): sin esperar
//   dentro del lock, la segunda lee la revisión obsoleta y el CAS
//   deja ganar a las dos (CI WebKit v309, 2≠1). Por eso transition
//   espera una ventana de asentamiento ya con el lock tomado antes
//   de leer; las transiciones son rarísimas y el ledger sigue
//   inactivo, así que el coste es irrelevante.

import {
  LEDGER_PHASES, defaultLedgerAccountConfig, evaluateLedgerRollout,
  ledgerAccountKey, transitionLedgerPhase,
} from './ledger-rollout.js';

const RECORD_VERSION = 1;
const RECORD_KEYS = Object.freeze([
  'v', 'accountKey', 'phase', 'revision', 'updatedAt', 'checksum',
]);

export function ledgerRolloutStorageKey(account) {
  return `aine-ledger-rollout-v1:${ledgerAccountKey(account)}`;
}

function checksum(record) {
  const text = [record.v, record.accountKey, record.phase,
    record.revision, record.updatedAt].join('|');
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function freezeResult(result) {
  if (result.config) Object.freeze(result.config);
  return Object.freeze(result);
}

function parseRecord(raw, accountKey) {
  let row;
  try { row = JSON.parse(raw); } catch { return null; }
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const keys = Object.keys(row).sort();
  if (keys.length !== RECORD_KEYS.length ||
      keys.some((key, i) => key !== [...RECORD_KEYS].sort()[i])) return null;
  if (row.v !== RECORD_VERSION || row.accountKey !== accountKey ||
      !LEDGER_PHASES.includes(row.phase) ||
      !Number.isSafeInteger(row.revision) || row.revision < 1 ||
      !Number.isSafeInteger(row.updatedAt) || row.updatedAt < 0 ||
      row.checksum !== checksum(row)) return null;
  return row;
}

function defaultStorage() {
  try { return globalThis.localStorage || null; } catch { return null; }
}

function defaultLocks() {
  try { return globalThis.navigator?.locks || null; } catch { return null; }
}

/**
 * @param {{storage?:any, locks?:any, settleMs?:number}} [options]
 * storage/locks inyectables para tests; por defecto localStorage y
 * navigator.locks del navegador. Pasar null desactiva explícitamente.
 * settleMs: ventana de asentamiento dentro del lock antes de leer
 * (propagación localStorage entre pestañas en WebKit); 0 en tests
 * con storage síncrono compartido.
 */
export function createLedgerRolloutStore(options = {}) {
  const storage = Object.hasOwn(options, 'storage')
    ? options.storage : defaultStorage();
  const locks = Object.hasOwn(options, 'locks')
    ? options.locks : defaultLocks();
  const settleMs = Number.isFinite(options.settleMs) && options.settleMs >= 0
    ? options.settleMs : 300;

  function read(account) {
    const accountKey = ledgerAccountKey(account);
    if (!storage || typeof storage.getItem !== 'function')
      return freezeResult({ status: 'unavailable', accountKey,
        config: null, revision: null, reason: 'storage-unavailable' });
    let raw;
    try { raw = storage.getItem(ledgerRolloutStorageKey(account)); }
    catch {
      return freezeResult({ status: 'unavailable', accountKey,
        config: null, revision: null, reason: 'storage-unavailable' });
    }
    if (raw === null || raw === undefined) {
      const config = { ...defaultLedgerAccountConfig(account) };
      return freezeResult({ status: 'absent', accountKey, config, revision: 0 });
    }
    const row = typeof raw === 'string' ? parseRecord(raw, accountKey) : null;
    if (!row)
      return freezeResult({ status: 'corrupt', accountKey,
        config: null, revision: null, reason: 'rollout-config-corrupt' });
    const config = { accountKey, phase: row.phase,
      updatedAt: row.updatedAt, revision: row.revision };
    return freezeResult({ status: 'ok', accountKey, config,
      revision: row.revision });
  }

  function evaluate(account, options = {}) {
    const stored = read(account);
    if (stored.status === 'corrupt' || stored.status === 'unavailable') {
      return Object.freeze({
        mode: 'blocked', canWriteLegacy: false, canWriteLedger: false,
        accountKey: stored.accountKey, phase: null,
        reasons: Object.freeze([stored.reason]),
      });
    }
    return evaluateLedgerRollout({ ...options, account, config: stored.config });
  }

  async function transition({ account, nextPhase, gates = {},
    pendingLedgerOps = 0, snapshotCompatibleVerified = false,
    expectedRevision, updatedAt = 0 }) {
    const accountKey = ledgerAccountKey(account);
    if (!Number.isSafeInteger(expectedRevision) || expectedRevision < 0)
      throw new TypeError('expectedRevision debe ser un entero no negativo.');
    if (!locks || typeof locks.request !== 'function')
      throw new Error('AINE_LEDGER_ROLLOUT_LOCK_UNAVAILABLE: no se muta sin lock por cuenta.');
    return locks.request(`aine-ledger-rollout:${accountKey}`, async () => {
      if (settleMs > 0)
        await new Promise(resolve => setTimeout(resolve, settleMs));
      const stored = read(account);
      if (stored.status === 'corrupt')
        throw new Error('AINE_LEDGER_ROLLOUT_CORRUPT: registro no sobrescrito.');
      if (stored.status === 'unavailable')
        throw new Error('AINE_LEDGER_ROLLOUT_UNAVAILABLE: storage inaccesible.');
      if (stored.revision !== expectedRevision)
        throw new Error(`AINE_LEDGER_ROLLOUT_STALE: revisión ${stored.revision}, esperada ${expectedRevision}.`);
      if (stored.config.phase === nextPhase) return stored;
      if (stored.revision >= Number.MAX_SAFE_INTEGER)
        throw new Error('AINE_LEDGER_ROLLOUT_REVISION_EXHAUSTED: no se sobrescribe el registro.');

      const next = transitionLedgerPhase({ account, config: stored.config,
        nextPhase, gates, pendingLedgerOps, snapshotCompatibleVerified,
        updatedAt });
      const revision = stored.revision + 1;
      const record = { v: RECORD_VERSION, accountKey, phase: next.phase,
        revision, updatedAt: next.updatedAt };
      record.checksum = checksum(record);
      const serialized = JSON.stringify(record);
      // Si setItem falla (cuota/denegado), el registro anterior queda
      // intacto en localStorage y el error se propaga sin maquillar.
      storage.setItem(ledgerRolloutStorageKey(account), serialized);
      const verified = read(account);
      if (verified.status !== 'ok' || verified.revision !== revision ||
          verified.config.phase !== next.phase)
        throw new Error('AINE_LEDGER_ROLLOUT_VERIFY_FAILED: la escritura no se pudo releer.');
      return verified;
    });
  }

  return Object.freeze({ read, evaluate, transition });
}
