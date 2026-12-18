// Lectura ledger coherente y paginada. No descifra ni fusiona snapshots:
// devuelve una captura remota completa o falla sin exponer páginas parciales.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const canonicalUuid = value =>
  typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null;

// Date.parse normaliza fechas imposibles (30 de febrero -> 2 de
// marzo, 24:00 -> día siguiente) y acepta desplazamientos que
// PostgreSQL rechaza (más allá de ±15:59) y fracciones de más de
// 6 dígitos (timestamptz es microsegundo): sin validar componentes,
// una marca corrupta pasaría como la marca CAS legacy del snapshot.
function validTimestamp(value) {
  if (typeof value !== 'string') return false;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d{1,6})?(Z|[+-]\d{2}:?\d{2})$/.exec(value);
  if (!m || !Number.isFinite(Date.parse(value))) return false;
  const [year, month, day, hour, minute, second] = m.slice(1, 7).map(Number);
  // PostgreSQL no tiene año cero: 0000 no es una marca que emita.
  if (year < 1 || hour > 23 || minute > 59 || second > 59) return false;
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

function assertSession(syncClient, userId) {
  if (canonicalUuid(syncClient?.session?.user?.id) !== canonicalUuid(userId))
    throw new Error('AINE_QUEUE_SESSION_CHANGED: la sesión cambió durante la lectura ledger.');
}

function assertPage(page, { epoch = null, throughSeq = null, afterSeq = 0, baseSeq = 0, limit }) {
  if (!page || typeof page !== 'object' || Array.isArray(page) || page.ok !== true)
    throw new Error('AINE_LEDGER_READ_INVALID: respuesta de lectura inválida.');
  if (!Number.isSafeInteger(page.account_epoch) || page.account_epoch < 1 ||
      (epoch !== null && page.account_epoch !== epoch))
    throw new Error('AINE_EPOCH_CHANGED: la lectura cambió de epoch.');
  if (throughSeq !== null && page.through_seq !== throughSeq)
    throw new Error('AINE_LEDGER_CURSOR_CHANGED: cambió el límite de lectura.');
  if (!Number.isSafeInteger(page.through_seq) || page.through_seq < 0 ||
      !Number.isSafeInteger(page.next_after_seq) ||
      page.next_after_seq < afterSeq || page.next_after_seq > page.through_seq ||
      typeof page.has_more !== 'boolean' ||
      !Array.isArray(page.batches) || page.batches.length > limit)
    throw new Error('AINE_LEDGER_READ_INVALID: cursor o página inválidos.');
  // seq es monotónico entre epochs y reset borra los batches del
  // anterior: el primer batch del epoch es epoch_base_seq + 1, no 1.
  let previous = Math.max(afterSeq, baseSeq);
  for (const batch of page.batches) {
    if (!batch || typeof batch !== 'object' || Array.isArray(batch) ||
        typeof batch.batch_id !== 'string' || !UUID.test(batch.batch_id) ||
        !Number.isSafeInteger(batch.seq) || batch.seq !== previous + 1 ||
        batch.seq > page.through_seq ||
        !batch.payload || typeof batch.payload !== 'object')
      throw new Error('AINE_LEDGER_READ_INVALID: lote o secuencia inválidos.');
    previous = batch.seq;
  }
  // El cursor solo puede avanzar hasta el último lote devuelto (o
  // quedarse en la base si la página viene vacía): una página vacía
  // que salta a through_seq declararía completa una lectura a la
  // que le faltan lotes y perdería tombstones en silencio.
  if (page.next_after_seq !== previous)
    throw new Error('AINE_LEDGER_READ_INVALID: el cursor no coincide con el último lote.');
  if (page.has_more && (page.next_after_seq <= afterSeq || page.batches.length === 0))
    throw new Error('AINE_LEDGER_READ_INVALID: la paginación no avanza.');
  // Sin has_more la lectura debe haber llegado a through_seq: si no,
  // faltan lotes y devolverla como completa perdería tombstones.
  if (!page.has_more && page.next_after_seq !== page.through_seq)
    throw new Error('AINE_LEDGER_READ_INVALID: lectura incompleta.');
}

/**
 * Read a snapshot and all batch pages under one account epoch/through_seq.
 * The accumulated pages are returned only after the final cursor is verified.
 * @param {{syncClient:any,userId:string,expectedAccountEpoch?:number|null,limit?:number,maxPages?:number,maxBatches?:number}} options
 */
