// Reproduce operaciones durables exactamente como se persistieron.
// No crea IDs, no cifra, no reinterpreta payloads y no descarta errores.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const canonicalUuid = value =>
  typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null;

function assertActiveAccount(syncClient, userId) {
  if (canonicalUuid(syncClient?.session?.user?.id) !== canonicalUuid(userId))
    throw new Error('AINE_QUEUE_SESSION_CHANGED: la sesión activa no corresponde a la operación.');
}

// Date.parse normaliza fechas imposibles (30 de febrero -> 2 de
// marzo, 24:00 -> día siguiente): sin validar los componentes, una
// marca corrupta pasaría como la marca CAS de PostgreSQL.
function validTimestamp(value) {
  if (typeof value !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,6})?(Z|[+-]\d{2}:?\d{2})$/.exec(value);
  if (!m || !Number.isFinite(Date.parse(value))) return false;
  const [year, month, day, hour, minute, second] = m.slice(1, 7).map(Number);
  // PostgreSQL no tiene año cero: 0000 no es una marca que emita.
  if (year < 1 || hour > 23 || minute > 59 || second > 59) return false;
  // PostgreSQL rechaza desplazamientos más allá de ±15:59, aunque
  // Date.parse acepte +23:59, y timestamptz nunca emite fracción
  // de más de 6 dígitos: esa marca no la devolvió la RPC.
  if (m[8] !== 'Z') {
    const offset = m[8].replace(':', '');
    // Ni minutos de desplazamiento >59: +01:99 tampoco lo emite.
    if (Number(offset.slice(3, 5)) > 59 ||
        Number(offset.slice(1, 3)) * 60 + Number(offset.slice(3, 5)) > 15 * 60 + 59)
      return false;
  }
  const date = new Date(Date.UTC(2000, month - 1, day));
  date.setUTCFullYear(year);
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

function assertReceipt(receipt, operation) {
  if (!receipt || receipt.ok !== true || typeof receipt.replayed !== 'boolean')
    throw new Error('AINE_QUEUE_BAD_RECEIPT: el servidor no confirmó la operación.');
  if (operation.kind === 'commit') {
    // IDs/epoch correctos no bastan: snapshot_version es la siguiente
    // base CAS y debe ser exactamente expected+1, como exige también
    // el coordinador. Confirmar con otra versión ocultaría un recibo
    // de otra operación o una respuesta corrupta.
    if (canonicalUuid(receipt.commit_id) !== canonicalUuid(operation.id) ||
        receipt.account_epoch !== operation.accountEpoch ||
        receipt.snapshot_version !== operation.expectedSnapshotVersion + 1 ||
        !Array.isArray(operation.batches) ||
        // ledger_version tras insertar es anterior+insertados: nunca
        // puede ser menor que los batches que dice haber insertado, y
        // snapshot_updated_at es la marca CAS legacy del snapshot.
        !Number.isSafeInteger(receipt.ledger_version) ||
        receipt.ledger_version < operation.batches.length ||
        !validTimestamp(receipt.snapshot_updated_at) ||
        !Array.isArray(receipt.inserted_batch_ids) ||
        receipt.inserted_batch_ids.length !== operation.batches.length ||
        receipt.inserted_batch_ids.some((id, index) =>
          canonicalUuid(id) !== canonicalUuid(operation.batches[index]?.batch_id)))
      throw new Error('AINE_QUEUE_BAD_RECEIPT: el recibo no corresponde al commit enviado.');
    return;
  }
  if (canonicalUuid(receipt.reset_id) !== canonicalUuid(operation.id) ||
      receipt.previous_account_epoch !== operation.accountEpoch ||
      receipt.account_epoch !== operation.accountEpoch + 1 ||
      !Number.isSafeInteger(receipt.ledger_version) || receipt.ledger_version < 0)
    throw new Error('AINE_QUEUE_BAD_RECEIPT: el recibo no corresponde al reset enviado.');
}

