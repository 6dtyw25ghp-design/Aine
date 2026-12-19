// Coordinador de reconciliación ledger (Fase D). Aislado: no se conecta
// a la UI, no activa el ledger y no sustituye la ruta legacy. Una
// pasada hace, en orden: replay exacto para recuperar un recibo
// desconocido, lectura remota coherente, merge sin publicar conflictos
// y rebase durable (supersesión) antes de enviar. Cada transición es
// idempotente: cerrar la pestaña o perder la red deja la operación
// pending/superseded en la cola y la siguiente pasada la retoma.
import { decryptLedgerBatch, normalizeLedgerTombstones } from '../crypto.js';
import { enqueueLedgerCommit } from './ledger-commit.js';
import { postgresJsonbTextBytes } from './ledger-batches.js';
import { readLedgerConsistent } from './ledger-read.js';
import { drainLedgerQueue } from './ledger-queue-runner.js';
import { SCHEMA_VERSION, assertInvariants, emptyState, mergeStates,
  normalizeStateWithReport } from '../model.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const canonicalUuid = value =>
  typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null;

function assertSession(syncClient, userId) {
  if (canonicalUuid(syncClient?.session?.user?.id) !== canonicalUuid(userId))
    throw new Error('AINE_QUEUE_SESSION_CHANGED: la sesión activa no corresponde a la operación.');
}

