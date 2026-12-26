// v281 · guardado durable de sync: «Sincronizado» solo tras confirmación
// local durable (espejo o IndexedDB) y hash que casa con la nube.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import { stateHash } from '../sync.js';

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const tick = () => sleep(0);

function fakeLocalStorage() {
  const map = new Map();
  const ls = { map, quotaData: false, quotaMeta: false,
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem(k, v) {
      if ((ls.quotaData && k === 'aine-data-v1') ||
          (ls.quotaMeta && k === 'aine-sync-meta-v1')) {
        const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e;
      }
      map.set(k, String(v));
    },
    removeItem: k => map.delete(k) };
  return ls;
}
function fakeIndexedDB() {
  const data = new Map(); let gate = null;
  const idb = { data, abortWrites: false,
    holdWrites() { let release; gate = new Promise(r => { release = r; });
      return () => { gate = null; release(); }; },
    open() {
      const db = { objectStoreNames: { contains: n => n === 'auto' },
        createObjectStore: () => ({}),
        transaction: (_name, mode) => {
          const writes = new Map(), deletes = new Set();
          const readK = k => deletes.has(k) ? undefined
            : writes.has(k) ? writes.get(k) : data.get(k);
          const req = value => { const r = { result: value, error: null,
            onsuccess: null, onerror: null };
            queueMicrotask(() => r.onsuccess?.()); return r; };
          const store = { get: k => req(readK(k)),
            put: (v, k) => { writes.set(k, v); deletes.delete(k); return req(k); },
            delete: k => { writes.delete(k); deletes.add(k); return req(undefined); } };
          const tx = { objectStore: () => store, oncomplete: null, onerror: null, onabort: null };
          const finish = () => {
            if (mode === 'readwrite' && idb.abortWrites) tx.onabort?.();
            else { if (mode === 'readwrite') {
                for (const k of deletes) data.delete(k);
                for (const [k, v] of writes) data.set(k, v); }
              tx.oncomplete?.(); } };
          if (mode === 'readwrite' && gate) gate.then(() => queueMicrotask(finish));
          else queueMicrotask(finish);
          return tx;
        }, close() {} };
      const r = { result: db, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
      queueMicrotask(() => { r.onupgradeneeded?.(); r.onsuccess?.(); });
      return r;
    } };
  return idb;
}
const baseState = () => { const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; a.openingCents = 100000; });
  return st; };
async function makeStore() {
  globalThis.localStorage = fakeLocalStorage();
  globalThis.indexedDB = fakeIndexedDB();
  localStorage.setItem('aine-data-v1', JSON.stringify(baseState()));
  const { createStore } = await import('../store.js');
  const notices = []; let changes = 0;
  const store = createStore({ onLocalChange: () => { changes++; },
    notify: (msg, _u, opts) => notices.push({ msg, kind: opts?.kind }),
    getTab: () => 'hoy' });
  return { store, notices, changes: () => changes };
}
const addMovement = (store, id = 'm1') => store.getState().movements.push(
  { id, date: '2026-12-26', kind: 'gasto', amountCents: 123,
    accountId: store.getState().accounts[0].id, category: 'Otros', note: id });

test('v281 store · cuota: saveDurable espera a que IndexedDB confirme', async () => {
  const { store } = await makeStore();
  await store.initAutoBackups();
  localStorage.quotaData = true;
  const release = indexedDB.holdWrites();
  addMovement(store);
  let settled = false;
  const p = store.saveDurable().then(v => { settled = true; return v; });
  await sleep(30);
  assert.equal(settled, false, 'sin confirmar IndexedDB no hay durable');
  release();
  assert.equal(await p, true);
  assert.equal(JSON.parse(indexedDB.data.get('aine-data-v1')).movements[0].id, 'm1');
});

test('v281 store · cuota + IndexedDB caído: durable false y reintento guarda', async () => {
  const { store, notices } = await makeStore();
  await store.initAutoBackups();
  localStorage.quotaData = true; indexedDB.abortWrites = true;
  addMovement(store);
  assert.equal(await store.saveDurable(), false);
  assert.equal(notices.filter(n => /No se ha podido guardar/.test(n.msg)).length, 1);
  indexedDB.abortWrites = false;
  assert.equal(await store.saveDurable(), true, 'el mismo estado reintenta');
  assert.equal(JSON.parse(indexedDB.data.get('aine-data-v1')).movements[0].id, 'm1');
});

