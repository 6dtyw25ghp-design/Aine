// v89 · Ajustes con sesión sin duplicados, filas destructivas coherentes, campo de fecha
// sin ancho heredado y Dynamic Type hasta AX2. Los topes por ancho de pantalla no deben
// actuar al tamaño por defecto de iOS (raíz 17 px, desde 320 px): lo comprueba aritmética
// aquí y el diff de píxeles en las capturas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../model.js';
import { createViewAjustes } from '../view-ajustes.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const ios = read('ios.css'), css = read('styles.css');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');

globalThis.navigator ??= {};
if (!('vibrate' in globalThis.navigator)) globalThis.navigator.vibrate = () => {};

const mk = ({ session = null } = {}) => ({
  getState: () => M.emptyState(), header: t => `<header><h1>${t}</h1></header>`, holidayYearsLoaded: () => [2026],
  vacMode: () => 'naturales', today: () => '2026-12-11', dias: n => `${n} días`,
  corrupt: {}, safeGet: () => null, syncStatusText: () => 'Sincronizado · 11 dic, 10:00',
  syncClient: { session }, localHolidayEntries: () => [], readHistory: () => [], readErrorLog: () => [],
  gesturesOff: () => false, e2eState: () => 'off', autoBackupInfo: () => ({ rows: [], warning: '' }),
  getSubView: () => 'cuenta', // v195: subpantalla Cuenta
});
const render = o => createViewAjustes(mk(o)).renderAjustes();

test('v89 · con sesión el estado de sync sale una vez y sin píldora', () => {
  const h = render({ session: { user: { email: 'ana@e.com' } } });
  assert.equal(h.split('Sincronizado · 11 dic, 10:00').length - 1, 1);
  assert.doesNotMatch(h, /sync-pill|sync-line/);
  assert.match(h, /class="set-detail" aria-live="polite" data-sync-text>Sincronizado/);
  // v261: Hoy puede llevar píldora discreta solo si hay algo que decir;
  // sincronizado no la pinta (verificado en v261-5). Ajustes sigue sin ella.
  for (const f of ['app.js', 'sync-ui.js', 'view-ajustes.js', 'types.js', 'styles.css'])
    assert.doesNotMatch(read(f), /syncPill|sync-pill|sync-line/, f);
});

test('v89 · Opciones avanzadas: las dos acciones de borrado son filas rojas, no botones', () => {
  const h = render({ session: { user: { email: 'ana@e.com' } } });
  const fold = h.slice(h.indexOf('adv-fold'), h.indexOf('</details>', h.indexOf('adv-fold')));
  for (const act of ['sync-delete-cloud', 'sync-delete-account'])
    assert.match(fold, new RegExp(`class="set-row set-action danger" data-action="${act}"`));
  assert.doesNotMatch(fold, /class="btn /);
  assert.doesNotMatch(fold, /segundo botón/);
  assert.match(h, /class="set-fold flush"/);
  assert.match(ios, /\.set-fold\.flush\{padding:0\}/);
  assert.match(ios, /\.set-fold\.flush \.set-row\{border-top:1px solid var\(--hairline\)\}/);
});

test('v89 · el campo de fecha no hereda el 100 % de .holiday-form ni se sale de la fila', () => {
  // .holiday-form input (0,1,1) gana a .set-input (0,1,0): con flex:none, ese 100 % era su ancho.
  assert.match(css, /\.holiday-form input\{width:100%/);
  assert.match(ios, /\.set-input\[type="date"\]\{flex:none;width:auto;/);
});

// --- Dynamic Type ---
const ROOT = 17;                       // Large, el tamaño por defecto de iOS
const px = (rem, r = ROOT) => rem * r;

test('v89 · tokens de título y cifra: tope por ancho que no actúa a 17 px desde 320 px', () => {
  const rootBlock = css.slice(0, css.indexOf('}', css.indexOf('--fs-34')) + 1);
  const capped = [...rootBlock.matchAll(/--fs-(34|30|29|32|40):max\(12px,min\(([\d.]+)rem,([\d.]+)vw\)\)/g)]; // v219 suelo 12px
  assert.equal(capped.length, 5, 'los cinco tokens llevan min(rem, vw)');
  for (const [, n, rem, vw] of capped)
    for (const w of [320, 360, 375, 390, 430])
      assert.ok(px(+rem) <= +vw * w / 100, `--fs-${n} se toparía a ${w}px con raíz ${ROOT}px`);
  // y sí actúa en tamaños de accesibilidad: a 33 px de raíz y 390 de ancho, el título cabe
  assert.ok(Math.min(px(2.125, 33), 14 * 3.9) < px(2.125, 33));
});

const clamp = (min, v, max) => Math.max(min, Math.min(v, max));
test('v89 · --fs-display y «Puedes gastar»: iguales al diseño anterior a 17 px, topados a 33 px', () => {
  assert.match(css, /--fs-display:max\(12px,min\(clamp\(2rem,10\.6vw,2\.5rem\),12\.5vw\)\);/);
  assert.match(css, /font-size:max\(12px,min\(clamp\(2rem,11vw,var\(--fs-display\)\),11vw\)\);font-weight:850/); // v219 suelo
  assert.match(css, /\.spend-hero \.spend-amount\{font-size:max\(12px,min\(var\(--fs-spend-amount\),10vw\)\)\}/);
  const antes = (w, r) => clamp(2 * r, 11 * w / 100, clamp(2 * r, 10.6 * w / 100, 2.5 * r));
  const ahora = (w, r) => {
    const disp = Math.min(clamp(2 * r, 10.6 * w / 100, 2.5 * r), 12.5 * w / 100);
    return Math.min(clamp(2 * r, 11 * w / 100, disp), 11 * w / 100);
  };
  for (const w of [320, 360, 375, 390, 430]) assert.equal(ahora(w, ROOT), antes(w, ROOT), `ancho ${w}`);
  // AX2: antes el suelo en rem (66 px) recortaba «1.843,85 €»; ahora no pasa del 11 % del ancho
  assert.ok(antes(390, 33) >= 66);
  assert.ok(ahora(390, 33) <= 11 * 3.9 + 1e-9);
});

test('v89 · barra de pestañas: cinco columnas (v211: sin etiqueta, icono centrado)', () => {
  assert.match(strip(ios), /#tabbar \.tab\{position:relative;overflow:hidden;display:flex;flex-direction:column;/);
  // styles.css conserva la regla de la escala: la de ios.css va después y la sustituye
  assert.match(css, /#tabbar \.tab\{[^}]*font-size:var\(--fs-xs\)/);
  assert.ok(ios.indexOf('#tabbar .tab{position:relative;') > 0); // v235 Material columna icono+etiqueta
  // --fs-xs vale 13 px a raíz ≤ 17: fijar 13 px no cambia nada por defecto
  assert.match(css, /--fs-xs:max\(13px,0\.765rem\)/);
  assert.ok(Math.max(13, 0.765 * 17) < 13.01);
});

test('v89 · Finanzas: las filas con cifra grande pasan la cifra a otra línea en vez de salirse', () => {
  for (const sel of ['\\.fin-flow', '\\.fin-summary \\.queda-row'])
    assert.match(css, new RegExp(`${sel}\\{display:flex;flex-wrap:wrap;`));
  assert.match(css, /\.fin-flow \.fvalue\{[^}]*margin-left:auto\}/);
  assert.match(css, /\.fin-summary \.queda-row \.fvalue\{[^}]*margin-left:auto\}/);
});
