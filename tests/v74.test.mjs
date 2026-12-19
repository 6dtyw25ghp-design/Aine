// v74 (Apple Balanced, fases 1-3): sistema de tokens, contraste AA y
// Ajustes. Comportamiento real donde se puede (vista pintada, cálculo
// de contraste sobre los valores efectivos); lo que solo lee fuentes
// lleva el prefijo [texto] para que el conteo no lo cuente como cobertura.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { css, projectFileExists } from './sources.mjs';
const plano = projectFileExists('app.js');
const imp = n => import(plano ? `../${n}` : `../js/${n}`);
const M = await imp('model.js');
const { createViewAjustes } = await imp('view-ajustes.js');

// ---------- 1 · tokens ----------
test('1.1 ninguna variable con nombre hash: todas con nombre de uso', () => {
  assert.doesNotMatch(css, /--(?:c|fsx)-[0-9a-f]{6}\b/);
  assert.doesNotMatch(css, /--radius-[0-9a-f]{6}\b/);
});

test('1.2 toda variable usada está definida (salvo --i, índice inline de animación)', () => {
  const defined = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(m => m[1]));
  const used = new Set([...css.matchAll(/var\((--[a-z0-9-]+)/g)].map(m => m[1]));
  const missing = [...used].filter(u => !defined.has(u) && u !== '--i');
  assert.deepEqual(missing, []);
});

test('1.3 ninguna variable definida queda sin usar (sin tokens muertos)', () => {
  const root = css.slice(css.indexOf(':root{'), css.indexOf('html[data-theme="light"]{'));
  const names = [...root.matchAll(/(--(?:c|fs|radius|previsto|today|tabbar|scrim|toast|sheet|overdue|tab-idle|white|ink|bar|seg|switch|legend|mini|add|highlight)[a-z0-9-]*)\s*:/g)]
    .map(m => m[1]);
  // Los de la escala pública (--fs-xs, --radius-md…) pueden usarse solo desde JS/inline.
  const dead = names.filter(n => !css.includes(`var(${n})`) &&
    !/^--(?:fs|radius)-(?:xs|sm|md|lg|base|body|xl|2xl|3xl|display)$/.test(n) && n !== '--radius-pill');
  assert.deepEqual(dead, []);
});

