// v219 core (A4/D/E/F-propuestas): sin CSS/vistas/hojas/versión.
// A4 reloj, D1 sellado por tocadas + debounce IDB, D2 merge/normalize,
// D3 aviso de espejo (hook), E1 muertos seguros, E2 CI, E4 ASSETS,
// F propuestas sin ejecutar. Cifras y formato de datos intactos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import vm from 'node:vm';
import * as M from '../model.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const exists = f => existsSync(new URL('../' + f, import.meta.url));
const clone = x => JSON.parse(JSON.stringify(x));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const NOW = Date.UTC(2026, 11, 20, 12);
const H = 36e5;
const mv = (note, updatedAt, id = 'm1') => ({ id, date: '2026-12-01',
  kind: 'gasto', category: 'Comida', accountId: 'banco',
  amountCents: 100, note, updatedAt });
const st = rows => { const s = M.emptyState(); s.movements = rows; return s; };

// ---------- A4 · reloj: 12h/now y desempate stamp vs recorte ----------
test('v219 A4 · +12/+23/+24 ganan a now; +36 recortado pierde sin conflicto', () => {
  for (const h of [12, 23, 24]) {
    const r = M.mergeStates(st([mv('now', NOW)]), st([mv('futuro', NOW + h * H)]), NOW);
    assert.equal(r.state.movements[0].note, 'futuro', `+${h}h dentro de tolerancia`);
    assert.equal(r.conflicts.length, 0, `+${h}h sin conflicto`);
    const rev = M.mergeStates(st([mv('futuro', NOW + h * H)]), st([mv('now', NOW)]), NOW);
    assert.equal(rev.state.movements[0].note, 'futuro', `+${h}h conmutativo`);
  }
  const r = M.mergeStates(st([mv('now', NOW)]), st([mv('futuro', NOW + 36 * H)]), NOW);
  assert.equal(r.state.movements[0].note, 'now', '+36h recortado no gana a now');
  assert.equal(r.conflicts.length, 0, '+36h: desempate, no conflicto espurio');
  assert.ok(r.state.movements[0].updatedAt <= NOW + 24 * H);
  const rev = M.mergeStates(st([mv('futuro', NOW + 36 * H)]), st([mv('now', NOW)]), NOW);
  assert.equal(rev.state.movements[0].note, 'now', '+36h conmutativo');
  assert.equal(rev.conflicts.length, 0);
  // Empate real en now con contenido distinto: conflicto, como siempre.
  const tie = M.mergeStates(st([mv('a', NOW)]), st([mv('b', NOW)]), NOW);
  assert.equal(tie.conflicts.length, 1, 'empate now/now sigue preguntando');
});

test('v219 A4 · edición causal tras ver +12/+23/+24/+36 gana determinista', () => {
  for (const h of [12, 23, 24, 36]) {
    const prev = st([mv('antes', NOW + h * H)]);
    const next = clone(prev);
    next.movements[0].note = 'editada';
    M.stampStateChanges(prev, next, NOW);
    for (const [a, b] of [[next, prev], [prev, next]]) {
      const r = M.mergeStates(clone(a), clone(b), NOW);
      assert.equal(r.state.movements[0].note, 'editada', `causal +${h}h`);
      assert.equal(r.conflicts.length, 0, `causal +${h}h sin conflicto`);
    }
  }
});

