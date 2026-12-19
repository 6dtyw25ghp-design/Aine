// Ensayo por cuenta previo a piloto/cutover (Fase E, preparación).
//
// Puro y en seco: evalúa la evidencia de UNA cuenta (backup verificable,
// snapshot compatible reconstruido con tombstones, cero operaciones
// ledger pendientes, rollback ensayado y checklist de cutover) y simula
// las transiciones pilot -> rollback-hold -> legacy sobre una copia de
// configuración. No lee red, almacenamiento ni sesión, no escribe nada,
// no abre gates y no acepta autorizaciones: un ensayo completo solo deja
// la cuenta lista para PEDIR la autorización explícita separada de
// piloto/migración/grants. Sin `dryRun: true` se niega.
import {
  LEDGER_GATES, evaluateLedgerRollout, ledgerAccountKey,
  transitionLedgerPhase,
} from '../ledger-rollout.js';

const SHA256 = /^[0-9a-f]{64}$/i;
const MAX_BACKUP_AGE = 7 * 24 * 60 * 60 * 1000;
const AUTHORIZATION_MISSING = Object.freeze([
  'pilotAuthorization', 'migrationAuthorization', 'grantsAuthorization',
]);

function result(status, accountKey, missing, now) {
  return Object.freeze({
    status, accountKey, enforced: false, writesPerformed: false,
    evaluatedAt: Number.isSafeInteger(now) && now > 0 ? now : null,
    missing: Object.freeze([...missing]),
    authorizationMissing: AUTHORIZATION_MISSING,
    // El ensayo nunca abre gates: eso exige la cuenta real ensayada más
    // la autorización explícita, y se registra fuera de este módulo.
    gates: Object.freeze({
      backupVerified: false, rollbackVerified: false,
      legacyClientsCutOver: false,
    }),
  });
}

function backupMissing(backup, accountKey, now) {
  const missing = [];
  if (!backup || typeof backup !== 'object') return ['backup:absent'];
  if (typeof backup.accountKey !== 'string' ||
      backup.accountKey.toLowerCase() !== accountKey)
    missing.push('backup:account-mismatch');
  if (!SHA256.test(backup.sha256 || '')) missing.push('backup:sha256');
  if (!SHA256.test(backup.snapshotSha256 || ''))
    missing.push('backup:snapshot-sha256');
  if (!Number.isSafeInteger(backup.bytes) || backup.bytes <= 0)
    missing.push('backup:bytes');
  // Sin `now` válido no hay forma de saber si el backup es actual, y
  // un backup de más de 7 días ya no describe la cuenta que se
  // pilotaría: la evidencia caduca como la petición que prepara.
  if (!Number.isSafeInteger(now) || now <= 0 ||
      !Number.isSafeInteger(backup.createdAt) || backup.createdAt <= 0 ||
      backup.createdAt > now || now - backup.createdAt > MAX_BACKUP_AGE)
    missing.push('backup:created-at');
  if (backup.verifiedByReread !== true)
    missing.push('backup:verified-by-reread');
  return missing;
}

function snapshotMissing(snapshot, backup) {
  const missing = [];
  if (!snapshot || typeof snapshot !== 'object') return ['snapshot:absent'];
  if (snapshot.reconstructed !== true) missing.push('snapshot:reconstructed');
  if (snapshot.includesTombstones !== true)
    missing.push('snapshot:includes-tombstones');
  if (!Number.isSafeInteger(snapshot.tombstoneCount) ||
      snapshot.tombstoneCount < 0 ||
      snapshot.tombstoneCount !== snapshot.batchTombstoneCount)
    missing.push('snapshot:tombstone-count');
  if (!SHA256.test(snapshot.sha256 || '') ||
      (backup && typeof backup.snapshotSha256 === 'string' &&
        snapshot.sha256.toLowerCase() !== backup.snapshotSha256.toLowerCase()))
    missing.push('snapshot:sha256-mismatch');
  return missing;
}

const ROLLBACK_KEYS = ['holdEntered', 'writesStopped', 'restoredFromBackup'];
const CUTOVER_KEYS = [
  'clientsInventoried', 'oldTabsBlockedOrUpdated',
  'obsoleteClientBlocksWithoutRestFallback',
  'directRestDenialTestedDisposable', 'rpcPathTestedDisposable',
];

/**
 * Simula el rollback sobre una copia: en rollback-hold ningún camino
 * escribe y volver a legacy solo se permite con cero pendientes y
 * snapshot compatible verificado. Los gates de la simulación son solo
 * del ensayo; no se persisten ni abren nada real.
 */
function rollbackSimulationOk(account, pendingLedgerOps) {
  try {
    const rehearsalGates = Object.fromEntries(
      LEDGER_GATES.map(gate => [gate, true]));
    const pilot = transitionLedgerPhase({
      account, nextPhase: 'pilot', gates: rehearsalGates, updatedAt: 1 });
    const hold = transitionLedgerPhase({
      account, config: pilot, nextPhase: 'rollback-hold', updatedAt: 2 });
    const held = evaluateLedgerRollout({
      account, config: hold, gates: rehearsalGates,
      sessionUserId: account.userId, pendingLedgerOps: 0 });
    if (held.canWriteLegacy || held.canWriteLedger) return false;
    const back = transitionLedgerPhase({
      account, config: hold, nextPhase: 'legacy',
      pendingLedgerOps, snapshotCompatibleVerified: true, updatedAt: 3 });
    return back.phase === 'legacy';
  } catch { return false; }
}

/**
 * @param {{account:any, dryRun?:boolean, now?:number,
 *   pendingLedgerOps?:number, backup?:any, snapshot?:any,
 *   rollback?:any, cutover?:any}} input
 */
export function evaluateAccountRehearsal(input) {
  const accountKey = ledgerAccountKey(input.account);
  if (input.dryRun !== true)
    return result('refused', accountKey, ['dry-run-required'], input.now);

  const missing = [
    ...backupMissing(input.backup, accountKey, input.now),
    ...snapshotMissing(input.snapshot, input.backup),
  ];
  const pendingOk = Number.isSafeInteger(input.pendingLedgerOps) &&
    input.pendingLedgerOps === 0;
  if (!pendingOk) missing.push('pending-ledger-ops');
  for (const key of ROLLBACK_KEYS)
    if (input.rollback?.[key] !== true) missing.push(`rollback:${key}`);
  if (pendingOk && !rollbackSimulationOk(input.account, 0))
    missing.push('rollback:simulation');
  for (const key of CUTOVER_KEYS)
    if (input.cutover?.[key] !== true) missing.push(`cutover:${key}`);

  return result(missing.length ? 'incomplete' : 'ready-for-authorization-request',
    accountKey, missing, input.now);
}
