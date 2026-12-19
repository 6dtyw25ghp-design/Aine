import { encryptLedgerBatch } from '../crypto.js';
import { diffLedgerTombstones, prepareLedgerBatches } from './ledger-batches.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const canonicalUuid = value =>
  typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null;

/**
 * Build and durably enqueue one immutable ledger commit.
 * With E2E on (default) the snapshot must already be encrypted by the
 * caller and tombstones are encrypted separately, bound to userId,
 * accountEpoch and batch_id. E2E off must be explicit and stores the
 * normalized tombstone arrays in clear, per the payload contract.
 *
 * @param {{
 *   queue: {enqueue: (operation: any) => Promise<any>, enqueueReplacement?: (operation: any, oldId: string) => Promise<any>},
 *   session: any, e2eMode?: 'on'|'off', userId: string, activeUserId: string,
 *   accountEpoch: number, expectedSnapshotVersion: number, remoteLedgerVersion?: number|null,
 *   snapshot: Record<string, unknown>,
 *   remoteTombstones: Array<{c:string,id:string,at:number}>,
 *   mergedTombstones: Array<{c:string,id:string,at:number}>,
 *   createId: () => (string|Promise<string>), createdAt?: number, supersedesId?: string|null,
 *   assertStillValid?: () => (void|Promise<void>),
 *   limits?: {maxBatchBytes?:number,maxTotalBytes?:number,maxBatches?:number}
 * }} options
 * @returns {Promise<{stored:boolean,replay:boolean,id:string,batchCount:number,tombstoneCount:number}>}
 */
export async function enqueueLedgerCommit(options) {
  let {
    queue, session, e2eMode = 'on', userId, activeUserId, accountEpoch, expectedSnapshotVersion,
    remoteLedgerVersion = null, snapshot,
    remoteTombstones, mergedTombstones, createId, createdAt = Date.now(),
    supersedesId = null, limits, assertStillValid = null,
  } = options;
  userId = canonicalUuid(userId);
  activeUserId = canonicalUuid(activeUserId);
  if (supersedesId !== null) supersedesId = canonicalUuid(supersedesId);

  if (!queue || typeof queue.enqueue !== 'function' ||
      (supersedesId !== null && typeof queue.enqueueReplacement !== 'function'))
    throw new TypeError('Se necesita una cola ledger durable.');
  if (options.supersedesId != null && supersedesId === null)
    throw new TypeError('El commit sustituido debe ser un UUID.');
  if (e2eMode !== 'on' && e2eMode !== 'off')
    throw new TypeError('Modo E2E inválido: debe ser on u off.');
  // El modo en claro es una decisión explícita, nunca inferida de una
  // sesión ausente. Una sesión presente con off es contradictoria: no
  // se degrada un commit que el caller creía cifrado.
  if (e2eMode === 'off' && session != null)
    throw new TypeError('Modo E2E contradictorio: off no admite sesión cifrada.');
  if (activeUserId === null || activeUserId !== userId)
    throw new Error('AINE_QUEUE_SESSION_CHANGED: la sesión no coincide con la cuenta.');
  if (!Number.isSafeInteger(accountEpoch) || accountEpoch < 1)
    throw new TypeError('Epoch de cuenta inválido.');
  // La RPC incrementa snapshot_version y el head lo limita a
  // MAX_SAFE_INTEGER: esperar ese valor sería persistir un commit
  // imposible de aplicar, rechazado en cada reintento.
  if (!Number.isSafeInteger(expectedSnapshotVersion) || expectedSnapshotVersion < 0 ||
      expectedSnapshotVersion >= Number.MAX_SAFE_INTEGER)
    throw new TypeError('Versión de snapshot inválida.');
  if (remoteLedgerVersion !== null &&
      (!Number.isSafeInteger(remoteLedgerVersion) || remoteLedgerVersion < 0))
    throw new TypeError('Versión ledger remota inválida.');
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot))
    throw new TypeError('El snapshot debe ser un sobre cifrado JSON.');
  if (!Number.isSafeInteger(createdAt) || createdAt < 0)
    throw new TypeError('Fecha de operación inválida.');
  if (typeof createId !== 'function')
    throw new TypeError('Se necesita un generador UUID criptográficamente seguro.');
  if (assertStillValid !== null && typeof assertStillValid !== 'function')
    throw new TypeError('assertStillValid debe ser una función.');

  const commitId = canonicalUuid(await createId());
  if (commitId === null)
    throw new TypeError('El ID del commit debe ser un UUID.');

  const delta = diffLedgerTombstones(remoteTombstones, mergedTombstones);
  const batches = await prepareLedgerBatches(delta, {
    createBatchId: async () => canonicalUuid(await createId()),
    encryptBatch: e2eMode === 'off'
      // Contrato sin E2E: array normalizado en claro. Se copia para
      // que mutar el grupo preparador no altere el payload durable.
      ? items => items.map(item => ({ ...item }))
      : (items, batchId) => encryptLedgerBatch(session, items, {
          userId, accountEpoch, batchId,
        }),
    limits,
  });

  // Cada batch consume un seq y ledger_version está limitado a
  // MAX_SAFE_INTEGER: si los batches preparados no caben tras la
  // versión remota leída, persistirlos dejaría un commit imposible
  // que la RPC rechazaría por overflow en cada reintento. Sin
  // batches no hace falta avanzar el contador.
  if (remoteLedgerVersion !== null &&
      batches.length > Number.MAX_SAFE_INTEGER - remoteLedgerVersion) {
    const error = /** @type {Error & {code?: string}} */ (
      new Error('AINE_LEDGER_VERSION_OVERFLOW: ledger_version remoto no puede avanzar para los batches nuevos.'));
    error.code = 'AINE_LEDGER_VERSION_OVERFLOW';
    throw error;
  }

  // La preparación es asíncrona (IDs y cifrado): la sesión o el estado
  // local pueden cambiar mientras tanto. La guarda se evalúa justo
  // antes de la frontera durable; si falla, no se persiste nada.
  if (assertStillValid) await assertStillValid();

  // Enqueue is the durability boundary. Nothing is sent to the network here.
  const operation = {
    kind: 'commit',
    id: commitId,
    userId,
    accountEpoch,
    createdAt,
    expectedSnapshotVersion,
    snapshot,
    batches,
  };
  // Con supersedesId, hijo pending + padre superseded entran en una
  // sola transacción IndexedDB: un cierre entre ambas escrituras no
  // puede dejar dos commits activos ni perder el único durable.
  const result = supersedesId === null
    ? await queue.enqueue(operation)
    : await queue.enqueueReplacement(operation, supersedesId);
  return {
    ...result,
    batchCount: batches.length,
    tombstoneCount: delta.length,
  };
}