test('v219 A4 · tombstone y ajustes con el mismo desempate', () => {
  // Tombstone +36 no borra una edición de now; tombstone now sí borra
  // la fila +36 recortada; borrado causal tras ver +36 sí borra.
  const cloud = st([]); cloud.tombstones = [{ c: 'movements', id: 'm1', at: NOW + 36 * H }];
  assert.equal(M.mergeStates(st([mv('now', NOW)]), cloud, NOW).state.movements.length, 1);
  const cloud2 = st([]); cloud2.tombstones = [{ c: 'movements', id: 'm1', at: NOW }];
  assert.equal(M.mergeStates(st([mv('futuro', NOW + 36 * H)]), cloud2, NOW).state.movements.length, 0);
  const prev = st([mv('antes', NOW + 36 * H)]);
  const next = clone(prev); next.movements = [];
  M.stampStateChanges(prev, next, NOW);
  assert.equal(M.mergeStates(clone(next), clone(prev), NOW).state.movements.length, 0,
    'borrado causal tras +36');
  // Ajustes: +36 pierde contra now; edición causal tras +36 gana.
  const a = M.emptyState(); a.settings.municipality = 'now';
  a.settingsUpdatedAt = { municipality: NOW };
  const b = M.emptyState(); b.settings.municipality = 'futuro';
  b.settingsUpdatedAt = { municipality: NOW + 36 * H };
  const r = M.mergeStates(clone(a), clone(b), NOW);
  assert.equal(r.state.settings.municipality, 'now');
  assert.equal(r.conflicts.length, 0);
  const edited = clone(b); edited.settings.municipality = 'editada';
  M.stampStateChanges(b, edited, NOW);
  const r2 = M.mergeStates(clone(edited), clone(b), NOW);
  assert.equal(r2.state.settings.municipality, 'editada');
  assert.equal(r2.conflicts.length, 0);
});

// ---------- D1 · sellado por filas tocadas, equivalencia y conteo ----------
function seededState(n = 60) {
  const s = M.emptyState();
  for (let i = 0; i < n; i++)
    s.movements.push({ id: 'm' + i, date: '2026-12-01', kind: 'gasto',
      category: 'Comida', accountId: 'banco', amountCents: 100 + i,
      note: 'n' + i, link: null, updatedAt: 1000 + i });
  s.bote = [{ id: 'b1', date: '2026-12-02', amountCents: 5000,
    status: 'cobrado', method: 'efectivo', note: '', updatedAt: 2000 }];
  s.shifts = [{ date: '2026-12-02', type: 'trabajado', start: '09:00',
    end: '17:00', updatedAt: 2000 }];
  return s;
}

test('v219 D1 · tocadas ≡ diff completo (propiedad, semilla fija)', () => {
  let seed = 219219;
  const rnd = () => { seed = seed * 1103515245 + 12345 & 0x7fffffff; return seed / 0x7fffffff; };
  for (let round = 0; round < 40; round++) {
    const live = seededState(30);
    const baseline = M.createStampBaseline(live);
    const prev = clone(live);
    // Mutaciones en vivo: editar, borrar, añadir, ajustes, categorías.
    for (let op = 0; op < 8; op++) {
      const k = Math.floor(rnd() * 6);
      if (k === 0 && live.movements.length)
        live.movements[Math.floor(rnd() * live.movements.length)].note = 'x' + round + '-' + op;
      else if (k === 1 && live.movements.length > 5)
        live.movements.splice(Math.floor(rnd() * live.movements.length), 1);
      else if (k === 2)
        live.movements.push({ id: `nuevo-${round}-${op}`, date: '2026-12-03',
          kind: 'ingreso', category: 'Nómina', accountId: 'banco',
          amountCents: 12345, note: '', link: null });
      else if (k === 3) live.bote[0].amountCents += 100;
      else if (k === 4) live.settings.municipality = 'Pueblo ' + op;
      else live.categories.gasto = [...live.categories.gasto, 'Extra' + op];
    }
    if (round % 5 === 4) live.shifts = []; // borrado por fecha
    const fullNext = clone(live);
    const touched = M.touchedSinceStamp(baseline, live);
    const changedTouched = M.stampStateChanges(clone(prev), live, 500000, touched);
    const changedFull = M.stampStateChanges(clone(prev), fullNext, 500000);
    assert.equal(changedTouched, changedFull, `ronda ${round}: conteo`);
    assert.deepEqual(clone(live), clone(fullNext), `ronda ${round}: estado sellado idéntico`);
  }
});

test('v219 D1 · conteo rowContent: 1 edición entre 2000 no recalcula todo', () => {
  const live = seededState(2000);
  const baseline = M.createStampBaseline(live);
  const prev = clone(live);
  live.movements[1234].note = 'tocada';
  const before = M.rowContentStats().computations;
  const touched = M.touchedSinceStamp(baseline, live);
  const changed = M.stampStateChanges(prev, live, 500000, touched);
  const used = M.rowContentStats().computations - before;
  assert.equal(changed, 1);
  assert.equal(live.movements[1234].updatedAt, 500000);
  assert.ok(used <= 10, `rowContent calculados: ${used} (antes ~4000)`);
});