test('v281 store · espejo ok es durable aunque IndexedDB caiga; antes de init espera', async () => {
  const a = await makeStore(); await a.store.initAutoBackups();
  indexedDB.abortWrites = true; addMovement(a.store);
  assert.equal(await a.store.saveDurable(), true, 'localStorage síncrono ya confirmó');
  const b = await makeStore();
  localStorage.quotaData = true; addMovement(b.store, 'm-pending');
  let settled = false;
  const p = b.store.saveDurable().then(v => { settled = true; return v; });
  await sleep(20); assert.equal(settled, false);
  await b.store.initAutoBackups();
  assert.equal(await p, true);
});

test('v281 store · edición posterior durable cubre el snapshot anterior', async () => {
  const { store } = await makeStore();
  await store.initAutoBackups();
  localStorage.quotaData = true;
  const release = indexedDB.holdWrites();
  addMovement(store, 'm1');
  const first = store.saveDurable();
  addMovement(store, 'm2');
  const second = store.saveDurable();
  release();
  assert.deepEqual(await Promise.all([first, second]), [true, true]);
  assert.equal(JSON.parse(indexedDB.data.get('aine-data-v1')).movements.length, 2);
});

// ---------- sync-ui con nube falsa ----------
async function makeSync({ cloudState, cloudAt = 1000, meta = {}, durable = async () => true,
  saveDurable = async () => true, onPush = null } = {}) {
  globalThis.localStorage = fakeLocalStorage();
  delete globalThis.indexedDB;
  const user = { id: 'u1', email: 'a@b.es' };
  localStorage.setItem('aine-supabase-session-v1', JSON.stringify(
    { access_token: 'tok', refresh_token: 'ref', expires_at: Date.now() + 3600e3, user }));
  localStorage.setItem('aine-sync-meta-v1', JSON.stringify(
    { userId: 'u1', lastSyncedAt: 1000, lastSyncOkAt: 900, dirty: true,
      lastSyncedHash: 'viejo', ...meta }));
  let cloud = cloudState ? { data: cloudState, updatedAt: cloudAt } : null;
  const pushes = [];
  globalThis.fetch = async (url, opts = {}) => {
    const method = opts.method || 'GET';
    const json = body => ({ ok: true, status: 200, text: async () => JSON.stringify(body) });
    if (method === 'GET') return json(cloud ? [{ data: cloud.data,
      updated_at: new Date(cloud.updatedAt).toISOString() }] : []);
    if (method === 'POST' || method === 'PATCH') {
      const body = JSON.parse(opts.body);
      pushes.push(body);
      if (onPush) await onPush(body);
      cloud = { data: body.data, updatedAt: 2000 };
      return json([{ data: body.data, updated_at: new Date(2000).toISOString() }]);
    }
    return json([]);
  };
  let state = baseState();
  const toasts = [];
  const { createSyncUI } = await import('../sync-ui.js');
  const ui = createSyncUI({ getState: () => state,
    setState: next => { state = next; }, save: () => true,
    saveDurable, awaitDurableState: durable,
    ensureStateShape: s => s, saveAutoBackup: async () => {},
    isCorruptDecisionPending: () => false, getTab: () => 'hoy',
    render() {}, toast: m => toasts.push(m), field: (l, i) => i,
    openSheet() {}, closeSheet() {}, clearUndo() {}, setSkipTypedOnce() {} });
  return { ui, toasts, pushes, getState: () => state,
    setState: next => { state = next; }, cloud: () => cloud };
}

