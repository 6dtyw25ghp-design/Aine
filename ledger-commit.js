import { encryptLedgerBatch } from './crypto.js';
import { diffLedgerTombstones, prepareLedgerBatches } from './ledger-batches.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Build and durably enqueue one immutable ledger commit.
 * The snapshot must already be encrypted by the caller; tombstones are
 * encrypted separately and bound to userId, accountEpoch and batch_id.
 *
 * @param {{
 *   queue: {enqueue: (operation: any) => Promise<any>},
 *   session: any, userId: string, activeUserId: string,
 *   accountEpoch: number, expectedSnapshotVersion: number,
 *   snapshot: Record<string, unknown>,
 *   remoteTombstones: Array<{c:string,id:string,at:number}>,
 *   mergedTombstones: Array<{c:string,id:string,at:number}>,
 *   createId: () => (string|Promise<string>), createdAt?: number,
 *   limits?: {maxBatchBytes?:number,maxTotalBytes?:number,maxBatches?:number}
 * }} options
 * @returns {Promise<{stored:boolean,replay:boolean,id:string,batchCount:number,tombstoneCount:number}>}
 */
export async function enqueueLedgerCommit(options = {}) {
  const {
    queue, session, userId, activeUserId, accountEpoch, expectedSnapshotVersion, snapshot,
    remoteTombstones, mergedTombstones, createId, createdAt = Date.now(),
    limits,
  } = options;

  if (!queue || typeof queue.enqueue !== 'function')
    throw new TypeError('Se necesita una cola ledger durable.');
  if (typeof activeUserId !== 'string' || activeUserId !== userId || !UUID.test(userId))
    throw new Error('AINE_QUEUE_SESSION_CHANGED: la sesión no coincide con la cuenta.');
  if (!Number.isSafeInteger(accountEpoch) || accountEpoch < 1)
    throw new TypeError('Epoch de cuenta inválido.');
  if (!Number.isSafeInteger(expectedSnapshotVersion) || expectedSnapshotVersion < 0)
    throw new TypeError('Versión de snapshot inválida.');
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot))
    throw new TypeError('El snapshot debe ser un sobre cifrado JSON.');
  if (!Number.isSafeInteger(createdAt) || createdAt < 0)
    throw new TypeError('Fecha de operación inválida.');
  if (typeof createId !== 'function')
    throw new TypeError('Se necesita un generador UUID criptográficamente seguro.');

  const commitId = await createId();
  if (typeof commitId !== 'string' || !UUID.test(commitId))
    throw new TypeError('El ID del commit debe ser un UUID.');

  const delta = diffLedgerTombstones(remoteTombstones, mergedTombstones);
  const batches = await prepareLedgerBatches(delta, {
    createBatchId: createId,
    encryptBatch: (items, batchId) => encryptLedgerBatch(session, items, {
      userId, accountEpoch, batchId,
    }),
    limits,
  });

  // Enqueue is the durability boundary. Nothing is sent to the network here.
  const result = await queue.enqueue({
    kind: 'commit',
    id: commitId,
    userId,
    accountEpoch,
    createdAt,
    expectedSnapshotVersion,
    snapshot,
    batches,
  });
  return {
    ...result,
    batchCount: batches.length,
    tombstoneCount: delta.length,
  };
}
