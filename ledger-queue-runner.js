// Reproduce operaciones durables exactamente como se persistieron.
// No crea IDs, no cifra, no reinterpreta payloads y no descarta errores.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function assertActiveAccount(syncClient, userId) {
  if (syncClient?.session?.user?.id !== userId)
    throw new Error('AINE_QUEUE_SESSION_CHANGED: la sesión activa no corresponde a la operación.');
}

function assertReceipt(receipt, operation) {
  if (!receipt || receipt.ok !== true || typeof receipt.replayed !== 'boolean')
    throw new Error('AINE_QUEUE_BAD_RECEIPT: el servidor no confirmó la operación.');
  if (operation.kind === 'commit') {
    // IDs/epoch correctos no bastan: snapshot_version es la siguiente
    // base CAS y debe ser exactamente expected+1, como exige también
    // el coordinador. Confirmar con otra versión ocultaría un recibo
    // de otra operación o una respuesta corrupta.
    if (receipt.commit_id !== operation.id ||
        receipt.account_epoch !== operation.accountEpoch ||
        receipt.snapshot_version !== operation.expectedSnapshotVersion + 1 ||
        !Number.isSafeInteger(receipt.ledger_version) || receipt.ledger_version < 0)
      throw new Error('AINE_QUEUE_BAD_RECEIPT: el recibo no corresponde al commit enviado.');
    return;
  }
  if (receipt.reset_id !== operation.id ||
      receipt.previous_account_epoch !== operation.accountEpoch ||
      receipt.account_epoch !== operation.accountEpoch + 1 ||
      !Number.isSafeInteger(receipt.ledger_version) || receipt.ledger_version < 0)
    throw new Error('AINE_QUEUE_BAD_RECEIPT: el recibo no corresponde al reset enviado.');
}

/**
 * Envía, en orden, operaciones previamente persistidas. Si falla red,
 * cambia la sesión, llega un recibo no verificable o falla IndexedDB,
 * se detiene y conserva la operación pendiente para replay idempotente.
 * @param {{queue: any, syncClient: any, userId: string}} args
 */
export async function drainLedgerQueue({ queue, syncClient, userId }) {
  if (typeof userId !== 'string' || !UUID.test(userId))
    throw new Error('AINE_QUEUE_INVALID_USER: userId inválido.');
  if (!queue || typeof queue.list !== 'function' ||
      typeof queue.acknowledge !== 'function' || typeof queue.get !== 'function')
    throw new Error('AINE_QUEUE_INVALID_ADAPTER: falta el adaptador de cola.');
  if (!syncClient?.ledger?.commit || !syncClient?.ledger?.reset)
    throw new Error('AINE_QUEUE_INVALID_ADAPTER: falta el adaptador ledger.');

  assertActiveAccount(syncClient, userId);
  const pending = await queue.list(userId);
  const completed = [];

  for (const operation of pending) {
    if (!operation || operation.userId !== userId)
      throw new Error('AINE_QUEUE_ACCOUNT_MISMATCH: operación de otra cuenta.');
    assertActiveAccount(syncClient, userId);

    let receipt;
    if (operation.kind === 'commit') {
      receipt = await syncClient.ledger.commit({
        commitId: operation.id,
        expectedAccountEpoch: operation.accountEpoch,
        expectedSnapshotVersion: operation.expectedSnapshotVersion,
        snapshot: operation.snapshot,
        batches: operation.batches,
      });
    } else if (operation.kind === 'reset') {
      if (!Number.isSafeInteger(operation.accountEpoch + 1))
        throw new Error('AINE_QUEUE_EPOCH_OVERFLOW: no se puede validar el reset.');
      receipt = await syncClient.ledger.reset(operation.id, operation.accountEpoch);
    } else {
      throw new Error('AINE_QUEUE_INVALID_OPERATION: tipo desconocido.');
    }

    assertReceipt(receipt, operation);
    // La sesión puede haber cambiado mientras esperaba la respuesta.
    assertActiveAccount(syncClient, userId);

    const acknowledged = await queue.acknowledge(operation.id, userId);
    if (!acknowledged) {
      // Otra pestaña puede haber recibido el mismo recibo y confirmado
      // antes que esta: get() devuelve también filas terminales, así
      // que solo inspect() distingue confirmed (benigno) de pending o
      // superseded (la confirmación no se aplicó a esta operación).
      const after = typeof queue.inspect === 'function'
        ? await queue.inspect(operation.id, userId)
        : null;
      if (after?.state !== 'confirmed')
        throw new Error('AINE_QUEUE_ACK_FAILED: el recibo llegó, pero la cola no pudo confirmarlo.');
    }
    completed.push({ id: operation.id, kind: operation.kind,
      replayed: receipt.replayed, receipt });
  }
  return completed;
}
