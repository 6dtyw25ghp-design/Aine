// v275: animaciones en iPhone — cascada, capas grandes y gestos por frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v275-1 · teclado: la escala de tecla anima (ios.css no recorta la lista)', () => {
  assert.match(src('ios.css'), /\.keypad button\{[^}]*transition:transform \.16s var\(--spring-soft\),background \.2s/);
});

test('v275-2 · .btn se hunde en 90ms, no en 200', () => {
  assert.match(src('ios.css'), /\.btn:active\{transition-duration:\.09s/);
});

test('v275-3 · filas: misma lista de transición al pulsar y al soltar', () => {
  assert.match(src('ios.css'), /\.menu-item,\.set-row,\.row\{transition:transform \.18s var\(--ease-out\),background-color \.16s ease-out\}/); // v276 en base
});

test('v275-4 · día del calendario: feedback .96, no .9 borroso', () => {
  assert.match(src('ios.css'), /\.day:active\{transform:scale\(\.96\)\}/);
  assert.doesNotMatch(src('ios.css'), /\.day:active\{transform:scale\(\.9\)\}/);
});

test('v275-5 · pulsación larga Añadir: la escala gana a la regla del icono', () => {
  assert.match(src('ios.css'), /#tabbar \.tab\.add-pressing \.ico\{transform:scale\(\.92\);transition:transform \.16s var\(--ease-out\)\}/);
});

test('v275-6 · hoja sin opacity (solo translate) y entradas sin fill retenido', () => {
  const css = src('styles.css');
  assert.match(css, /@keyframes sheet-in\{from\{transform:translateY\(100%\)\}to\{transform:translateY\(0\)\}\}/); // v276: entra desde abajo del todo, sin aparecer a 56px
  assert.doesNotMatch(css, /@keyframes sheet-(in|out|in-chained)\{[^}]*opacity/);
  assert.doesNotMatch(css, /\.sheet\{[^}]*animation:sheet-in/); // v292
  assert.match(css, /\.toast\{[^}]*animation:toast-in 350ms var\(--spring-soft\) backwards/);
});

test('v275-7 · oscurecido de hoja: solo el scrim, #app no anima opacity', () => {
  const css = src('ios.css');
  assert.doesNotMatch(css, /body\.sheet-(medium|tall) #app\{opacity/);
  assert.doesNotMatch(css, /#app\{[^}]*transition:opacity/);
});

test('v275-8 · cristal de la barra: v292 lo apaga solo en movimiento, fondo opaco mismo tono', () => {
  assert.match(src('ios.css'), /body\.nav-animating #tabbar,body\.sheet-open #tabbar,body\.fold-animating #tabbar\{background:rgba\(15,15,15,\.94\);-webkit-backdrop-filter:none;backdrop-filter:none\}/);
});

test('v275-9 · menú contextual: blur ligero y fuera con reduced-transparency', () => {
  const css = src('ios.css');
  assert.match(css, /\.context-menu\{[^}]*backdrop-filter:blur\(8px\) saturate\(1\.1\)/);
  assert.match(css, /prefers-reduced-transparency:reduce\)\{[\s\S]*?\.context-menu\{-webkit-backdrop-filter:none;backdrop-filter:none\}/);
});

test('v275-10 · plegable: sin doble animación rise+altura', () => {
  assert.match(src('styles.css'), /details\.fold-animating \.fold-body\{animation:none\}/);
});

test('v275-11 · pastilla sin capa permanente; will-change solo arrastrando', () => {
  const css = src('ios.css');
  assert.match(css, /#tabbar \.pill-bg\{[^}]*will-change:auto/);
  assert.match(css, /#tabbar\.dragging \.pill-bg\{[^}]*will-change:transform/);
});

test('v275-12 · gestos pintan una vez por frame (rAF) y calendario cachea ancho', () => {
  const g = src('gestures.js');
  assert.match(g, /swipeRaf/);
  assert.match(g, /calRaf/);
  assert.match(g, /edgeRaf/);
  assert.match(g, /cachedPageW/);
  const s = src('sheets.js');
  assert.match(s, /sheetRaf/);
});

test('v275-13 · barra compacta: scroll con rAF (v289: fundido ligado al scroll)', () => {
  const app = src('app.js'), rr = src('render-restore.js');
  assert.match(app, /createCompactScroll/);
  assert.match(rr, /requestAnimationFrame\(\(\) => \{ raf = 0; syncCompact/);
  assert.match(rr, /syncCompactTitle\(\{/); // v289: sin umbral binario
  assert.doesNotMatch(app, /scrollY > 72 \|\| \(on && scrollY > 24\)/);
});

test('v275-14 · plegable: altura sin opacity y contador a prueba de interrupción', () => {
  const u = src('util.js');
  assert.doesNotMatch(u, /\{ height: `\$\{from\}px`, opacity:/);
  assert.match(u, /foldAnimating = Math.max\(0, foldAnimating - 1\)/); // v280: cuenta por animación
});

test('v275-15 · encaje sin sobrepaso: segmentado, interruptor y swipe con ease-ios', () => {
  const css = src('styles.css');
  assert.match(css, /\.seg-thumb\{[^}]*transition:transform 300ms var\(--spring-soft\)/);
  assert.match(css, /\.swipe \.content\{[^}]*transition:transform 250ms var\(--ease-ios\)/);
});
