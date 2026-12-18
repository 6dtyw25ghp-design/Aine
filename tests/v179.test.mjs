import test from 'node:test';
import assert from 'node:assert/strict';

test('v179 · escrituras IndexedDB se serializan y no resucita la antigua', async () => {
  const { createStorageAdapter } = await import('../storage-adapter.js');
  const local = { getItem: () => null, setItem() {}, removeItem() {} };
  let stored = '';
  const started = [];
  let releaseFirst;
  const firstGate = new Promise(resolve => { releaseFirst = resolve; });
  const idb = {
    get: async () => stored,
    put: async (_key, text) => {
      started.push(text);
      if (text === 'antiguo') await firstGate;
      stored = text;
    },
  };
  const adapter = createStorageAdapter({ local, idb });
  const first = adapter.write('antiguo');
  const second = adapter.write('nuevo');
  await new Promise(resolve => setTimeout(resolve, 10));
  assert.deepEqual(started, ['antiguo']);
  releaseFirst();
  await Promise.all([first, second]);
  assert.deepEqual(started, ['antiguo', 'nuevo']);
  assert.equal(stored, 'nuevo');
  assert.equal(adapter.backend(), 'indexedDB');
});
