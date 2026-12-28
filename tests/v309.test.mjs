// v309 · Calendario siempre con relleno (Adri): fuera la opción Puntos.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const M = await import('../model.js');
const { createViewAjustes } = await import('../view-ajustes.js');

function arranque(prefs) {
  const html = { dataset: {} };
  const meta = { content: '' };
  vm.runInNewContext(read('theme-boot.js'), {
    localStorage: { getItem: k => k === 'aine-prefs-v1' ? prefs : null, setItem() {} },
    matchMedia: () => ({ matches: true }),
    navigator: {},
    document: { documentElement: html, querySelector: () => meta },
  });
  return html.dataset.cal;
}

test('v309 · sin preferencia, con «puntos» guardado o dañada, el calendario arranca con relleno', () => {
  for (const prefs of [null, JSON.stringify({ calStyle: 'puntos' }),
    JSON.stringify({ calStyle: 'relleno' }), JSON.stringify({ calStyle: 'otra' }), '{roto'])
    assert.equal(arranque(prefs), 'relleno', String(prefs));
});

test('v309 · Ajustes ya no ofrece Puntos/Relleno ni queda acción para cambiarlo', () => {
  const ctx = { getState: () => { const s = M.emptyState(); s.onboarded = true; return s; },
    prefs: { calStyle: 'puntos' }, header: t => `<h1>${t}</h1>`, field: (l, i) => i,
    holidayName: () => null, holidaysForYear: () => [], holidayYearsLoaded: () => [2026],
    vacMode: () => 'naturales', vacUsedCount: () => 0, today: () => '2026-12-28',
    clampPeriod: p => p, dias: n => `${n} días`, corrupt: {}, safeGet: () => String(Date.now()),
    syncPill: () => '', syncStatusText: () => 'Al día', syncClient: { session: null },
    getCatKind: () => 'gasto', readHistory: () => [], localHolidayEntries: () => [],
    e2eState: () => 'off', getSubView: () => 'apariencia' };
  const html = createViewAjustes(ctx).renderAjustes();
  assert.doesNotMatch(html, /data-action="cal-style"|>Puntos<|>Relleno</);
  assert.doesNotMatch(read('actions.js'), /'cal-style'/);
});

test('[texto] v309 · la migración es solo preferencia local: store/chrome fuerzan relleno y model no lo sincroniza', () => {
  assert.match(read('store.js'), /prefs\.calStyle = 'relleno'/);
  assert.match(read('store.js'), /calStyle: 'relleno'/);
  assert.match(read('chrome.js'), /dataset\.cal = 'relleno'/);
  assert.doesNotMatch(read('model.js'), /calStyle/);
});

test('[texto] v309 · relleno conserva finde marcado sin atenuar y formas de leyenda/celda', () => {
  const ios = read('ios.css');
  assert.match(ios, /html\[data-cal="relleno"\] #app \.day\.weekend:not\(\.today\)\{box-shadow:inset 0 0 0 1px var\(--hairline\)\}/);
  for (const shape of ['mark-libre', 'mark-vacaciones', 'mark-baja', 'mark-festivo', 'mark-trabajado', 'mark-previsto'])
    assert.match(ios, new RegExp(`\\.${shape}\\{`));
  assert.match(read('view-calendario.js'), /mark-legend-/);
});