test('v219 D1 · fallback diff: colección omitida y claves duplicadas', () => {
  const live = seededState(10);
  const baseline = M.createStampBaseline(live);
  const prev = clone(live);
  live.bote = []; // sin hint de bote: el diff completo lo detecta
  const changed = M.stampStateChanges(prev, live, 500000,
    { movements: new Set() });
  assert.equal(changed, 1);
  assert.ok(live.tombstones.some(t => t.c === 'bote'));
  // Duplicados: touchedSinceStamp deja la colección en fallback.
  const dup = seededState(5);
  dup.movements.push({ ...dup.movements[0], note: 'dup' });
  const dupBase = M.createStampBaseline(dup);
  const touched = M.touchedSinceStamp(dupBase, dup);
  assert.equal(touched.movements, undefined, 'duplicados → fallback diff');
});

test('v219 D1 · debounce IDB coalesce la ráfaga, espejo síncrono intacto', async () => {
  const { createStorageAdapter } = await import('../storage-adapter.js');
  const localMap = new Map();
  const local = { getItem: k => localMap.get(k) ?? null,
    setItem: (k, v) => localMap.set(k, v), removeItem: k => localMap.delete(k) };
  const puts = [];
  let stored = '';
  const idb = { get: async () => stored,
    put: async (_k, text) => { puts.push(text); stored = text; } };
  const adapter = createStorageAdapter({ local, idb, debounceMs: 40 });
  const first = adapter.write('uno');
  assert.equal(localMap.get('aine-data-v1'), 'uno', 'espejo síncrono');
  await first; // primera escritura: inmediata, sin esperar al debounce
  assert.deepEqual(puts, ['uno']);
  const burst = [adapter.write('dos'), adapter.write('tres'), adapter.write('cuatro')];
  assert.equal(localMap.get('aine-data-v1'), 'cuatro', 'espejo siempre al día');
  await sleep(10);
  assert.deepEqual(puts, ['uno'], 'ráfaga aún coalesciendo');
  await Promise.all(burst);
  assert.deepEqual(puts, ['uno', 'cuatro'], 'solo viaja el último texto');
  assert.equal(stored, 'cuatro');
  assert.equal(adapter.backend(), 'indexedDB');
  // flush() fuerza lo pendiente sin esperar.
  const pending = adapter.write('cinco');
  const flushed = adapter.flush();
  await Promise.all([pending, flushed]);
  assert.equal(stored, 'cinco');
});

// ---------- D2 · merge/normalize sin cambiar resultados ----------
test('v219 D2 · isDateStr y normalizeText equivalen en los bordes', () => {
  for (const [s, ok] of [['2026-12-20', true], ['2024-02-29', true],
    ['2026-02-29', false], ['2026-02-30', false], ['2026-13-01', false],
    ['2026-00-10', false], ['2026-01-00', false], ['2026-04-31', false],
    ['0000-02-29', true], ['1900-02-29', false], ['2000-02-29', true],
    ['2026-1-01', false], ['x', false], [null, false], [20261220, false]])
    assert.equal(M.isDateStr(s), ok, String(s));
  assert.equal(M.normalizeText('Nómina'), 'nomina');
  assert.equal(M.normalizeText('Nómina'), 'nomina', 'caché no altera');
  assert.equal(M.normalizeText(null), '');
  const raw = seededState(50);
  const norm = M.normalizeState(clone(raw));
  assert.equal(norm.movements.length, 50);
  assert.equal(norm.movements[49].amountCents, 149);
  // Fusión con conflicto real intacta: mismo empate, mismo provisional.
  const r = M.mergeStates(st([mv('a', 1000)]), st([mv('b', 1000)]), 5000);
  assert.equal(r.conflicts.length, 1);
  assert.equal(r.state.movements[0].note, 'a');
});

