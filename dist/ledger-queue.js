// Cola durable de operaciones ledger. No realiza peticiones de red:
 // el caller debe persistir antes del envío y eliminar solo tras recibo confirmado.
const DB_NAME = 'aine-ledger-queue-v1';
const DB_VERSION = 3;
const STORE = 'operations';
const MAX_OPERATION_BYTES = 8 * 1024 * 1024;
const MAX_SNAPSHOT_BYTES = 5 * 1024 * 1024;
const MAX_BATCH_ITEM_BYTES = 256 * 1024;
const MAX_BATCH_BYTES = 2 * 1024 * 1024;
// El estado real anida unos pocos niveles; miles agotan la pila al
// validar/medir/serializar según el aparato y jsonb puede rechazarlos
// siempre. Sin tope quedaría una operación durable imposible de
// enviar o de leer en otro dispositivo.
const MAX_JSON_DEPTH = 100;
// La RPC mide octet_length(payload::text): PostgreSQL jsonb::text
// añade espacios tras ':' y ','. Medir JSON compacto aceptaría una
// operación durable que el servidor rechazaría en cada reintento.
const postgresJsonbBytes = value => {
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
    if (depth > MAX_JSON_DEPTH)
      throw new Error('La operación ledger supera la profundidad máxima.');
    if (item === null || typeof item === 'boolean' || typeof item === 'string')
      return JSON.stringify(item);
    if (typeof item === 'number') return postgresNumber(item);
    if (Array.isArray(item))
      return '[' + item.map(child => encode(child, depth + 1)).join(', ') + ']';
    const keys = Object.keys(item).sort();
    return '{' + keys.map(key =>
      JSON.stringify(key) + ': ' + encode(item[key], depth + 1)).join(', ') + '}';
  };
  return new TextEncoder().encode(encode(value)).byteLength;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// PostgreSQL compara UUID sin capitalización: la identidad durable
// también. Las filas legacy en mayúsculas se localizan por su forma
// canónica y nunca crean una segunda operación.
const canonicalUuid = value =>
  typeof value === 'string' && UUID.test(value) ? value.toLowerCase() : null;

const serialize = value => {
  let json;
  try { json = JSON.stringify(value); } catch { throw new Error('La operación ledger no es serializable.'); }
  if (typeof json !== 'string') throw new Error('La operación ledger no es serializable.');
  if (new TextEncoder().encode(json).byteLength > MAX_OPERATION_BYTES)
    throw new Error('La operación ledger supera el límite local de 8 MiB.');
  return json;
};

// PostgreSQL jsonb rechaza \u0000 y surrogados sueltos: persistirlos
// dejaría una operación durable que la RPC rechaza en cada reintento.
function assertJsonbString(value) {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code === 0) throw new Error('La operación ledger contiene texto que jsonb rechaza.');
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = value.charCodeAt(i + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff))
        throw new Error('La operación ledger contiene texto que jsonb rechaza.');
      i++;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      throw new Error('La operación ledger contiene texto que jsonb rechaza.');
    }
  }
}

function assertJsonValue(value, seen = new WeakSet(), depth = 0) {
  if (depth > MAX_JSON_DEPTH)
    throw new Error('La operación ledger supera la profundidad máxima.');
  if (typeof value === 'string') { assertJsonbString(value); return; }
  if (value === null || typeof value === 'boolean') return;
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error('La operación ledger contiene un número no JSON.');
    return;
  }
  if (typeof value !== 'object') throw new Error('La operación ledger contiene un valor no JSON.');
  const proto = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && proto !== Object.prototype && proto !== null)
    throw new Error('La operación ledger solo admite objetos y arrays JSON.');
  if (seen.has(value)) throw new Error('La operación ledger contiene referencias circulares.');
  seen.add(value);
  const keys = Object.keys(value);
  const ownKeys = Reflect.ownKeys(value);
  if (Array.isArray(value)
    ? keys.length !== value.length || ownKeys.length !== keys.length + 1 || !ownKeys.includes('length')
    : ownKeys.length !== keys.length)
    throw new Error('La operación ledger contiene propiedades no JSON.');
  for (const key of Object.keys(value)) {
    assertJsonbString(key);
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value'))
      throw new Error('La operación ledger no admite getters ni setters.');
    assertJsonValue(descriptor.value, seen, depth + 1);
  }
  seen.delete(value);
}

