import { normalizeLedgerTombstones } from '../crypto.js';

const batchTooLarge = message => Object.assign(new RangeError(message),
  { code: 'AINE_LEDGER_BATCH_TOO_LARGE' });

export const LEDGER_BATCH_LIMITS = Object.freeze({
  maxBatchBytes: 262144,
  maxTotalBytes: 2097152,
  maxBatches: 100,
});

/**
 * Approximate PostgreSQL jsonb::text byte count for JSON-compatible values.
 * jsonb emits spaces after commas and colons; this deliberately measures
 * that representation rather than compact JSON.stringify output.
 */
export function postgresJsonbTextBytes(value) {
  // jsonb guarda numeric y lo emite expandido, sin exponente:
  // "1e+21" en JSON son 22 dígitos en jsonb::text.
  const postgresNumber = item => {
    const text = String(item);
    const match = /^(-?)(\d+)(?:\.(\d+))?e([+-]\d+)$/.exec(text);
    if (!match) return text;
    const [, sign, int, frac = '', expText] = match;
    const digits = int + frac;
    const point = int.length + Number(expText);
    if (point <= 0) return sign + '0.' + '0'.repeat(-point) + digits;
    if (point >= digits.length) return sign + digits + '0'.repeat(point - digits.length);
    return sign + digits.slice(0, point) + '.' + digits.slice(point);
  };
  const encode = (item, depth = 0) => {
    // Mismo tope que la cola durable: miles de niveles agotan la pila
    // al medir y jsonb puede rechazarlos siempre.
    if (depth > 100) throw new TypeError('Payload supera la profundidad máxima.');
    if (item === null || typeof item === 'boolean' || typeof item === 'string')
      return JSON.stringify(item);
    if (typeof item === 'number') {
      if (!Number.isFinite(item)) throw new TypeError('Payload JSON inválido.');
      return postgresNumber(item);
    }
    if (Array.isArray(item))
      return '[' + item.map(child => encode(child, depth + 1)).join(', ') + ']';
    if (item && typeof item === 'object' && Object.getPrototypeOf(item) === Object.prototype) {
      const keys = Object.keys(item).sort();
      return '{' + keys.map(key =>
        JSON.stringify(key) + ': ' + encode(item[key], depth + 1)).join(', ') + '}';
    }
    throw new TypeError('Payload debe ser JSON plano.');
  };
  return new TextEncoder().encode(encode(value)).byteLength;
}

/** Return only tombstones absent from the remote snapshot or causally newer. */
export function diffLedgerTombstones(remoteTombstones, mergedTombstones) {
  const remote = normalizeLedgerTombstones(remoteTombstones);
  const merged = normalizeLedgerTombstones(mergedTombstones);
  const byKey = new Map(remote.map(item => [JSON.stringify([item.c, item.id]), item]));
  return merged.filter(item => {
    const previous = byKey.get(JSON.stringify([item.c, item.id]));
    return !previous || item.at > previous.at;
  });
}

/**
 * Split normalized tombstones into deterministic payload arrays. Each array
 * is checked using PostgreSQL's jsonb textual representation, matching the
 * RPC's octet_length(payload::text) guard.
 */
export function fragmentLedgerTombstones(tombstones, limits = {}) {
  const maxBatchBytes = limits.maxBatchBytes ?? LEDGER_BATCH_LIMITS.maxBatchBytes;
  const maxTotalBytes = limits.maxTotalBytes ?? LEDGER_BATCH_LIMITS.maxTotalBytes;
  const maxBatches = limits.maxBatches ?? LEDGER_BATCH_LIMITS.maxBatches;
  for (const [name, value] of Object.entries({ maxBatchBytes, maxTotalBytes, maxBatches })) {
    if (!Number.isSafeInteger(value) || value < 1)
      throw new RangeError(`Límite inválido: ${name}.`);
  }

  const normalized = normalizeLedgerTombstones(tombstones);
  const batches = [];
  let current = [];
  const close = () => {
    if (!current.length) return;
    batches.push(current);
    current = [];
  };

  for (const tombstone of normalized) {
    const candidate = [...current, tombstone];
    if (postgresJsonbTextBytes(candidate) <= maxBatchBytes) {
      current = candidate;
      continue;
    }
    if (!current.length)
      throw batchTooLarge('Un tombstone individual supera el límite de payload.');
    close();
    if (postgresJsonbTextBytes([tombstone]) > maxBatchBytes)
      throw batchTooLarge('Un tombstone individual supera el límite de payload.');
    current = [tombstone];
  }
  close();

  if (batches.length > maxBatches)
    throw batchTooLarge('El número de batches supera el límite del ledger.');
  const totalBytes = batches.reduce((sum, batch) => sum + postgresJsonbTextBytes(batch), 0);
  if (totalBytes > maxTotalBytes)
    throw batchTooLarge('El tamaño total de batches supera el límite del ledger.');
  return batches;
}