// ---------- D3 · aviso espejo no cabe (hook) + boot/export IDB ----------
function fakeLocalStorage() {
  const map = new Map();
  const ls = { map, quotaData: false,
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem(k, v) {
      if (ls.quotaData && k === 'aine-data-v1') throw new Error('quota');
      map.set(k, String(v));
    },
    removeItem: k => map.delete(k) };
  return ls;
}
function fakeIndexedDB() {
  const data = new Map();
  return { data, open() {
    const db = { objectStoreNames: { contains: n => n === 'auto' },
      createObjectStore: () => ({}),
      transaction: (_n, mode) => {
        const writes = new Map();
        const req = value => { const r = { result: value };
          queueMicrotask(() => r.onsuccess?.()); return r; };
        const store = { get: k => req(writes.has(k) ? writes.get(k) : data.get(k)),
          put: (v, k) => { writes.set(k, v); return req(k); },
          delete: k => { writes.delete(k); return req(undefined); } };
        const tx = { objectStore: () => store };
        queueMicrotask(() => {
          if (mode === 'readwrite') for (const [k, v] of writes) data.set(k, v);
          tx.oncomplete?.();
        });
        return tx;
      }, close() {} };
    const r = { result: db };
    queueMicrotask(() => { r.onupgradeneeded?.(); r.onsuccess?.(); });
    return r;
  } };
}

test('v219 D3 · espejo sin sitio: hook de aviso para Ajustes › Datos', async () => {
  globalThis.localStorage = fakeLocalStorage();
  globalThis.indexedDB = fakeIndexedDB();
  const base = { version: 2, schemaVersion: 2, onboarded: true,
    accounts: [{ id: 'banco', name: 'Banco', type: 'banco', openingCents: 0,
      openingDate: null, openingBaselineCents: 0, confirmed: true }],
    movements: [], bote: [], shifts: [], recurring: [], scheduled: [],
    hora: [], categories: { gasto: ['Otros'], ingreso: ['Nómina'] }, settings: {} };
  localStorage.setItem('aine-data-v1', JSON.stringify(base));
  const { createStore } = await import('../store.js');
  const store = createStore({ onLocalChange: () => {}, notify: () => {},
    getTab: () => 'ajustes' });
  await store.initAutoBackups();
  assert.equal(store.autoBackupInfo().mirrorWarning, '', 'sin aviso si cabe');
  localStorage.quotaData = true;
  store.getState().movements.push({ id: 'm1', date: '2026-12-20',
    kind: 'gasto', amountCents: 100, accountId: 'banco',
    category: 'Otros', note: '' });
  assert.equal(store.save(), true);
  await sleep(30);
  const info = store.autoBackupInfo();
  assert.match(info.mirrorWarning, /espejo/i, 'hook mirrorWarning');
  assert.match(info.warning, /espejo/i,
    'warning ya se pinta en Datos: no hace falta tocar la vista');
  assert.ok(JSON.parse(indexedDB.data.get('aine-data-v1')).movements.length,
    'el dato sí está en IndexedDB');
  localStorage.quotaData = false;
  store.getState().movements[0].note = 'otra vez';
  assert.equal(store.save(), true);
  assert.equal(store.autoBackupInfo().mirrorWarning, '', 'se limpia al caber');
});

