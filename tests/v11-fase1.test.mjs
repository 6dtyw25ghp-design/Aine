// Áine v11 Fase 1: integridad de datos y almacenamiento.
// Comportamiento, no regex: pérdida silenciosa, IndexedDB y cuota.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';

function fakeLocalStorage(limit = Infinity) {
  const map = new Map();
  const size = () => [...map].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return {
    map,
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem(k, v) {
      v = String(v);
      const next = size() - (map.has(k) ? k.length + map.get(k).length : 0) + k.length + v.length;
      if (next > limit) { const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e; }
      map.set(k, v);
    },
    removeItem: k => map.delete(k),
  };
}

// IndexedDB mínima con la superficie que usa store.js.
function fakeIndexedDB({ abortWrites = false } = {}) {
  const data = new Map();
  const req = value => {
    const r = { result: value, error: null, onsuccess: null, onerror: null };
    queueMicrotask(() => r.onsuccess?.());
    return r;
  };
  const db = {
    objectStoreNames: { contains: n => n === 'auto' },
    createObjectStore: () => ({}),
    transaction: (_name, mode) => {
      const writes = new Map(), deletes = new Set();
      const read = k => deletes.has(k) ? undefined : writes.has(k) ? writes.get(k) : data.get(k);
      const store = {
        get: k => req(read(k)),
        put: (v, k) => { writes.set(k, v); deletes.delete(k); return req(k); },
        delete: k => { writes.delete(k); deletes.add(k); return req(undefined); },
        getAllKeys: () => req([...new Set([...data.keys(), ...writes.keys()])]
          .filter(k => !deletes.has(k))),
      };
      const tx = { objectStore: () => store, oncomplete: null, onerror: null, onabort: null };
      queueMicrotask(() => {
        if (mode === 'readwrite' && abortWrites) tx.onabort?.();
        else {
          if (mode === 'readwrite') {
            for (const k of deletes) data.delete(k);
            for (const [k, v] of writes) data.set(k, v);
          }
          tx.oncomplete?.();
        }
      });
      return tx;
    },
    close() {},
  };
  return {
    data,
    open() {
      const r = { result: db, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
      queueMicrotask(() => { r.onupgradeneeded?.(); r.onsuccess?.(); });
      return r;
    },
  };
}

const baseState = movements => ({
  version: 2, schemaVersion: 2, onboarded: true,
  accounts: [{ id: 'banco', name: 'Banco', type: 'banco', openingCents: 0,
    openingDate: null, openingBaselineCents: 0, confirmed: true }],
  movements, bote: [], shifts: [], recurring: [], scheduled: [], hora: [],
  categories: { gasto: ['Otros'], ingreso: ['Nómina'] },
  settings: {},
});
const mov = (id, date = '2026-12-01') => ({ id, date, kind: 'gasto',
  amountCents: 100, accountId: 'banco', category: 'Otros', note: '' });

test('1.1 normalizeState informa de las filas descartadas', () => {
  const raw = baseState([mov('ok'), mov('mal1', 'no-es-fecha'), null]);
  const { state, report } = M.normalizeStateWithReport(raw);
  assert.equal(state.movements.length, 1);
  assert.equal(report.dropped.movements, 2);
  assert.ok(Array.isArray(report.repaired));
  // normalizeState también lleva el informe, sin persistirlo al guardar.
  const st = M.normalizeState(raw);
  assert.equal(st.normalizeReport.dropped.movements, 2);
  assert.doesNotMatch(JSON.stringify(st), /normalizeReport/);
  // Sin descartes, informe a cero: no se bloquea un arranque normal.
  const clean = M.normalizeStateWithReport(baseState([mov('ok')]));
  assert.equal(Object.values(clean.report.dropped).reduce((a, b) => a + b, 0), 0);
});

test('1.1 carga con descartes: copia del original, aviso y save() bloqueado', async () => {
  const raw = baseState([mov('ok'), mov('mal', 'ayer'), { id: 'sin-fecha' }]);
  const text = JSON.stringify(raw);
  globalThis.localStorage = fakeLocalStorage();
  localStorage.setItem('aine-data-v1', text);
  delete globalThis.indexedDB;
  const { createStore } = await import('../store.js?fase1-corrupt');
  const store = createStore({ onLocalChange() {}, notify() {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  assert.equal(store.getState().movements.length, 1);
  assert.equal(store.corrupt.decisionPending, true);
  assert.equal(store.corrupt.report.dropped.movements, 2);
  assert.ok(store.corrupt.backupKey?.startsWith('aine-corrupt-backup'));
  assert.equal(localStorage.getItem(store.corrupt.backupKey), text);
  assert.equal(store.save(), false);
  assert.equal(localStorage.getItem('aine-data-v1'), text); // original intacto
});

test('1.2 copias automáticas en IndexedDB: rotan 3 y migran las de localStorage', async () => {
  globalThis.localStorage = fakeLocalStorage();
  globalThis.indexedDB = fakeIndexedDB();
  localStorage.setItem('aine-auto-backup', 'vieja-1');
  localStorage.setItem('aine-auto-backup-prev', 'vieja-2');
  localStorage.setItem('aine-auto-backup-meta',
    JSON.stringify([{ at: '2026-12-01T00:00:00.000Z' }, { at: '2026-11-30T00:00:00.000Z' }]));
  const { createStore } = await import('../store.js?fase1-idb');
  const store = createStore({ onLocalChange() {}, notify() {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  await store.initAutoBackups();
  let rows = await store.getAutoBackups();
  assert.deepEqual(rows.map(r => r.text), ['vieja-1', 'vieja-2']);
  assert.equal(localStorage.getItem('aine-auto-backup'), null); // migrada y borrada
  await store.saveAutoBackup('nueva-1');
  await store.saveAutoBackup('nueva-2');
  rows = await store.getAutoBackups();
  assert.deepEqual(rows.map(r => r.text), ['nueva-2', 'nueva-1', 'vieja-1']);
  assert.ok(rows.every(r => typeof r.at === 'string' && r.at));
  assert.equal(store.autoBackupInfo().backend, 'indexedDB');
});

test('1.2 migración combina copias locales e IndexedDB por fecha y deduplica', async () => {
  globalThis.localStorage = fakeLocalStorage();
  globalThis.indexedDB = fakeIndexedDB();
  indexedDB.data.set('slots', [
    { at: '2026-12-01T00:00:00.000Z', text: 'idb-antigua' },
    { at: '2026-12-04T00:00:00.000Z', text: 'duplicada' },
    { at: '', text: 'idb-sin-fecha' },
  ]);
  localStorage.setItem('aine-auto-backup', 'local-mas-nueva');
  localStorage.setItem('aine-auto-backup-prev', 'duplicada');
  localStorage.setItem('aine-auto-backup-prev2', 'local-sin-fecha');
  localStorage.setItem('aine-auto-backup-meta', JSON.stringify([
    { at: '2026-12-06T00:00:00.000Z' },
    { at: '2026-12-04T00:00:00.000Z' },
    { at: '' },
  ]));
  const { createStore } = await import('../store.js?fase1-merge-fechas');
  const store = createStore({ onLocalChange() {}, notify() {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  const rows = await store.getAutoBackups();
  assert.deepEqual(rows.map(r => r.text),
    ['local-mas-nueva', 'duplicada', 'idb-antigua']);
  assert.equal(rows[0].at, '2026-12-06T00:00:00.000Z');
  assert.equal(localStorage.getItem('aine-auto-backup'), null,
    'el origen solo se borra tras confirmar la lista combinada');
});

test('1.2 transacción IndexedDB abortada no se considera copia guardada', async () => {
  globalThis.localStorage = fakeLocalStorage();
  globalThis.indexedDB = fakeIndexedDB({ abortWrites: true });
  const { createStore } = await import('../store.js?fase1-idb-abort');
  const store = createStore({ onLocalChange() {}, notify() {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  await store.saveAutoBackup('copia-tras-aborto');
  assert.equal(indexedDB.data.size, 0,
    'una transacción abortada no debe dejar escrituras parciales en IndexedDB');
  assert.equal(store.autoBackupInfo().backend, 'localStorage');
  assert.match(store.autoBackupInfo().warning, /IndexedDB falló/);
  assert.equal((await store.getAutoBackups())[0].text, 'copia-tras-aborto');
});

test('1.2 sin IndexedDB: comportamiento anterior con aviso', async () => {
  globalThis.localStorage = fakeLocalStorage();
  delete globalThis.indexedDB;
  const { createStore } = await import('../store.js?fase1-fallback');
  const store = createStore({ onLocalChange() {}, notify() {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  await store.initAutoBackups();
  await store.saveAutoBackup('copia-local');
  const rows = await store.getAutoBackups();
  assert.equal(rows[0].text, 'copia-local');
  assert.equal(store.autoBackupInfo().backend, 'localStorage');
  assert.match(store.autoBackupInfo().warning, /IndexedDB/);
});

test('1.2 cuota 5M y 10.000 movimientos: importar cabe con copia previa en IndexedDB', async () => {
  const movements = Array.from({ length: 10000 }, (_, i) =>
    mov(`m${i}`, `2026-${String(1 + i % 12).padStart(2, '0')}-${String(1 + i % 28).padStart(2, '0')}`));
  const state = M.normalizeState(baseState(movements));
  const text = JSON.stringify(state);
  globalThis.localStorage = fakeLocalStorage(5_000_000);
  globalThis.indexedDB = fakeIndexedDB();
  localStorage.setItem('aine-data-v1', text);
  const { createStore } = await import('../store.js?fase1-quota');
  const store = createStore({ onLocalChange() {}, notify() {},
    getTab: () => 'hoy', getCalView: () => 'mes' });
  await store.initAutoBackups();
  // Tres copias previas grandes ya no compiten por localStorage.
  for (let i = 0; i < 3; i++) await store.saveAutoBackup(M.exportBackup(state));
  const rows = await store.getAutoBackups();
  assert.equal(rows.length, 1); // misma copia: no rota ni duplica
  await store.saveAutoBackup(M.exportBackup({ ...state, onboarded: true,
    movements: state.movements.slice(1) }));
  assert.equal((await store.getAutoBackups()).length, 2);
  assert.equal(store.save(), true); // el estado sigue cabiendo
  const usage = await store.storageUsage();
  assert.ok(usage.localChars < 5_000_000);
  assert.ok(usage.idbChars > text.length);
});


test('1.1 tombstones dañados no hacen desaparecer las colecciones válidas', () => {
  const raw = baseState([mov('movimiento-conservado')]);
  raw.tombstones = { c: 'movements', id: 'borrado', at: 123 };
  const { state, report } = M.normalizeStateWithReport(raw);
  assert.equal(state.movements.length, 1);
  assert.equal(state.movements[0].id, 'movimiento-conservado');
  assert.equal(state.tombstones, undefined);
  assert.equal(report.dropped.tombstones, 1);
  assert.equal(M.droppedTotal(report), 1);
});
