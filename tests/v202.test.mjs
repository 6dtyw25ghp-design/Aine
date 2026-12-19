// aine-v202 · auditoría A: theme-boot sin globales, frase de cifrado
// de 60 bits, entradas numéricas estrictas, puesta en marcha atómica
// y categoría __proto__ rechazada. Test primero en rojo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import * as M from '../model.js';
import { parseHoursText, parseIntStrict } from '../util.js';
import {
  PASSPHRASE_WORDS, generatePassphrase, passphraseStrength,
  passphraseBits, encryptState, unlockState,
} from '../crypto.js';
import { createActions } from '../actions.js';
import { createViewHoy } from '../view-hoy.js';
import { createDispatch } from '../dispatch.js';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

// ---------- A1 · theme-boot ----------
function runThemeBoot(theme) {
  const metas = {
    'meta[name="theme-color"]': { content: '' },
    'meta[name="apple-mobile-web-app-status-bar-style"]': { content: 'black-translucent' },
  };
  const documentElement = { dataset: {} };
  let statusText = '';
  const sandbox = {
    document: { documentElement, querySelector: s => metas[s] || null },
    localStorage: {
      getItem: k => (k === 'aine-theme' ? theme : null),
      setItem: () => {},
    },
    matchMedia: () => ({ matches: false }),
  };
  // window.status real: accesor que solo acepta texto.
  Object.defineProperty(sandbox, 'status', {
    get: () => statusText,
    set: v => { statusText = String(v); },
    enumerable: true, configurable: true,
  });
  const before = Object.keys(sandbox).sort();
  vm.createContext(sandbox);
  vm.runInContext(read('theme-boot.js'), sandbox);
  return { metas, documentElement, sandbox, before, statusText: () => statusText };
}
test('v202 A1: theme-boot en claro pone default y no crea globales ni pisa window.status', () => {
  const r = runThemeBoot('light');
  assert.equal(r.documentElement.dataset.theme, 'light');
  assert.equal(r.metas['meta[name="theme-color"]'].content, '#f2f2f7');
  assert.equal(
    r.metas['meta[name="apple-mobile-web-app-status-bar-style"]'].content, 'default');
  assert.equal(r.statusText(), '');
  assert.deepEqual(Object.keys(r.sandbox).sort(), r.before);
});
test('v202 A1: theme-boot en oscuro pone black-translucent sin globales', () => {
  const r = runThemeBoot('dark');
  assert.equal(r.documentElement.dataset.theme, 'dark');
  assert.equal(
    r.metas['meta[name="apple-mobile-web-app-status-bar-style"]'].content,
    'black-translucent');
  assert.equal(r.statusText(), '');
  assert.deepEqual(Object.keys(r.sandbox).sort(), r.before);
});

// ---------- A2 · frase de cifrado ----------
test('v202 A2: lista de 1024 palabras sin duplicados ni tildes', () => {
  assert.equal(PASSPHRASE_WORDS.length, 1024);
  assert.equal(new Set(PASSPHRASE_WORDS).size, 1024);
  for (const w of PASSPHRASE_WORDS) assert.match(w, /^[a-z]{3,}$/, w);
});
test('v202 A2: genera 6 palabras de la lista (≈60 bits) con muestreo de 10 bits', () => {
  const phrase = generatePassphrase();
  const words = phrase.split(' ');
  assert.equal(words.length, 6);
  for (const w of words) assert.ok(PASSPHRASE_WORDS.includes(w), w);
  assert.ok(6 * Math.log2(PASSPHRASE_WORDS.length) >= 60);
  // Muestreo sin sesgo: 16 bits aleatorios con máscara de 10; el índice
  // sale tal cual, sin módulo ni rechazo.
  const original = globalThis.crypto.getRandomValues;
  const seq = [0, 1, 1023, 1024, 2047, 65535];
  let i = 0;
  globalThis.crypto.getRandomValues = arr => {
    const v = seq[i++];
    arr[0] = v >> 8; arr[1] = v & 0xff;
    return arr;
  };
  try {
    assert.equal(generatePassphrase(),
      [0, 1, 1023, 0, 1023, 1023].map(n => PASSPHRASE_WORDS[n]).join(' '));
  } finally { globalThis.crypto.getRandomValues = original; }
});
test('v202 A2: fuerza por bits con penalización de repeticiones', () => {
  // 12 veces «a»: como mucho Débil (1), nunca Fuerte.
  assert.ok(passphraseStrength('a a a a a a a a a a a a') <= 1);
  assert.ok(passphraseStrength('casa casa casa casa casa casa') <= 1);
  assert.ok(passphraseBits('a a a a a a a a a a a a') < 45);
  // La antigua generada (5 palabras de 64 = 30 bits) ya no es Fuerte.
  assert.ok(passphraseStrength('alba arena barco brisa campo') < 3);
  // 6 palabras distintas de la lista = 60 bits: Fuerte.
  const six = PASSPHRASE_WORDS.slice(0, 6).join(' ');
  assert.ok(passphraseBits(six) >= 60);
  assert.ok(passphraseStrength(six) >= 3);
  assert.ok(passphraseStrength('corta') < passphraseStrength(six));
});
test('v202 A2: un sobre con frase antigua sigue abriendo', async () => {
  const env = await encryptState({ ok: 1 }, 'alba arena barco brisa campo');
  assert.deepEqual((await unlockState(env, 'alba arena barco brisa campo')).state,
    { ok: 1 });
});
test('v202 A2: la UI anuncia 6 palabras · ≈60 bits', () => {
  assert.match(read('sync-ui.js'), /6 palabras · ≈60 bits/);
  assert.doesNotMatch(read('sync-ui.js'), /cinco palabras/);
});

