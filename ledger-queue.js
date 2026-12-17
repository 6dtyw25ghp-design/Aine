// Cola durable de operaciones ledger. No realiza peticiones de red:
 // el caller debe persistir antes del envío y eliminar solo tras recibo confirmado.
const DB_NAME = 'aine-ledger-queue-v1';
const DB_VERSION = 3;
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
            createdAt: record.createdAt, kind: record.kind, json,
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
      if (childRecord.kind !== 'commit' || typeof oldId !== 'string' || !UUID.test(oldId))
        throw new Error('AINE_QUEUE_SUPERSESSION_INVALID: solo se pueden sustituir commits.');
      if (childRecord.id === oldId)
        throw new Error('AINE_QUEUE_SUPERSESSION_INVALID: el ID nuevo debe ser distinto.');
      return withTransaction('readwrite', store => new Promise((resolve, reject) => {
        const parentRequest = store.get(oldId);
        parentRequest.onsuccess = () => {
          const parent = parentRequest.result;
          if (!parent || parent.userId !== childRecord.userId || parent.kind !== 'commit') {
            reject(new Error('AINE_QUEUE_SUPERSESSION_PARENT_INVALID: el commit anterior no puede sustituirse.'));
            return;
          }
          // Si la transacción anterior confirmó pero se perdió su respuesta
          // (cierre/reload), reconocer exactamente el mismo reemplazo como
          // replay durable. No crear un segundo hijo ni bloquear el reintento.
          if (parent.state === 'superseded' && parent.supersededBy === childRecord.id) {
            const replayRequest = store.get(childRecord.id);
            replayRequest.onsuccess = () => {
              const existing = replayRequest.result;
              if (existing && existing.userId === childRecord.userId &&
                  existing.kind === 'commit' && existing.supersedesId === oldId &&
                  existing.json === json) {
                resolve({ stored: true, replay: true, id: childRecord.id, supersedesId: oldId });
              } else {
                reject(new Error('AINE_QUEUE_SUPERSESSION_CORRUPT: el reemplazo persistido no coincide.'));
              }
            };
            replayRequest.onerror = () => reject(replayRequest.error ||
              new Error('No se pudo verificar el reemplazo ya persistido.'));
            return;
          }
          // Un rebase puede volver a conflictuar: se permite cadena
          // A→B→C sustituyendo el hijo pending. La ascendencia completa
          // se valida abajo, dentro de la misma transacción.
          if ((parent.state ?? 'pending') !== 'pending' || parent.supersededBy) {
            reject(new Error('AINE_QUEUE_SUPERSESSION_PARENT_INVALID: el commit anterior no puede sustituirse.'));
            return;
          }
          let parentOperation;
          try {
            parentOperation = JSON.parse(parent.json);
            if (!Array.isArray(parentOperation.batches))
              throw new Error('batches ausentes');
          } catch {
            reject(new Error('AINE_QUEUE_CORRUPT: el commit anterior no se puede validar.'));
            return;
          }
          if (parentOperation.accountEpoch !== childRecord.accountEpoch) {
            reject(new Error('AINE_QUEUE_SUPERSESSION_EPOCH_MISMATCH: los commits pertenecen a epochs distintos.'));
            return;
          }
          const userRowsRequest = store.index('by-user').getAll(childRecord.userId);
          userRowsRequest.onsuccess = () => {
            const usedBatchIds = new Set();
            try {
              for (const row of userRowsRequest.result) {
                if (row.kind !== 'commit') continue;
                const storedOperation = JSON.parse(row.json);
                if (!Array.isArray(storedOperation.batches))
                  throw new Error('batches ausentes');
                for (const batch of storedOperation.batches) {
                  if (!batch || typeof batch.batch_id !== 'string')
                    throw new Error('batch ID inválido');
                  usedBatchIds.add(batch.batch_id);
                }
              }
            } catch {
              reject(new Error('AINE_QUEUE_CORRUPT: no se pueden verificar los batch IDs persistidos.'));
              return;
            }
            if (childRecord.batches.some(batch => usedBatchIds.has(batch.batch_id))) {
              reject(new Error('AINE_QUEUE_BATCH_ID_REUSED: el reemplazo debe usar IDs de lote nuevos.'));
              return;
            }
            // Cadena íntegra: sin ciclos, misma cuenta/epoch y cada
            // ancestro superseded apuntando a su hijo. Si algo no cuadra,
            // no se crea un hijo sobre una historia corrupta.
            const byId = new Map(userRowsRequest.result.map(row => [row.id, row]));
            const seen = new Set([parent.id]);
            let cursor = parent;
            while (cursor.supersedesId) {
              const ancestor = byId.get(cursor.supersedesId);
              if (!ancestor || seen.has(ancestor.id) ||
                  ancestor.userId !== childRecord.userId ||
                  ancestor.kind !== 'commit' ||
                  ancestor.supersededBy !== cursor.id ||
                  !['superseded', 'confirmed'].includes(ancestor.state ?? 'pending')) {
                reject(new Error('AINE_QUEUE_SUPERSESSION_CORRUPT: cadena de reemplazos inválida.'));
                return;
              }
              try {
                if (JSON.parse(ancestor.json).accountEpoch !== childRecord.accountEpoch)
                  throw new Error('epoch distinto');
              } catch {
                reject(new Error('AINE_QUEUE_SUPERSESSION_CORRUPT: cadena de reemplazos inválida.'));
                return;
              }
              seen.add(ancestor.id);
              cursor = ancestor;
            }
            const childRequest = store.get(childRecord.id);
            childRequest.onsuccess = () => {
              if (childRequest.result) {
                reject(new Error('AINE_QUEUE_ID_REUSED: el ID nuevo ya existe.'));
                return;
              }
              const child = { id: childRecord.id, userId: childRecord.userId,
                createdAt: childRecord.createdAt, kind: childRecord.kind, json,
                state: 'pending', supersedesId: oldId, supersededBy: null, confirmedAt: null };
              parent.state = 'superseded';
              parent.supersededBy = childRecord.id;
              store.add(child);
              store.put(parent);
              resolve({ stored: true, replay: false, id: childRecord.id, supersedesId: oldId });
            };
            childRequest.onerror = () => reject(childRequest.error ||
              new Error('No se pudo comprobar el ID del commit nuevo.'));
          };
          userRowsRequest.onerror = () => reject(userRowsRequest.error ||
            new Error('No se pudieron comprobar los IDs de lote existentes.'));
        };
        parentRequest.onerror = () => reject(parentRequest.error ||
          new Error('No se pudo consultar el commit anterior.'));
      }));
    },
    async list(userId) {
      if (typeof userId !== 'string' || !UUID.test(userId))
        throw new Error('La cola requiere el userId de la sesión activa.');
      const rows = await withTransaction('readonly', store =>
        requestResult(store.index('by-user').getAll(userId)));
      return rows.filter(row => (row.state ?? 'pending') === 'pending')
        .sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id))
        .map(row => JSON.parse(row.json));
    },
    async get(id, userId) {
      if (typeof id !== 'string' || !UUID.test(id) ||
          typeof userId !== 'string' || !UUID.test(userId))
        throw new Error('ID o userId de operación inválido.');
      const row = await withTransaction('readonly', store => requestResult(store.get(id)));
      return row?.userId === userId ? JSON.parse(row.json) : null;
    },
    async inspect(id, userId) {
      if (typeof id !== 'string' || !UUID.test(id) ||
          typeof userId !== 'string' || !UUID.test(userId))
        throw new Error('ID o userId de operación inválido.');
      const row = await withTransaction('readonly', store => requestResult(store.get(id)));
      if (!row || row.userId !== userId) return null;
      return {
        operation: JSON.parse(row.json),
        state: row.state ?? 'pending',
        supersedesId: row.supersedesId ?? null,
        supersededBy: row.supersededBy ?? null,
        confirmedAt: row.confirmedAt ?? null,
      };
    },
    async acknowledge(id, userId) {
      if (typeof id !== 'string' || !UUID.test(id) ||
          typeof userId !== 'string' || !UUID.test(userId))
        throw new Error('ID o userId de operación inválido.');
      return withTransaction('readwrite', store => new Promise((resolve, reject) => {
        const get = store.get(id);
        get.onsuccess = () => {
          const child = get.result;
          if (!child || child.userId !== userId) {
            resolve(false); return;
          }
          // Dos pestañas pueden recibir el mismo recibo. Una confirmación
          // ya durable es éxito idempotente, no un fallo de acknowledge.
          if (child.state === 'confirmed') { resolve(true); return; }
          if ((child.state ?? 'pending') !== 'pending') {
            resolve(false); return;
          }
          // Confirmar el hijo final confirma toda la cadena A→B→C en la
          // misma transacción: ningún ancestro queda superseded para
          // siempre ni puede reenviarse tras el recibo del descendiente.
          const chain = [child];
          const seen = new Set([child.id]);
          let childEpoch;
          try { childEpoch = JSON.parse(child.json).accountEpoch; }
          catch {
            reject(new Error('AINE_QUEUE_CORRUPT: el commit no se puede validar.'));
            return;
          }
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
            const parentRequest = store.get(cursor.supersedesId);
            parentRequest.onsuccess = () => {
              const parent = parentRequest.result;
              let parentEpoch = null;
              try { parentEpoch = JSON.parse(parent?.json).accountEpoch; } catch { /* corrupto */ }
              if (!parent || parent.userId !== userId || parent.kind !== 'commit' ||
                  parent.supersededBy !== cursor.id || parentEpoch !== childEpoch ||
                  !['superseded', 'confirmed'].includes(parent.state ?? 'pending')) {
                reject(new Error('AINE_QUEUE_SUPERSESSION_CORRUPT: relación padre-hijo inválida.'));
                return;
              }
              chain.push(parent);
              walk(parent);
            };
            parentRequest.onerror = () => reject(parentRequest.error ||
              new Error('No se pudo consultar el commit sustituido.'));
          };
          walk(child);
        };
        get.onerror = () => reject(get.error || new Error('No se pudo consultar la cola ledger.'));
      }));
    },
    async count(userId) {
      if (typeof userId !== 'string' || !UUID.test(userId))
        throw new Error('La cola requiere el userId de la sesión activa.');
      const rows = await withTransaction('readonly', store =>
        requestResult(store.index('by-user').getAll(userId)));
      return rows.filter(row => (row.state ?? 'pending') === 'pending').length;
    },
  });
}