// PostgREST devuelve el mensaje SQL como message y el SQLSTATE como
// code (P0001); otros adaptadores pueden poner el token en code/hint.
// Solo se clasifica el token exacto, nunca un substring libre.
function errorToken(error) {
  for (const value of [error?.message, error?.code, error?.hint]) {
    if (typeof value === 'string' && /^AINE_[A-Z_]+$/.test(value.trim()))
      return value.trim();
  }
  return null;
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

function assertCommitReceipt(receipt, operation) {
  // IDs correctos no bastan: las versiones del recibo son la base CAS
  // siguiente y deben ser exactamente las que la RPC garantiza.
  if (!receipt || receipt.ok !== true || typeof receipt.replayed !== 'boolean' ||
      canonicalUuid(receipt.commit_id) !== canonicalUuid(operation.id) ||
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
}

// Tokens RPC permanentes: reenviar la misma operación dará siempre
// el mismo rechazo (ID reutilizado, payload sobre límite, cuenta sin
// provisioning, contador agotado, invariante rota). Lanzarlos en cada
// pasada deja la operación pending sin salida; piden decisión con la
// operación conservada. Red, sesión y conflicto siguen reintentables.
const PERMANENT_RPC_REASONS = {
  AINE_COMMIT_ID_REUSED: 'commit-id-reused',
  AINE_BATCH_ID_REUSED: 'batch-id-reused',
  AINE_BATCH_ALREADY_COMMITTED: 'batch-already-committed',
  AINE_PAYLOAD_TOO_LARGE: 'payload-too-large',
  AINE_INVALID_COMMIT: 'invalid-operation',
  AINE_INVALID_SNAPSHOT: 'invalid-operation',
  AINE_INVALID_BATCHES: 'invalid-operation',
  AINE_SYNC_NOT_PROVISIONED: 'not-provisioned',
  AINE_COUNTER_OVERFLOW: 'counter-overflow',
  AINE_SYNC_INVARIANT_BROKEN: 'sync-invariant-broken',
};
function permanentDecision(error, operationId, replacementId = null) {
  const token = errorToken(error);
  const reason = token ? PERMANENT_RPC_REASONS[token] : null;
  if (!reason) return null;
  return { status: 'needs-decision', reason, token, operationId,
    ...(replacementId ? { replacementId } : {}) };
}

// PostgreSQL jsonb rechaza \u0000 y surrogados sueltos en claves y
// valores: la cola durable ya los rechaza antes de persistir, así
// que un snapshot codificado con ese texto (nota local con E2E off,
// sobre corrupto) lanzaría el mismo error en cada pasada.
function jsonbTextRejected(value, depth = 0) {
  if (depth > 100) return true;
  if (typeof value === 'string') {
    for (let i = 0; i < value.length; i++) {
      const code = value.charCodeAt(i);
      if (code === 0) return true;
      if (code >= 0xd800 && code <= 0xdbff) {
        const next = value.charCodeAt(i + 1);
        if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
        i++;
      } else if (code >= 0xdc00 && code <= 0xdfff) return true;
    }
    return false;
  }
  if (Array.isArray(value))
    return value.some(item => jsonbTextRejected(item, depth + 1));
  if (value && typeof value === 'object')
    return Object.entries(value).some(([key, item]) =>
      jsonbTextRejected(key, depth + 1) || jsonbTextRejected(item, depth + 1));
  return false;
}

function droppedCount(report) {
  return Object.values(report?.dropped || {}).reduce((sum, n) => sum + (n || 0), 0);
}

function normalizeOrBlock(raw, label) {
  const { state, report } = normalizeStateWithReport(raw);
  if (droppedCount(report) > 0 || (report.oversized || []).length > 0) {
    const error = /** @type {Error & {code?: string}} */ (
      new Error(`AINE_LEDGER_STATE_INVALID: el estado ${label} no se puede normalizar sin perder filas.`));
    error.code = 'AINE_LEDGER_STATE_INVALID';
    throw error;
  }
  return state;
}

/**
 * Reconcilia un commit pending. Devuelve un estado explícito; solo
 * lanza ante resultado remoto indeterminado (red, sesión, recibo
 * inválido, IndexedDB), conservando siempre la operación en cola.
 *
 * captureLocal() debe devolver {state, revision}; si la revisión
 * cambia durante la lectura/merge, la captura se descarta
 * (stale-local) y el caller vuelve a llamar con el estado nuevo.
 * persistBackups({localState, remoteState, operationId, remote})
 * debe guardar copias durables de ambos lados antes de publicar o de
 * pedir decisión; si falla, no se crea reemplazo.
 *
 * @param {{queue:any, syncClient:any, userId:string, operationId:string,
 *   session:any, e2eMode?:'on'|'off', captureLocal:() => ({state:any, revision:any}|Promise<{state:any, revision:any}>),
 *   decodeSnapshot:(envelope:any) => (any|Promise<any>),
 *   encodeSnapshot:(state:any) => (any|Promise<any>),
 *   persistBackups:(backup:any) => (any|Promise<any>),
 *   createId:() => (string|Promise<string>), createdAt?:number,
 *   readOptions?:object, limits?:object}} options
 */
export async function reconcileLedgerCommit(options) {
  let {
    queue, syncClient, userId, operationId, session, e2eMode = 'on', captureLocal,
    decodeSnapshot, encodeSnapshot, persistBackups, createId,
    createdAt = Date.now(), readOptions = {}, limits,
  } = options || {};
  userId = canonicalUuid(userId);
  operationId = canonicalUuid(operationId);
  if (userId === null || operationId === null)
    throw new TypeError('userId y operationId deben ser UUID.');
  if (!queue?.inspect || !queue?.list || !queue?.acknowledge || !queue?.get ||
      !queue?.enqueue || !queue?.enqueueReplacement)
    throw new TypeError('Falta el adaptador de cola ledger durable.');
  if (!syncClient?.ledger?.commit || !syncClient?.ledger?.read)
    throw new TypeError('Falta el adaptador ledger commit/read.');
  for (const [name, fn] of Object.entries({ captureLocal, decodeSnapshot,
    encodeSnapshot, persistBackups, createId }))
    if (typeof fn !== 'function') throw new TypeError(`Falta ${name}.`);
  if (!Number.isSafeInteger(createdAt) || createdAt < 0)
    throw new TypeError('Fecha de operación inválida.');
  if (e2eMode !== 'on' && e2eMode !== 'off')
    throw new TypeError('Modo E2E inválido: debe ser on u off.');
  if (e2eMode === 'off' && session != null)
    throw new TypeError('Modo E2E contradictorio: off no admite sesión cifrada.');

  assertSession(syncClient, userId);
  const inspected = await queue.inspect(operationId, userId);
  if (!inspected) return { status: 'not-found', operationId };
  const operation = { ...inspected.operation, id: canonicalUuid(inspected.operation.id),
    userId: canonicalUuid(inspected.operation.userId) };
  if (operation.kind !== 'commit' || canonicalUuid(operation.userId) !== userId)
    throw new Error('AINE_QUEUE_ACCOUNT_MISMATCH: la operación no es un commit de esta cuenta.');

  // Sufijo en cola: operaciones pending ajenas a esta cadena nacieron
  // con CAS/snapshots anteriores. Rebasar solo la cabeza y drenar el
  // resto podría sobrescribir con estado viejo; se bloquea automático.
  const pendingIds = (await queue.list(userId)).map(op => canonicalUuid(op.id));
  const allowedPending = inspected.state === 'pending' ? operationId : null;
  if (pendingIds.some(id => id !== allowedPending &&
      !(inspected.state === 'superseded' && id === canonicalUuid(inspected.supersededBy)))) {
    // Si el descendiente vivo no es el hijo directo, la cadena se
    // resuelve abajo; aquí solo se acepta un único pending en total.
    if (!(inspected.state === 'superseded' && pendingIds.length === 1))
      return { status: 'needs-decision', reason: 'queue-suffix',
        operationId, pendingIds };
  }

  // Recuperación tras cierre: si ya hay reemplazo durable, se sigue la
  // cadena hasta el descendiente vivo y se drena ese, nunca el padre.
  if (inspected.state === 'confirmed')
    return { status: 'completed', operationId, replayed: true, recovered: true };
  // Seguir la cadena hasta el descendiente vivo y drenar ese, nunca
  // el padre. Se usa al recuperar tras cierre y cuando otra pestaña
  // ganó la supersesión entre nuestro merge y el enqueue atómico:
  // el perdedor no crea un segundo hijo ni muere con parent-invalid.
  const followSuperseded = async start => {
    let cursor = start;
    const seen = new Set([operationId]);
    while (cursor.state === 'superseded') {
      const nextId = canonicalUuid(cursor.supersededBy);
      if (!nextId || seen.has(nextId))
        throw new Error('AINE_QUEUE_SUPERSESSION_CORRUPT: cadena de reemplazos inválida.');
      seen.add(nextId);
      cursor = await queue.inspect(nextId, userId);
      if (!cursor)
        throw new Error('AINE_QUEUE_SUPERSESSION_CORRUPT: falta el reemplazo durable.');
    }
    if (cursor.state === 'confirmed')
      return { status: 'rebased-completed', operationId,
        replacementId: canonicalUuid(cursor.operation.id), replayed: true, recovered: true };
    if (cursor.state !== 'pending')
      throw new Error(`AINE_QUEUE_STATE_UNKNOWN: estado ${cursor.state}.`);
    let completed;
    try {
      completed = await drainLedgerQueue({ queue, syncClient, userId,
        onlyOperationId: canonicalUuid(cursor.operation.id) });
    } catch (error) {
      if (errorToken(error) === 'AINE_SNAPSHOT_CONFLICT')
        return { status: 'rebased-conflict', operationId,
          replacementId: canonicalUuid(cursor.operation.id), recovered: true };
      if (errorToken(error) === 'AINE_EPOCH_CHANGED')
        return { status: 'needs-decision', reason: 'epoch-changed',
          operationId, replacementId: canonicalUuid(cursor.operation.id), recovered: true };
      const permanent = permanentDecision(error, operationId,
        canonicalUuid(cursor.operation.id));
      if (permanent) return { ...permanent, recovered: true };
      error.replacementId = canonicalUuid(cursor.operation.id);
      throw error;
    }
    const done = completed.find(item => canonicalUuid(item.id) === canonicalUuid(cursor.operation.id));
    if (!done) {
      const after = await queue.inspect(canonicalUuid(cursor.operation.id), userId);
      if (after?.state !== 'confirmed')
        throw new Error('AINE_QUEUE_ACK_FAILED: el reemplazo no se confirmó al drenar.');
      return { status: 'rebased-completed', operationId,
        replacementId: canonicalUuid(cursor.operation.id), replayed: true, recovered: true };
    }
    assertCommitReceipt(done.receipt, cursor.operation);
    return { status: 'rebased-completed', operationId,
      replacementId: canonicalUuid(cursor.operation.id), receipt: done.receipt,
      replayed: done.replayed, recovered: true };
  };
  if (inspected.state === 'superseded') return followSuperseded(inspected);
  if (inspected.state !== 'pending')
    throw new Error(`AINE_QUEUE_STATE_UNKNOWN: estado ${inspected.state}.`);

  // 1) Replay exacto: la RPC busca el recibo antes que epoch/CAS, así
  // que esto distingue «se aplicó y se perdió la respuesta» de «no se
  // aplicó» sin crear IDs nuevos ni mutar el cuerpo.
  let receipt;
  try {
    assertSession(syncClient, userId);
    receipt = await syncClient.ledger.commit({
      commitId: operation.id,
      expectedAccountEpoch: operation.accountEpoch,
      expectedSnapshotVersion: operation.expectedSnapshotVersion,
      snapshot: operation.snapshot,
      batches: operation.batches,
    });
  } catch (error) {
    const token = errorToken(error);
    if (token === 'AINE_EPOCH_CHANGED')
      return { status: 'needs-decision', reason: 'epoch-changed', operationId };
    const permanent = permanentDecision(error, operationId);
    if (permanent) return permanent;
    if (token !== 'AINE_SNAPSHOT_CONFLICT') throw error;
    receipt = null;
  }
  if (receipt) {
    assertCommitReceipt(receipt, operation);
    assertSession(syncClient, userId);
    if (!await queue.acknowledge(operation.id, userId)) {
      const after = await queue.inspect(operation.id, userId);
      if (after?.state !== 'confirmed')
        throw new Error('AINE_QUEUE_ACK_FAILED: el recibo llegó, pero la cola no pudo confirmarlo.');
    }
    return { status: 'completed', operationId, receipt, replayed: receipt.replayed };
  }

  // 2) Conflicto confirmado (sin recibo aplicado): captura local y
  // lectura remota coherente fijando epoch. Una página fallida o un
  // cambio de epoch descartan la lectura entera.
  const capture = await captureLocal();
  if (!capture || typeof capture !== 'object' || !('state' in capture) ||
      !('revision' in capture))
    throw new TypeError('captureLocal debe devolver {state, revision}.');
  const rawLocalState = capture.state;

  let remote;
  try {
    remote = await readLedgerConsistent({
      syncClient, userId, expectedAccountEpoch: operation.accountEpoch,
      ...readOptions,
    });
  } catch (error) {
    if (errorToken(error) === 'AINE_EPOCH_CHANGED' ||
        /AINE_EPOCH_CHANGED/.test(error?.message || ''))
      return { status: 'needs-decision', reason: 'epoch-changed', operationId };
    // Lectura estructuralmente incoherente o sobre el límite de
    // lotes/páginas: reintentar con las mismas opciones lanzaría lo
    // mismo siempre y no hay captura remota parcial que fusionar sin
    // perder tombstones. Decisión con copia local, padre pending.
    // Cursor cambiado, sesión y red siguen propagándose: son
    // reintentables y no deben disfrazarse de decisión.
    const readReason = /^AINE_LEDGER_READ_INVALID(?=:)/.test(error?.message || '')
      ? 'remote-read-invalid'
      : /^AINE_LEDGER_READ_LIMIT(?=:)/.test(error?.message || '')
        ? 'remote-read-limit' : null;
    if (readReason) {
      assertSession(syncClient, userId);
      const current = await captureLocal();
      if (!current || current.revision !== capture.revision)
        return { status: 'stale-local', operationId, remote: null };
      await persistBackups({ localState: rawLocalState, remoteState: null,
        operationId, remote: null });
      return { status: 'needs-decision', reason: readReason, operationId,
        localState: rawLocalState, remoteState: null, remote: null };
    }
    throw error;
  }
  assertSession(syncClient, userId);
  const remoteMeta = {
    accountEpoch: remote.accountEpoch,
    snapshotVersion: remote.snapshotVersion,
    snapshotExists: remote.snapshotExists,
    ledgerVersion: remote.ledgerVersion,
  };
  // Una decisión también se apoya en la captura local: si la persona
  // editó durante lectura/descifrado/merge, devolver needs-decision
  // con ese localState obsoleto permitiría aplicar la elección sobre
  // datos ya superados. La captura se descarta igual que al publicar.
  const staleLocal = async () => {
    const current = await captureLocal();
    return !current || current.revision !== capture.revision
      ? { status: 'stale-local', operationId, remote: remoteMeta }
      : null;
  };

  let decoded = null;
  if (remote.snapshotExists) {
    try {
      decoded = await decodeSnapshot(remote.snapshot.data);
    } catch (error) {
      // Snapshot corrupto o cifrado con otra frase: lanzar el mismo
      // error en cada pasada no deja salida. Decisión con copias del
      // sobre exacto y del local capturado, sin publicar nada.
      assertSession(syncClient, userId);
      const stale = await staleLocal();
      if (stale) return stale;
      await persistBackups({ localState: rawLocalState,
        remoteState: remote.snapshot.data, operationId, remote: remoteMeta });
      return { status: 'needs-decision', reason: 'remote-snapshot-undecodable',
        operationId, localState: rawLocalState,
        remoteState: remote.snapshot.data, remote: remoteMeta };
    }
  }
  assertSession(syncClient, userId);

  // El estado local tampoco se fusiona a ciegas: normalizeState
  // devuelve tal cual un schema futuro y descarta filas inválidas, y
  // un no-objeto se convertiría en estado vacío. Publicar cualquiera
  // de esos merges perdería datos locales; lanzar el mismo error en
  // cada pasada tampoco deja salida. Decisión con copias exactas de
  // ambos lados, revalidando que la captura siga vigente.
  const localDecision = async (reason, extra = {}) => {
    const stale = await staleLocal();
    if (stale) return stale;
    await persistBackups({ localState: rawLocalState, remoteState: decoded,
      operationId, remote: remoteMeta });
    return { status: 'needs-decision', reason, operationId,
      localState: rawLocalState, remoteState: decoded, remote: remoteMeta, ...extra };
  };
  if (!rawLocalState || typeof rawLocalState !== 'object' || Array.isArray(rawLocalState))
    return localDecision('local-state-invalid',
      { report: { dropped: {}, oversized: [] } });
  if (Number(rawLocalState.schemaVersion) > SCHEMA_VERSION ||
      Number(rawLocalState.version) > SCHEMA_VERSION)
    return localDecision('local-schema-newer');
  let localState;
  try {
    localState = normalizeOrBlock(rawLocalState, 'local');
  } catch (error) {
    if (error?.code !== 'AINE_LEDGER_STATE_INVALID') throw error;
    return localDecision('local-state-invalid',
      { report: normalizeStateWithReport(rawLocalState).report });
  }
  // El modelo conserva tombstones que el contrato ledger rechaza
  // (p. ej. id >512): fusionarlos lanzaría al preparar batches en
  // cada pasada. Decisión con copias, sin descartarlos en silencio.
  try { normalizeLedgerTombstones(localState.tombstones || []); }
  catch { return localDecision('local-tombstones-invalid'); }

  // Snapshot borrado tras una versión ya publicada (legacy DELETE en
  // el mismo epoch): resucitar el local sería una decisión, no un
  // merge. Solo el arranque (versión 0, sin batches) fusiona con vacío.
  if (!remote.snapshotExists && (remote.snapshotVersion > 0 || remote.batches.length > 0)) {
    const stale = await staleLocal();
    if (stale) return stale;
    await persistBackups({ localState, remoteState: null, operationId, remote: remoteMeta });
    return { status: 'needs-decision', reason: 'snapshot-deleted',
      operationId, remote: remoteMeta };
  }

  // Un snapshot remoto que esta versión no puede interpretar sin
  // perder datos no se fusiona: normalizeState devuelve tal cual el
  // estado de un schema futuro (mergeStates publicaría la degradación
  // perdiendo colecciones nuevas) y descarta filas inválidas. Ambos
  // casos piden decisión con copias del remoto exacto, en vez de
  // publicar degradado o lanzar el mismo error en cada pasada.
  const remoteDecision = async (reason, extra = {}) => {
    const stale = await staleLocal();
    if (stale) return stale;
    await persistBackups({ localState, remoteState: decoded, operationId, remote: remoteMeta });
    return { status: 'needs-decision', reason, operationId,
      localState, remoteState: decoded, remote: remoteMeta, ...extra };
  };
  if (remote.snapshotExists &&
      (!decoded || typeof decoded !== 'object' || Array.isArray(decoded)))
    return remoteDecision('remote-state-invalid',
      { report: { dropped: {}, oversized: [] } });
  if (Number(decoded?.schemaVersion) > SCHEMA_VERSION ||
      Number(decoded?.version) > SCHEMA_VERSION)
    return remoteDecision('remote-schema-newer');
  let remoteState;
  if (!remote.snapshotExists) {
    remoteState = emptyState();
  } else {
    try {
      remoteState = normalizeOrBlock(decoded, 'remoto');
    } catch (error) {
      if (error?.code !== 'AINE_LEDGER_STATE_INVALID') throw error;
      return remoteDecision('remote-state-invalid',
        { report: normalizeStateWithReport(decoded).report });
    }
  }

  // Tombstones publicados en batches: se descifran con contexto
  // exacto y se unen a los del snapshot antes de fusionar. Así un
  // snapshot legacy que no los materializó no resucita filas, y el
  // delta del rebase no los republica.
  const batchTombstones = [];
  for (const batch of remote.batches) {
    // Sin fallback entre formatos: off exige el array en claro del
    // contrato y on exige el sobre cifrado con contexto exacto. Un
    // cambio de modo con batches del otro formato bloquea, no degrada.
    if (e2eMode === 'off' && !Array.isArray(batch.payload)) {
      // Sobre cifrado con E2E desactivado (cambio de modo en otro
      // aparato): sin sus tombstones no se puede fusionar sin
      // resucitar filas, y lanzar lo mismo en cada pasada no deja
      // salida. Decisión con copias, padre pending, sin degradar.
      assertSession(syncClient, userId);
      const stale = await staleLocal();
      if (stale) return stale;
      await persistBackups({ localState, remoteState, operationId, remote: remoteMeta });
      return { status: 'needs-decision', reason: 'remote-batch-mode-mismatch',
        operationId, batchId: canonicalUuid(batch.batch_id),
        localState, remoteState, remote: remoteMeta };
    }
    let items;
    try {
      items = e2eMode === 'off'
        ? normalizeLedgerTombstones(batch.payload)
        : await decryptLedgerBatch(session, batch.payload, {
            userId, accountEpoch: remote.accountEpoch, batchId: batch.batch_id,
          });
    } catch (error) {
      // Batch corrupto o de otra frase: sin sus tombstones no
      // se puede fusionar sin resucitar filas, y reintentar lanzaría
      // lo mismo siempre. Decisión con copias, padre pending.
      assertSession(syncClient, userId);
      const stale = await staleLocal();
      if (stale) return stale;
      await persistBackups({ localState, remoteState, operationId, remote: remoteMeta });
      return { status: 'needs-decision', reason: 'remote-batch-undecodable',
        operationId, batchId: canonicalUuid(batch.batch_id),
        localState, remoteState, remote: remoteMeta };
    }
    batchTombstones.push(...items);
  }
  assertSession(syncClient, userId);
  // Igual en remoto: un tombstone del snapshot que el modelo conserva
  // pero el ledger rechaza no debe lanzar en cada pasada ni
  // descartarse (resucitaría la fila): decisión con copias.
  let remoteTombstones;
  try {
    remoteTombstones = normalizeLedgerTombstones([
      ...(remoteState.tombstones || []), ...batchTombstones,
    ]);
  } catch {
    const stale = await staleLocal();
    if (stale) return stale;
    await persistBackups({ localState, remoteState, operationId, remote: remoteMeta });
    return { status: 'needs-decision', reason: 'remote-tombstones-invalid',
      operationId, localState, remoteState, remote: remoteMeta };
  }
  if (remoteTombstones.length) remoteState.tombstones = remoteTombstones;
  else delete remoteState.tombstones;

  // La RPC incrementa snapshot_version y el head lo limita a
  // MAX_SAFE_INTEGER: con ese valor remoto no existe rebase que
  // pueda entrar. Se bloquea con copias y decisión explícita en vez
  // de intentar encolar un commit imposible en cada pasada.
  if (remote.snapshotVersion >= Number.MAX_SAFE_INTEGER) {
    const stale = await staleLocal();
    if (stale) return stale;
    await persistBackups({ localState, remoteState, operationId, remote: remoteMeta });
    return { status: 'needs-decision', reason: 'snapshot-version-overflow',
      operationId, localState, remoteState, remote: remoteMeta };
  }

  // 3) Merge: conflictos u oversized nunca publican el provisional.
  const merged = mergeStates(localState, remoteState);
  if (merged.conflicts.length > 0 || merged.oversized.length > 0) {
    const stale = await staleLocal();
    if (stale) return stale;
    await persistBackups({ localState, remoteState, operationId, remote: remoteMeta });
    return { status: 'needs-decision',
      reason: merged.conflicts.length ? 'merge-conflicts' : 'oversized',
      operationId, conflicts: merged.conflicts, oversized: merged.oversized,
      localState, remoteState, remote: remoteMeta };
  }
  const mergedState = normalizeOrBlock(merged.state, 'fusionado');
  const invariantProblems = assertInvariants(mergedState);
  if (invariantProblems.length > 0) {
    const stale = await staleLocal();
    if (stale) return stale;
    await persistBackups({ localState, remoteState, operationId, remote: remoteMeta });
    return { status: 'needs-decision', reason: 'invariants',
      operationId, invariantProblems, localState, remoteState, remote: remoteMeta };
  }

  // La persona pudo editar mientras se leía/fusionaba: la captura ya
  // no representa lo local y no debe sustituirla ni publicarse.
  const recapture = await captureLocal();
  if (!recapture || recapture.revision !== capture.revision)
    return { status: 'stale-local', operationId, remote: remoteMeta };

  await persistBackups({ localState, remoteState, operationId, remote: remoteMeta });
  assertSession(syncClient, userId);
  const snapshot = await encodeSnapshot(mergedState);
  assertSession(syncClient, userId);
  const recapture2 = await captureLocal();
  if (!recapture2 || recapture2.revision !== capture.revision)
    return { status: 'stale-local', operationId, remote: remoteMeta };

  // La cola/RPC rechazan siempre un snapshot >5 MiB medido como
  // jsonb::text: encolarlo dejaría un reemplazo imposible (o, con un
  // adaptador permisivo, publicaría algo que la RPC no acepta). Las
  // copias ya están persistidas; decisión explícita, padre pending.
  let snapshotBytes = null;
  try {
    if (snapshot && typeof snapshot === 'object' && !Array.isArray(snapshot) &&
        !jsonbTextRejected(snapshot))
      snapshotBytes = postgresJsonbTextBytes(snapshot);
  } catch { snapshotBytes = null; }
  if (snapshotBytes === null || snapshotBytes > 5 * 1024 * 1024) {
    const stale = await staleLocal();
    if (stale) return stale;
  }
  if (snapshotBytes === null)
    return { status: 'needs-decision', reason: 'snapshot-invalid',
      operationId, localState, remoteState, remote: remoteMeta };
  if (snapshotBytes > 5 * 1024 * 1024)
    return { status: 'needs-decision', reason: 'snapshot-too-large',
      operationId, localState, remoteState, remote: remoteMeta };

  // 4) Rebase durable antes de red: IDs nuevos, CAS remoto exacto y
  // supersesión atómica. Si el envío falla, el hijo queda pending y
  // la siguiente pasada lo drena (o lo vuelve a rebasar si conflicta).
  let enqueued;
  try {
    enqueued = await enqueueLedgerCommit({
      queue, session, e2eMode, userId, activeUserId: syncClient.session.user.id,
      accountEpoch: remote.accountEpoch,
      expectedSnapshotVersion: remote.snapshotVersion,
      remoteLedgerVersion: remote.ledgerVersion,
      snapshot,
      remoteTombstones,
      mergedTombstones: mergedState.tombstones || [],
      createId, createdAt, supersedesId: operation.id, limits,
      // createId/cifrado de batches son asíncronos: sin esta guarda,
      // una edición o un cambio de sesión durante enqueue persistiría
      // y publicaría un merge ya obsoleto.
      assertStillValid: async () => {
        assertSession(syncClient, userId);
        const current = await captureLocal();
        if (!current || current.revision !== capture.revision) {
          const error = /** @type {Error & {code?: string}} */ (
            new Error('AINE_LEDGER_STALE_LOCAL: el estado local cambió durante enqueue.'));
          error.code = 'AINE_LEDGER_STALE_LOCAL';
          throw error;
        }
      },
    });
  } catch (error) {
    if (error?.code === 'AINE_LEDGER_STALE_LOCAL')
      return { status: 'stale-local', operationId, remote: remoteMeta };
    // Sin seq disponible para los tombstones nuevos no existe rebase
    // publicable: copias ya persistidas y decisión explícita, con el
    // padre pending y sin reemplazo imposible en cola.
    // Batches que no caben en los límites RPC: reintentar prepararía
    // lo mismo siempre. Copias ya persistidas y decisión explícita.
    if (error?.code === 'AINE_LEDGER_BATCH_TOO_LARGE') {
      const stale = await staleLocal();
      if (stale) return stale;
      return { status: 'needs-decision', reason: 'batch-too-large',
        operationId, localState, remoteState, remote: remoteMeta };
    }
    if (error?.code === 'AINE_LEDGER_VERSION_OVERFLOW') {
      const stale = await staleLocal();
      if (stale) return stale;
      return { status: 'needs-decision', reason: 'ledger-version-overflow',
        operationId, localState, remoteState, remote: remoteMeta };
    }
    // Carrera entre pestañas: si el padre ya quedó superseded por el
    // hijo de otro coordinador, seguir esa cadena (sin mergedState
    // propio: lo publicado es el merge ganador, no el nuestro).
    const after = await queue.inspect(operation.id, userId).catch(() => null);
    if (after?.state === 'superseded') return followSuperseded(after);
    if (after?.state === 'confirmed')
      return { status: 'completed', operationId, replayed: true, recovered: true };
    throw error;
  }
  const replacementId = canonicalUuid(enqueued.id);
  let completed;
  try {
    completed = await drainLedgerQueue({ queue, syncClient, userId,
      onlyOperationId: replacementId });
  } catch (error) {
    if (errorToken(error) === 'AINE_SNAPSHOT_CONFLICT')
      return { status: 'rebased-conflict', operationId, replacementId,
        mergedState, localRevision: capture.revision, remote: remoteMeta };
    if (errorToken(error) === 'AINE_EPOCH_CHANGED')
      return { status: 'needs-decision', reason: 'epoch-changed',
        operationId, replacementId, remote: remoteMeta };
    const permanent = permanentDecision(error, operationId, replacementId);
    if (permanent) return { ...permanent, remote: remoteMeta };
    error.replacementId = replacementId;
    throw error;
  }
  const done = completed.find(item => canonicalUuid(item.id) === replacementId);
  if (done) {
    const replacement = await queue.inspect(replacementId, userId);
    assertCommitReceipt(done.receipt, replacement.operation);
  }
  if (!done) {
    const after = await queue.inspect(replacementId, userId);
    if (after?.state !== 'confirmed')
      throw Object.assign(
        new Error('AINE_QUEUE_ACK_FAILED: el reemplazo no se confirmó al drenar.'),
        { replacementId });
    return { status: 'rebased-completed', operationId, replacementId,
      replayed: true, recovered: true, mergedState,
      localRevision: capture.revision, remote: remoteMeta };
  }
  return { status: 'rebased-completed', operationId, replacementId,
    receipt: done.receipt, replayed: done.replayed, mergedState,
    localRevision: capture.revision, remote: remoteMeta };
}
