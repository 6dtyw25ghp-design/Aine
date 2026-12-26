// Fase 4 de la auditoría v192 (aine-v196): datos y robustez.
// 1) cuota de localStorage -> IndexedDB; aviso solo si fallan ambas.
// 2) estado de UI agrupado (ui-state.js) + restauración foco/scroll/
//    valores encapsulada (render-restore.js).
// 3) lint esc(): texto de usuario/importado solo entra en HTML vía esc().
// 4) la sustitución de regex de fuente por comportamiento vive en los
//    archivos convertidos (v176-v192, v195) y en el E2E de geometría.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const sleep = ms => new Promise(r => setTimeout(r, ms));

// --- fakes de almacenamiento (mismo patrón que v11-fase1) ---
function fakeLocalStorage() {
  const map = new Map();
  const ls = {
    map, quotaData: false,
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem(k, v) {
      if (ls.quotaData && k === 'aine-data-v1') {
        const e = new Error('quota'); e.name = 'QuotaExceededError'; throw e;
      }
      map.set(k, String(v));
    },
    removeItem: k => map.delete(k),
  };
  return ls;
}
function fakeIndexedDB() {
  const data = new Map();
  const idb = {
    data, abortWrites: false,
    open() {
      const db = {
        objectStoreNames: { contains: n => n === 'auto' },
        createObjectStore: () => ({}),
        transaction: (_name, mode) => {
          const writes = new Map(), deletes = new Set();
          const readK = k => deletes.has(k) ? undefined
            : writes.has(k) ? writes.get(k) : data.get(k);
          const req = value => {
            const r = { result: value, error: null, onsuccess: null, onerror: null };
            queueMicrotask(() => r.onsuccess?.());
            return r;
          };
          const store = {
            get: k => req(readK(k)),
            put: (v, k) => { writes.set(k, v); deletes.delete(k); return req(k); },
            delete: k => { writes.delete(k); deletes.add(k); return req(undefined); },
          };
          const tx = { objectStore: () => store, oncomplete: null, onerror: null, onabort: null };
          queueMicrotask(() => {
            if (mode === 'readwrite' && idb.abortWrites) tx.onabort?.();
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
      const r = { result: db, error: null, onsuccess: null, onerror: null, onupgradeneeded: null };
      queueMicrotask(() => { r.onupgradeneeded?.(); r.onsuccess?.(); });
      return r;
    },
  };
  return idb;
}
const baseState = () => ({
  version: 2, schemaVersion: 2, onboarded: true,
  accounts: [{ id: 'banco', name: 'Banco', type: 'banco', openingCents: 0,
    openingDate: null, openingBaselineCents: 0, confirmed: true }],
  movements: [], bote: [], shifts: [], recurring: [], scheduled: [], hora: [],
  categories: { gasto: ['Otros'], ingreso: ['Nómina'] }, settings: {},
});
async function makeStore({ seedLocal = true } = {}) {
  globalThis.localStorage = fakeLocalStorage();
  globalThis.indexedDB = fakeIndexedDB();
  if (seedLocal) localStorage.setItem('aine-data-v1', JSON.stringify(baseState()));
  const { createStore } = await import('../store.js');
  const notices = [];
  let changes = 0;
  const store = createStore({
    onLocalChange: () => { changes++; },
    notify: (msg, _undo, opts) => notices.push({ msg, kind: opts?.kind }),
    getTab: () => 'hoy',
  });
  return { store, notices, changes: () => changes };
}
const addMovement = store => {
  store.getState().movements.push({ id: 'm-cuota', date: '2026-12-19', kind: 'gasto',
    amountCents: 123, accountId: 'banco', category: 'Otros', note: 'cuota' });
};

test('v196 · cuota en localStorage: guarda en IndexedDB y no avisa', async () => {
  const { store, notices, changes } = await makeStore();
  await store.initAutoBackups();
  const mirrorBefore = localStorage.getItem('aine-data-v1');
  localStorage.quotaData = true;
  addMovement(store);
  assert.equal(store.save(), true, 'no revierte: IndexedDB aún puede guardar');
  await sleep(30);
  const inIdb = JSON.parse(indexedDB.data.get('aine-data-v1'));
  assert.equal(inIdb.movements[0].id, 'm-cuota', 'el dato nuevo está en IndexedDB');
  assert.equal(localStorage.getItem('aine-data-v1'), mirrorBefore,
    'el espejo local queda como estaba (no se retira ni se pisa a medias)');
  assert.deepEqual(notices, [], 'sin aviso: una de las dos escrituras salió');
  assert.equal(changes(), 1, 'el cambio local se marca una vez');
});

test('v196 · cuota + IndexedDB caído: avisa una vez y el reintento guarda', async () => {
  const { store, notices, changes } = await makeStore();
  await store.initAutoBackups();
  localStorage.quotaData = true;
  indexedDB.abortWrites = true;
  addMovement(store);
  assert.equal(store.save(), true, 'al llamar aún no se sabe si IndexedDB fallará');
  await sleep(30);
  assert.equal(notices.length, 1, 'avisa solo cuando han fallado ambas');
  assert.match(notices[0].msg, /No se ha podido guardar/);
  assert.equal(notices[0].kind, 'error');
  // IndexedDB vuelve: el mismo save() sin cambios nuevos reintenta y
  // vuelve a marcar el cambio (la base no quedó como «guardada»).
  indexedDB.abortWrites = false;
  const before = changes();
  assert.equal(store.save(), true);
  await sleep(30);
  assert.equal(JSON.parse(indexedDB.data.get('aine-data-v1')).movements[0].id, 'm-cuota');
  assert.equal(changes(), before + 1, 'el reintento marca el cambio local');
  assert.equal(notices.length, 1, 'sin segundo aviso');
});

test('v196 · localStorage bien + IndexedDB caído: no avisa (el espejo guardó)', async () => {
  const { store, notices } = await makeStore();
  await store.initAutoBackups();
  indexedDB.abortWrites = true;
  addMovement(store);
  assert.equal(store.save(), true);
  await sleep(30);
  assert.equal(JSON.parse(localStorage.getItem('aine-data-v1')).movements[0].id, 'm-cuota');
  assert.deepEqual(notices, []);
});

test('v196 · cuota antes de que IndexedDB esté listo: queda pendiente y entra al iniciar', async () => {
  const { store, notices } = await makeStore();
  localStorage.quotaData = true;
  addMovement(store);
  assert.equal(store.save(), true);
  await sleep(10);
  assert.deepEqual(notices, [], 'aún no se sabe: no avisar antes de intentarlo');
  await store.initAutoBackups();
  await sleep(10);
  assert.equal(JSON.parse(indexedDB.data.get('aine-data-v1')).movements[0].id, 'm-cuota');
  assert.deepEqual(notices, []);
});

test('v196 · cuota antes de iniciar + IndexedDB caído: avisa al iniciar', async () => {
  const { store, notices } = await makeStore();
  localStorage.quotaData = true;
  indexedDB.abortWrites = true;
  addMovement(store);
  assert.equal(store.save(), true);
  await store.initAutoBackups();
  await sleep(10);
  assert.equal(notices.length, 1);
  assert.match(notices[0].msg, /No se ha podido guardar/);
});

test('v196 · IndexedDB bloqueado (texto no válido) + cuota: save() falla y avisa', async () => {
  const { store, notices } = await makeStore({ seedLocal: false });
  indexedDB.data.set('aine-data-v1', '{roto-no-valido');
  await store.initAutoBackups(); // bloquea el principal: no se pisa lo ilegible
  localStorage.quotaData = true;
  store.getState().onboarded = true;
  assert.equal(store.save(), false, 'sin ninguna vía de guardado, quien llama revierte');
  await sleep(10);
  assert.equal(notices.length, 1);
  assert.equal(indexedDB.data.get('aine-data-v1'), '{roto-no-valido',
    'el texto bloqueado no se sobrescribe');
});

// --- 2) estado de UI agrupado ---
test('v196 · ui-state: un solo objeto, setUI mezcla y rechaza claves desconocidas', async () => {
  const { createUIState, UI_KEYS } = await import('../ui-state.js');
  const { ui, setUI } = createUIState({ tab: 'finanzas', calMonth: '2026-12' });
  assert.equal(ui.tab, 'finanzas');
  assert.equal(ui.finShow, 120);
  assert.deepEqual(ui.finFilter, { accountId: '', category: '', range: 'mes', pendingOnly: false });
  for (const k of ['tab', 'pendingScroll', 'calMonth', 'horaShow', 'finCatKind',
    'finFiltersOpen', 'finFilter', 'finShow', 'finMonth', 'chartSel', 'prevTabIdx',
    'tabScroll', 'pushFrom', 'pushBack', 'popTo', 'subView', 'subAnim', 'subScroll',
    'pushBackSub', 'monthSlide', 'dayRefreshPending', 'skipTypedOnce'])
    assert.ok(UI_KEYS.includes(k), `clave ${k} en el objeto UI`);
  const same = ui;
  assert.equal(setUI({ tab: 'hoy', subView: null }), ui, 'setUI devuelve el mismo objeto');
  assert.equal(ui, same, 'la identidad no cambia: nadie captura una copia vieja');
  setUI(u => ({ finShow: u.finShow + 120 }));
  assert.equal(ui.finShow, 240, 'setUI acepta función sobre el estado fresco');
  setUI({ finFilter: { ...ui.finFilter, category: 'Casa' } });
  assert.equal(ui.finFilter.category, 'Casa');
  assert.throws(() => setUI({ pestana: 'hoy' }), /desconocida/);
  assert.throws(() => setUI(null), TypeError);
  // Dos instancias no comparten el filtro ni el scroll por pestaña.
  const other = createUIState();
  other.ui.finFilter.category = 'X'; other.ui.tabScroll.hoy = 9;
  assert.equal(ui.finFilter.category, 'Casa');
  assert.equal(ui.tabScroll.hoy, undefined);
});

// --- 2) restauración foco/scroll/valores ---
test('v196 · render-restore: captura foco, valores tecleados y scroll', async () => {
  const { captureRenderState } = await import('../render-restore.js');
  const input = { id: 'set-work', value: '7,5' };
  const app = {
    contains: el => el === input || el?.inApp,
    querySelectorAll: () => [input, { id: 'new-category', value: 'Viajes' }],
  };
  const ae = { id: 'set-work', inApp: true, dataset: {}, closest: () => null };
  const snap = captureRenderState({ activeElement: ae, app, scrollY: 321 });
  assert.equal(snap.scrollY, 321);
  assert.equal(snap.focusInputId, 'set-work');
  assert.deepEqual(snap.typed, { 'set-work': '7,5', 'new-category': 'Viajes' });
  // Importar/deshacer: no resucitar valores tecleados.
  const skipped = captureRenderState({ activeElement: ae, app, scrollY: 0, skipTyped: true });
  assert.deepEqual(skipped.typed, {});
  // Botón con data-*: la clave de foco guarda solo los atributos conocidos.
  const btn = { dataset: { action: 'pay', id: 'p"1', period: '2026-12', basura: 'x' },
    closest: () => null };
  const snap2 = captureRenderState({ activeElement: btn, app, scrollY: 0 });
  assert.deepEqual(snap2.focusKey, { action: 'pay', id: 'p"1', period: '2026-12' });
  // Pestaña de la barra y cabecera compacta.
  const tabBtn = { dataset: { tab: 'ajustes' }, closest: sel => sel === '#tabbar' ? {} : null };
  assert.equal(captureRenderState({ activeElement: tabBtn, app, scrollY: 0 }).focusTab, 'ajustes');
  const cb = { dataset: {}, closest: sel => sel === '#compact-bar' ? {} : null };
  assert.equal(captureRenderState({ activeElement: cb, app, scrollY: 0 }).focusCompact, true);
});

test('v196 · render-restore: restaura valores y foco (con caída al título)', async () => {
  const { restoreTypedValues, restoreFocus, focusSelectorFor } =
    await import('../render-restore.js');
  assert.equal(focusSelectorFor({ action: 'pay', id: 'p"1\\x' }),
    '[data-action="pay"][data-id="p\\"1\\\\x"]', 'comillas y barras escapadas en el selector');
  const els = { 'set-work': { id: 'set-work', value: '8' } };
  const app = { contains: el => Object.values(els).includes(el),
    querySelector: () => null };
  const doc = { getElementById: id => els[id] || null, querySelector: () => null };
  assert.equal(restoreTypedValues({ document: doc, app, typed: { 'set-work': '7,5', fuera: 'x' } }), 1);
  assert.equal(els['set-work'].value, '7,5');
  // Foco a un campo que sigue existiendo.
  let focused = null;
  els['set-work'].focus = opts => { focused = opts; };
  const snap = { focusInputId: 'set-work', focusKey: null, focusTab: null,
    focusCompact: false, activeWasBody: false };
  assert.equal(restoreFocus({ document: doc, app, snapshot: snap }), els['set-work']);
  assert.deepEqual(focused, { preventScroll: true });
  // El control desapareció: foco al H1 (tabIndex -1), no al body.
  const h1 = { focus() { this.hit = true; } };
  const doc2 = { getElementById: () => null,
    querySelector: sel => sel.includes('h1') ? h1 : null };
  const gone = { focusInputId: null, focusKey: { action: 'pay', id: 'p1' },
    focusTab: null, focusCompact: false, activeWasBody: false };
  assert.equal(restoreFocus({ document: doc2, app, snapshot: gone }), h1);
  assert.equal(h1.tabIndex, -1); assert.equal(h1.hit, true);
  // Con hoja abierta o foco en body no se toca nada.
  assert.equal(restoreFocus({ document: doc, app, snapshot: snap, hasSheet: true }), null);
  assert.equal(restoreFocus({ document: doc, app,
    snapshot: { ...snap, activeWasBody: true } }), null);
});

test('v196 · render-restore: scroll de pestaña, subpantalla, misma página y destino', async () => {
  const { scrollAfterPaint, scrollAfterRestore } = await import('../render-restore.js');
  const calls = [];
  const win = { scrollTo: (...a) => calls.push(a) };
  const raf = fn => { calls.push(['raf']); fn(); };
  assert.equal(scrollAfterPaint({ window: win, requestAnimationFrame: raf,
    tabChanged: true, tabScrollY: 480, subAnim: null, subScroll: 0 }), 'tab');
  assert.deepEqual(calls, [[0, 480]]);
  calls.length = 0;
  assert.equal(scrollAfterPaint({ window: win, requestAnimationFrame: raf,
    tabChanged: false, tabScrollY: 0, subAnim: 'pop', subScroll: 222 }), 'sub');
  assert.deepEqual(calls, [[0, 222], ['raf'], [0, 222]],
    'pop vuelve al scroll guardado y el rAF gana al repintado');
  calls.length = 0;
  assert.equal(scrollAfterPaint({ window: win, requestAnimationFrame: raf,
    tabChanged: false, tabScrollY: 0, subAnim: 'push', subScroll: 222 }), 'sub');
  assert.deepEqual(calls, [[0, 0], ['raf'], [0, 0]], 'push empieza arriba');
  calls.length = 0;
  assert.equal(scrollAfterRestore({ window: win, document: { getElementById: () => null },
    snapshot: { scrollY: 333 }, sameTab: true, pendingScroll: null,
    reducedMotion: () => false }), 'same');
  assert.deepEqual(calls, [[{ top: 333, behavior: 'instant' }]]);
  let intoView = null;
  const target = { scrollIntoView: opts => { intoView = opts; } };
  assert.equal(scrollAfterRestore({ window: win,
    document: { getElementById: id => id === 'fin-pagos' ? target : null },
    snapshot: { scrollY: 333 }, sameTab: false, pendingScroll: 'fin-pagos',
    reducedMotion: () => true }), 'pending');
  assert.deepEqual(intoView, { behavior: 'instant', block: 'start' });
  assert.equal(scrollAfterRestore({ window: win, document: { getElementById: () => null },
    snapshot: { scrollY: 0 }, sameTab: true, pendingScroll: null,
    reducedMotion: () => false }), 'none');
});

// --- 3) lint esc() ---
// Archivos servidos: los de ASSETS en sw.js (invariante, no comportamiento).
const servedJs = () => {
  const sw = read('sw.js');
  const assets = [...sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1]
    .matchAll(/'([a-z0-9-]+\.js)'/g)].map(m => m[1]);
  return [...new Set(assets)];
};
// Extrae TODAS las interpolaciones ${...} de una línea (también las
// anidadas dentro de otra plantilla), con llaves equilibradas.
function interpolations(line) {
  const out = [];
  for (let i = 0; i + 1 < line.length; i++) {
    if (line[i] !== '$' || line[i + 1] !== '{') continue;
    let depth = 1, j = i + 2;
    while (j < line.length && depth > 0) {
      if (line[j] === '{') depth++;
      else if (line[j] === '}') depth--;
      j++;
    }
    if (depth === 0) out.push(line.slice(i + 2, j - 1));
  }
  return out;
}
// Quita los tramos esc(...) equilibrados: lo que queda es salida en crudo.
function stripEsc(expr) {
  let out = '', i = 0;
  while (i < expr.length) {
    const m = expr.slice(i).match(/\besc\s*\(/);
    if (!m) { out += expr.slice(i); break; }
    out += expr.slice(i, i + m.index);
    let depth = 1, j = i + m.index + m[0].length;
    while (j < expr.length && depth > 0) {
      if (expr[j] === '(') depth++;
      else if (expr[j] === ')') depth--;
      j++;
    }
    out += 'ESC';
    i = j;
  }
  return out;
}
// Quita las plantillas anidadas `...`: sus interpolaciones se comprueban
// por separado, así la expresión exterior solo se juzga por lo suyo.
function stripTemplates(expr) {
  let out = '', i = 0;
  while (i < expr.length) {
    if (expr[i] !== '`') { out += expr[i++]; continue; }
    i++;
    let depth = 0;
    while (i < expr.length) {
      if (expr[i] === '$' && expr[i + 1] === '{') { depth++; i += 2; continue; }
      if (expr[i] === '}' && depth > 0) { depth--; i++; continue; }
      if (expr[i] === '`' && depth === 0) { i++; break; }
      i++;
    }
    out += 'TPL';
  }
  return out;
}
// Campos que pueden traer texto de la persona o de una importación/sync.
// Salir en crudo en una plantilla HTML está prohibido: esc() o nada.
// (fecha/hora/periodo/tipo también: aunque la normalización los valida,
// la defensa en el punto de pintado no depende de eso.)
const USER_FIELD = /\.(?:name|note|category|email|municipality|accountName|id|date|period|type|kind|status|level|method|start|end|start2|end2|label|title|text|message|msg)\b/;
// Contextos que no son HTML: claves internas, selectores, comparaciones,
// argumentos de formateadores/toast/announce (escapan o van a textContent)
// y búsquedas en mapas de etiquetas. Se reconocen por forma, no por línea.
function isSafeContext(expr, line) {
  const e = stripTemplates(stripEsc(expr)).trim();
  if (!USER_FIELD.test(e)) return true;
  // Solo condición: el campo decide y las ramas no lo pintan.
  let q = -1; for (let i = 0; i < e.length; i++)
    if (e[i] === '?' && e[i + 1] !== '.' && e[i + 1] !== '?' && e[i - 1] !== '?') { q = i; break; }
  if (q > 0 && !USER_FIELD.test(e.slice(q + 1))) return true;
  // Comparación pura (aria-pressed y similares): sale true/false.
  if (/===|!==/.test(e) && !e.includes('+')) return true;
  // Índice de mapa/lista de etiquetas: sale la etiqueta, no el campo.
  if (/\}\[/.test(e) || /^\[[^\]]*\]\[/.test(e)) return true;
  // Claves/firmas internas y texto plano que se escapa al pintar o va a
  // textContent (pendingItems.text no se pinta: solo busca la acción).
  if (/overdueSig|announceKey|vencidoKeys/.test(line)) return true;
  if (/\.join\('\|'\)|firma interna/.test(line)) return true; // firma de caché, no DOM
  if (/^\s*text:/.test(line)) return true;
  if (/^(?:!|typeof\s)/.test(e) && !e.includes('?')) return true;
  // Argumento de una función que formata/escapa/no pinta HTML.
  if (/^(?:M\.\w+|fmtDate|monthName|capFirst|dias|icon|Number|String|Math\.\w+|accountOptions|categoryOptions|colOptions|holidayName|freqLabel|TYPE_LABEL|TYPE_SHORT|typeLabelFor|compactTime|relDate|dateText|match|esc|field|signField|header|openSheet|openContextMenu|amountKeypadHTML)\b/.test(e)
      && !/^\w+\([^)]*\)\s*\+/.test(e)) return true;
  // Clave de mapa/conjunto o texto de búsqueda: no llega al DOM.
  if (/(?:new Set|new Map|\.get\(|\.has\(|match\(|normalizeText|startsWith|includes\()/.test(line)) return true;
  // Selector CSS (no HTML): no inyecta marcado; el foco escapa comillas
  // en render-restore.focusSelectorFor (con test).
  if (/querySelector|closest\(|\$\(`/.test(line)) return true;
  // textContent/announce/toast: toast escapa msg y etiqueta, announce va
  // a textContent y el msg de dispatch termina en toast.
  if (/\.textContent\s*=|\bannounce\(|\btoast\(|\bmsg:/.test(line)) return true;
  return false;
}
test('v196 · lint esc(): ningún campo de usuario/importado sale en crudo en plantillas', () => {
  const offenders = [];
  for (const file of servedJs()) {
    if (['model.js', 'migrations.js', 'sync.js', 'crypto.js', 'holidays.js',
      'home-model.js', 'import-csv.js', 'store.js', 'storage-adapter.js',
      'dispatch.js', 'diagnostics.js', 'constants.js', 'boot.js', 'theme-boot.js',
      'ledger-observe.js', 'ledger-sync-observer.js', 'ledger-rollout.js',
      'ledger-rollout-store.js', 'ledger-capabilities.js', 'ledger-queue.js',
      'ui-state.js', 'render-restore.js'].includes(file)) continue; // no pintan HTML
    read(file).split('\n').forEach((line, idx) => {
      for (const expr of interpolations(line))
        if (!isSafeContext(expr, line))
          offenders.push(`${file}:${idx + 1} \${${expr.trim().slice(0, 90)}}`);
    });
  }
  assert.deepEqual(offenders, [],
    'texto de usuario/importado sin esc():\n' + offenders.join('\n'));
});

test('v196 · lint esc(): sin innerHTML/insertAdjacentHTML con datos y textContent sin esc()', () => {
  for (const file of servedJs()) {
    const src = read(file);
    assert.doesNotMatch(src, /insertAdjacentHTML|document\.write|outerHTML\s*=/, file);
    // textContent y setAttribute ya son seguros: esc() ahí enseñaría «&amp;».
    for (const [i, line] of src.split('\n').entries()) {
      if (/\.textContent\s*=/.test(line))
        assert.doesNotMatch(line, /\besc\(/, `${file}:${i + 1} esc() en textContent`);
      if (/setAttribute\(/.test(line))
        assert.doesNotMatch(line, /\besc\(/, `${file}:${i + 1} esc() en setAttribute`);
    }
  }
});

test('v196 · vistas con datos hostiles: el payload nunca sale sin escapar', async () => {
  const { createViewHoy } = await import('../view-hoy.js');
  const { createViewCalendario } = await import('../view-calendario.js');
  const { createViewFinanzas } = await import('../view-finanzas.js');
  const { createViewAjustes } = await import('../view-ajustes.js');
  const PAY = '"><svg onload=alert(1)>';
  const st = M.emptyState();
  st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01';
    a.name = PAY; });
  const today = M.todayStr();
  st.movements = [{ id: PAY, date: today, kind: 'gasto', amountCents: 100,
    category: PAY, accountId: st.accounts[0].id, note: PAY }];
  st.recurring = [{ id: PAY, name: PAY, amountCents: 100, kind: 'gasto', day: 5,
    category: PAY, accountId: st.accounts[0].id, paidPeriods: {}, skippedPeriods: [] }];
  st.scheduled = [{ id: PAY, name: PAY, date: M.addDays(today, -1), amountCents: 100,
    kind: 'gasto', category: PAY, accountId: st.accounts[0].id }];
  st.categories = { gasto: [PAY], ingreso: [PAY] };
  st.settings.municipality = PAY;
  st.settings.localHolidays = { [today]: PAY };
  const header = (title, opts = {}) => `<header><h1>${title}</h1></header>`;
  const base = {
    getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
    field: (l, i) => `<div>${l}${i}</div>`, header,
    holidaysForYear: () => [[today, PAY]], holidayName: () => PAY,
    vacMode: () => 'naturales', vacUsedCount: () => 0,
    today: () => today, clampPeriod: p => p,
    dias: n => `${n} ${n === 1 ? 'día' : 'días'}`,
    getCalMonth: () => today.slice(0, 7), setCalMonth: () => {}, getHoraShow: () => 8,
    getChartSel: () => null, setMonthSlide: () => {},
    shiftPeriod: (p, d) => d > 0 ? M.nextPeriod(p) : M.prevPeriod(p),
    prefs: {}, corrupt: {}, safeGet: () => null,
    syncStatusText: () => PAY, syncClient: { session: { user: { email: PAY } } },
    localHolidayEntries: () => [[today, PAY]], readHistory: () => [{ at: today, label: PAY }],
    readErrorLog: () => [], gesturesOff: () => false, autoBackupInfo: () => ({ rows: [] }),
    e2eState: () => 'off', ledgerObservationText: () => '', hasLegacyCopy: () => false,
    getSubView: () => null,
  };
  const views = {
    hoy: createViewHoy({ ...base, save: () => true, toast: () => {},
      fmtSignedEUR: (c, sg) => c ? `${sg}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
      setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {},
      openDaySheet: () => {}, swipeRow: inner => inner, syncAlertState: () => ({}) }).renderHoy(),
    calendario: createViewCalendario({ ...base,
      dayCell: d => `<button>${Number(d.slice(8))}</button>` }).renderCalendario(),
    finanzas: createViewFinanzas({ ...base,
      categorySummaryRows: () => [{ category: PAY, totalCents: 100 }],
      freqLabel: () => 'Día 5', fmtSignedEUR: (c, s) => M.fmtEUR(c),
      getFinMonth: () => today.slice(0, 7), getFinCatKind: () => 'gasto',
      monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
      swipeRow: inner => inner, getFinShow: () => 120,
      getFinFiltersOpen: () => true }).renderFinanzas(),
    ajustes: createViewAjustes(base).renderAjustes(),
    ajustesTurnos: createViewAjustes({ ...base, getSubView: () => 'turnos' }).renderAjustes(),
    ajustesCuenta: createViewAjustes({ ...base, getSubView: () => 'cuenta' }).renderAjustes(),
    ajustesAvanzado: createViewAjustes({ ...base, getSubView: () => 'avanzado' }).renderAjustes(),
  };
  for (const [name, html] of Object.entries(views)) {
    assert.ok(!html.includes(PAY), `${name}: payload en crudo`);
    assert.ok(!html.includes('<svg onload'), `${name}: svg inyectado`);
  }
});

test('v196 · versión aine-v196 y módulos nuevos en ASSETS + modulepreload', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v280'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v280'/);
  for (const mod of ['ui-state.js', 'render-restore.js']) {
    assert.ok(servedJs().includes(mod), `${mod} en ASSETS de sw.js`);
    assert.match(read('index.html'),
      new RegExp(`rel="modulepreload" href="${mod}"`), `${mod} precargado`);
  }
});