export async function readLedgerConsistent(options) {
  const {
    syncClient, userId, expectedAccountEpoch = null,
    limit = 100, maxPages = 1000, maxBatches = 100000,
  } = options || {};
  if (typeof userId !== 'string' || !UUID.test(userId))
    throw new TypeError('userId debe ser un UUID.');
  if (!syncClient?.ledger?.read)
    throw new TypeError('Falta el adaptador ledger.read.');
  if (expectedAccountEpoch !== null &&
      (!Number.isSafeInteger(expectedAccountEpoch) || expectedAccountEpoch < 1))
    throw new TypeError('Epoch esperado inválido.');
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 200 ||
      !Number.isSafeInteger(maxPages) || maxPages < 1 ||
      !Number.isSafeInteger(maxBatches) || maxBatches < 0)
    throw new TypeError('Límites de lectura inválidos.');

  assertSession(syncClient, userId);
  const first = await syncClient.ledger.read({
    expectedAccountEpoch, afterSeq: 0, throughSeq: null, limit,
  });
  assertSession(syncClient, userId);
  if (!Number.isSafeInteger(first?.epoch_base_seq) || first.epoch_base_seq < 0 ||
      !Number.isSafeInteger(first?.through_seq) ||
      first.epoch_base_seq > first.through_seq)
    throw new Error('AINE_LEDGER_READ_INVALID: base de seq del epoch inválida.');
  const epochBaseSeq = first.epoch_base_seq;
  assertPage(first, { epoch: expectedAccountEpoch, afterSeq: 0, baseSeq: epochBaseSeq, limit });
  if (!Number.isSafeInteger(first.ledger_version) || first.ledger_version !== first.through_seq ||
      !Object.hasOwn(first, 'snapshot_version') ||
      !Number.isSafeInteger(first.snapshot_version) || first.snapshot_version < 0 ||
      typeof first.snapshot_exists !== 'boolean' ||
      !first.snapshot || typeof first.snapshot !== 'object' ||
      first.snapshot.exists !== first.snapshot_exists ||
      (first.snapshot_exists
        ? (!first.snapshot.data || typeof first.snapshot.data !== 'object' ||
           Array.isArray(first.snapshot.data) ||
           !validTimestamp(first.snapshot.updated_at))
        : first.snapshot.data !== null || first.snapshot.updated_at !== null))
    throw new Error('AINE_LEDGER_READ_INVALID: snapshot o versión inválidos.');

  const epoch = first.account_epoch;
  const throughSeq = first.through_seq;
  const batches = first.batches.map(batch => ({ ...batch, batch_id: batch.batch_id.toLowerCase() }));
  if (batches.length > maxBatches)
    throw new Error('AINE_LEDGER_READ_LIMIT: se superó el máximo de lotes.');
  const ids = new Set();
  for (const batch of batches) {
    const id = batch.batch_id.toLowerCase();
    if (ids.has(id))
      throw new Error('AINE_LEDGER_READ_INVALID: batch_id duplicado en la lectura.');
    ids.add(id);
  }
  let afterSeq = first.next_after_seq;
  let hasMore = first.has_more;
  let pages = 1;

  while (hasMore) {
    if (pages >= maxPages)
      throw new Error('AINE_LEDGER_READ_LIMIT: se superó el máximo de páginas.');
    if (batches.length >= maxBatches)
      throw new Error('AINE_LEDGER_READ_LIMIT: se superó el máximo de lotes.');
    assertSession(syncClient, userId);
    const page = await syncClient.ledger.read({
      expectedAccountEpoch: epoch, afterSeq, throughSeq, limit,
    });
    assertSession(syncClient, userId);
    assertPage(page, { epoch, throughSeq, afterSeq, baseSeq: epochBaseSeq, limit });
    for (const batch of page.batches) {
      const id = batch.batch_id.toLowerCase();
      if (ids.has(id))
        throw new Error('AINE_LEDGER_READ_INVALID: batch_id duplicado en la lectura.');
      ids.add(id);
      batches.push({ ...batch, batch_id: id });
      if (batches.length > maxBatches)
        throw new Error('AINE_LEDGER_READ_LIMIT: se superó el máximo de lotes.');
    }
    afterSeq = page.next_after_seq;
    hasMore = page.has_more;
    pages++;
  }

  return {
    accountEpoch: epoch,
    ledgerVersion: first.ledger_version,
    snapshotVersion: first.snapshot_version,
    snapshotExists: first.snapshot_exists,
    snapshot: first.snapshot,
    throughSeq,
    epochBaseSeq,
    batches,
    pages,
  };
}
