// Módulos extraídos de app.js (Fase 1, Pasos 2 a 5): comportamiento con
// DOM mínimo simulado. Lo que se protege aquí es el contrato de
// inyección: ni toast ni keypad capturan el objeto de estado, porque
// deshacer/importar/sync lo reasignan entero en app.js.
import test from 'node:test';
import assert from 'node:assert/strict';

// util.js usa document/matchMedia solo dentro de sus funciones.
const toastRoot = {
  _html: '', firstChild: null,
  set innerHTML(html) {
    this._html = html;
    this.firstChild = html ? {
      classList: { add() {} }, addEventListener() {},
    } : null;
  },
  get innerHTML() { return this._html; },
};
let undoButton = null;
globalThis.document = {
  querySelector: sel => sel === '#toast-root' ? toastRoot
    : sel === '#toast-undo' ? undoButton : null,
};
globalThis.matchMedia = () => ({ matches: true }); // reduced motion: sin esperas

const { createToast } = await import('../toast.js');
const { createAmountKeypad } = await import('../keypad.js');

test('toast: deshacer usa getState/setState frescos, nunca un estado capturado', () => {
  let state = { n: 1 };
  let saves = 0, renders = 0, bumps = 0;
  const { withUndo, clearUndo } = createToast({
    getState: () => state,
    setState: next => { state = next; },
    save: () => { saves++; return true; },
    render: () => { renders++; },
    closeSheet: () => {},
    bumpChain: () => { bumps++; },
    vibrate: () => {},
  });
  undoButton = {};
  withUndo('Primero.', () => { state.n = 2; });
  assert.equal(state.n, 2);
  assert.match(toastRoot.innerHTML, /Primero\./);
  // Importar/sync reasigna el estado entero entre acciones.
  state = { n: 10 };
  undoButton = {};
  withUndo('Segundo.', () => { state.n = 11; });
  undoButton.onclick(); // deshace «Segundo»: vuelve el estado importado
  assert.equal(state.n, 10);
  assert.equal(bumps, 1);
  // La cadena sigue con «Primero» y su foto previa original.
  assert.match(toastRoot.innerHTML, /Primero\./);
  undoButton.onclick();
  assert.equal(state.n, 1);
  assert.equal(toastRoot.innerHTML, '');
  assert.ok(saves >= 4 && renders >= 4);
  // clearUndo vacía la cadena: lo anterior no resucita.
  undoButton = {};
  withUndo('Tercero.', () => { state.n = 3; });
  clearUndo();
  undoButton = {};
  withUndo('Cuarto.', () => { state.n = 4; });
  undoButton.onclick();
  assert.equal(state.n, 3);
  assert.equal(toastRoot.innerHTML, '');
});

test('keypad: HTML completo y rápidos leídos del estado fresco', () => {
  let state = { bote: [
    { amountCents: 3333, date: '2026-12-01' },
    { amountCents: 3333, date: '2026-12-02' },
  ], movements: [] };
  const { amountKeypadHTML, bindAmountKeypad } =
    createAmountKeypad({ getState: () => state, vibrate: () => {} });
  const html = amountKeypadHTML('b', { label: 'Bote' });
  assert.match(html, /id="b-display"/);
  assert.match(html, /id="b-keypad"/);
  assert.match(html, /data-key="del"/);

  const display = { textContent: '', parentElement: { setAttribute() {} },
    getAnimations: () => [] };
  const quickBox = { innerHTML: '', querySelectorAll: () => [] };
  const sheet = {
    querySelector: sel => sel === '#b-display' ? display : quickBox,
    querySelectorAll: () => [],
    addEventListener() {},
  };
  const amount = bindAmountKeypad(sheet, 'b', { initialCents: 4120, source: 'bote' });
  assert.equal(amount.cents(), 4120);
  assert.equal(amount.entered(), true);
  assert.match(quickBox.innerHTML, /33,33/);
  // El estado se reasigna (importar/sync): los rápidos deben seguirle.
  state = { bote: [
    { amountCents: 7777, date: '2026-12-03' },
    { amountCents: 7777, date: '2026-12-04' },
  ], movements: [] };
  amount.setSource('bote');
  assert.match(quickBox.innerHTML, /77,77/);
  assert.doesNotMatch(quickBox.innerHTML, /33,33/);
});

