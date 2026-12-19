// Inventario legacy por cuenta y preparación de la petición de
// autorización (Fase E). Puro y aislado: no lee red/almacenamiento, no
// escribe, no abre gates y no concede autorización. Solo clasifica la
// evidencia declarada de clientes y, si ensayo + inventario están
// completos para la misma cuenta/proyecto, prepara el texto exacto que
// Adri tendría que confirmar explícitamente por separado.
import { ledgerAccountKey } from '../ledger-rollout.js';

const DAY = 24 * 60 * 60 * 1000;
const MAX_CLIENT_AGE = 30 * DAY;
const MAX_REQUEST_TTL = 7 * DAY;
const MAX_EVIDENCE_AGE = 7 * DAY;
const DISPOSITIONS = new Set(['updated', 'blocked', 'retired']);
const SCOPES = Object.freeze(['pilot', 'migration', 'grants']);

function inventoryResult(status, accountKey, missing, blockers, counts, now) {
  return Object.freeze({
    status, accountKey, enforced: false, writesPerformed: false,
    evaluatedAt: Number.isSafeInteger(now) && now > 0 ? now : null,
    missing: Object.freeze([...missing]),
    blockers: Object.freeze([...blockers]),
    counts: Object.freeze({ ...counts }),
    gates: Object.freeze({ legacyClientsCutOver: false }),
  });
}

/**
 * @param {{account:any, now?:number, declaredComplete?:boolean,
 *   inventorySource?:string, clients?:any[]}} input
 */
export function evaluateLegacyInventory(input) {
  const accountKey = ledgerAccountKey(input.account);
  const missing = [];
  const blockers = [];
  const counts = { total: 0, updated: 0, blocked: 0, retired: 0 };
  if (input.declaredComplete !== true) missing.push('inventory:not-declared-complete');
  if (typeof input.inventorySource !== 'string' || !input.inventorySource.trim())
    missing.push('inventory:source');
  if (!Number.isSafeInteger(input.now) || input.now <= 0)
    missing.push('inventory:now');
  const clients = Array.isArray(input.clients) ? input.clients : [];
  if (!clients.length) missing.push('inventory:empty');
  const seen = new Set();
  for (const client of clients) {
    counts.total += 1;
    const id = typeof client?.id === 'string' && client.id.trim()
      ? client.id.trim() : null;
    if (!id) { missing.push('client:id'); continue; }
    if (seen.has(id)) { missing.push(`client:duplicate:${id}`); blockers.push(id); continue; }
    seen.add(id);
    let blocked = false;
    if (typeof client.accountKey !== 'string' ||
        client.accountKey.toLowerCase() !== accountKey) {
      missing.push(`client:account-mismatch:${id}`); blocked = true;
    }
    if (!DISPOSITIONS.has(client.disposition)) {
      missing.push(`client:disposition:${id}`); blocked = true;
    } else counts[client.disposition] += 1;
    // Un cliente retirado puede llevar tiempo sin verse; uno actualizado
    // o bloqueado debe constar recientemente para que el inventario sea
    // evidencia actual, no una foto antigua.
    if (client.disposition !== 'retired' &&
        (!Number.isSafeInteger(client.lastSeenAt) ||
         client.lastSeenAt > input.now ||
         input.now - client.lastSeenAt > MAX_CLIENT_AGE)) {
      missing.push(`client:last-seen:${id}`); blocked = true;
    }
    if (client.disposition === 'updated' &&
        (client.capabilities?.ledgerObserve !== true ||
         client.capabilities?.blocksWithoutRestFallback !== true)) {
      missing.push(`client:capabilities:${id}`); blocked = true;
    }
    if (blocked) blockers.push(id);
  }
  // Bloqueados/retirados prueban que no queda legacy activo, pero sin
  // al menos un cliente actualizado no hay cliente que pueda pilotar:
  // preparar una autorización así sería pedir permiso para nada.
  if (counts.updated === 0) missing.push('inventory:no-updated-client');
  return inventoryResult(
    missing.length ? 'incomplete' : 'ready-for-authorization-request',
    accountKey, missing, blockers, counts, input.now);
}

function requestResult(status, accountKey, missing, input) {
  return Object.freeze({
    status, accountKey,
    targetProjectRef: typeof input.targetProjectRef === 'string'
      ? input.targetProjectRef : null,
    requestedScopes: Object.freeze([...SCOPES]),
    expiresAt: Number.isSafeInteger(input.expiresAt) ? input.expiresAt : null,
    missing: Object.freeze([...missing]),
    authorizationGranted: false, executionAllowed: false,
    writesPerformed: false, enforced: false,
    requiredExplicitConfirmation:
      'Autorizo explícitamente el piloto, la migración y los grants ' +
      'para esta cuenta y proyecto, dentro de la caducidad indicada.',
  });
}