/**
 * @param {{createBatchId?: () => (string|Promise<string>), encryptBatch?: (items: Array<{c:string,id:string,at:number}>, batchId:string) => (object|Promise<object>), limits?: {maxBatchBytes?:number,maxTotalBytes?:number,maxBatches?:number}}} options
 * Prepare immutable RPC batches. Encryption is injected so this helper stays
 * testable and does not own key/session lifecycle. Oversized ciphertext
 * payloads are split and encrypted again with fresh batch IDs.
 *
 * createBatchId must return a fresh UUID. encryptBatch receives
 * (tombstoneArray, batchId) and returns the opaque JSON payload.
 */
export async function prepareLedgerBatches(tombstones, options = {}) {
  const { createBatchId, encryptBatch, limits = {} } = options;
  if (typeof createBatchId !== 'function' || typeof encryptBatch !== 'function')
    throw new TypeError('Se necesitan createBatchId y encryptBatch.');
  const maxBatchBytes = limits.maxBatchBytes ?? LEDGER_BATCH_LIMITS.maxBatchBytes;
  const maxTotalBytes = limits.maxTotalBytes ?? LEDGER_BATCH_LIMITS.maxTotalBytes;
  const maxBatches = limits.maxBatches ?? LEDGER_BATCH_LIMITS.maxBatches;
  for (const [name, value] of Object.entries({ maxBatchBytes, maxTotalBytes, maxBatches })) {
    if (!Number.isSafeInteger(value) || value < 1)
      throw new RangeError(`Límite inválido: ${name}.`);
  }

  const normalized = normalizeLedgerTombstones(tombstones);
  const plaintextGroups = fragmentLedgerTombstones(normalized, {
    ...limits, maxTotalBytes: Number.MAX_SAFE_INTEGER, maxBatches: Number.MAX_SAFE_INTEGER,
  });
  const prepared = [];
  const usedIds = new Set();

  const prepareGroup = async group => {
    if (prepared.length >= maxBatches)
      throw batchTooLarge('El número de batches supera el límite del ledger.');
    const createdBatchId = await createBatchId();
    const batchId = typeof createdBatchId === 'string' ? createdBatchId.toLowerCase() : createdBatchId;
    if (typeof batchId !== 'string' ||
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(batchId) ||
        usedIds.has(batchId.toLowerCase()))
      throw new TypeError('createBatchId debe producir UUID únicos.');
    usedIds.add(batchId.toLowerCase());
    const payload = await encryptBatch(group, batchId);
    let bytes;
    try { bytes = assertLedgerBatchPayload(payload, { maxBatchBytes }); }
    catch (error) {
      if (group.length < 2) throw error;
      const middle = Math.floor(group.length / 2);
      await prepareGroup(group.slice(0, middle));
      await prepareGroup(group.slice(middle));
      return;
    }
    prepared.push({ batch_id: batchId, payload, bytes });
  };

  for (const group of plaintextGroups) await prepareGroup(group);
  const totalBytes = prepared.reduce((sum, item) => sum + item.bytes, 0);
  if (totalBytes > maxTotalBytes)
    throw batchTooLarge('El tamaño total de batches supera el límite del ledger.');
  if (prepared.length > maxBatches)
    throw batchTooLarge('El número de batches supera el límite del ledger.');
  return prepared.map(({ batch_id, payload }) => ({ batch_id, payload }));
}

/** Validate the actual RPC payload after optional E2E encryption. */
export function assertLedgerBatchPayload(payload, limits = {}) {
  const maxBatchBytes = limits.maxBatchBytes ?? LEDGER_BATCH_LIMITS.maxBatchBytes;
  if (!payload || typeof payload !== 'object')
    throw new TypeError('La RPC solo admite payloads JSON de tipo object o array.');
  const bytes = postgresJsonbTextBytes(payload);
  if (bytes > maxBatchBytes)
    throw batchTooLarge('El payload cifrado supera el límite de un batch.');
  return bytes;
}

/** Validate an already prepared batch list against the exact RPC limits. */
export function validateLedgerBatchPayloads(payloads, limits = {}) {
  const maxBatchBytes = limits.maxBatchBytes ?? LEDGER_BATCH_LIMITS.maxBatchBytes;
  const maxTotalBytes = limits.maxTotalBytes ?? LEDGER_BATCH_LIMITS.maxTotalBytes;
  const maxBatches = limits.maxBatches ?? LEDGER_BATCH_LIMITS.maxBatches;
  if (!Array.isArray(payloads) || payloads.length > maxBatches)
    throw batchTooLarge('Número de batches inválido.');
  const sizes = payloads.map(payload => assertLedgerBatchPayload(payload, { maxBatchBytes }));
  const totalBytes = sizes.reduce((sum, size) => sum + size, 0);
  if (totalBytes > maxTotalBytes)
    throw batchTooLarge('El tamaño total de batches supera el límite del ledger.');
  return { sizes, totalBytes };
}
