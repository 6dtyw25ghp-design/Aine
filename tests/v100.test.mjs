// v100 · Pulido: CSS sin clases muertas, foco de Hoy dentro de la tarjeta agrupada y «›» sin leer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const css = read('styles.css'), ios = read('ios.css');

const sinComentarios = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const fuentes = readdirSync(root).filter(f => f.endsWith('.js')).map(read).join('\n') + '\n' + read('index.html');

// Clases que solo fijan tests sobre su CSS (heredadas: ya no las pinta ningún JS). Si se retiran,
// hay que retirar también su aserción; mientras tanto no cuentan como muertas.
const FIJADAS_POR_TESTS = new Set(['balance-row', 'unfixed', 'overdue-label']);

test('v100 · ninguna clase de styles.css ni ios.css queda sin referencia en JS ni en index.html', () => {
  const todo = sinComentarios(css + ios);
  const clases = new Set();
  for (const [, sel] of todo.matchAll(/([^{}]+)\{/g)) {
    if (sel.trim().startsWith('@')) continue;
    for (const [, c] of sel.matchAll(/\.([a-zA-Z][\w-]*)/g)) clases.add(c);
  }
  const prefijosDinamicos = [...fuentes.matchAll(/([\w-]+-)\$\{/g)].map(m => m[1]);
  const muertas = [...clases].filter(c => !FIJADAS_POR_TESTS.has(c)
    && !new RegExp(`(?<![\\w-])${c.replace(/[-]/g, '\\-')}(?![\\w-])`).test(fuentes)
    && !prefijosDinamicos.some(p => c.startsWith(p)));
  assert.deepEqual(muertas.sort(), []);
});

test('v100 · las clases heredadas que fijan los tests siguen siendo las mismas tres', () => {
  for (const c of FIJADAS_POR_TESTS) assert.ok(new RegExp(`\\.${c}\\b`).test(css), `.${c} ya no está en styles.css: quita su excepción`);
});

test('[texto] v100 · el foco de las cifras de Hoy se dibuja dentro de la tarjeta agrupada que recorta', () => {
  assert.match(ios, /\.home-tiles\{[^}]*gap:0;background:var\(--surface\);border-radius:(var\(--radius\)|20px);overflow:hidden/);
  assert.match(ios, /\.home-tile:focus-visible\{outline-offset:-3px;border-radius:0\}/);
});

test('[texto] v100 · el gráfico de evolución sigue pintándose', () => {
  assert.doesNotMatch(css + ios, /\.evolution-title|\.evolution-marks/);
});

test('[texto] v100 · sin variables CSS muertas de la escala --fs-* tras retirar el bote grande', () => {
  assert.doesNotMatch(css, /--fs-bote-big/);
});

// ---------- theme-boot.js: se ejecuta de verdad en un contexto aislado ----------
import vm from 'node:vm';
const boot = read('theme-boot.js');
function arranque({ data = null, prefs = null, oscuro = true, localStorageRoto = false } = {}) {
  const meta = { content: '' }; const statusMeta = { content: '' };
  const html = { dataset: {} };
  const almacen = { 'aine-data-v1': data, 'aine-prefs-v1': prefs };
  const ctx = {
    localStorage: { getItem: k => { if (localStorageRoto) throw new Error('bloqueado'); return almacen[k] ?? null; } },
    matchMedia: () => ({ matches: oscuro }),
    document: { documentElement: html, querySelector: sel => sel.includes('status-bar') ? statusMeta : meta },
  };
  vm.runInNewContext(boot, ctx);
  return { ...html.dataset, themeColor: meta.content, statusBar: statusMeta.content };
}

test('v100 · theme-boot: sin datos ni preferencias arranca en oscuro con el calendario en «Puntos»', () => {
  assert.deepEqual(arranque(), { theme: 'dark', cal: 'puntos', themeColor: '#000000', statusBar: 'black-translucent' });
});

test('v100 · theme-boot: la preferencia «Relleno» y el tema claro se aplican a la vez, cada uno por su lado', () => {
  const r = arranque({ data: JSON.stringify({ settings: { theme: 'light' } }), prefs: JSON.stringify({ calStyle: 'relleno' }) });
  assert.deepEqual(r, { theme: 'light', cal: 'relleno', themeColor: '#f2f2f7', statusBar: 'default' });
  const sistema = arranque({ data: JSON.stringify({ settings: { theme: 'system' } }), oscuro: false });
  assert.equal(sistema.theme, 'light');
});

test('v100 · theme-boot: datos o preferencias dañados no impiden aplicar lo demás', () => {
  assert.deepEqual(arranque({ data: '{roto', prefs: JSON.stringify({ calStyle: 'relleno' }) }),
    { theme: 'dark', cal: 'relleno', themeColor: '#000000', statusBar: 'black-translucent' });
  assert.equal(arranque({ prefs: '{roto' }).cal, 'puntos');
  assert.equal(arranque({ prefs: JSON.stringify({ calStyle: 'otra-cosa' }) }).cal, 'puntos');
  // Sin acceso al almacén también se escribe el valor por defecto, no se deja el atributo sin fijar.
  const sinAlmacen = arranque({ localStorageRoto: true });
  assert.equal(sinAlmacen.cal, 'puntos');
  assert.equal(sinAlmacen.theme, 'dark'); // el tema cae a su valor por defecto aunque el almacén falle
});

test('[texto] v100 · el bloque del calendario va después del tema y fuera del bucle de lectura', () => {
  assert.ok(boot.indexOf('aine-prefs-v1') > boot.indexOf('dataset.theme'));
  assert.doesNotMatch(boot.slice(boot.indexOf('for (var i'), boot.indexOf('var t = ')), /aine-prefs-v1/);
});

test('[texto] v100 · capturas.mjs también saca Hoy y Calendario en «Relleno» desde el selector real de Ajustes', () => {
  const c = read('tests/e2e/capturas.mjs');
  assert.match(c, /\[data-action="cal-style"\]\[data-v="relleno"\]/);
  assert.match(c, /\[data-action="cal-style"\]\[data-v="puntos"\]/);
  assert.match(c, /-relleno\.png/);
});