const { createSheets } = await import('../sheets.js');
const { createGestures } = await import('../gestures.js');

test('sheets: el escudo consume solo el click fantasma tras abrir hoja', () => {
  const listeners = [];
  globalThis.document = {
    addEventListener: (type, fn, opts) =>
      listeners.push({ type, fn, capture: opts === true || !!opts?.capture }),
    querySelector: () => null,
  };
  globalThis.addEventListener = () => {}; // popstate de la cadena de hojas
  const sheets = createSheets({ render: () => {}, consumeDayRefresh: () => false });
  const fire = (type, capture, props = {}) => {
    const e = { pointerId: 1, pointerType: 'touch', button: 0, detail: 1,
      clientX: 196, clientY: 780, prevented: false, stopped: false,
      preventDefault() { this.prevented = true; },
      stopImmediatePropagation() { this.stopped = true; }, ...props };
    for (const l of listeners.filter(x => x.type === type && x.capture === capture)) l.fn(e);
    return e;
  };
  fire('pointerdown', true);
  sheets.markSheetChangedForActivePointers(); // la hoja se abre en pointerup
  fire('pointerup', false);
  assert.equal(fire('click', true).stopped, true); // fantasma consumido
  fire('pointerdown', true);
  fire('pointerup', false);
  assert.equal(fire('click', true).stopped, false); // toque real intacto
  sheets.bumpChainToken(); // invalidar encadenados no rompe el escudo
  sheets.armGhostClickShield(10, 10);
  assert.equal(fire('click', true, { clientX: 10, clientY: 10 }).stopped, true);
});

test('gestures: swipeRow, supresión de click y swipe de calendario sin DOM', () => {
  let tab = 'hoy';
  const g = createGestures({
    getTab: () => tab, setTab: next => { tab = next; },
    savePrefs: () => {}, render: () => {}, openAddMenu: () => {},
    vibrate: () => {}, armGhostClickShield: () => {}, bumpChainToken: () => {},
    onSwipeWeek: () => {}, onSwipeMonth: () => {},
  });
  const html = g.swipeRow('<button>Fila</button>', '<button>Borrar</button>');
  assert.match(html, /class="swipe"/);
  assert.match(html, /tabindex="-1" aria-hidden="true">Borrar/);
  assert.equal(g.isClickSuppressed(), false);
  g.resetOpenSwipe();
  g.closeOpenSwipeOutside({}); // sin fila abierta: no-op
  g.bindCalendarSwipe({ querySelector: () => null }); // sin rejilla: no-op
  g.repositionPill(); // sin barra pintada aún: no-op
});

const { createStore } = await import('../store.js');
const { createSyncUI } = await import('../sync-ui.js');

const fakeStorage = () => {
  const map = new Map();
  return {
    map,
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: k => map.delete(k),
  };
};

test('store: datos dañados bloquean save hasta decidir y respaldan el texto', () => {
  globalThis.localStorage = fakeStorage();
  localStorage.setItem('aine-data-v1', '{roto');
  localStorage.setItem('aine-prefs-v1',
    JSON.stringify({ tab: 'finanzas', calView: 'semana', calcOpen: true }));
  let changes = 0;
  const store = createStore({
    onLocalChange: () => { changes++; }, notify: () => {},
    getTab: () => 'finanzas',
  });
  assert.equal(store.corrupt.decisionPending, true);
  assert.equal(store.corrupt.raw, '{roto');
  assert.ok(store.corrupt.backupKey?.startsWith('aine-corrupt-backup'));
  assert.equal(localStorage.getItem(store.corrupt.backupKey), '{roto');
  assert.equal(store.save(), false); // nada se sobrescribe sin decidir
  assert.equal(localStorage.getItem('aine-data-v1'), '{roto');
  assert.equal(changes, 0);
  // Preferencias en su punto de carga; calcOpen sobrevive a savePrefs.
  const prefs = store.loadPrefs();
  assert.equal(prefs.tab, 'finanzas');
  store.savePrefs();
  assert.deepEqual(JSON.parse(localStorage.getItem('aine-prefs-v1')),
    { tab: 'finanzas', calcOpen: true, weekClosed: false, calStyle: 'relleno', calView: 'semana', backupRemindAt: 0, lastMovement: {}, theme: 'dark' }); // v217 S4 calView local; v250 P2-15 lastMovement local
  // Decidido: save escribe aine-data-v1 y avisa del cambio local.
  store.corrupt.decisionPending = false;
  const next = store.getState();
  store.setState(next);
  assert.equal(store.getState(), next);
  assert.equal(store.save(), true);
  assert.equal(changes, 0); // sin cambios no marca dirty: no pisa la nube nueva
  store.getState().onboarded = true;
  assert.equal(store.save(), true);
  assert.equal(changes, 1); // cambio real sí avisa
  assert.doesNotThrow(() => JSON.parse(localStorage.getItem('aine-data-v1')));
});