/**
 * Prepara la petición; nunca la concede. Exige ensayo e inventario
 * completos de la misma cuenta, proyecto destino exacto, scopes exactos
 * y caducidad corta.
 */
export function buildAuthorizationRequest(input) {
  const accountKey = ledgerAccountKey(input.account);
  const missing = [];
  // No basta el `status`: evidencia con faltas/bloqueos arrastrados o
  // evaluada hace más de 7 días (o en el futuro) ya no describe la
  // cuenta, aunque alguien la presente como lista.
  const fresh = evidence =>
    Array.isArray(evidence?.missing) && evidence.missing.length === 0 &&
    Number.isSafeInteger(evidence?.evaluatedAt) &&
    Number.isSafeInteger(input.now) &&
    evidence.evaluatedAt <= input.now &&
    input.now - evidence.evaluatedAt <= MAX_EVIDENCE_AGE;
  // La evidencia válida es la del ensayo/inventario en seco: sin
  // imponer, sin escribir y con todos los gates todavía cerrados. Si
  // alguien presenta evidencia que ya dice haber activado algo, o que
  // ya no necesita autorización, no es esa evidencia y no prepara nada.
  const exactFalseGates = (gates, keys) =>
    gates && typeof gates === 'object' && !Array.isArray(gates) &&
    Object.keys(gates).length === keys.length &&
    keys.every(key => gates[key] === false);
  const rehearsalDryRun =
    input.rehearsal?.enforced === false &&
    input.rehearsal?.writesPerformed === false &&
    Array.isArray(input.rehearsal?.authorizationMissing) &&
    input.rehearsal.authorizationMissing.length === SCOPES.length &&
    ['pilotAuthorization', 'migrationAuthorization', 'grantsAuthorization']
      .every(key => input.rehearsal.authorizationMissing.includes(key)) &&
    exactFalseGates(input.rehearsal?.gates, [
      'backupVerified', 'rollbackVerified', 'legacyClientsCutOver',
    ]);
  if (input.rehearsal?.status !== 'ready-for-authorization-request' ||
      input.rehearsal?.accountKey?.toLowerCase?.() !== accountKey ||
      !rehearsalDryRun || !fresh(input.rehearsal))
    missing.push('rehearsal:not-ready');
  const counts = input.inventory?.counts;
  const countsCoherent = counts && typeof counts === 'object' &&
    !Array.isArray(counts) && Object.keys(counts).length === 4 &&
    ['total', 'updated', 'blocked', 'retired'].every(key =>
      Number.isSafeInteger(counts[key]) && counts[key] >= 0) &&
    counts.updated >= 1 &&
    counts.total === counts.updated + counts.blocked + counts.retired;
  if (input.inventory?.status !== 'ready-for-authorization-request' ||
      input.inventory?.accountKey?.toLowerCase?.() !== accountKey ||
      !Array.isArray(input.inventory?.blockers) ||
      input.inventory.blockers.length !== 0 ||
      input.inventory?.enforced !== false ||
      input.inventory?.writesPerformed !== false ||
      !exactFalseGates(input.inventory?.gates, ['legacyClientsCutOver']) ||
      !countsCoherent || !fresh(input.inventory))
    missing.push('inventory:not-ready');
  if (input.targetProjectRef !== input.account.projectRef)
    missing.push('target-project:mismatch');
  const scopes = Array.isArray(input.requestedScopes)
    ? input.requestedScopes : [];
  if (scopes.length !== SCOPES.length ||
      SCOPES.some(scope => !scopes.includes(scope)))
    missing.push('scopes:not-exact');
  if (!Number.isSafeInteger(input.now) || !Number.isSafeInteger(input.expiresAt) ||
      input.expiresAt <= input.now || input.expiresAt - input.now > MAX_REQUEST_TTL)
    missing.push('expiry:invalid');
  // La ventana de autorización no puede sobrevivir a su evidencia: al
  // caducar, ensayo e inventario deben seguir dentro de su frescura.
  const evidenceAt = Math.min(
    input.rehearsal?.evaluatedAt ?? NaN, input.inventory?.evaluatedAt ?? NaN);
  if (Number.isSafeInteger(input.expiresAt) &&
      (!Number.isSafeInteger(evidenceAt) ||
       input.expiresAt - evidenceAt > MAX_EVIDENCE_AGE))
    missing.push('expiry:beyond-evidence');
  return requestResult(missing.length ? 'incomplete' : 'ready-to-ask',
    accountKey, missing, input);
}