test('v281 sync · subida no sella ok hasta durable; si falla queda pendiente', async () => {
  let release; const gate = new Promise(r => { release = r; });
  const old = baseState();
  const { ui } = await makeSync({ cloudState: old,
    durable: () => gate.then(() => false) });
  ui.getState?.();
  const run = ui.runSync('manual');
  await sleep(30);
  assert.equal(ui.syncMeta().lastSyncOkAt, 900, 'aún no sella');
  release();
  await run;
  assert.equal(ui.syncMeta().lastSyncOkAt, 900, 'sin durable no hay ok nuevo');
  assert.equal(ui.syncMeta().dirty, true, 'queda pendiente para reintentar');
  assert.doesNotMatch(ui.syncStatusText(), /^Sincronizado/);
  ui.bumpSyncGeneration(); // cancela el reintento automático del test
});

test('v281 sync · descarga no se aplica ni sella si no queda durable', async () => {
  const cloudState = baseState();
  cloudState.movements.push({ id: 'cloud1', date: '2026-12-26', kind: 'gasto',
    amountCents: 500, accountId: cloudState.accounts[0].id, category: 'Otros', note: 'nube' });
  const { ui, getState } = await makeSync({ cloudState, cloudAt: 2000,
    meta: { dirty: false, lastSyncedAt: 1000 }, saveDurable: async () => false });
  const before = JSON.stringify(getState());
  await ui.runSync('manual');
  assert.equal(JSON.stringify(getState()), before, 'estado local intacto');
  assert.equal(ui.syncMeta().lastSyncOkAt, 900);
  assert.doesNotMatch(ui.syncStatusText(), /^Sincronizado/);
  ui.bumpSyncGeneration();
});

test('v281 sync · edición durante la subida queda dirty, no ok limpio', async () => {
  const old = baseState();
  let ctx;
  ctx = await makeSync({ cloudState: old, onPush: async () => {
    ctx.getState().movements.push({ id: 'durante', date: '2026-12-26', kind: 'gasto',
      amountCents: 700, accountId: ctx.getState().accounts[0].id, category: 'Otros', note: 'x' });
    ctx.ui.markLocalChange();
  } });
  ctx.getState().movements.push({ id: 'antes', date: '2026-12-26', kind: 'gasto',
    amountCents: 300, accountId: ctx.getState().accounts[0].id, category: 'Otros', note: 'y' });
  await ctx.ui.runSync('manual');
  assert.equal(ctx.ui.syncMeta().dirty, true);
  assert.notEqual(ctx.ui.syncMeta().lastSyncedHash, stateHash(ctx.getState()));
  assert.doesNotMatch(ctx.ui.syncStatusText(), /^Sincronizado/);
  ctx.ui.bumpSyncGeneration();
});

test('v281 sync · mismo hash sin durable no sella; meta sin persistir tampoco', async () => {
  const same = baseState();
  const a = await makeSync({ cloudState: same, meta: { dirty: false },
    durable: async () => false });
  a.setState(structuredClone(same));
  await a.ui.runSync('manual');
  assert.equal(a.ui.syncMeta().lastSyncOkAt, 900);
  assert.doesNotMatch(a.ui.syncStatusText(), /^Sincronizado/);
  const b = await makeSync({ cloudState: baseState(), meta: { dirty: true } });
  b.getState().movements.push({ id: 'm', date: '2026-12-26', kind: 'gasto',
    amountCents: 100, accountId: b.getState().accounts[0].id, category: 'Otros', note: 'm' });
  localStorage.quotaMeta = true;
  await b.ui.runSync('manual');
  assert.doesNotMatch(b.ui.syncStatusText(), /^Sincronizado/,
    'si la marca ok no persiste, no se anuncia');
  a.ui.bumpSyncGeneration(); b.ui.bumpSyncGeneration();
});

test('v281 · doble toque importar/restaurar y elecciones sync en curso', () => {
  const misc = src('sheets-misc.js'), sync = src('sync-ui.js');
  assert.match(misc, /replaceBusy/, 'confirmReplace con guarda en curso');
  assert.match(misc, /saveDurable/, 'importar espera durable y revierte si falla');
  assert.match(sync, /choiceBusy/, 'elecciones sync con guarda en curso');
  assert.match(src('app.js'), /saveDurable/, 'app inyecta saveDurable');
  assert.match(src('app.js'), /awaitDurableState/, 'app inyecta awaitDurableState');
});