function validateOperation(operation) {
  if (!operation || typeof operation !== 'object' || Array.isArray(operation))
    throw new Error('Operación ledger inválida.');
  assertJsonValue(operation);
  if (!['commit', 'reset'].includes(operation.kind))
    throw new Error('Tipo de operación ledger desconocido.');
  const id = operation.id;
  if (typeof id !== 'string' || !UUID.test(id))
    throw new Error('El ID de operación debe ser un UUID.');
  if (typeof operation.userId !== 'string' || !UUID.test(operation.userId))
    throw new Error('La operación ledger necesita un userId UUID.');
  if (!Number.isSafeInteger(operation.accountEpoch) || operation.accountEpoch < 1)
    throw new Error('Epoch de cuenta inválido.');
  if (!Number.isSafeInteger(operation.createdAt) || operation.createdAt < 0)
    throw new Error('Fecha de operación inválida.');
  if (operation.kind === 'commit') {
    const allowed = ['kind', 'id', 'userId', 'accountEpoch', 'createdAt',
      'expectedSnapshotVersion', 'snapshot', 'batches'];
    if (Object.keys(operation).some(key => !allowed.includes(key)))
      throw new Error('Commit ledger contiene campos no permitidos.');
    if (!Number.isSafeInteger(operation.expectedSnapshotVersion) ||
        operation.expectedSnapshotVersion < 0 ||
        operation.expectedSnapshotVersion >= Number.MAX_SAFE_INTEGER ||
        !Object.hasOwn(operation, 'snapshot') ||
        !operation.snapshot || typeof operation.snapshot !== 'object' || Array.isArray(operation.snapshot) ||
        !Array.isArray(operation.batches) || operation.batches.length > 100)
      throw new Error('Commit ledger incompleto.');
    if (postgresJsonbBytes(operation.snapshot) > MAX_SNAPSHOT_BYTES)
      throw new Error('El snapshot ledger supera el límite RPC de 5 MiB.');
    const batchIds = new Set();
    let batchBytes = 0;
    for (const batch of operation.batches) {
      if (!batch || typeof batch !== 'object' || Array.isArray(batch) ||
          Object.keys(batch).length !== 2 ||
          typeof batch.batch_id !== 'string' || !UUID.test(batch.batch_id) ||
          !Object.hasOwn(batch, 'payload') || !batch.payload || typeof batch.payload !== 'object' ||
          batchIds.has(batch.batch_id.toLowerCase()))
        throw new Error('Lote ledger incompleto o duplicado.');
      const payloadBytes = postgresJsonbBytes(batch.payload);
      if (payloadBytes > MAX_BATCH_ITEM_BYTES)
        throw new Error('Un lote ledger supera el límite RPC de 256 KiB.');
      batchBytes += payloadBytes;
      if (batchBytes > MAX_BATCH_BYTES)
        throw new Error('Los lotes ledger superan el límite RPC de 2 MiB.');
      batchIds.add(batch.batch_id.toLowerCase());
    }
    // La RPC también limita la petición completa ya como jsonb::text,
    // con su envoltorio de contrato, no la operación local compacta.
    const request = {
      contract_version: 1,
      expected_account_epoch: operation.accountEpoch,
      expected_snapshot_version: operation.expectedSnapshotVersion,
      snapshot: operation.snapshot,
      batches: operation.batches,
    };
    if (postgresJsonbBytes(request) > MAX_OPERATION_BYTES)
      throw new Error('La petición ledger supera el límite RPC de 8 MiB.');
  } else if (Object.keys(operation).some(k =>
    !['kind', 'id', 'userId', 'accountEpoch', 'createdAt'].includes(k))) {
    throw new Error('Reset ledger contiene campos no permitidos.');
  } else if (operation.accountEpoch >= Number.MAX_SAFE_INTEGER) {
    // El reset incrementa account_epoch, limitado en el head a
    // MAX_SAFE_INTEGER: persistirlo dejaría una operación imposible.
    throw new Error('Epoch de cuenta inválido.');
  }
  const canonical = JSON.parse(serialize(operation));
  canonical.id = canonical.id.toLowerCase();
  canonical.userId = canonical.userId.toLowerCase();
  if (canonical.kind === 'commit')
    for (const batch of canonical.batches)
      batch.batch_id = batch.batch_id.toLowerCase();
  return serialize(canonical);
}