test('sync-ui: sin sesión es local, runSync no-op y errores clasificados', async () => {
  globalThis.localStorage = fakeStorage();
  const ui = createSyncUI({
    getState: () => ({}), setState: () => {}, save: () => true,
    ensureStateShape: st => st, isCorruptDecisionPending: () => false,
    getTab: () => 'hoy', render: () => {}, toast: () => {},
    field: () => '', openSheet: () => {}, closeSheet: () => {},
    clearUndo: () => {}, setSkipTypedOnce: () => {},
  });
  assert.equal(ui.syncClient.session, null);
  assert.equal(ui.getSyncStatus(), 'local');
  ui.markLocalChange(); // sin sesión: marca local, no programa nada
  await ui.runSync('manual'); // no-op sin sesión
  assert.match(ui.syncErrorText({ code: '42501', message: 'permission denied for table aine_data' }),
    /Falta el permiso de la tabla/);
  assert.match(ui.syncErrorText({ status: 404, message: 'nope' }),
    /Falta crear la tabla/);
  ui.setSyncStatus('local');
  assert.equal(ui.getSyncStatus(), 'local');
});

const { createDispatch } = await import('../dispatch.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const M = await import('../model.js');

test('dispatch: con deshacer envuelve withUndo; sin deshacer muta, guarda, pinta y avisa en orden', () => {
  const calls = [];
  const { dispatch } = createDispatch({
    withUndo: (msg, fn) => { calls.push('withUndo:' + msg); fn(); },
    save: () => { calls.push('save'); return true; },
    render: () => calls.push('render'),
    toast: msg => calls.push('toast:' + msg),
  });
  let n = 0;
  dispatch({ msg: 'Bote apuntado.', mutate: () => { n = 1; } });
  assert.equal(n, 1);
  assert.deepEqual(calls, ['withUndo:Bote apuntado.']);
  calls.length = 0;
  const saved = dispatch({ undo: false, msg: 'Ajuste guardado.',
    mutate: () => { calls.push('mutate'); }, after: () => calls.push('after') });
  assert.equal(saved, true);
  assert.deepEqual(calls, ['mutate', 'save', 'render', 'toast:Ajuste guardado.', 'after']);
  calls.length = 0;
  dispatch({ undo: false, persist: false, mutate: () => calls.push('nav') });
  assert.deepEqual(calls, ['nav', 'render']); // navegación: ni save ni toast
});

test('view-finanzas: pinta con getState fresco tras reasignar el estado entero', () => {
  let state = M.emptyState();
  const view = createViewFinanzas({
    getState: () => state,
    header: title => `<h1>${title}</h1>`,
    categorySummaryRows: () => [],
    freqLabel: () => '',
    today: () => '2026-12-11',
    fmtSignedEUR: cents => M.fmtEUR(cents),
    dias: n => `${n} días`,
    getFinMonth: () => '2026-12',
    getFinCatKind: () => 'gasto',
    monthNav: () => '',
  });
  assert.match(view.renderFinanzas(), /Finanzas/);
  state = M.emptyState(); // importar/sync reasignan: la vista no captura el viejo
  state.accounts[0].name = 'Efectivo nuevo';
  assert.match(view.renderFinanzas(), /Efectivo nuevo/);
});