// ---------- A3 · entradas numéricas ----------
test('v202 A3: parseHoursText acepta 7, 7,5, 7.5, 7:30 y 7h30', () => {
  assert.equal(parseHoursText('7'), 420);
  assert.equal(parseHoursText('7,5'), 450);
  assert.equal(parseHoursText('7.5'), 450);
  assert.equal(parseHoursText('7:30'), 450);
  assert.equal(parseHoursText('7h30'), 450);
  assert.equal(parseHoursText(' 8 '), 480);
  assert.equal(parseHoursText('0,5'), 30);
});
test('v202 A3: parseHoursText y parseIntStrict rechazan lo permisivo', () => {
  for (const bad of ['8abc', '1e1', 'Infinity', '', '-1', '7:60', '7:5:5',
    'abc', '7,5,5', 'NaN', '0x10'])
    assert.equal(parseHoursText(bad), null, bad);
  assert.equal(parseIntStrict('22'), 22);
  assert.equal(parseIntStrict(' 7 '), 7);
  for (const bad of ['22,5', '1e2', '', '-1', '7.0', 'abc', 'Infinity'])
    assert.equal(parseIntStrict(bad), null, bad);
});
function actionsHarness() {
  const state = M.normalizeState({ onboarded: true });
  const toasts = [];
  const { handleChange } = createActions({
    getState: () => state, render: () => {},
    toast: (m, _a, o) => toasts.push({ m, kind: o?.kind }),
    dispatch: ({ mutate }) => { mutate(); return true; },
    nav: {},
  });
  return { state, toasts, handleChange };
}
test('v202 A3: Ajustes guarda 7:30 y rechaza 8abc/1e1/Infinity sin guardar', () => {
  const { state, toasts, handleChange } = actionsHarness();
  const before = state.settings.workdayMinutes;
  handleChange({ target: { id: 'set-work', value: '7:30' } });
  assert.equal(state.settings.workdayMinutes, 450);
  for (const bad of ['8abc', '1e1', 'Infinity', '-1', '']) {
    handleChange({ target: { id: 'set-work', value: bad } });
    assert.equal(state.settings.workdayMinutes, 450, bad);
  }
  assert.ok(toasts.some(t => t.kind === 'error'));
  assert.notEqual(before, 450);
  handleChange({ target: { id: 'set-weekly-contract', value: '37,5' } });
  assert.equal(state.settings.weeklyContractMinutes, 2250);
  handleChange({ target: { id: 'set-weekly-contract', value: '1e2' } });
  assert.equal(state.settings.weeklyContractMinutes, 2250);
  handleChange({ target: { id: 'set-vac', value: '22,5' } });
  assert.notEqual(state.settings.vacationDays, 22);
  handleChange({ target: { id: 'set-vac', value: '30' } });
  assert.equal(state.settings.vacationDays, 30);
  handleChange({ target: { id: 'set-day-cutoff', value: '7,5' } });
  assert.equal(state.settings.dayCutoffHour, undefined);
  handleChange({ target: { id: 'set-day-cutoff', value: '4' } });
  assert.equal(state.settings.dayCutoffHour, 4);
});