const ROW_KEYS = new Set(['id', 'userId', 'createdAt', 'kind', 'json',
  'state', 'supersedesId', 'supersededBy', 'confirmedAt', 'seq']);
const ROW_STATES = new Set(['pending', 'superseded', 'confirmed']);

function queueCorrupt(detail = 'la fila persistida no se puede validar.') {
  return new Error(`AINE_QUEUE_CORRUPT: ${detail}`);
}

// Una fila desconocida no es una operación ausente ni un contador a cero:
// si pertenece a la cuenta, cualquier lectura/recuperación debe fallar
// cerrada y conservarla para diagnóstico. Las filas legacy v2 sin
// state/enlaces siguen siendo pending válidas.
function parseStoredRow(row, expectedUserId = null) {
  if (!row || typeof row !== 'object' || Array.isArray(row) ||
      Object.keys(row).some(key => !ROW_KEYS.has(key)) ||
      typeof row.id !== 'string' || !UUID.test(row.id) ||
      typeof row.userId !== 'string' || !UUID.test(row.userId) ||
      (expectedUserId !== null && canonicalUuid(row.userId) !== canonicalUuid(expectedUserId)) ||
      !['commit', 'reset'].includes(row.kind) ||
      !Number.isSafeInteger(row.createdAt) || row.createdAt < 0 ||
      typeof row.json !== 'string')
    throw queueCorrupt();

  let operation;
  try {
    operation = JSON.parse(row.json);
    validateOperation(operation);
  } catch {
    throw queueCorrupt('el cuerpo persistido no es una operación ledger válida.');
  }
  if (canonicalUuid(operation.id) !== canonicalUuid(row.id) ||
      canonicalUuid(operation.userId) !== canonicalUuid(row.userId) ||
      operation.kind !== row.kind || operation.createdAt !== row.createdAt)
    throw queueCorrupt('los metadatos no coinciden con el cuerpo persistido.');

  // seq es el orden causal de encolado por cuenta: createdAt tiene
  // resolución de milisegundo y el ID es aleatorio, así que ordenar
  // por ellos puede enviar un commit antes que aquel del que depende
  // su CAS y bloquear el drenado para siempre. Las filas legacy sin
  // seq son anteriores a cualquiera nueva y ordenan primero.
  const seq = row.seq ?? null;
  if (seq !== null && (!Number.isSafeInteger(seq) || seq < 1))
    throw queueCorrupt('la secuencia de encolado es imposible.');
  const state = row.state ?? 'pending';
  const supersedesId = row.supersedesId == null ? null : canonicalUuid(row.supersedesId);
  const supersededBy = row.supersededBy == null ? null : canonicalUuid(row.supersededBy);
  const confirmedAt = row.confirmedAt ?? null;
  const validLink = value => value === null ||
    (value !== null && value !== canonicalUuid(row.id));
  if (!ROW_STATES.has(state) ||
      (row.supersedesId != null && supersedesId === null) ||
      (row.supersededBy != null && supersededBy === null) ||
      !validLink(supersedesId) ||
      !validLink(supersededBy) ||
      (confirmedAt !== null &&
        (!Number.isSafeInteger(confirmedAt) || confirmedAt < 0)) ||
      (row.kind === 'reset' && (supersedesId !== null || supersededBy !== null)) ||
      (state === 'pending' && (supersededBy !== null || confirmedAt !== null)) ||
      (state === 'superseded' &&
        (row.kind !== 'commit' || supersededBy === null || confirmedAt !== null)))
    throw queueCorrupt('el estado o los enlaces de supersesión son imposibles.');

  operation.id = canonicalUuid(operation.id);
  operation.userId = canonicalUuid(operation.userId);
  if (operation.kind === 'commit')
    for (const batch of operation.batches)
      batch.batch_id = canonicalUuid(batch.batch_id);
  return { row, operation, state, supersedesId, supersededBy, confirmedAt, seq };
}