test('v219 D3 · boot/export elige lo más reciente entre espejo, IDB y copias', async () => {
  const timers = [], listeners = {}, buttons = {};
  const appEl = { innerHTML: '' };
  const viejo = JSON.stringify({ movements: [{ id: 1, updatedAt: NOW }] });
  const copia = JSON.stringify({ movements: [{ id: 2, updatedAt: NOW + 1000 }] });
  const nuevo = JSON.stringify({ movements: [{ id: 3, updatedAt: NOW + 2000 }] });
  const idbData = { 'aine-data-v1': nuevo,
    slots: [{ at: new Date(NOW + 1000).toISOString(), text: copia }] };
  const document = { readyState: 'complete',
    getElementById: id => id === 'app' ? appEl : (buttons[id] ||= {}),
    createElement: () => ({ click() {}, remove() {} }),
    body: { appendChild() {} },
    addEventListener: (t, fn) => { listeners[t] = fn; } };
  const window = { addEventListener: (t, fn) => { listeners[t] = fn; },
    caches: { keys: async () => [], delete: async () => true } };
  window.self = window; window.top = window;
  const sandbox = { window, document, navigator: { onLine: true },
    location: { reload: () => {} },
    localStorage: { getItem: k => k === 'aine-data-v1' ? viejo : null,
      setItem: () => {} },
    sessionStorage: { getItem: () => null, setItem: () => {} },
    caches: window.caches,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    Blob: class { constructor(parts) { this.parts = parts; } },
    File: class { constructor(parts, name) { this.parts = parts; this.name = name; } },
    URL: { createObjectURL: b => { sandbox.__blob = b; return 'blob:x'; },
      revokeObjectURL: () => {} },
    indexedDB: { open: () => { const req = {};
      queueMicrotask(() => { req.result = {
        objectStoreNames: { contains: () => true },
        transaction: () => ({ objectStore: () => ({ get: key => {
          const r = {}; queueMicrotask(() => { r.result = idbData[key]; r.onsuccess?.(); });
          return r; } }) }), close() {} }; req.onsuccess?.(); });
      return req; } } };
  vm.createContext(sandbox);
  vm.runInContext(read('boot.js'), sandbox);
  for (const t of [...timers]) t.fn();
  await sleep(0);
  assert.match(appEl.innerHTML, /Exportar datos crudos/);
  await buttons['boot-export'].onclick();
  await sleep(0); await sleep(0);
  assert.equal(sandbox.__blob.parts.join(''), nuevo,
    'exporta IndexedDB principal si es lo más reciente');
});

// ---------- E1 · muertos seguros fuera; screenshots NO ----------
test('v219 E1 · muertos de raíz fuera, vivos y screenshots intactos', () => {
  for (const dead of ['test_ui.py', 'capturas_regresion.py',
    'requirements.txt', 'fixture-v3.json', 'alex.webp', 'aine.svg'])
    assert.equal(exists(dead), false, `${dead} borrado (sin referencias vivas)`);
  assert.equal(exists('tests/fixture-v3.json'), true, 'fixture vivo en tests/');
  assert.equal(exists('screenshot-hoy.svg'), true, 'screenshots SVG: propuesta, no borrado');
  assert.equal(exists('screenshot-calendario.svg'), true);
  assert.equal(exists('CAMBIOS.md'), true, 'CAMBIOS se valora, no se rompe');
  assert.equal(exists('CHANGELOG-archive.md'), true);
});

// ---------- E2 · CI alineada ----------
test('v219/v228 E2 · CI preparada en docs con TS 5.9.3, caché y build', () => {
  // v228: el ci.yml real sigue antiguo (la integración no puede
  // escribir workflows, 403); exigirlo aquí ponía rojo todo checkout
  // limpio. La versión preparada vive en docs/ci-workflow.yml y su
  // pegado en .github/workflows/ci.yml es paso manual de Adri.
  for (const f of ['docs/ci-workflow.yml']) {
    const ci = read(f);
    assert.match(ci, /typescript@5\.9\.3/, f);
    assert.doesNotMatch(ci, /typescript@5\.6\.3/, f);
    assert.match(ci, /check-cache-version\.mjs/, f);
    assert.match(ci, /scripts\/build\.mjs/, f);
  }
});

// ---------- E4 · ASSETS medidos ----------
test('v219 E4 · ASSETS existen y el peso total queda acotado', () => {
  const sw = read('sw.js');
  const assets = [...sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1]
    .matchAll(/'([^']+)'/g)].map(m => m[1]).filter(a => a !== '.');
  let total = 0;
  for (const a of assets) { assert.ok(exists(a), a); total += statSync(new URL('../' + a, import.meta.url)).size; }
  assert.ok(assets.length >= 40);
  assert.ok(total < 1_380_000, // v302 auditoría completa
     `ASSETS ${total} bytes`); // v293: +perf/nav-cache/chrome; v301: metadata sync
});

// ---------- F · propuestas, sin ejecutar ----------
test('v219 F · docs/v219-propuestas.md: ledger, registro y archivado', () => {
  const doc = read('docs/v219-propuestas.md');
  for (const needle of [/ledger/i, /registro/i, /archivad/i,
    /NO ejecutar|sin ejecutar/i, /screenshot/i, /CAMBIOS/,
    /espejo/i, /ASSETS/, /403/])
    assert.match(doc, needle, String(needle));
});