/**
 * Envía, en orden, operaciones previamente persistidas. Si falla red,
 * cambia la sesión, llega un recibo no verificable o falla IndexedDB,
 * se detiene y conserva la operación pendiente para replay idempotente.
 * Con onlyOperationId se envía solo esa operación: el coordinador
 * comprueba que no hay sufijo en cola antes de rebasar, pero otra
 * pestaña puede encolar entre la comprobación y el drenado, y ese
 * sufijo nació con CAS/snapshot anteriores al merge. Drenarlo junto
 * al reemplazo podría sobrescribir con estado viejo.
 * @param {{queue: any, syncClient: any, userId: string,
 *   onlyOperationId?: string|null}} args
 */
export async function drainLedgerQueue({ queue, syncClient, userId,
  onlyOperationId = null }) {
  userId = canonicalUuid(userId);
  if (userId === null)
    throw new Error('AINE_QUEUE_INVALID_USER: userId inválido.');
  if (onlyOperationId !== null) {
    onlyOperationId = canonicalUuid(onlyOperationId);
    if (onlyOperationId === null)
      throw new Error('AINE_QUEUE_INVALID_OPERATION: onlyOperationId debe ser un UUID.');
  }
  if (!queue || typeof queue.list !== 'function' ||
      typeof queue.acknowledge !== 'function' || typeof queue.get !== 'function')
    throw new Error('AINE_QUEUE_INVALID_ADAPTER: falta el adaptador de cola.');
  if (!syncClient?.ledger?.commit || !syncClient?.ledger?.reset)
    throw new Error('AINE_QUEUE_INVALID_ADAPTER: falta el adaptador ledger.');

  assertActiveAccount(syncClient, userId);
  const listed = await queue.list(userId);
  const pending = onlyOperationId === null ? listed
    : listed.filter(operation => canonicalUuid(operation?.id) === onlyOperationId);
  const completed = [];

  for (const operation of pending) {
    if (!operation || canonicalUuid(operation.userId) !== userId || canonicalUuid(operation.id) === null)
      throw new Error('AINE_QUEUE_ACCOUNT_MISMATCH: operación de otra cuenta.');
    assertActiveAccount(syncClient, userId);

    let receipt;
    if (operation.kind === 'commit') {
      receipt = await syncClient.ledger.commit({
        commitId: canonicalUuid(operation.id),
        expectedAccountEpoch: operation.accountEpoch,
        expectedSnapshotVersion: operation.expectedSnapshotVersion,
        snapshot: operation.snapshot,
        batches: operation.batches,
      });
    } else if (operation.kind === 'reset') {
      if (!Number.isSafeInteger(operation.accountEpoch + 1))
        throw new Error('AINE_QUEUE_EPOCH_OVERFLOW: no se puede validar el reset.');
      receipt = await syncClient.ledger.reset(canonicalUuid(operation.id), operation.accountEpoch);
    } else {
      throw new Error('AINE_QUEUE_INVALID_OPERATION: tipo desconocido.');
    }

    assertReceipt(receipt, operation);
    // La sesión puede haber cambiado mientras esperaba la respuesta.
    assertActiveAccount(syncClient, userId);

    const acknowledged = await queue.acknowledge(canonicalUuid(operation.id), userId);
    if (!acknowledged) {
      // Otra pestaña puede haber recibido el mismo recibo y confirmado
      // antes que esta: get() devuelve también filas terminales, así
      // que solo inspect() distingue confirmed (benigno) de pending o
      // superseded (la confirmación no se aplicó a esta operación).
      const after = typeof queue.inspect === 'function'
        ? await queue.inspect(canonicalUuid(operation.id), userId)
        : null;
      if (after?.state !== 'confirmed')
        throw new Error('AINE_QUEUE_ACK_FAILED: el recibo llegó, pero la cola no pudo confirmarlo.');
    }
    completed.push({ id: canonicalUuid(operation.id), kind: operation.kind,
      replayed: receipt.replayed, receipt });
  }
  return completed;
}