// ---------- 2 · contraste AA de los pares de tokens (valores efectivos) ----------
const toks = b => Object.fromEntries([...b.matchAll(/(--[a-z0-9-]+):([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const afterRoot = css.split(':root{')[1];
const DARK = toks(afterRoot.split('html[data-theme="light"]{')[0]);
const LIGHT = { ...DARK, ...toks(afterRoot.split('html[data-theme="light"]{')[1].split('}')[0]) };
const rgba = v => {
  if (v.startsWith('#')) { let h = v.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join('');
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).concat(1); }
  const p = v.match(/rgba?\(([^)]+)\)/)[1].split(',').map(Number); return [p[0], p[1], p[2], p[3] ?? 1];
};
const over = (t, b) => [0, 1, 2].map(i => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

for (const [theme, T] of [['oscuro', DARK], ['claro', LIGHT]]) {
  test(`2.1 contraste AA (≥4,5:1) del texto sobre fondo y superficies en ${theme}`, () => {
    for (const fg of ['--text', '--dim', '--silver'])
      for (const bg of ['--bg', '--surface', '--surface2']) {
        const b = rgba(T[bg]), r = ratio(over(rgba(T[fg]), b), b);
        assert.ok(r >= 4.5, `${fg} sobre ${bg} en ${theme}: ${r.toFixed(2)}:1`);
      }
  });
  test(`2.2 contraste AA de los estados (peligro, ok, aviso) sobre su fondo en ${theme}`, () => {
    const surface = rgba(T['--surface']);
    for (const [fg, bg] of [['--danger', '--danger-bg'], ['--ok', '--ok-bg'], ['--amber', '--amber-bg']]) {
      const b = over(rgba(T[bg]), surface), r = ratio(rgba(T[fg]), b);
      assert.ok(r >= 4.5, `${fg} sobre ${bg} en ${theme}: ${r.toFixed(2)}:1`);
    }
  });
  test(`2.3 contraste AA del texto sobre el color de acento (botón principal) en ${theme}`, () => {
    const r = ratio(rgba(T['--on-accent']), rgba(T['--accent']));
    assert.ok(r >= 4.5, `${r.toFixed(2)}:1`);
  });
}

test('[texto] 2.4 sin opacidad que rebaje por debajo de AA el texto secundario en claro', () => {
  assert.doesNotMatch(css, /\.menu-context\.secondary\{[^}]*opacity/);
  assert.doesNotMatch(css, /\.month-nav \.title \.chev\{[^}]*opacity/);
});

// ---------- 3 · Ajustes ----------
const header = (t) => `<header><h1>${t}</h1></header>`;
const field = (l, i) => `<div class="field"><label>${l}</label>${i}</div>`;
const ctx = (st, session, e2e) => ({ getState: () => st, save: () => true, render: () => {}, toast: () => {},
  openSheet: () => {}, closeSheet: () => {}, field, header, holidayName: () => null,
  holidaysForYear: () => [], holidayYearsLoaded: () => [2026], vacMode: () => 'naturales',
  vacUsedCount: () => 0, today: () => '2026-12-11', clampPeriod: p => p,
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`, prefs: {}, corrupt: {},
  safeGet: () => String(Date.now()), syncPill: () => '', syncStatusText: () => 'Al día',
  syncClient: { session }, getCatKind: () => 'gasto', readHistory: () => [], localHolidayEntries: () => [],
  e2eState: () => e2e, getSubView: () => 'cuenta' }); // v195: subpantalla Cuenta
const st = () => { const s = M.emptyState(); s.onboarded = true; return s; };
const session = { user: { email: 'ana@example.com' } };

test('3.1 Ajustes con cuenta: acciones destructivas plegadas en «Opciones avanzadas», todas presentes', () => {
  const html = createViewAjustes(ctx(st(), session, 'off')).renderAjustes();
  assert.doesNotMatch(html, /\bundefined\b|\bNaN\b/);
  const a = html.indexOf('<details class="privacy-fold adv-fold">');
  assert.ok(a > 0, 'hay bloque avanzado');
  const adv = html.slice(a, html.indexOf('</details>', a));
  for (const act of ['sync-delete-cloud', 'sync-delete-account']) {
    assert.ok(adv.includes(`data-action="${act}"`), `${act} dentro de avanzadas`);
    assert.match(adv, new RegExp(`class="set-row set-action danger" data-action="${act}"`));
  }
  // lo habitual sigue a la vista, fuera del plegable
  for (const act of ['sync-now', 'sync-logout', 'sync-e2e'])
    assert.ok(html.includes(`data-action="${act}"`) && !adv.includes(`data-action="${act}"`), act);
});

test('3.2 Ajustes con cuenta: el estado del cifrado es visible, no está plegado', () => {
  const sin = createViewAjustes(ctx(st(), session, 'off')).renderAjustes();
  const a = sin.indexOf('<details class="privacy-fold adv-fold">');
  const i = sin.indexOf('<strong>Sin cifrar:</strong>'); // v195: detalle de una línea
  assert.ok(i > 0 && i < a, 'aviso de «sin cifrado» antes del plegable');
  const con = createViewAjustes(ctx(st(), session, 'on')).renderAjustes();
  assert.match(con, /<strong>Activado:<\/strong> la nube va cifrada/);
  assert.doesNotMatch(con, /Sin cifrar:/);
});

test('3.3 Ajustes sin cuenta: sin plegable avanzado y sin acciones de borrado de nube', () => {
  const html = createViewAjustes(ctx(st(), null, 'off')).renderAjustes();
  assert.doesNotMatch(html, /adv-fold|sync-delete-cloud|sync-delete-account/);
  assert.match(html, /data-action="sync-login"/);
  assert.match(html, /data-action="sync-signup"/);
});