// Siguiente seq de la cuenta dentro de la transacción que inserta:
// las transacciones readwrite sobre el mismo store se serializan, así
// que dos pestañas no pueden asignar el mismo. Un seq inválido o
// duplicado ya persistido es corrupción cerrada, nunca un empate que
// se resuelva por ID.
function nextSeq(rows, userId) {
  let max = 0;
  const seen = new Set();
  for (const row of rows) {
    if (canonicalUuid(row?.userId) !== userId || row.seq == null) continue;
    if (!Number.isSafeInteger(row.seq) || row.seq < 1 || seen.has(row.seq))
      throw queueCorrupt('la secuencia de encolado es imposible o duplicada.');
    seen.add(row.seq);
    if (row.seq > max) max = row.seq;
  }
  if (max >= Number.MAX_SAFE_INTEGER)
    throw new Error('AINE_QUEUE_SEQ_OVERFLOW: no se puede ordenar la cola ledger.');
  return max + 1;
}

function assertUniqueSeq(parsedRows) {
  const seen = new Set();
  for (const parsed of parsedRows) {
    if (parsed.seq === null) continue;
    if (seen.has(parsed.seq))
      throw queueCorrupt('la secuencia de encolado está duplicada.');
    seen.add(parsed.seq);
  }
}

function requestResult(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('IndexedDB: error de petición.'));
  });
}

function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB: transacción fallida.'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB: transacción abortada.'));
  });
}