// ---------- A4 · puesta en marcha ----------
function setupHarness({ saveOk = true } = {}) {
  let state = M.normalizeState({});
  const toasts = [];
  let sheetCb = null, closed = false;
  const els = {};
  const el = id => (els[id] ||= {
    id, value: '', textContent: '', innerHTML: '', style: {}, onclick: null,
  });
  const sheet = { querySelector: sel => el(sel.replace('#', '').replace('.', '')) };
  const { dispatch } = createDispatch({
    withUndo: () => true, save: () => saveOk, render: () => {},
    toast: (m, _a, o) => toasts.push({ m, kind: o?.kind }),
    snapshot: () => JSON.stringify(state),
    setState: next => { state = next; },
  });
  const hoy = createViewHoy({
    getState: () => state, save: () => saveOk, dispatch,
    render: () => {}, toast: (m, _a, o) => toasts.push({ m, kind: o?.kind }),
    openSheet: (_html, cb) => { sheetCb = cb; },
    closeSheet: () => { closed = true; },
    header: () => '', holidayName: () => null, today: () => '2026-12-19',
    fmtSignedEUR: () => '', prefs: {}, corrupt: {}, safeGet: () => null,
    setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {},
    openDaySheet: () => {}, syncClient: {}, swipeRow: () => '',
    syncAlertState: () => ({}),
  });
  hoy.openSetup();
  sheetCb(sheet);
  return {
    el, toasts, getState: () => state, isClosed: () => closed,
    next: () => el('su-next').onclick(),
  };
}
test('v202 A4: «abc» en banco con efectivo válido no avanza ni muta', () => {
  const h = setupHarness();
  const before = JSON.stringify(h.getState());
  h.el('su-bank').value = 'abc';
  h.el('su-cash').value = '50';
  h.next();
  assert.equal(h.el('su-next').textContent, 'Continuar');
  assert.ok(h.toasts.some(t => t.kind === 'error'));
  assert.equal(JSON.stringify(h.getState()), before);
});
test('v202 A4: si guardar falla, el estado queda como estaba', () => {
  const h = setupHarness({ saveOk: false });
  const before = JSON.stringify(h.getState());
  h.el('su-bank').value = '100';
  h.el('su-cash').value = '50';
  h.next(); // paso 2
  h.el('su-work').value = '7:30';
  h.next(); // paso 3
  h.el('su-vac').value = '30';
  h.next(); // guardar: save() false
  assert.equal(JSON.stringify(h.getState()), before);
  assert.equal(h.isClosed(), false);
});
test('v202 A4: puesta en marcha válida guarda saldos, jornada 7:30 y vacaciones', () => {
  const h = setupHarness();
  h.el('su-bank').value = '100,50';
  h.el('su-cash').value = '';
  h.next();
  h.el('su-work').value = '7:30';
  h.next();
  h.el('su-vac').value = '30';
  h.next();
  const st = h.getState();
  assert.equal(st.onboarded, true);
  assert.equal(st.settings.workdayMinutes, 450);
  assert.equal(st.settings.vacationDays, 30);
  assert.equal(M.accountBalance(st, M.bankAccount(st)), 10050);
  assert.equal(h.isClosed(), true);
});

// ---------- A5 · __proto__ ----------
test('v202 A5: __proto__ se rechaza en sobre, alta y normalización', () => {
  const st = M.normalizeState({ onboarded: true });
  assert.throws(() => M.setBudget(st, 'gasto', '__proto__', 5000), /__proto__|no válid/i);
  assert.deepEqual(M.budgetsFor(st), { gasto: {}, ingreso: {} });
  assert.ok(!M.normalizeCategories({ gasto: ['__proto__', 'Comida'], ingreso: [] })
    .gasto.includes('__proto__'));
  const dirty = JSON.parse('{"gasto":{"__proto__":5000,"Comida":1000},"ingreso":{}}');
  assert.deepEqual(M.normalizeBudgets(dirty), { gasto: { Comida: 1000 }, ingreso: {} });
  assert.throws(() => M.renameCategory(st, 'gasto', 'Comida', '__proto__'),
    /__proto__|no válid/i);
});
