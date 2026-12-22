// v213 · «Tu semana» abierta por defecto en Hoy (Adri).
import test from 'node:test';
import assert from 'node:assert/strict';

const { createStore } = await import('../store.js');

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
const storeWithPrefs = prefs => {
  globalThis.localStorage = fakeStorage();
  if (prefs) localStorage.setItem('aine-prefs-v1', JSON.stringify(prefs));
  return createStore({ onLocalChange: () => {}, notify: () => {}, getTab: () => 'hoy' });
};

test('v213 · sin preferencias guardadas, «Tu semana» nace abierta', () => {
  assert.equal(storeWithPrefs(null).loadPrefs().weekOpen, true);
});

test('v213 · la preferencia antigua weekOpen:false no la deja cerrada (era el defecto viejo)', () => {
  assert.equal(storeWithPrefs({ weekOpen: false }).loadPrefs().weekOpen, true);
});

test('v213 · si Adri la cierra, queda cerrada al volver', () => {
  const store = storeWithPrefs(null);
  const prefs = store.loadPrefs();
  prefs.weekOpen = false;
  store.savePrefs();
  assert.equal(JSON.parse(localStorage.getItem('aine-prefs-v1')).weekClosed, true);
  const again = createStore({ onLocalChange: () => {}, notify: () => {}, getTab: () => 'hoy' });
  assert.equal(again.loadPrefs().weekOpen, false);
});

import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v213 · iconos de barra; trisquel intacto (set v232, sin cambio al seleccionar desde v237)', async () => {
  const { ICON_PATHS } = await import('../util.js');
  for (const n of ['homeFill', 'calendarFill', 'walletFill']) assert.ok(ICON_PATHS[n], n);
  assert.doesNotMatch(ICON_PATHS.calendar, /sf-fill/); // v246: calendar SF sin puntos (antes v232 con puntos)
  assert.match(ICON_PATHS.calendarFill, /sf-fill/);
  assert.equal((ICON_PATHS.sliders.match(/<circle/g) || []).length, 3); // tres mandos, también en el set v232
  const g = src('gestures.js');
  assert.match(g, /anadir: \{ label: 'Añadir', ico: 'trisquel' \}/);
  assert.doesNotMatch(g, /icoFill/); // v237: el icono no cambia al seleccionar
  assert.match(src('styles.css'), /\.sf-fill\{fill:currentColor;stroke:none\}/);
});

test('v213 · Hoy banner Mi dinero (v220) y Finanzas banner Puedes gastar', () => {
  const hoy = src('view-hoy.js'), fin = src('view-finanzas.js');
  assert.match(hoy, /Mi dinero/); // v220: renombrada
  assert.doesNotMatch(hoy, /<span>Saldo total<\/span>/);
  assert.match(fin, /Puedes gastar/);
  assert.match(fin, /M\.forecast\(getState\(\), today\(\)\)/);
  assert.doesNotMatch(fin, /Entre todas tus cuentas/);
  assert.match(fin, /account-row/); // las cuentas se siguen pudiendo ajustar
  assert.match(fin, /id="fin-cuentas"/); // ancla de Ajustes/Hoy intacta
});
