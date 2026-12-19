import test from 'node:test';
import assert from 'node:assert/strict';
import { createErrorLog, gesturesEnabled, setGesturesEnabled } from '../diagnostics.js';
import { createStore } from '../store.js';
import { app, css, sw } from './sources.mjs';

const fakeStorage = (initial = {}, { failSet = false } = {}) => {
  const map = new Map(Object.entries(initial));
  return {
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.get(k) ?? null,
    setItem: (k, v) => { if (failSet) throw new Error('lleno'); map.set(k, String(v)); },
    removeItem: k => map.delete(k), map,
  };
};
const withStorage = (storage, fn) => {
  const old = globalThis.localStorage;
  globalThis.localStorage = storage;
  try { return fn(); } finally {
    if (old === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = old;
  }
};

test('7.1 registro circular de errores sin datos financieros', () => {
  const storage = fakeStorage();
  const log = createErrorLog({ storage, version: 'aine-v71', now: () => '2026-12-12T00:00:00.000Z' });
  for (let i = 0; i < 55; i++) log.record(new Error(`fallo ${i} 1.234,56 € adri@example.com`), 'app.js:1');
  const rows = log.read();
  assert.equal(rows.length, 50);
  assert.match(rows[0].message, /fallo 5/);
  assert.doesNotMatch(JSON.stringify(rows), /1\.234|example\.com|€/);
  assert.equal(rows[0].version, 'aine-v71');
  assert.match(log.exportText(), /aine-v71/);
  log.clear(); assert.deepEqual(log.read(), []);
  assert.match(app, /recordError\(/);
  assert.match(app, /Registro de errores/);
  assert.match(app, /export-error-log/);
});

test('7.2 rescate: corrupto, colección no lista, lleno y bloqueado no pisan', async () => {
  for (const raw of ['{roto', '{"movements":"no"}', '[]']) {
    const storage = fakeStorage({ 'aine-data-v1': raw });
    withStorage(storage, () => {
      const store = createStore({ onLocalChange() {}, notify() {}, getTab: () => 'hoy' });
      assert.equal(store.corrupt.decisionPending, true, raw);
      assert.equal(store.save(), false);
      assert.equal(storage.getItem('aine-data-v1'), raw);
    });
  }
  // v196 (fase 4): con el espejo lleno, save() intenta IndexedDB antes
  // de avisar; sin IndexedDB el aviso llega al iniciar el principal.
  const full = fakeStorage({}, { failSet: true });
  {
    const oldLs = globalThis.localStorage, oldIdb = globalThis.indexedDB;
    globalThis.localStorage = full; delete globalThis.indexedDB;
    try {
      let notified = '';
      const store = createStore({ onLocalChange() {}, notify: m => { notified = m; }, getTab: () => 'hoy' });
      assert.equal(store.save(), true, 'pendiente de IndexedDB: aún no se revierte');
      await store.initAutoBackups();
      assert.match(notified, /No se ha podido guardar/);
    } finally {
      if (oldLs === undefined) delete globalThis.localStorage; else globalThis.localStorage = oldLs;
      if (oldIdb === undefined) delete globalThis.indexedDB; else globalThis.indexedDB = oldIdb;
    }
  }
  const blocked = { get length() { throw new Error('bloqueado'); },
    key() { throw new Error('bloqueado'); }, getItem() { throw new Error('bloqueado'); },
    setItem() { throw new Error('bloqueado'); }, removeItem() { throw new Error('bloqueado'); } };
  {
    const oldLs = globalThis.localStorage, oldIdb = globalThis.indexedDB;
    globalThis.localStorage = blocked; delete globalThis.indexedDB;
    try {
      let notified = '';
      const store = createStore({ onLocalChange() {}, notify: m => { notified = m; }, getTab: () => 'hoy' });
      assert.ok(store.getState().accounts.length);
      assert.equal(store.save(), true, 'pendiente de IndexedDB');
      await store.initAutoBackups();
      assert.match(notified, /No se ha podido guardar/);
    } finally {
      if (oldLs === undefined) delete globalThis.localStorage; else globalThis.localStorage = oldLs;
      if (oldIdb === undefined) delete globalThis.indexedDB; else globalThis.indexedDB = oldIdb;
    }
  }
  assert.match(app, /showRescue/);
});

test('7.3/7.5 accesibilidad y interruptor interno de gestos', () => {
  const storage = fakeStorage();
  assert.equal(gesturesEnabled(storage), true);
  setGesturesEnabled(storage, false);
  assert.equal(gesturesEnabled(storage), false);
  setGesturesEnabled(storage, true);
  assert.equal(gesturesEnabled(storage), true);
  assert.match(app, /gesturesOff/);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /prefers-contrast/);
  assert.match(app, /aria-modal="true"|role="dialog"/);
});

test('7.6 actualización atómica y offline documentados en código', () => {
  assert.match(sw, /cache\.addAll/);
  assert.match(sw, /aine-v[0-9]+/);
  assert.match(app, /Nueva versión de Áine lista/);
});