export function createLedgerQueue({ indexedDBImpl = globalThis.indexedDB,
  dbName = DB_NAME } = {}) {
  if (!indexedDBImpl) throw new Error('IndexedDB no está disponible; no se puede encolar el ledger.');

  const open = () => new Promise((resolve, reject) => {
    let request;
    try { request = indexedDBImpl.open(dbName, DB_VERSION); }
    catch (error) { reject(error); return; }
    request.onupgradeneeded = () => {
      const db = request.result;
      const store = db.objectStoreNames.contains(STORE)
        ? request.transaction.objectStore(STORE)
        : db.createObjectStore(STORE, { keyPath: 'id' });
      if (!store.indexNames.contains('by-user'))
        store.createIndex('by-user', 'userId', { unique: false });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('No se pudo abrir la cola ledger.'));
    request.onblocked = () => reject(new Error('La cola ledger está bloqueada por otra pestaña.'));
  });

  const withTransaction = async (mode, action) => {
    const db = await open();
    try {
      const tx = db.transaction(STORE, mode);
      const done = transactionDone(tx);
      const store = tx.objectStore(STORE);
      let result;
      try { result = await action(store); }
      catch (error) { try { tx.abort(); } catch {} await done.catch(() => {}); throw error; }
      await done;
      return result;
    } finally { db.close?.(); }
  };

  return Object.freeze({
    async enqueue(operation) {
      const json = validateOperation(operation);
      const record = JSON.parse(json);
      return withTransaction('readwrite', store => new Promise((resolve, reject) => {
        // Encadenar get -> add dentro del callback IDB, sin await entre
        // peticiones: Safari puede cerrar una transacción entre microtasks.
        const get = store.getAll();
        get.onsuccess = () => {
          let seq;
          try { seq = nextSeq(get.result, record.userId); }
          catch (error) { reject(error); return; }
          const existing = get.result.find(row =>
            canonicalUuid(row?.id) === record.id);
          if (existing) {
            if (canonicalUuid(existing.userId) !== record.userId) {
              reject(new Error('AINE_QUEUE_ID_REUSED: el ID ya identifica otra operación.'));
              return;
            }
            try { parseStoredRow(existing, record.userId); }
            catch (error) { reject(error); return; }
            let existingJson;
            try { existingJson = validateOperation(JSON.parse(existing.json)); }
            catch { reject(queueCorrupt('el cuerpo persistido no es una operación ledger válida.')); return; }
            if (existingJson !== json) {
              reject(new Error('AINE_QUEUE_ID_REUSED: el ID ya identifica otra operación.'));
              return;
            }
            resolve({ stored: true, replay: true, id: record.id });
            return;
          }
          if (record.kind === 'commit' && record.batches.length) {
            // La PK de batches es (user_id, batch_id) y la RPC rechaza
            // siempre un batch_id ya usado por otra operación de la
            // cuenta, pending o confirmada: persistirlo dejaría una
            // operación imposible bloqueando el drenado tras ella. El
            // reemplazo ya lo impedía; el enqueue plano también. El
            // replay de la misma operación se resolvió arriba.
            try {
              const usedBatchIds = new Set();
              for (const row of get.result) {
                if (canonicalUuid(row?.userId) !== record.userId) continue;
                const parsed = parseStoredRow(row, record.userId);
                if (parsed.operation.kind !== 'commit') continue;
                for (const batch of parsed.operation.batches)
                  usedBatchIds.add(batch.batch_id);
              }
              if (record.batches.some(batch => usedBatchIds.has(batch.batch_id))) {
                reject(new Error('AINE_QUEUE_BATCH_ID_REUSED: el commit debe usar IDs de lote nuevos.'));
                return;
              }
            } catch (error) { reject(error); return; }
          }
          const add = store.add({ id: record.id, userId: record.userId,
            createdAt: record.createdAt, kind: record.kind, json, seq,
            state: 'pending', supersedesId: null, supersededBy: null, confirmedAt: null });
          add.onsuccess = () => resolve({ stored: true, replay: false, id: record.id });
          add.onerror = () => reject(add.error || new Error('No se pudo persistir la operación ledger.'));
        };
        get.onerror = () => reject(get.error || new Error('No se pudo consultar la cola ledger.'));
      }));
    },
    async enqueueReplacement(newOperation, oldId) {
      const json = validateOperation(newOperation);
      const childRecord = JSON.parse(json);
      oldId = canonicalUuid(oldId);
      if (childRecord.kind !== 'commit' || oldId === null)
        throw new Error('AINE_QUEUE_SUPERSESSION_INVALID: solo se pueden sustituir commits.');
      if (childRecord.id === oldId)
        throw new Error('AINE_QUEUE_SUPERSESSION_INVALID: el ID nuevo debe ser distinto.');
      return withTransaction('readwrite', store => new Promise((resolve, reject) => {
        const parentRequest = store.getAll();
        parentRequest.onsuccess = () => {
          const allRows = parentRequest.result;
          const parent = allRows.find(row => canonicalUuid(row?.id) === oldId);
          if (!parent || canonicalUuid(parent.userId) !== childRecord.userId) {
            reject(new Error('AINE_QUEUE_SUPERSESSION_PARENT_INVALID: el commit anterior no puede sustituirse.'));
            return;
          }
          let parsedParent;
          try { parsedParent = parseStoredRow(parent, childRecord.userId); }
          catch (error) { reject(error); return; }
          if (parent.kind !== 'commit') {
            reject(new Error('AINE_QUEUE_SUPERSESSION_PARENT_INVALID: el commit anterior no puede sustituirse.'));
            return;
          }
          // Si la transacción anterior confirmó pero se perdió su respuesta
          // (cierre/reload), reconocer exactamente el mismo reemplazo como
          // replay durable. No crear un segundo hijo ni bloquear el reintento.
          if (parsedParent.state === 'superseded' &&
              parsedParent.supersededBy === childRecord.id) {
            const existing = allRows.find(row =>
              canonicalUuid(row?.id) === childRecord.id);
            let parsedExisting = null;
            try {
              if (existing && canonicalUuid(existing.userId) === childRecord.userId)
                parsedExisting = parseStoredRow(existing, childRecord.userId);
            } catch (error) { reject(error); return; }
            let existingJson = null;
            try {
              if (existing) existingJson = validateOperation(JSON.parse(existing.json));
            } catch { reject(queueCorrupt('el cuerpo persistido no es una operación ledger válida.')); return; }
            if (parsedExisting && existing.kind === 'commit' &&
                parsedExisting.supersedesId === oldId &&
                existingJson === json) {
              resolve({ stored: true, replay: true, id: childRecord.id, supersedesId: oldId });
            } else {
              reject(new Error('AINE_QUEUE_SUPERSESSION_CORRUPT: el reemplazo persistido no coincide.'));
            }
            return;
          }
          // Un rebase puede volver a conflictuar: se permite cadena
          // A→B→C sustituyendo el hijo pending. La ascendencia completa
          // se valida abajo, dentro de la misma transacción.
          if (parsedParent.state !== 'pending' || parsedParent.supersededBy) {
            reject(new Error('AINE_QUEUE_SUPERSESSION_PARENT_INVALID: el commit anterior no puede sustituirse.'));
            return;
          }
          const parentOperation = parsedParent.operation;
          if (parentOperation.accountEpoch !== childRecord.accountEpoch) {
            reject(new Error('AINE_QUEUE_SUPERSESSION_EPOCH_MISMATCH: los commits pertenecen a epochs distintos.'));
            return;
          }
          {
            const usedBatchIds = new Set();
            let parsedRows;
            try {
              parsedRows = allRows
                .filter(row => canonicalUuid(row?.userId) === childRecord.userId)
                .map(row => parseStoredRow(row, childRecord.userId));
              assertUniqueSeq(parsedRows);
              for (const parsed of parsedRows) {
                if (parsed.operation.kind !== 'commit') continue;
                for (const batch of parsed.operation.batches)
                  usedBatchIds.add(batch.batch_id.toLowerCase());
              }
            } catch (error) {
              reject(error);
              return;
            }
            if (childRecord.batches.some(batch => usedBatchIds.has(batch.batch_id.toLowerCase()))) {
              reject(new Error('AINE_QUEUE_BATCH_ID_REUSED: el reemplazo debe usar IDs de lote nuevos.'));
              return;
            }
            // Cadena íntegra: sin ciclos, misma cuenta/epoch y cada
            // ancestro superseded apuntando a su hijo. Si algo no cuadra,
            // no se crea un hijo sobre una historia corrupta.
            const byId = new Map(parsedRows.map(parsed => [parsed.operation.id, parsed]));
            const seen = new Set([parsedParent.operation.id]);
            let cursor = parsedParent;
            while (cursor.supersedesId) {
              const ancestor = byId.get(cursor.supersedesId);
              if (!ancestor || seen.has(ancestor.operation.id) ||
                  ancestor.operation.kind !== 'commit' ||
                  ancestor.supersededBy !== cursor.operation.id ||
                  ancestor.operation.accountEpoch !== childRecord.accountEpoch ||
                  !['superseded', 'confirmed'].includes(ancestor.state)) {
                reject(new Error('AINE_QUEUE_SUPERSESSION_CORRUPT: cadena de reemplazos inválida.'));
                return;
              }
              seen.add(ancestor.operation.id);
              cursor = ancestor;
            }
            {
              const existingChild = allRows.find(row =>
                canonicalUuid(row?.id) === childRecord.id);
              if (existingChild) {
                if (canonicalUuid(existingChild.userId) === childRecord.userId) {
                  try { parseStoredRow(existingChild, childRecord.userId); }
                  catch (error) { reject(error); return; }
                }
                reject(new Error('AINE_QUEUE_ID_REUSED: el ID nuevo ya existe.'));
                return;
              }
              let childSeq;
              try { childSeq = nextSeq(allRows, childRecord.userId); }
              catch (error) { reject(error); return; }
              const child = { id: childRecord.id, userId: childRecord.userId,
                createdAt: childRecord.createdAt, kind: childRecord.kind, json,
                seq: childSeq,
                state: 'pending', supersedesId: oldId, supersededBy: null, confirmedAt: null };
              parent.state = 'superseded';
              parent.supersededBy = childRecord.id;
              store.add(child);
              store.put(parent);
              resolve({ stored: true, replay: false, id: childRecord.id, supersedesId: oldId });
            }
          }
        };
        parentRequest.onerror = () => reject(parentRequest.error ||
          new Error('No se pudo consultar el commit anterior.'));
      }));
    },
    async list(userId) {
      userId = canonicalUuid(userId);
      if (userId === null)
        throw new Error('La cola requiere el userId de la sesión activa.');
      const rows = await withTransaction('readonly', store =>
        requestResult(store.getAll()));
      const parsedRows = rows.filter(row => canonicalUuid(row?.userId) === userId)
        .map(row => parseStoredRow(row, userId));
      assertUniqueSeq(parsedRows);
      return parsedRows
        .filter(parsed => parsed.state === 'pending')
        .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) ||
          a.operation.createdAt - b.operation.createdAt ||
          a.operation.id.localeCompare(b.operation.id))
        .map(parsed => parsed.operation);
    },
    async get(id, userId) {
      id = canonicalUuid(id); userId = canonicalUuid(userId);
      if (id === null || userId === null)
        throw new Error('ID o userId de operación inválido.');
      const rows = await withTransaction('readonly', store =>
        requestResult(store.getAll()));
      const row = rows.find(item => canonicalUuid(item?.id) === id);
      return row && canonicalUuid(row.userId) === userId
        ? parseStoredRow(row, userId).operation : null;
    },
    async inspect(id, userId) {
      id = canonicalUuid(id); userId = canonicalUuid(userId);
      if (id === null || userId === null)
        throw new Error('ID o userId de operación inválido.');
      const rows = await withTransaction('readonly', store =>
        requestResult(store.getAll()));
      const row = rows.find(item => canonicalUuid(item?.id) === id);
      if (!row || canonicalUuid(row.userId) !== userId) return null;
      const parsed = parseStoredRow(row, userId);
      return {
        operation: parsed.operation,
        state: parsed.state,
        supersedesId: parsed.supersedesId,
        supersededBy: parsed.supersededBy,
        confirmedAt: parsed.confirmedAt,
        seq: parsed.seq,
      };
    },
    async acknowledge(id, userId) {
      id = canonicalUuid(id); userId = canonicalUuid(userId);
      if (id === null || userId === null)
        throw new Error('ID o userId de operación inválido.');
      return withTransaction('readwrite', store => new Promise((resolve, reject) => {
        const get = store.getAll();
        get.onsuccess = () => {
          const allRows = get.result;
          const child = allRows.find(row => canonicalUuid(row?.id) === id);
          if (!child || canonicalUuid(child.userId) !== userId) {
            resolve(false); return;
          }
          let parsedChild;
          try { parsedChild = parseStoredRow(child, userId); }
          catch (error) { reject(error); return; }
          // Dos pestañas pueden recibir el mismo recibo. Una confirmación
          // ya durable es éxito idempotente, no un fallo de acknowledge.
          if (parsedChild.state === 'confirmed') { resolve(true); return; }
          if (parsedChild.state !== 'pending') {
            resolve(false); return;
          }
          // Confirmar el hijo final confirma toda la cadena A→B→C en la
          // misma transacción: ningún ancestro queda superseded para
          // siempre ni puede reenviarse tras el recibo del descendiente.
          const chain = [child];
          const seen = new Set([parsedChild.operation.id]);
          const childEpoch = parsedChild.operation.accountEpoch;
          const confirmAll = () => {
            const confirmedAt = Date.now();
            for (const row of chain) {
              row.state = 'confirmed';
              row.confirmedAt = confirmedAt;
              store.put(row);
            }
            resolve(true);
          };
          const walk = cursor => {
            if (!cursor.supersedesId) { confirmAll(); return; }
            if (seen.has(cursor.supersedesId)) {
              reject(new Error('AINE_QUEUE_SUPERSESSION_CORRUPT: cadena de reemplazos inválida.'));
              return;
            }
            seen.add(cursor.supersedesId);
            {
              const parent = allRows.find(row =>
                canonicalUuid(row?.id) === cursor.supersedesId);
              if (!parent || canonicalUuid(parent.userId) !== userId) {
                reject(new Error('AINE_QUEUE_SUPERSESSION_CORRUPT: relación padre-hijo inválida.'));
                return;
              }
              let parsedParent;
              try { parsedParent = parseStoredRow(parent, userId); }
              catch (error) { reject(error); return; }
              if (parent.kind !== 'commit' ||
                  parsedParent.supersededBy !== cursor.operation.id ||
                  parsedParent.operation.accountEpoch !== childEpoch ||
                  !['superseded', 'confirmed'].includes(parsedParent.state)) {
                reject(new Error('AINE_QUEUE_SUPERSESSION_CORRUPT: relación padre-hijo inválida.'));
                return;
              }
              chain.push(parent);
              walk(parsedParent);
            }
          };
          walk(parsedChild);
        };
        get.onerror = () => reject(get.error || new Error('No se pudo consultar la cola ledger.'));
      }));
    },
    async count(userId) {
      userId = canonicalUuid(userId);
      if (userId === null)
        throw new Error('La cola requiere el userId de la sesión activa.');
      const rows = await withTransaction('readonly', store =>
        requestResult(store.getAll()));
      const parsedRows = rows.filter(row => canonicalUuid(row?.userId) === userId)
        .map(row => parseStoredRow(row, userId));
      assertUniqueSeq(parsedRows);
      return parsedRows.filter(parsed => parsed.state === 'pending').length;
    },
  });
}
