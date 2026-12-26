// v211 (Adri): barra inferior sin nombres visibles e iconos más
// grandes. El nombre accesible se conserva en aria-label (VoiceOver
// sigue diciendo Hoy/Calendario/Añadir/Finanzas/Ajustes) y el
// objetivo táctil no baja de 56px de alto.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createGestures } from '../gestures.js';

const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

function renderTabbar(active = 'hoy') {
  const pill = { style: {}, classList: { add() {}, remove() {}, contains: () => false },
    getBoundingClientRect: () => ({ width: 60, height: 56, left: 0, right: 60, top: 0 }),
    isConnected: true };
  const bar = { innerHTML: '', clientWidth: 390,
    classList: { add() {}, remove() {}, contains: () => false },
    removeAttribute() {}, setAttribute() {},
    querySelector: s => s === '.pill-bg' ? pill : null,
    querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, right: 390, width: 390 }) };
  globalThis.document = { querySelector: s => s === '#tabbar' ? bar : null, addEventListener() {} };
  globalThis.matchMedia = () => ({ matches: true });
  globalThis.getComputedStyle = () => ({ opacity: '1', transform: 'none', translate: 'none' });
  createGestures({ getTab: () => active, setTab: () => {}, savePrefs: () => {},
    render: () => {}, openAddMenu: () => {}, vibrate: () => {}, onRetap: () => false,
    armGhostClickShield: () => {}, bumpChainToken: () => {}, onSwipeMonth: () => {} })
    .renderTabbar();
  return bar.innerHTML;
}

test('v211/v242: sin nombres visibles (YouTube); nombre accesible intacto', () => {
  const html = renderTabbar('calendario');
  assert.equal((html.match(/data-tab=/g) || []).length, 5);
  assert.equal((html.match(/class="ico"/g) || []).length, 5);
  for (const label of ['Hoy', 'Calendario', 'Añadir', 'Finanzas', 'Ajustes']) {
    assert.ok(html.includes(label === 'Añadir' ? 'aria-label="Añadir. Pulsación larga: bote de hoy"' : `aria-label="${label}"`), `aria-label ${label}`);
    assert.ok(!html.includes(`<span class="tab-label" aria-hidden="true">${label}</span>`),
      `sin etiqueta visible ${label} (v242 YouTube, sustituye a v235)`);
  }
  assert.match(html, /data-tab="calendario"[^>]*aria-current="page"/);
  assert.match(html, /data-tab="anadir"[^>]*aria-haspopup="dialog"/);
});

test('v211/v242: iconos 28px, barra flotante 64px sin nombres', () => {
  const ios = src('ios.css');
  assert.match(ios, /#tabbar \.tab\{[^}]*flex-direction:column[^}]*min-height:52px/);
  assert.match(ios, /#tabbar \.tab \.ico\{width:32px;height:32px/);
  assert.match(ios, /#tabbar \.tab \.svg-ico\{width:26px;height:26px;stroke-width:1\.8\}/);
  assert.match(ios, /#tabbar \.tab\.add \.svg-ico\{width:18px;height:18px;stroke-width:1\.6\}/);
  // Misma altura de barra que v199-v210: no se mueve en Ajustes.
  assert.match(ios, /#tabbar \.tabs\{min-height:52px;height:52px;padding:0 4px\}/);
  assert.match(ios, /#tabbar\{left:max\(20px,[^}]*min-height:52px/);
  // Sin etiqueta, ninguna regla de etiqueta puede caer sobre .ico
  // (ahora es el último span): fuera los span:last-child de la barra.
  assert.doesNotMatch(ios, /#tabbar \.tab>span:last-child/);
  assert.doesNotMatch(src('styles.css'), /#tabbar \.tab>span:last-child/);
  // Colores WhatsApp y cápsula clara v218 (V3, Adri).
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar\{background:rgba\(15,15,15,\.48\)/ /* v235 Material opaco */);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.pill-bg\{background:rgba\(255,255,255,\.20\)/);
});

test('v211: versión', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v275'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v275'/);
});
