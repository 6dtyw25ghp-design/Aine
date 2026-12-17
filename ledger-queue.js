// Cola durable de operaciones ledger. No realiza peticiones de red:
 // el caller debe persistir antes del envío y eliminar solo tras recibo confirmado.
const DB_NAME = 'aine-ledger-queue-v1';
const DB_VERSION = 2;
const STORE = 'operations';
const MAX_OPERATION_BYTES = 8 * 1024 * 1024;
const MAX_SNAPSHOT_BYTES = 5 * 1024 * 1024;
const MAX_BATCH_ITEM_BYTES = 256 * 1024;
const MAX_BATCH_BYTES = 2 * 1024 * 1024;
const jsonBytes = value => new TextEncoder().encode(JSON.stringify(value)).byteLength;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

const serialize = value => {
  let json;
  try { json = JSON.stringify(value); } catch { throw new Error('La operación ledger no es serializable.'); }
  if (typeof json !== 'string') throw new Error('La operación ledger no es serializable.');
  if (new TextEncoder().encode(json).byteLength > MAX_OPERATION_BYTES)
    throw new Error('La operación ledger supera el límite local de 8 MiB.');
  return json;
};

function assertJsonValue(value, seen = new WeakSet()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return;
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
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.hasOwn(descriptor, 'value'))
      throw new Error('La operación ledger no admite getters ni setters.');
    assertJsonValue(descriptor.value, seen);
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
        !Object.hasOwn(operation, 'snapshot') ||
        !operation.snapshot || typeof operation.snapshot !== 'object' || Array.isArray(operation.snapshot) ||
        !Array.isArray(operation.batches) || operation.batches.length > 100)
      throw new Error('Commit ledger incompleto.');
    if (jsonBytes(operation.snapshot) > MAX_SNAPSHOT_BYTES)
      throw new Error('El snapshot ledger supera el límite RPC de 5 MiB.');
    const batchIds = new Set();
    let batchBytes = 0;
    for (const batch of operation.batches) {
      if (!batch || typeof batch !== 'object' || Array.isArray(batch) ||
          Object.keys(batch).length !== 2 ||
          typeof batch.batch_id !== 'string' || !UUID.test(batch.batch_id) ||
          !Object.hasOwn(batch, 'payload') || !batch.payload || typeof batch.payload !== 'object' ||
          batchIds.has(batch.batch_id))
        throw new Error('Lote ledger incompleto o duplicado.');
      const payloadBytes = jsonBytes(batch.payload);
      if (payloadBytes > MAX_BATCH_ITEM_BYTES)
        throw new Error('Un lote ledger supera el límite RPC de 256 KiB.');
      batchBytes += payloadBytes;
      if (batchBytes > MAX_BATCH_BYTES)
        throw new Error('Los lotes ledger superan el límite RPC de 2 MiB.');
      batchIds.add(batch.batch_id);
    }
  } else if (Object.keys(operation).some(k =>
    !['kind', 'id', 'userId', 'accountEpoch', 'createdAt'].includes(k))) {
    throw new Error('Reset ledger contiene campos no permitidos.');
  }
  return serialize(operation);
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
        const get = store.get(record.id);
        get.onsuccess = () => {
          const existing = get.result;
          if (existing) {
            if (existing.userId !== record.userId || existing.json !== json) {
              reject(new Error('AINE_QUEUE_ID_REUSED: el ID ya identifica otra operación.'));
              return;
            }
            resolve({ stored: true, replay: true, id: record.id });
            return;
          }
          const add = store.add({ id: record.id, userId: record.userId,
            createdAt: record.createdAt, kind: record.kind, json });
          add.onsuccess = () => resolve({ stored: true, replay: false, id: record.id });
          add.onerror = () => reject(add.error || new Error('No se pudo persistir la operación ledger.'));
        };
        get.onerror = () => reject(get.error || new Error('No se pudo consultar la cola ledger.'));
      }));
    },
    async list(userId) {
      if (typeof userId !== 'string' || !UUID.test(userId))
        throw new Error('La cola requiere el userId de la sesión activa.');
      const rows = await withTransaction('readonly', store =>
        requestResult(store.index('by-user').getAll(userId)));
      return rows.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
        .map(row => JSON.parse(row.json));
    },
    async get(id, userId) {
      if (typeof id !== 'string' || !UUID.test(id) ||
          typeof userId !== 'string' || !UUID.test(userId))
        throw new Error('ID o userId de operación inválido.');
      const row = await withTransaction('readonly', store => requestResult(store.get(id)));
      return row?.userId === userId ? JSON.parse(row.json) : null;
    },
    async acknowledge(id, userId) {
      if (typeof id !== 'string' || !UUID.test(id) ||
          typeof userId !== 'string' || !UUID.test(userId))
        throw new Error('ID o userId de operación inválido.');
      return withTransaction('readwrite', store => new Promise((resolve, reject) => {
        const get = store.get(id);
        get.onsuccess = () => {
          if (!get.result || get.result.userId !== userId) { resolve(false); return; }
          const del = store.delete(id);
          del.onsuccess = () => resolve(true);
          del.onerror = () => reject(del.error || new Error('No se pudo confirmar la operación ledger.'));
        };
        get.onerror = () => reject(get.error || new Error('No se pudo consultar la cola ledger.'));
      }));
    },
    async count(userId) {
      if (typeof userId !== 'string' || !UUID.test(userId))
        throw new Error('La cola requiere el userId de la sesión activa.');
      return withTransaction('readonly', store =>
        requestResult(store.index('by-user').count(userId)));
    },
  });
}
