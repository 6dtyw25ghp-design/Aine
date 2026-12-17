import assert from 'node:assert/strict';
import { newPage } from './helpers.mjs';

const USER = '71000000-0000-4000-8000-000000000001';
const OLD = '73000000-0000-4000-8000-000000000001';
const NEXT = '73000000-0000-4000-8000-000000000002';
const OTHER = '73000000-0000-4000-8000-000000000003';
const batch = '74000000-0000-4000-8000-000000000001';
const batch2 = '74000000-0000-4000-8000-000000000002';
const operation = (id, createdAt) => ({
  kind: 'commit', id, userId: USER, accountEpoch: 3, createdAt,
  expectedSnapshotVersion: 8,
  snapshot: { v: 1, purpose: 'snapshot', ct: 'opaque-snapshot' },
  batches: [{ batch_id: batch, payload: { v: 1, purpose: 'batch', ct: 'opaque-batch' } }],
});

export const ledgerQueueScenarios = [
  ['cola ledger: migración IDB v2, supersesión atómica y confirmación durable',
  async (browser, baseURL) => {
    const { ctx, page } = await newPage(browser, baseURL);
    try {
      const result = await page.evaluate(async ({ USER, OLD, NEXT, OTHER, batch }) => {
        const dbName = 'aine-ledger-queue-e2e-' + crypto.randomUUID();
        const legacy = {
          kind: 'commit', id: OLD, userId: USER, accountEpoch: 3, createdAt: 10,
          expectedSnapshotVersion: 8, snapshot: { v: 1, ct: 'legacy' },
          batches: [{ batch_id: batch, payload: { v: 1, ct: 'legacy-batch' } }],
        };
        const oldDb = await new Promise((resolve, reject) => {
          const req = indexedDB.open(dbName, 2);
          req.onupgradeneeded = () => {
            const store = req.result.createObjectStore('operations', { keyPath: 'id' });
            store.createIndex('by-user', 'userId', { unique: false });
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => reject(req.error);
        });
        await new Promise((resolve, reject) => {
          const tx = oldDb.transaction('operations', 'readwrite');
          tx.objectStore('operations').add({ id: OLD, userId: USER,
            createdAt: 10, kind: 'commit', json: JSON.stringify(legacy) });
          tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
        });
        oldDb.close();
        const { createLedgerQueue } = await import(new URL('ledger-queue.js', location.href).href);
        const queue = createLedgerQueue({ dbName });
        const before = await queue.list(USER);
        const next = { ...legacy, id: NEXT, createdAt: 20,
          snapshot: { v: 1, ct: 'replacement' },
          batches: [{ batch_id: batch2, payload: { v: 1, ct: 'replacement-batch' } }] };
        const created = await queue.enqueueReplacement(next, OLD);
        const pending = await queue.list(USER);
        const oldStillReadable = await queue.get(OLD, USER);
        const pendingCount = await queue.count(USER);
        let invalidParentRejected = false;
        try {
          await queue.enqueueReplacement({ ...next, id: OTHER, createdAt: 30 }, OLD);
        } catch { invalidParentRejected = true; }
        const acked = await queue.acknowledge(NEXT, USER);
        const after = await queue.list(USER);
        const finalCount = await queue.count(USER);
        const oldAfter = await queue.get(OLD, USER);
        const childAfter = await queue.get(NEXT, USER);
        return {
          dbName, before: before.map(x => x.id), created,
          pending: pending.map(x => x.id), oldStillReadable,
          pendingCount, invalidParentRejected, acked,
          after: after.map(x => x.id), finalCount,
          oldAfter, childAfter,
        };
      }, { USER, OLD, NEXT, OTHER, batch, batch2 });
      assert.deepEqual(result.before, [OLD], 'la fila v2 sin metadata migra como pending');
      assert.equal(result.created.stored, true);
      assert.deepEqual(result.pending, [NEXT], 'el padre superseded no vuelve a enviarse');
      assert.equal(result.oldStillReadable.id, OLD, 'el cuerpo anterior se conserva');
      assert.equal(result.pendingCount, 1);
      assert.equal(result.invalidParentRejected, true, 'un padre ya superseded no admite otro hijo');
      assert.equal(result.acked, true);
      assert.deepEqual(result.after, [], 'el hijo confirmado deja de estar pendiente');
      assert.equal(result.finalCount, 0);
      assert.equal(result.oldAfter.id, OLD, 'la confirmación no borra el padre');
      assert.equal(result.childAfter.id, NEXT, 'la confirmación no borra el hijo');
    } finally { await ctx.close(); }
  }],
];
