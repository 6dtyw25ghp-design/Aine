import { rx } from './version.mjs';
// Fase 4b (OK de Adri): tests agrupados por función (interfaz-ios),
// antes repartidos en archivos por versión. Cada bloque conserva su
// ámbito e imports; nombres y conteo de casos fijados en
// tests/test-manifest.json. No añadir casos aquí sin actualizar el
// manifiesto a propósito.

import { describe as __describe, before as __before, after as __after } from 'node:test';
import __imp9, { test as __imp1 } from 'node:test';
import __imp2 from 'node:assert/strict';
import { readFileSync as __imp3, readdirSync as __imp4, existsSync as __imp12 } from 'node:fs';
import { join as __imp5, dirname as __imp6 } from 'node:path';
import { fileURLToPath as __imp7 } from 'node:url';
import __imp8 from 'node:vm';
import { createGestures as __imp10, clampPillX as __imp11, settlePillX as __imp16, restingPillX as __imp20, tabIndexAtX as __imp21 } from '../gestures.js';
import * as __imp13 from '../model.js';
import { createSyncClient as __imp14, syncErrorInfo as __imp15 } from '../sync.js';
import { createUIState as __imp17, UI_KEYS as __imp18 } from '../ui-state.js';
import { buildSeed as __imp19 } from './seed.mjs';
import { createViewAjustes as __imp22 } from '../view-ajustes.js';

// ── Origen: tests/v100.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v100.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const readdirSync = __imp4;
const join = __imp5;
const dirname = __imp6;
const fileURLToPath = __imp7;
const vm = __imp8;
// v100 · Pulido: CSS sin clases muertas, foco de Hoy dentro de la tarjeta agrupada y «›» sin leer.

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const css = read('styles.css'), ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];

const sinComentarios = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const fuentes = readdirSync(root).filter(f => f.endsWith('.js')).map(read).join('\n') + '\n' + read('index.html');

// Clases que solo fijan tests sobre su CSS (heredadas: ya no las pinta ningún JS). Si se retiran,
// hay que retirar también su aserción; mientras tanto no cuentan como muertas.
const FIJADAS_POR_TESTS = new Set([]); // v298: balance-row/overdue-label retiradas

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
  assert.doesNotMatch(ios, /\.home-tiles?\{/); // v220: tarjeta bajo Mi dinero fuera
});

test('[texto] v100 · el gráfico de evolución sigue pintándose', () => {
  assert.doesNotMatch(css + ios, /\.evolution-title|\.evolution-marks/);
});

test('[texto] v100 · sin variables CSS muertas de la escala --fs-* tras retirar el bote grande', () => {
  assert.doesNotMatch(css, /--fs-bote-big/);
});

// ---------- theme-boot.js: se ejecuta de verdad en un contexto aislado ----------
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
  const { standalone, ...dataset } = html.dataset; // v285: marca standalone, fuera de este contrato
  return { ...dataset, themeColor: meta.content, statusBar: statusMeta.content };
}

test('v100 · theme-boot: sin datos ni preferencias arranca en oscuro con el calendario en «Relleno» (v309)', () => {
  assert.deepEqual(arranque(), { theme: 'dark', cal: 'relleno', themeColor: '#000000', statusBar: 'default' });
});

test('v100 · theme-boot: la preferencia «Relleno» y el tema claro se aplican a la vez, cada uno por su lado', () => {
  const r = arranque({ data: JSON.stringify({ settings: { theme: 'light' } }), prefs: JSON.stringify({ calStyle: 'relleno' }) });
  assert.deepEqual(r, { theme: 'light', cal: 'relleno', themeColor: '#f2f2f7', statusBar: 'default' });
  const sistema = arranque({ data: JSON.stringify({ settings: { theme: 'system' } }), oscuro: false });
  assert.equal(sistema.theme, 'light');
});

test('v100 · theme-boot: datos o preferencias dañados no impiden aplicar lo demás', () => {
  assert.deepEqual(arranque({ data: '{roto', prefs: JSON.stringify({ calStyle: 'relleno' }) }),
    { theme: 'dark', cal: 'relleno', themeColor: '#000000', statusBar: 'default' });
  assert.equal(arranque({ prefs: '{roto' }).cal, 'relleno');
  assert.equal(arranque({ prefs: JSON.stringify({ calStyle: 'puntos' }) }).cal, 'relleno'); // v309 migra
  // Sin acceso al almacén también se escribe el valor por defecto, no se deja el atributo sin fijar.
  const sinAlmacen = arranque({ localStorageRoto: true });
  assert.equal(sinAlmacen.cal, 'relleno');
  assert.equal(sinAlmacen.theme, 'dark'); // el tema cae a su valor por defecto aunque el almacén falle
});

test('[texto] v100 · el calendario relleno se fija tras el tema (v309)', () => {
  assert.ok(boot.indexOf("dataset.cal = 'relleno'") > boot.indexOf('dataset.theme'));
});

test('[texto] v100 · capturas.mjs saca Hoy y Calendario en «Relleno» sin selector (v309)', () => {
  const c = read('tests/e2e/capturas.mjs');
  assert.doesNotMatch(c, /cal-style/);
  assert.match(c, /-relleno\.png/);
});

});

// ── Origen: tests/v177.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v177.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const vm = __imp8;
// v177: barra de estado iOS según tema.
// v196 (fase 4): se ejecuta theme-boot.js en un DOM falso; el cambio
// en caliente se comprueba en el E2E de geometría v180-v195.
const boot=readFileSync(new URL('../theme-boot.js',import.meta.url),'utf8');
function runBoot(store,systemDark){
  const metas={'meta[name="theme-color"]':{content:''},
    'meta[name="apple-mobile-web-app-status-bar-style"]':{content:''}};
  const documentElement={dataset:{}};
  const sandbox={document:{documentElement,querySelector:s=>metas[s]||null},
    localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=v;}},
    matchMedia:()=>({matches:systemDark})};
  vm.createContext(sandbox); vm.runInContext(boot,sandbox);
  return {documentElement,metas,store};
}
test('v177: oscuro -> default (v285, sin degradado de borde iOS) y theme-color negro',()=>{
  const {documentElement,metas}=runBoot({'aine-theme':'dark'},false);
  assert.equal(documentElement.dataset.theme,'dark');
  assert.equal(metas['meta[name="apple-mobile-web-app-status-bar-style"]'].content,'default');
  assert.equal(metas['meta[name="theme-color"]'].content,'#000000');
});
test('v177: claro -> default y theme-color claro',()=>{
  const {documentElement,metas}=runBoot({'aine-theme':'light'},true);
  assert.equal(documentElement.dataset.theme,'light');
  assert.equal(metas['meta[name="apple-mobile-web-app-status-bar-style"]'].content,'default');
  assert.equal(metas['meta[name="theme-color"]'].content,'#f2f2f7');
});
test('v177: sistema sigue al sistema; sin clave, oscuro por defecto',()=>{
  assert.equal(runBoot({'aine-theme':'system'},true).documentElement.dataset.theme,'dark');
  assert.equal(runBoot({'aine-theme':'system'},false).documentElement.dataset.theme,'light');
  assert.equal(runBoot({},false).documentElement.dataset.theme,'dark');
});
test('v177: migra el tema guardado en los datos a la clave diminuta',()=>{
  const store={'aine-data-v1':JSON.stringify({settings:{theme:'light'}})};
  const {documentElement}=runBoot(store,true);
  assert.equal(documentElement.dataset.theme,'light');
  assert.equal(store['aine-theme'],'light');
});

});

// ── Origen: tests/v182.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v182.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const createGestures = __imp10;
// v182: barra como WhatsApp (colores y óvalo se miden en el E2E de
// geometría). v196: comportamiento del pintado de la barra.

function renderTabbar(active='hoy'){
  const pill={style:{},classList:{add(){},remove(){},contains:()=>false},
    getBoundingClientRect:()=>({width:60,height:56,left:0,right:60,top:0}),
    isConnected:true};
  const bar={innerHTML:'',clientWidth:390,
    classList:{add(){},remove(){},contains:()=>false},
    removeAttribute(){},setAttribute(){},
    querySelector:s=>s==='.pill-bg'?pill:null,
    querySelectorAll:()=>[],
    getBoundingClientRect:()=>({left:0,right:390,width:390})};
  globalThis.document={querySelector:s=>s==='#tabbar'?bar:null,addEventListener(){}};
  globalThis.matchMedia=()=>({matches:true});
  globalThis.getComputedStyle=()=>({opacity:'1',transform:'none',translate:'none'});
  const g=createGestures({getTab:()=>active,setTab:()=>{},savePrefs:()=>{},
    render:()=>{},openAddMenu:()=>{},vibrate:()=>{},onRetap:()=>false,
    armGhostClickShield:()=>{},bumpChainToken:()=>{},onSwipeMonth:()=>{}});
  g.renderTabbar();
  return {html:bar.innerHTML,pill};
}

test('v182: la barra pinta 5 pestañas con la activa marcada',()=>{
  const {html}=renderTabbar('calendario');
  assert.equal((html.match(/data-tab=/g)||[]).length,5);
  assert.match(html,/class="pill-bg" aria-hidden="true"/);
  assert.match(html,/data-tab="calendario"[^>]*aria-current="page"/);
  assert.match(html,/data-tab="anadir"[^>]*aria-haspopup="dialog"/);
  // v211 (Adri): sin nombres visibles; el nombre queda en aria-label.
  for(const label of ['Hoy','Calendario','Añadir','Finanzas','Ajustes']) {
    assert.ok(html.includes(label === 'Añadir' ? 'aria-label="Añadir. Pulsación larga: bote de hoy"' : `aria-label="${label}"`),label+' accesible');
    assert.ok(!html.includes(`<span>${label}</span>`),label+' sin texto visible');
  }
});
test('v182: la cápsula se coloca con un solo transform',()=>{
  const {pill}=renderTabbar('ajustes');
  assert.match(pill.style.transform,/^translate3d\([\d.]+px,0,0\)$/);
  assert.equal(pill.style.translate,undefined,'sin propiedad translate');
  assert.equal(pill.style.scale,undefined,'sin propiedad scale');
});

});

// ── Origen: tests/v184.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v184.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const clampPillX = __imp11;

// La lente al arrastrar escala 1,24 en X (ios.css): su borde visual crece
// pw*0,12 por lado. Al deslizar hasta los extremos, la burbuja entera debe
// quedar dentro de la barra, sin goma que la saque.
test('v184 · la burbuja de la barra no se sale al deslizar a los extremos', () => {
  const barW = 370, pw = 70.4, scaleX = 1.24, inset = 2;
  const growth = pw * (scaleX - 1) / 2;
  const left = clampPillX(-500, barW, pw);
  const right = clampPillX(5000, barW, pw);
  assert.ok(left - growth >= inset, `borde izquierdo ${left - growth} < ${inset}`);
  assert.ok(right + pw + growth <= barW - inset,
    `borde derecho ${right + pw + growth} > ${barW - inset}`);
  // En el centro sigue 1:1 con el dedo, sin recorte.
  assert.equal(clampPillX(150, barW, pw), 150);
});

});

// ── Origen: tests/v197.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v197.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const existsSync = __imp12;
const readFileSync = __imp3;
// Fase 5 de la auditoría v192 (aine-v197): CSS y tipografía.
// 1) styles.css + ios.css consolidados: sin reglas duplicadas dentro de
//    cada archivo (mismo contexto y selector), una sola declaración de
//    --font, hex literales solo dentro de tokens y !important reducido
//    a los imprescindibles. La capa iOS (ios.css sin @layer) sigue
//    ganando a la base (styles.css en @layer aine): ese override entre
//    archivos es la arquitectura, no duplicación accidental.
// 2) Inter fuera: Adri pidió aspecto nativo iOS (SF Pro del sistema);
//    inter.woff2 no se usaba (sin @font-face ni referencias).
// 3) Manifest con screenshots y orientation; arranque sin destello
//    blanco (theme/background #000 y meta apple coincidiendo).

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
// v317 Fase 4d: una hoja, dos secciones; se comparan como antes.
const styles = read('styles.css').split('/* ── Fase 4d · capa iOS')[0];
const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
const html = read('index.html');
const sw = read('sw.js');
const manifest = JSON.parse(read('manifest.webmanifest'));

// Parser mínimo: reglas con su contexto (@layer/@media/@supports).
function rules(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  const walk = (text, ctx) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i);
      const semi = text.indexOf(';', i);
      if (open === -1) break;
      if (semi !== -1 && semi < open) { i = semi + 1; continue; }
      const prelude = text.slice(i, open).trim().replace(/\s+/g, ' ');
      let depth = 1, j = open + 1;
      while (j < text.length && depth) {
        if (text[j] === '{') depth++;
        else if (text[j] === '}') depth--;
        j++;
      }
      const body = text.slice(open + 1, j - 1);
      if (/^@(layer|media|supports)/.test(prelude)) walk(body, [...ctx, prelude]);
      else if (!prelude.startsWith('@keyframes') && !prelude.startsWith('@-webkit-keyframes'))
        out.push({ ctx: ctx.join(' '), sel: prelude, body });
      i = j;
    }
  };
  walk(src, []);
  return out;
}
const decls = body => body.split(';').map(s => s.trim()).filter(Boolean)
  .map(s => { const k = s.indexOf(':'); return [s.slice(0, k).trim(), s.slice(k + 1).trim()]; })
  .filter(([p]) => p);

test('v197 · sin reglas duplicadas dentro de cada hoja', () => {
  for (const [name, css] of [['styles.css', styles], ['ios.css', ios]]) {
    const seen = new Map();
    for (const r of rules(css)) {
      const key = `${r.ctx} :: ${r.sel}`;
      seen.set(key, (seen.get(key) || 0) + 1);
    }
    const dups = [...seen].filter(([, n]) => n > 1).map(([k, n]) => `${k} ×${n}`);
    assert.deepEqual(dups, [], `${name}: duplicadas ${dups.join(' | ')}`);
  }
  // .segmented: una sola regla pelada por hoja (contextuales aparte).
  for (const css of [styles, ios])
    assert.equal(rules(css).filter(r => r.sel === '.segmented').length, 1);
});

test('v197 · una sola declaración de --font y fuente del sistema', () => {
  const both = styles + ios;
  assert.equal((both.match(/--font\s*:/g) || []).length, 1);
  const font = both.match(/--font\s*:\s*([^;]+);/)[1];
  assert.match(font, /-apple-system/);
  assert.match(font, /SF Pro/);
  assert.doesNotMatch(font, /Inter/i);
  // Todo font-family sale del token (o inherit): nada de pilas sueltas.
  for (const css of [styles, ios])
    for (const r of rules(css))
      for (const [prop, value] of decls(r.body))
        if (prop === 'font-family')
          assert.ok(value === 'var(--font)' || value === 'inherit',
            `${r.sel}: font-family ${value}`);
});

test('v197 · hex literales solo dentro de tokens', () => {
  for (const [name, css] of [['styles.css', styles], ['ios.css', ios]])
    for (const r of rules(css))
      for (const [prop, value] of decls(r.body))
        // v288: única excepción, el color literal de página de la
        // banda #top-edge y la compacta (WebKit hit-testea el borde
        // y no debe depender de var(--bg)); el resto, tokens.
        if (!prop.startsWith('--') &&
            !(/^(html\[data-theme="light"\] )?#(top-edge|compact-bar)$/.test(r.sel) &&
              (value === '#000' || value === '#f2f2f7')))
          assert.doesNotMatch(value, /#[0-9a-fA-F]{3,8}\b/,
            `${name} ${r.sel} ${prop}: ${value}`);
});

test('v197 · !important solo los imprescindibles (15 → 5)', () => {
  const count = css => (css.replace(/\/\*[\s\S]*?\*\//g, '')
    .match(/!important/g) || []).length;
  assert.equal(count(ios), 0, 'ios.css sin !important');
  assert.equal(count(styles), 5, 'styles.css: reduced-motion (2), '
    + 'sheet-open pointer-events (1), pressing (1) y reduced-motion '
    + 'transform (1)');
});

test('v197 · Inter fuera: sin @font-face ni referencias servidas', () => {
  for (const src of [styles, ios, html, sw, JSON.stringify(manifest)]) {
    assert.doesNotMatch(src, /@font-face/);
    assert.doesNotMatch(src, /inter\.woff2|inter-LICENSE/i);
  }
  assert.doesNotMatch(sw, /inter/);
});

test('v197 · manifest: screenshots reales, orientation y arranque #000', () => {
  // La app se usa también en horizontal (hoja de día a 844×390):
  // orientation any, no portrait bloqueado.
  assert.equal(manifest.orientation, 'any');
  assert.equal(manifest.theme_color.toLowerCase(), '#000000');
  assert.equal(manifest.background_color.toLowerCase(), '#000000');
  // v216 F7: sin screenshots en el manifiesto. Chrome ignora SVG en la
  // UI de instalación y el conector de GitHub solo sube texto UTF-8,
  // así que un PNG binario no puede viajar en el push; la auditoría
  // externa daba quitar la clave como alternativa válida.
  assert.equal(manifest.screenshots, undefined);
  // Meta de arranque iOS coincidiendo con el fondo oscuro.
  assert.match(html, /<meta name="theme-color" content="#000000">/);
  assert.match(html, /apple-mobile-web-app-status-bar-style" content="default"/);
  assert.match(html, /apple-mobile-web-app-capable" content="yes"/);
  assert.match(html, /<html lang="es" data-theme="dark">/);
});

test('v197 · versión aine-v197 en constants y caché del SW', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(sw, rx(/const CACHE = '__V__'/));
});

});

// ── Origen: tests/v199.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v199.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp13;
const createSyncClient = __imp14;
const syncErrorInfo = __imp15;
const clampPillX = __imp11;
const settlePillX = __imp16;
// Fase 7 de la auditoría v192 (aine-v199): segunda pasada.
// Hallazgos en docs/fase7-hallazgos.md; aquí, en rojo primero, los
// bugs demostrados que se corrigen en esta versión (H2-H10, H12, H13,
// H15). Lo que exige decisión de Adri (hasData/sync H1, merge H11,
// purga ledger H17, SQL H18) queda como propuesta, sin tocar.

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('H5: el nivel del sobre usa la fracción exacta, no el % redondeado', () => {
  const st = M.emptyState();
  st.settings.budgets = { gasto: { Comida: 10000 }, ingreso: {} };
  st.movements = [{ id: '1', date: '2026-01-02', kind: 'gasto',
    amountCents: 7960, accountId: 'banco', category: 'Comida' }];
  const [row] = M.budgetStatus(st, '2026-01');
  assert.equal(row.pct, 80); // lo mostrado no cambia
  assert.equal(row.level, 'ok'); // 79,6 % aún no es «cerca»
  st.movements[0].amountCents = 8000;
  assert.equal(M.budgetStatus(st, '2026-01')[0].level, 'near');
});

test('H12: periodos con año negativo no producen fechas imposibles', () => {
  assert.equal(M.recurringDueDate({ day: 31 }, '-0100-02'), '-0100-02-28');
  assert.equal(M.recurringDueDate({ day: 31 }, '-0400-02'), '-0400-02-29');
  const st = M.emptyState();
  st.movements = [{ id: '1', date: '-0100-02-10', kind: 'gasto',
    amountCents: 100, accountId: 'banco', category: 'Otros' }];
  assert.equal(M.monthSummary(st, '-0100-02').sale, 100);
  assert.equal(M.filterMovements(st, { period: '-0100-02' }).movements.length, 1);
});

test('H13: vacaciones por rango con tope de un año también en el modelo', () => {
  const st = M.emptyState();
  const plan = M.vacationRangePlan(st, '0001-01-01', '9999-12-31');
  assert.ok(plan.marked <= 366, `marked=${plan.marked}`);
  assert.throws(() => M.markVacationRange(st, '2026-01-01', '2027-06-01'),
    /año/);
  assert.equal(st.shifts.length, 0); // atómico: no marca nada a medias
});

test('H6: el CHECK de tamaño (23514) es permanente, no reintentable', () => {
  const info = syncErrorInfo(Object.assign(
    new Error('new row violates check constraint "aine_data_data_size"'),
    { code: '23514', status: 400 }));
  assert.equal(info.retry, false);
  assert.match(info.text, /límite|tamaño/i);
});

test('H7: un error de Auth en objeto no pinta [object Object]', async () => {
  const client = createSyncClient({
    fetchFn: async () => ({ ok: false, status: 400,
      text: async () => JSON.stringify({ error: { code: 'x' } }) }),
    storage: { get: () => null, set: () => {}, del: () => {} },
  });
  await assert.rejects(client.signIn('a@b.c', '12345678'),
    e => !/\[object Object\]/.test(e.message));
});

test('H15: la lente sanea entradas no finitas sin salirse de la barra', () => {
  assert.ok(Number.isFinite(clampPillX(NaN, 320, 60)));
  assert.ok(Number.isFinite(clampPillX(10, NaN, 60)));
  assert.ok(Number.isFinite(clampPillX(10, 320, NaN)));
  assert.ok(Number.isFinite(settlePillX(NaN, 320, 60, 1.24)));
  // Lo aprobado no cambia: dentro de la barra en los extremos.
  assert.ok(clampPillX(-999, 320, 60) >= 2);
  assert.ok(clampPillX(999, 320, 60) + 60 <= 318);
});

test('H2/H3/H4: las hojas rebuscan la fila y no tragan texto inválido', () => {
  const dia = read('sheets-dia.js'), dinero = read('sheets-dinero.js');
  // H2: nada de Object.assign sobre la fila capturada al abrir.
  assert.doesNotMatch(dia, /Object\.assign\(existing,/);
  assert.doesNotMatch(dinero, /Object\.assign\(existing,/);
  assert.doesNotMatch(dinero, /a\.name = name/);
  // H3: gasto del día y saldo de cuenta nueva validan el texto tecleado;
  // el mes de inicio usa isPeriodStr (0000-01 fuera).
  assert.match(dia, /c-expense', sheet\)\.value\.trim\(\)/);
  assert.match(dinero, /ac-amount', sheet\)\.value\.trim\(\)/);
  assert.match(dinero, /M\.isPeriodStr\(anchor\)/);
  // H4: los minutos ya redondeados mandan (0,0001 h no guarda un 0).
  assert.match(dia, /const minutes = .*Math\.round\(v \* 60\)/);
});

test('H8/H9: etiquetas acotadas por ancho (gráfico y Transferencia)', () => {
  assert.match(read('styles.css'),
    /\.fin-chart-col button\{[^}]*font-size:max\(12px,min\(var\(--fs-xs\),3\.9vw\)\)/);
  assert.match(read('styles.css').split('/* ── Fase 4d · capa iOS')[1],
    /\.quick-actions button\{[^}]*font-size:clamp\(12px,3\.9vw,1rem\)/); // v219: suelo 12px
});

test('H10: en CI, E2E sin navegador es rojo, no verde', () => {
  const run = read('tests/e2e/run.mjs');
  assert.match(run, /GITHUB_ACTIONS/);
  assert.doesNotMatch(run, /E2E saltado[\s\S]{0,200}process\.exit\(0\);\n\}/);
});

test('H21 (Adri, iPhone texto grande): la barra no recorta iconos ni etiquetas', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const bar = ios.match(/#tabbar\{left:max\(20px,[^}]*\}/)?.[0] || ''; // v235 Material todo ancho
  // overflow-x:clip + overflow-y:visible: en Safari esa combinación
  // puede computar el eje Y como recorte y cortar iconos/etiquetas por
  // abajo con texto grande; la lente ya queda dentro por clampPillX.
  assert.doesNotMatch(bar, /overflow-x:clip/);
  assert.match(bar, /overflow:hidden/); // v235: ripple recortado, etiqueta dentro de 80px
  // Alto mínimo, no fijo: si el contenido crece (Dynamic Type), la
  // barra crece con él en vez de recortarlo contra 64px.
  assert.match(bar, /min-height:52px/);
  assert.doesNotMatch(bar, /(?<!min-)height:52px/);
  assert.match(ios, /#tabbar \.tabs\{min-height:52px;height:52px;padding:0 4px\}/);
  // Capa propia: fixed + backdrop-filter sin capa se repinta mal al
  // hacer scroll en Safari/PWA (la barra «se cortaba» al bajar).
  assert.match(bar, /transform:translateZ\(0\)/);
  // Pegada abajo con safe-area y colores WhatsApp intactos.
  // v212 (Adri): hueco +6px, max(18px, safe-area-7px).
  assert.match(bar, /bottom:max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)/); // v236 flotante
});

});

// ── Origen: tests/v200.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v200.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
// aine-v200: captura de Adri (iPhone, texto grande) — en Ajustes la
// barra inferior «se sube» respecto al resto de pestañas. Ajustes es
// la única página corta (sin scroll apenas): en Safari/PWA con
// viewport-fit=cover, un fixed anclado con bottom puede quedar
// referido a un viewport recortado por el safe-area inferior cuando
// el contenido no llena la pantalla, y la barra aparece subida justo
// ese tramo. En páginas largas (Finanzas) queda donde debe.

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('la página llena siempre el viewport (Ajustes corto incluido)', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  // Sin esto, el documento de Ajustes mide menos que la pantalla y
  // Safari recorta el área de referencia del fixed inferior.
  assert.match(ios, /html,body\{min-height:100dvh;background:var\(--bg\)\}/);
  assert.match(ios, /#app\{[^}]*min-height:100dvh/);
});

test('la barra se ancla al alto real del viewport, igual en toda pestaña', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  // Anclaje por arriba con 100dvh (alto visible real, safe-area
  // incluido en standalone) menos el mismo hueco de siempre, y la
  // barra se sube su propio alto con translateY(-100%): su borde
  // inferior queda exactamente donde estaba en Finanzas
  // (max(18px, safe-area - 7px) del borde desde v212), también en Ajustes.
  const supports = ios.match(/@supports \(height:100dvh\)\{[^}]*#tabbar\{[^}]*\}[^}]*\}/)?.[0] || '';
  assert.match(supports, /top:100dvh/);
  assert.match(supports, /bottom:auto/);
  assert.match(supports, /transform:translateY\(calc\(-100% - max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)\)\) translateZ\(0\)/);
  // Respaldo sin dvh: la regla base con bottom sigue existiendo.
  assert.match(ios, /#tabbar\{left:max\(20px,[^}]*bottom:max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)/);
});

test('euros del calendario: importe de 3 cifras acotado por ancho de celda', () => {
  // Adri (iPhone, texto grande): «127,00€» se cortaba en la celda.
  // En Chromium a 402/raíz 23 el importe a 12,86px mide 45,9px en
  // celda de 48,9: 1,5px de margen por lado, que SF Pro se come.
  // v219 A5: suelo 12px sin excepción; el largo aprieta el tracking
  // en vez de encoger la letra bajo el suelo.
  const hoy = read('view-hoy.js');
  assert.match(hoy, /meta amt amt-lines/); // v302: partido en líneas >=12px
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(ios, /\.day \.meta\.amt-lines\{[^}]*font-size:max\(12px/); // v302 suelo 12
  assert.match(ios, /\.day \.meta\.amt\{font-size:max\(12px,min\(\.75rem,3\.2vw\)\)/);
});

});

// ── Origen: tests/v207.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v207.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const createUIState = __imp17;
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v207 · ui-state rechaza tab inválida y claves iniciales desconocidas', () => {
  assert.throws(() => createUIState({ tab: null }), /tab/);
  assert.throws(() => createUIState({ fantasma: 1 }), /desconocida/);
  const { ui, setUI } = createUIState({ tab: 'hoy' });
  assert.throws(() => setUI({ tab: null }), /tab/);
  assert.equal(ui.tab, 'hoy');
  setUI({ tab: 'ajustes' });
  assert.equal(ui.tab, 'ajustes');
});
test('v207 · boot solo cuenta LINK de estilo/preload como fallo de carga', () => {
  assert.match(src('boot.js'), /stylesheet|modulepreload/);
});
test('v207 · salto de mes con año <1000 y tipo desconocido con fallback', () => {
  assert.match(src('view-calendario.js'), /padStart\(4, '0'\)/);
  assert.match(src('view-calendario.js'), /typeLabelFor\(sh\.type, sh\.date, today\(\)\) \|\| 'Día'/); // v230: libre previsto, mismo fallback
});
test('v207 · keypad no duplica keydown físico', () => {
  assert.match(src('keypad.js'), /dataset\.keypadBound/);
});

});

// ── Origen: tests/v209.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v209.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
// v209 · Fase 2 del prompt v207 (interfaz sobre capturas): con el texto
// grande de Adri (raíz 125 % en Chromium) «Venció hace 14 días» en una
// línea se metía bajo el botón Apuntar, la etiqueta «Cierre previsto»
// salía con elipsis, «Diciembre de 2026» se partía en dos líneas a 390
// grande y a 320, el título de la hoja de día ocupaba 2-3 líneas entre
// Anterior/Siguiente, «Calendario» salía «Calendar…» a 320 y la
// cabecera «Lo que viene» se partía. Todo acotado por ancho (vw), sin
// tocar cifras ni acciones: la cifra de Hoy sigue mandando y el «+»
// sigue siendo el único sitio de alta.

const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ios = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];

test('v209: el detalle vencido envuelve en su columna, nunca bajo Apuntar', () => {
  // Sin nowrap: a texto grande la columna se estrecha (importe y botón
  // crecen en rem) y el detalle parte en dos líneas dentro de su celda.
  assert.doesNotMatch(ios,
    /\.home-coming-row \.detail-overdue[^{]*\{[^}]*white-space:nowrap/);
  assert.match(ios,
    /\.pay-unified \.detail\{[^}]*min-width:0[^}]*overflow-wrap:anywhere[^}]*font-size:max\(12px,min\(\.9375rem,3\.1vw\)\)/);
});

test('v209: etiqueta de tile entera con texto grande (acotada por vw)', () => {
  assert.match(ios,
    /\.fin-tile-label\{[^}]*font-size/); // v261: etiqueta de tile
});

test('v209: título de mes en una línea, acotado por ancho', () => {
  assert.match(ios,
    /\.month-nav \.title\{[^}]*font-size:max\(12px,min\(1\.0625rem,4\.4vw\)\)[^}]*white-space:nowrap/);
});

test('v209: hoja de día, título corto entero entre Anterior y Siguiente', () => {
  const dia = src('sheets-dia.js');
  // «Martes 1 dic» en el H2; la fecha completa queda en el aria-label
  // de la hoja (opts.label), no se pierde información.
  assert.match(dia,
    /<h2>\$\{capFirst\(fmtDate\(date, \{ weekday: 'long', day: 'numeric', month: 'short' \}\)\)\}<\/h2>/);
  assert.match(dia,
    /\{ nav: 'day', detent: 'day', slide: slideDir, label: capFirst\(fmtDate\(date, \{ weekday: 'long', day: 'numeric', month: 'long' \}\)\) \}/);
  assert.match(ios,
    /\.day-nav-head\{display:grid;grid-template-columns:1fr auto 1fr/);
  assert.match(ios,
    /\.sheet-head\.day-nav-head h2\{[^}]*font-size:max\(12px,min\(1\.0625rem,4vw\)\)[^}]*white-space:nowrap/);
});

test('v209: «Calendario» en la barra a 320 (v211: sin nombre visible)', () => {
  // v211 (Adri) quita los nombres: ya no hay etiqueta que elipsar ni
  // regla de etiqueta que pueda caer sobre el icono.
  assert.doesNotMatch(ios, /#tabbar \.tab>span:last-child/);
  assert.match(src('gestures.js'), /Pulsación larga: bote de hoy/); // v261: Añadir lo anuncia
});

test('v209: cabecera «Lo que viene» en una línea con texto grande', () => {
  assert.match(ios,
    /\.pending-head h2\{white-space:nowrap;font-size:max\(12px,min\(1\.25rem,5\.2vw\)\)\}/);
  assert.doesNotMatch(ios, /overdue-summary/); // v282: resumen una sola vez (píldora)
});

test('v209: barra (V3 v218) y cifra sin barrita se conservan; versión', () => {
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar\{background:rgba\(15,15,15,\.48\)/ /* v231 cristal */);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.pill-bg\{background:rgba\(255,255,255,\.20\)/);
  assert.doesNotMatch(src('view-hoy.js'), /spend-bar|barrita/);
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v211.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v211.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const createGestures = __imp10;
// v211 (Adri): barra inferior sin nombres visibles e iconos más
// grandes. El nombre accesible se conserva en aria-label (VoiceOver
// sigue diciendo Hoy/Calendario/Añadir/Finanzas/Ajustes) y el
// objetivo táctil no baja de 56px de alto.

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
  const ios = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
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
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v212.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v212.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
// v212 (Adri): «Sube la barra inferior un poquito». El hueco bajo la
// barra crece 6px en todas las pestañas: de max(12px, safe-area-13px)
// a max(18px, safe-area-7px), tanto en el anclaje 100dvh (v200, el
// que manda en Safari/PWA) como en el respaldo con bottom. Altura,
// iconos sin nombres (v211), colores WhatsApp y lente intactos.

const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v212: la barra sube 6px, igual en toda pestaña', () => {
  const ios = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const supports = ios.match(/@supports \(height:100dvh\)\{[^}]*#tabbar\{[^}]*\}[^}]*\}/)?.[0] || '';
  assert.match(supports, /top:100dvh/);
  assert.match(supports, /bottom:auto/);
  assert.match(supports, /transform:translateY\(calc\(-100% - max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)\)\) translateZ\(0\)/);
  assert.match(ios, /#tabbar\{left:max\(20px,[^}]*bottom:max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)/);
  // Ni rastro del hueco anterior en la barra.
  assert.doesNotMatch(ios, /#tabbar\{[^}]*max\(12px,calc\(env\(safe-area-inset-bottom\) - 13px\)\)/);
});

test('v212: altura, iconos y colores sin cambio', () => {
  const ios = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(ios, /#tabbar\{left:max\(20px,[^}]*min-height:52px/);
  assert.match(ios, /#tabbar \.tabs\{min-height:52px;height:52px;padding:0 4px\}/);
  assert.match(ios, /#tabbar \.tab \.svg-ico\{width:26px;height:26px;stroke-width:1\.8\}/);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar\{background:rgba\(15,15,15,\.48\)/ /* v231 cristal */);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.pill-bg\{background:rgba\(255,255,255,\.20\)/);
});

test('v212: versión', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v213.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v213.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
// v213 · «Tu semana» abierta por defecto en Hoy (Adri).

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

});

// ── Origen: tests/v217.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v217.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp13;
const createUIState = __imp17;
const UI_KEYS = __imp18;
const buildSeed = __imp19;
// v217 · prompt visual sobre v216, respetando las preferencias de Adri:
// barra WhatsApp sin nombres (30px, trisquel sin fondo), Patrimonio
// total mandando en Hoy y «Puedes gastar» solo en Finanzas. V3/S1 del
// prompt no se aplican: chocarían con esa barra. El resto seguro sí.

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1] + '\n' + read('styles.css');

test('v217 S4: calendarWeek agrupa lunes-domingo sin inventar cifras', () => {
  const st = buildSeed(M, '2026-12-20'); // domingo
  st.settings.weeklyContractMinutes = 2400;
  st.shifts.push({ id: 'w-partido', date: '2026-12-14', type: 'trabajado',
    start: '09:00', end: '13:00', start2: '17:00', end2: '21:00',
    shiftMode: 'partido', note: '', auto: false });
  const w = M.calendarWeek(st, '2026-12-20', {
    today: '2026-12-20', holidayName: d => d === '2026-12-25' ? 'Navidad' : null });
  assert.equal(w.weekStart, '2026-12-14');
  assert.equal(w.weekEnd, '2026-12-20');
  assert.equal(w.days.length, 7);
  assert.equal(w.days[0].minutes, 480);
  assert.equal(w.days[5].type, 'trabajado'); // sábado 19, seed
  assert.equal(w.days[6].date, '2026-12-20');
  assert.ok(w.workedMinutes >= 960);
  assert.equal(w.contractMinutes, 2400);
  assert.equal(w.boteCents, 5860);
  assert.ok(w.days.some(d => d.bote?.status === 'pendiente'));
  assert.ok(w.days.some(d => d.payments.some(p => p.status === 'vencido')));
});

test('v217 S4: ui-state admite calWeek y la pref calView nace en Mes', () => {
  assert.ok(UI_KEYS.includes('calWeek'));
  const { ui, setUI } = createUIState({ calWeek: '2026-12-14' });
  setUI({ calWeek: '2026-12-21' });
  assert.equal(ui.calWeek, '2026-12-21');
  const store = read('store.js');
  assert.match(store, /prefs\.calView = prefs\.calView === 'semana' \? 'semana' : 'mes'/);
  assert.match(store, /calView: prefs\.calView === 'semana' \? 'semana' : 'mes'/);
  assert.doesNotMatch(store, /delete prefs\.calView/);
});

test('v217 V1: a ≤260px las filas y tiles envuelven, no parten ni cortan', () => {
  assert.match(css, /@media \(max-width:260px\)/);
  assert.match(css, /\.pay-unified\{grid-template-columns:30px minmax\(0,1fr\) 36px;grid-template-areas:\"ico title more\" \"detail detail detail\"/); // detalle a ancho completo: nada de letra a letra
  assert.doesNotMatch(css, /\.home-tile/); // v220: tarjeta bajo Mi dinero fuera
  assert.match(css, /\.pay-unified \.title\{overflow-wrap:normal;hyphens:none\}/);
});

test('v217 V2: hoja de movimiento compacta, coma alcanzable sobre el botón', () => {
  assert.match(css, /\.movement-sheet \.keypad button\{min-height:44px;height:44px/);
  assert.match(css, /\.movement-sheet \.sheet-row\{min-height:44px/);
  const dinero = read('sheets-dinero.js');
  assert.match(dinero, /className: 'movement-sheet'/);
  // v250 P2-13: un solo guardar, el de abajo (antes también arriba).
  assert.doesNotMatch(dinero, /topSave/);
  assert.match(dinero, /nav: 'cancel', detent: 'tall', className: 'movement-sheet'/);
});

test('v217 V4: leyenda y marcadores con forma, no solo color', () => {
  // v250 P2-18: solo lo presente en el mes, en rejilla alineada.
  assert.match(css, /\.legend\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  for (const shape of ['dot-trab', 'dot-libre', 'dot-vac', 'dot-baja', 'dot-festivo', 'dot-prev'])
    assert.match(css, new RegExp(`\\.legend \\.dot\\.${shape}\\{`));
  assert.match(css, /clip-path:polygon\(50% 0,100% 50%,50% 100%,0 50%\)/); // rombo festivo
  const cal = read('view-calendario.js');
  assert.match(cal, /class="legend legend-\$\{[^}]+\}" aria-label="Leyenda del calendario"/); // v250 P2-18
});

test('v217 V5/V6: Entra/Sale con signo y color simétricos; previsión en negrita', () => {
  const fin = read('view-finanzas.js');
  assert.match(fin, /fin-flow entra[\s\S]*?fvalue pos/);
  assert.match(fin, /fin-tile-label[\s\S]*?fin-tile-value neg/); // v258 tiles
  assert.match(fin, /<strong class="forecast-amount">\$\{M\.fmtEUR\(forecastBote\)\}<\/strong>/);
  assert.match(css, /\.fin-flow\.sale \.fvalue\{color:var\(--danger\)\}/);
  assert.doesNotMatch(css, /\.neg\{color:var\(--text\)\}/);
});

test('v217 V7: iconos propios y contraste de more-btn/Apuntar/Transferencia', () => {
  const util = read('util.js');
  assert.match(util, /palette:/);
  assert.match(util, /vibrate:/);
  const ajustes = read('view-ajustes.js');
  assert.match(ajustes, /indexRow\('apariencia', 'palette'/);
  assert.match(ajustes, /switchRow\('vibrate'/);
  assert.doesNotMatch(ajustes, /'bolt', 'orange', 'Apariencia'/);
  assert.match(css, /\.more-btn\{color:var\(--text\)/);
  assert.match(css, /\.pay-btn\{[^}]*background:var\(--pay-btn-bg\)/);
  assert.match(css, /\.quick-actions button\{[^}]*white-space:normal/);
});

test('v217 S2: Añadir agrupa Dinero y Trabajo, data-menu intactos', () => {
  const misc = read('sheets-misc.js');
  assert.match(misc, /menu-context">Dinero</);
  assert.match(misc, /menu-context secondary">Trabajo</);
  assert.doesNotMatch(misc, /Lo frecuente|También puedes/);
  // v261: rejilla + héroe + filas pequeñas; acciones intactas.
  for (const k of ['gasto', 'ingreso', 'transfer', 'bote', 'shift', 'hora', 'close-day'])
    assert.match(misc, new RegExp(`(tile|small)\\('${k}'|data-menu="${k}"`));
});

test('v217 S3: Cerrar el día elevado como tarjeta y vencidos plegables en Finanzas', () => {
  const hoy = read('view-hoy.js');
  assert.match(hoy, /work-elevated-note|Tu turno acabó a las/);
  assert.match(hoy, /cerrado ✓|Día cerrado/);
  assert.match(css, /\.work-strip\.elevated\{[^}]*border-color:var\(--accent\)/);
  const fin = read('view-finanzas.js');
  assert.match(fin, /<details class="fold overdue-fold">/);
  assert.match(fin, /vencidosTotal/); assert.match(fin, /fold-count/);
});

test('v217 S5: tarjeta de estado en Ajustes y Cuenta/Datos justo debajo', () => {
  const ajustes = read('view-ajustes.js');
  assert.match(ajustes, /settings-status/);
  assert.match(ajustes, /Última copia/);
  const iStatus = ajustes.indexOf('settings-status');
  const iCuenta = ajustes.indexOf("indexRow('cuenta'");
  const iDatos = ajustes.indexOf("indexRow('datos'");
  const iDinero = ajustes.indexOf("indexRow('dinero'");
  assert.ok(iStatus > -1 && iStatus < iCuenta && iCuenta < iDatos && iDatos < iDinero,
    'estado, Cuenta, Datos y luego el resto');
});

test('v217 S4 UI: selector Mes|Semana, navegación y filas que abren el día', () => {
  const cal = read('view-calendario.js');
  assert.match(cal, /data-action="cal-view" data-v="mes"/);
  assert.match(cal, /data-action="cal-view" data-v="semana"/);
  assert.match(cal, /data-action="cal-week" data-d="-7"/);
  assert.match(cal, /data-action="cal-week" data-d="7"/);
  assert.match(cal, /data-action="cal-week-today"/);
  assert.match(cal, /week-day-row/);
  assert.match(cal, /calendarWeek\(getState\(\)/);
  const actions = read('actions.js');
  assert.match(actions, /'cal-view':/);
  assert.match(actions, /'cal-week':/);
  assert.match(actions, /'cal-week-today':/);
});

test('v217 guardas Adri: barra sin nombres, Patrimonio en Hoy, trisquel sin fondo', () => {
  const hoy = read('view-hoy.js');
  assert.match(hoy, /Mi dinero/); // v220
  assert.doesNotMatch(hoy, /spend-kicker">Puedes gastar/);
  assert.match(css, /background-color:rgba\(15,15,15,\.48\)/ /* v233: reposo más opaco, antes .78 */);
  assert.match(read('constants.js'), rx(/__V__/));
});

});

// ── Origen: tests/v218.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v218.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
// v218 (Adri: «Quiero V3 y S1 aunque cambien mi barra actual»):
// V3 pestaña activa visible en oscuro (acento sobre cápsula clara,
// inactivas atenuadas) y S1 Añadir como botón central diferenciado
// (círculo relleno de acento con el trisquel). Sin nombres visibles,
// iconos 30px, barra 64px subida y lente contenida intactos.
const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
const gestures = read('gestures.js');

function lum([r, g, b]) {
  const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('v218 V3: en oscuro la activa va en acento y la cápsula es clara, no óvalo negro', () => {
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.tab\.active\{color:rgb\(255,255,255\)\}/);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.pill-bg\{background:rgba\(255,255,255,\.20\)/ /* v231 cápsula clara */);
  assert.doesNotMatch(ios, /#tabbar \.pill-bg\{background:rgb\(0,0,0\)/);
  // Inactivas atenuadas para que la activa se lea de un vistazo.
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.tab\{color:rgb\(255,255,255\)\}/);
});

test('v218 V3: contraste del icono activo en oscuro ≥3:1 sobre cápsula y barra', () => {
  const bar = [34.44, 34.44, 34.44]; // rgba(42,42,44,.82) sobre fondo negro
  const pill = bar.map(x => 0.16 * 255 + 0.84 * x); // rgba(255,255,255,.16) sobre la barra
  const accent = [0x66, 0xb0, 0xff]; // --accent oscuro
  assert.ok(cr(accent, pill) >= 3, `acento/cápsula ${cr(accent, pill).toFixed(2)}`);
  assert.ok(cr(accent, bar) >= 4.5, `acento/barra ${cr(accent, bar).toFixed(2)}`);
});

test('v218 S1: Añadir es un círculo relleno de acento con el trisquel dentro', () => {
  assert.match(ios, /#tabbar \.tab\.add>\.ico\{width:28px;height:28px;margin:0;border-radius:50%;background:transparent;color:rgb\(255,255,255\)/); // v238: círculo silver (v239, Adri; rojo en v238)
  assert.match(ios, /#tabbar \.tab\.add \.svg-ico\{width:18px;height:18px/);
  // Sigue siendo acción, no lugar: aria-haspopup y nombre accesible intactos.
  assert.match(gestures, /aria-haspopup="dialog"/);
  assert.match(gestures, /Pulsación larga: bote de hoy/); // v261
});

test('v218: sin nombres, iconos 30px, barra 64px subida y lente intactos; versión', () => {
  assert.match(ios, /#tabbar\{[^}]*min-height:52px/);
  assert.match(ios, /bottom:max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)/);
  assert.match(ios, /#tabbar \.tab \.svg-ico\{width:26px;height:26px/);
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v222.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v222.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('v222 timers inyectables sin unref en producción',async()=>{
 assert.doesNotMatch(read('storage-adapter.js'),/\.unref/); assert.doesNotMatch(read('toast.js'),/\.unref/);
 const {createStorageAdapter}=await import('../storage-adapter.js'); let cb; const timers={setTimeout:(fn)=>{cb=fn;return 1},clearTimeout:()=>{}};
 const local={m:new Map(),getItem(k){return this.m.get(k)||null},setItem(k,v){this.m.set(k,v)}}; const vals=new Map();
 const a=createStorageAdapter({local,idb:{put:async(k,v)=>vals.set(k,v),get:async k=>vals.get(k)},debounceMs:10,timers});
 await a.write('a'); const p=a.write('b'); cb(); assert.equal(await p,'indexedDB'); assert.equal(vals.get('aine-data-v1'),'b');
});
test('v222 pastilla vencidos en Mi dinero',()=>{const s=read('view-hoy.js'); assert.match(s,/overdue-pill/); assert.match(s,/hm\.coming\.overdueCount/); assert.match(s,/aria-label=.*vencidos/);});
test('v222 roles tipográficos y presupuesto/barra estrechos',()=>{const s=read('styles.css').split('/* ── Fase 4d · capa iOS')[1]; for(const x of ['--fs-note:clamp(12px,.53rem,12.5px)','--fs-row:clamp(15px,.85rem,18px)','--fs-list-amount:clamp(16px,.95rem,19px)','--fs-hero-amount:20px','.home-budget{flex-direction:column','#tabbar{left:8px;right:8px']) assert.ok(s.includes(x),x);});
test('v222 importe hoja protagonista',()=>{const s=read('styles.css').split('/* ── Fase 4d · capa iOS')[1]; assert.match(s,/movement-sheet \.amount-display\.compact \.amt[^{]*\{font-size:var\(--fs-movement-amount\)/); assert.match(s,/--fs-movement-amount:max\(12px,min\(56px,14\.4vw\)\)/);}); // v270: acotado por ancho, no rem
test('v222 baseline incremental y parse perezoso',async()=>{const M=await import('../model.js'); assert.equal(typeof M.updateStampBaseline,'function'); assert.doesNotMatch(read('store.js'),/lastSavedState = JSON\.parse\(serialized\)/);});
test('v222/v228 CI preparada y Pages fallan con cancelados',()=>{assert.match(read('docs/ci-workflow.yml'),/cancelled/); assert.match(read('.github/workflows/pages.yml'),/cancelled/);});

});

// ── Origen: tests/v231.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v231.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { springStep } = await import('../gestures.js');


// Adri (2026-12-22): «Rediseña por completo la barra inferior
// animación incluida». Libre previsto automático (v230) confirmado.
test('v231 barra: DOM persistente y muelle con velocidad, solo transform', () => {
  const g = read('gestures.js');
  assert.match(g, /dataset\.built/); // no se recrea en cada render
  assert.match(g, /requestAnimationFrame/);
  const css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const v231 = css.slice(css.indexOf('v231'));
  assert.match(v231, /#tabbar/);
  assert.doesNotMatch(v231, /transition:[^;}]*\b(width|height|top|left)\b/);
  // Muelle: parte con velocidad, se pasa un poco y asienta en el destino.
  let s = { x: 0, v: 900 };
  let max = 0;
  for (let i = 0; i < 240; i++) { s = springStep(s, 200, 1 / 60); max = Math.max(max, s.x); }
  assert.ok(max > 200, `sobrepasa con inercia: ${max}`);
  assert.ok(Math.abs(s.x - 200) < 0.5 && Math.abs(s.v) < 5, JSON.stringify(s));
});

test('v231 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v232.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v232.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { ICON_PATHS } = await import('../util.js');

// Adri (2026-12-22): la barra v231 «sigue sin ir fluida en mi
// iPhone» y pide rediseñar los iconos (trisquel intacto). Perfil
// Safari de v231: pointermove leía getBoundingClientRect/clientWidth
// y reescribía clases/aria de las 5 pestañas en CADA evento (aunque
// no cambiara la pestaña), al cruzar se parseaba un SVG nuevo con
// innerHTML, y al soltar volvía el backdrop-filter mientras el
// muelle aún viajaba (repintado del cristal por frame).
test('v232 barra: sin layout ni DOM por evento; cristal fuera hasta asentar', () => {
  const g = read('gestures.js');
  const move = g.slice(g.indexOf('bar.onpointermove'), g.indexOf('const finish'));
  assert.doesNotMatch(move, /getBoundingClientRect|clientWidth/);
  assert.match(move, /requestAnimationFrame/); // pintar 1 vez por frame
  assert.doesNotMatch(g, /ico\.innerHTML = icon/); // sin parsear SVG al cruzar
  assert.doesNotMatch(g, /ico-stack/); // v237: un solo icono, sin crossfade a fill
  // v234: sin clase .moving ni cristal que apagar; muelle WAAPI.
  assert.doesNotMatch(g, /classList\.add\('moving'\)/);
  assert.match(g, /\.animate\(frames/);
  const css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const v232 = css.slice(css.indexOf('v232'));
  assert.match(css, /#tabbar\{[^}]*backdrop-filter:blur\(18px\)/); // v243 cristal único siempre
  assert.doesNotMatch(v232, /transition:[^;}]*\b(width|height|top|left|box-shadow|background)\b/);
});

test('v232 iconos de barra rediseñados, trisquel intacto', () => {
  for (const n of ['home', 'homeFill', 'calendar', 'calendarFill',
    'wallet', 'walletFill', 'sliders', 'slidersFill'])
    assert.ok(ICON_PATHS[n], n);
  // El trisquel exacto de Adri no se toca (huella del path v231).
  assert.match(ICON_PATHS.trisquel, /^<path d="M15\.01 10\.29/);
  assert.match(ICON_PATHS.trisquel, /18\.31 16\.82"\/>$/);
  const g = read('gestures.js');
  assert.match(g, /ajustes: \{ label: 'Ajustes', ico: 'sliders' \}/); // v237 sin icoFill
});

test('v232 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v233.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v233.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22, vídeo): «Cada vez que se cambia de pestaña se
// transparenta». v233 lo parcheó con fondo .97 en movimiento y .90
// en reposo con blur, pero Adri confirmó que seguía
// transparentándose: dos materiales que Safari intercambia al
// viajar. v234 lo replantea (ver tests/v234.test.mjs): un solo
// material opaco sin backdrop-filter en ningún estado. Estas
// expectativas quedan actualizadas a ese replanteo, más fuertes
// que las de v233 (opaco total, no casi opaco), sin borrar cobertura.
const alphas = s => [...s.matchAll(/rgba\(\d+,\d+,\d+,(\.?\d+)\)/g)]
  .map(m => Number(m[1]));

test('v233 barra: ya no hay dos materiales; opaca siempre (v234)', () => {
  const css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /#tabbar\{[^}]*backdrop-filter:blur\(18px\) saturate\(160%\)/); // v243 cristal YouTube único
  assert.doesNotMatch(css, /#tabbar\.moving/);
  const dark = css.match(/html:not\(\[data-theme="light"\]\) #tabbar\{([^}]*)\}/);
  assert.ok(dark, 'reposo oscuro');
  assert.ok(alphas(dark[1].match(/background:[^;]+/)[0]).every(a => a === .48), `cristal .48 v245 (${dark[1]})`);
  assert.match(dark[1], /background-color:rgba\(15,15,15,\.48\)/);
  const v234 = css.slice(css.indexOf('v234 · Barra opaca'));
  assert.doesNotMatch(v234, /transition:[^;}]*\b(width|height|top|left|box-shadow|background)\b/);
});

test('v233 barra: claro opaco también; compacta opaca al plegar (v234)', () => {
  const css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const light = css.match(/html\[data-theme="light"\] #tabbar\{([^}]*)\}/);
  assert.ok(light, 'reposo claro');
  assert.ok(alphas(light[1].match(/background:[^;]+/)[0]).every(a => a === .55), `cristal claro .55 v245 (${light[1]})`);
  assert.match(css, /#compact-bar\{background:#000/); // v288: color literal de página
  assert.doesNotMatch(css, /--bar-bg/); // v288: fuera el rgb(28,28,30) distinto de --bg
});

test('v233 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v234.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v234.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { springFrames } = await import('../gestures.js');

// Adri (2026-12-22): en v233 la barra «sigue transparentándose o sin
// ir fluida». El parche .97 no bastaba: el material seguía cambiando
// entre reposo (blur + .90) y viaje (sin blur + .97), y ese cambio de
// material en Safari se ve como transparencia/flash; además el
// muelle corría en rAF en el hilo principal, compitiendo con el
// render completo de la pestaña nueva. Replanteo v234: material
// único opaco sin backdrop-filter en ningún estado (nada que
// encender/apagar, nada que se transparente) y muelle muestreado a
// keyframes WAAPI que corre en el compositor, arrancado ANTES del
// render de la vista para que el hilo principal no lo frene.
const tabbarRules = css => [...css.matchAll(/([^{}]*#tabbar[^{}]*)\{([^}]*)\}/g)]
  .map(m => ({ sel: m[1].trim(), body: m[2] }));

test('v234/v243 barra: un solo material de cristal en todo estado', () => {
  for (const file of ['styles.css']) {
    const css = read(file);
    for (const { sel, body } of tabbarRules(css)) {
      if (!/prefers-reduced-transparency/.test(sel) && /backdrop-filter/.test(body))
        assert.match(body, /backdrop-filter:blur\(18px\) saturate\(160%\)|backdrop-filter:none/,
          `${file} ${sel}: cristal único v243`);
      // Fondo de la barra (no cápsula ni pestaña): ninguna capa con
      // alfa < 1; opaco de verdad, no .97.
      if (!/\.pill-bg|\.tab\b|\.tabs\b|\.ico/.test(sel)) {
        for (const m of body.matchAll(/background:([^;}]+)/g)) {
          for (const a of m[1].matchAll(/rgba\(\d+,\d+,\d+,(\.?\d+)\)/g))
            assert.ok([.48,.55,.94].includes(Number(a[1])), `${file} ${sel}: cristal YouTube (${m[1]})`);
          assert.doesNotMatch(m[1], /var\(--bar-bg\)/,
            `${file} ${sel}: sin --bar-bg translúcido`);
        }
      }
    }
  }
  // La cápsula también sólida: sobre barra opaca no debe leerse el
  // contenido a través de ella al viajar.
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const v234 = ios.slice(ios.indexOf('v234'));
  assert.ok(v234.length > 0, 'bloque v234 en ios.css');
  for (const { sel, body } of tabbarRules(v234))
    for (const m of body.matchAll(/background:([^;}]+)/g))
      for (const a of m[1].matchAll(/rgba\(\d+,\d+,\d+,(\.?\d+)\)/g))
        assert.ok([.20,.08,.48,.55,.94].includes(Number(a[1])), `v243 ${sel}: cristal (${m[1]})`);
  // Sin clase de material que cambie al moverse.
  assert.doesNotMatch(read('gestures.js'), /classList\.(add|remove)\('moving'\)/);
});

test('v234 muelle: keyframes WAAPI en compositor, interrumpible, antes del render', () => {
  const g = read('gestures.js');
  assert.match(g, /\.animate\(/); // WAAPI: corre en el compositor
  assert.doesNotMatch(g, /requestAnimationFrame\(frame\)/); // sin rAF de muelle
  // Arranca antes de renderizar la vista nueva: el render completo
  // en el hilo principal ya no frena el primer tramo del viaje.
  const select = g.slice(g.indexOf('const selectTab'), g.indexOf('bar.onpointerdown'));
  assert.ok(select.indexOf('springTo(') >= 0 &&
    select.indexOf('springTo(') < select.indexOf('render()'),
    'springTo antes que render() en selectTab');
  // Muestreo puro del muelle físico: termina en destino, dentro del
  // clamp, duración acotada y con la velocidad del dedo heredada.
  assert.equal(typeof springFrames, 'function');
  const { frames, duration } = springFrames(10, 900, 300, 2, 320);
  assert.ok(duration >= 150 && duration <= 700, `duración ${duration}`);
  assert.ok(frames.length >= 8, 'keyframes suficientes');
  const xs = frames.map(f => Number(f.transform.match(/translate3d\((-?[\d.]+)px/)[1]));
  assert.ok(xs.every(x => x >= 2 && x <= 320), `dentro del clamp (${xs})`);
  assert.equal(xs[xs.length - 1], 300);
  assert.equal(frames[frames.length - 1].offset, 1);
  // Sin velocidad y ya en destino: viaje mínimo, sin keyframes locos.
  const still = springFrames(100, 0, 100, 2, 320);
  assert.ok(still.duration <= 700);
  assert.equal(Number(still.frames[still.frames.length - 1]
    .transform.match(/translate3d\((-?[\d.]+)px/)[1]), 100);
});

test('v234 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v235.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v235.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «¿Puedes hacer la barra inferior igual que
// android nativo?» Material 3 Navigation Bar: barra a todo ancho
// pegada al borde inferior (no flotante), 80px + safe-area, fondo
// surface-container opaco, indicador pastilla 64×32 tras el icono
// activo, icono 24px, etiqueta visible 12px bajo cada icono,
// ripple al tocar. Sustituye a la cápsula flotante iOS (v231-v234)
// y a «sin nombres» (v211): en Material la etiqueta es parte del
// componente. El indicador sigue viajando con muelle WAAPI en el
// compositor y con el dedo (fluidez v234 intacta), sin cristal.
test('v235 barra Material 3: todo ancho, 80px, indicador 64×32, etiquetas', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const v235 = ios; // v235 editó las reglas en su sitio, sin duplicar selectores
  assert.ok(v235.length > 0, 'bloque v235 en ios.css');
  assert.match(v235, /#tabbar\{left:max\(20px,[^}]*border-radius:26px/);
  assert.match(v235, /min-height:52px/);
  assert.match(v235, /#tabbar \.pill-bg\{top:6px;height:40px/);
  assert.doesNotMatch(v235, /#tabbar \.tab-label\{/); // v242 sin nombres
  assert.match(v235, /#tabbar \.tab \.svg-ico\{width:26px;height:26px/);
  // Opaca y sin cristal, como v234: ningún fondo con alfa en la barra.
  for (const rule of v235.matchAll(/([^{}]*#tabbar[^{}]*)\{([^}]*)\}/g))
    for (const m of rule[2].matchAll(/background:([^;}]+)/g))
      for (const a of m[1].matchAll(/rgba\(\d+,\d+,\d+,(\.?\d+)\)/g))
        assert.ok([.20,.08,.48,.55,.94].includes(Number(a[1])), `v243 cristal (${rule[1].trim()}: ${m[1]})`);
  assert.match(v235, /#tabbar\{[^}]*backdrop-filter:blur\(18px\)/); // v243 cristal único
  // Etiqueta visible en el DOM y ripple Material al tocar.
  const g = read('gestures.js');
  assert.doesNotMatch(g, /class="tab-label"/); // v242 YouTube
  assert.doesNotMatch(g, /rip\.className = 'ripple'/);
  // Indicador de ancho Material (64), no la cápsula de pestaña entera.
  assert.match(g, /bw \/ TABS\.length \+ 4/);
});

test('v235 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v236.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v236.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Iconos de iOS en la barra y hazla flotante»,
// justo después de pedir Android nativo (v235). Interpretación:
// se conserva Material (etiquetas visibles, indicador pastilla,
// ripple y colores tonales) y solo cambian las dos cosas pedidas:
// la barra flota como cápsula separada de los bordes y los iconos
// pasan a estilo iOS/SF Symbols (house, calendar, creditcard,
// slider.horizontal.3, con .fill en la activa; trisquel intacto).
// Material opaco sin cristal y muelle WAAPI de v234/v235 intactos.
test('v236 barra flotante Material con iconos iOS', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  // Flotante: separada de laterales y de abajo, cápsula redondeada.
  assert.match(ios, /#tabbar\{left:max\(20px,env\(safe-area-inset-left\)\);right:max\(20px,env\(safe-area-inset-right\)\)/);
  assert.match(ios, /#tabbar\{[^}]*border-radius:26px/);
  assert.match(ios, /#tabbar\{[^}]*min-height:52px/);
  assert.match(ios, /#tabbar \.tabs\{min-height:52px;height:52px/);
  // Material se conserva: etiqueta, indicador 64×32 y ripple.
  assert.doesNotMatch(ios, /#tabbar \.tab-label\{/); // v242 sin nombres
  assert.match(ios, /#tabbar \.pill-bg\{top:6px;height:40px/);
  assert.doesNotMatch(ios, /#tabbar \.ripple\{/); // v242 sin ripple
  const g = read('gestures.js');
  assert.doesNotMatch(g, /class="tab-label"/);
  assert.doesNotMatch(g, /rip\.className = 'ripple'/);
  assert.match(g, /bw \/ TABS\.length \+ 4/);
  // Iconos iOS: Finanzas pasa a creditcard (no wallet/bolsillo).
  assert.match(g, /finanzas: \{ label: 'Finanzas', ico: 'card' \}/); // v237: sin icoFill, icono fijo
  const u = read('util.js');
  assert.match(u, /card: '/);
  assert.match(u, /cardFill: '/);
  // Opaca y sin cristal en todo estado, como v234/v235.
  for (const rule of ios.matchAll(/([^{}]*#tabbar[^{}]*){([^}]*)}/g)) {
    if (/backdrop-filter/.test(rule[2])) assert.match(rule[2], /backdrop-filter:blur\(18px\)|backdrop-filter:none/);
    for (const m of rule[2].matchAll(/background:([^;}]+)/g))
      for (const a of m[1].matchAll(/rgba\(\d+,\d+,\d+,(\.?\d+)\)/g))
        assert.ok([.20,.08,.48,.55,.94].includes(Number(a[1])), `v243 cristal (${rule[1].trim()}: ${m[1]})`);
  }
});

test('v236 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v237.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v237.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Que los iconos de la barra no cambien cuando
// estén seleccionados». Solo cambian el indicador pastilla y el
// color: mismo icono outline siempre (sin crossfade a .fill), mismo
// grosor de trazo y sin escala. Trisquel intacto.
test('v237 iconos de barra fijos: solo indicador y color', () => {
  const g = read('gestures.js');
  assert.doesNotMatch(g, /icoFill/);
  assert.doesNotMatch(g, /ico-stack/);
  for (const line of [
    "hoy: { label: 'Hoy', ico: 'home' }",
    "calendario: { label: 'Calendario', ico: 'calendar' }",
    "anadir: { label: 'Añadir', ico: 'trisquel' }",
    "finanzas: { label: 'Finanzas', ico: 'card' }",
    "ajustes: { label: 'Ajustes', ico: 'sliders' }",
  ]) assert.ok(g.includes(line), line);
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.doesNotMatch(ios, /ico-stack/);
  // Mismo grosor activa que en reposo (1.8): ni 1.7 ni 1.4.
  assert.match(ios, /#tabbar \.tab \.svg-ico\{width:26px;height:26px;stroke-width:1\.8\}/);
  assert.doesNotMatch(ios, /#tabbar \.tab\.active \.svg-ico[^{]*\{stroke-width:(?!1\.8\})/);
  assert.match(ios, /#tabbar \.tab\.add \.svg-ico\{width:18px;height:18px;stroke-width:1\.6\}/);
  assert.match(ios, /#tabbar \.tab\.add\.active \.svg-ico,#tabbar \.tab\.add\.focused \.svg-ico\{stroke-width:1\.6\}/);
  // Lo que sí marca la activa: indicador pastilla y color.
  assert.match(ios, /#tabbar \.pill-bg\{top:6px;height:40px/);
  assert.match(ios, /#tabbar \.tab\.active \.ico\{transform:none;color:rgb\(255,255,255\)\}/);
  assert.match(g, /paintTabs/);
});

test('v237 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v238.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v238.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Vuelve a ponerle el círculo al trisquel y
// cambia el azul por el rojo» (v238); v239 lo pasa a silver.
// Círculo silver con trisquel oscuro
// (como el de v218, adaptado a la barra con etiquetas: 40px con
// márgenes negativos para que la etiqueta siga alineada) y tonos
// silver en indicador, icono activo y ripple, oscuro y claro.
// Iconos fijos de v237 intactos: ni .fill ni cambio de grosor.
test('v238/v239 círculo al trisquel y barra silver, sin azul ni rojo', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  // Círculo del trisquel: silver, trisquel oscuro siempre.
  assert.match(ios, /#tabbar \.tab\.add>\.ico\{width:28px;height:28px;margin:0;border-radius:50%;background:transparent;color:rgb\(255,255,255\)/);
  assert.match(ios, /#tabbar \.tab\.add\.active \.ico,#tabbar \.tab\.add\.focused \.ico\{transform:none;color:rgb\(255,255,255\)\}/);
  // Indicador e icono activo en silver (oscuro y claro).
  assert.match(ios, /#tabbar \.pill-bg\{top:6px;height:40px;background:rgba\(255,255,255,\.20\)/);
  assert.match(ios, /#tabbar\.dragging \.pill-bg\{height:40px;top:6px;border-radius:20px;background:rgba\(255,255,255,\.20\)/);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.pill-bg\{background:rgba\(255,255,255,\.20\)/);
  assert.match(ios, /#tabbar \.tab\.active \.ico\{transform:none;color:rgb\(255,255,255\)\}/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.pill-bg\{background:rgba\(0,0,0,\.08\)/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.tab\.active \.ico\{color:rgb\(15,15,15\)\}/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.tab\.focused\{color:rgb\(32,33,36\)\}/);
  // Ripple en silver.
  assert.doesNotMatch(ios, /#tabbar \.ripple\{/); // v242 YouTube sin ripple
  // Ni rastro del azul anterior en la barra.
  assert.doesNotMatch(ios, /rgb\(0,74,119\)|rgb\(194,231,255\)|rgb\(0,29,53\)/);
});

test('v238 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v239.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v239.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Ponle un color silver». Sustituye el rojo de
// v238 por silver en círculo del trisquel, indicador, icono activo
// y ripple. El trisquel va oscuro sobre silver para contraste
// (blanco sobre silver no se leería); forma intacta.
test('v239 barra silver, círculo trisquel silver, sin rojo', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(ios, /#tabbar \.tab\.add>\.ico\{width:28px;height:28px;margin:0;border-radius:50%;background:transparent;color:rgb\(255,255,255\)/);
  assert.match(ios, /#tabbar \.tab\.add\.active \.ico,#tabbar \.tab\.add\.focused \.ico\{transform:none;color:rgb\(255,255,255\)\}/);
  assert.match(ios, /#tabbar \.pill-bg\{top:6px;height:40px;background:rgba\(255,255,255,\.20\)/);
  assert.match(ios, /#tabbar\.dragging \.pill-bg\{height:40px;top:6px;border-radius:20px;background:rgba\(255,255,255,\.20\)/);
  assert.match(ios, /html:not\(\[data-theme="light"\]\) #tabbar \.pill-bg\{background:rgba\(255,255,255,\.20\)/);
  assert.match(ios, /#tabbar \.tab\.active \.ico\{transform:none;color:rgb\(255,255,255\)\}/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.pill-bg\{background:rgba\(0,0,0,\.08\)/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.tab\.active \.ico\{color:rgb\(15,15,15\)\}/);
  assert.match(ios, /html\[data-theme="light"\] #tabbar \.tab\.focused\{color:rgb\(32,33,36\)\}/);
  assert.doesNotMatch(ios, /#tabbar \.ripple\{/); // v242 YouTube sin ripple
  assert.doesNotMatch(ios, /rgb\(179,38,30\)|rgb\(147,0,10\)|rgb\(255,218,214\)|rgb\(65,0,2\)/);
});

test('v239 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v240.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v240.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const restingPillX = __imp20;
const tabIndexAtX = __imp21;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Las burbujas cuando estás en un icono no
// terminan de estar centradas». Causa: .tabs lleva padding lateral
// (4px, 2px en estrecho) y restingX repartía el ancho total de la
// barra entre 5, ignorándolo: la burbuja quedaba 3,2px a la
// izquierda en Hoy y 3,2px a la derecha en Ajustes (centrada solo
// en Añadir). El reposo debe salir del centro real de cada botón.
test('v240 burbuja centrada en el centro real de cada icono', () => {
  // Barra 378px, padding 4px: botones de 74px, centros reales:
  const centers = [41, 115, 189, 263, 337];
  const pw = 64;
  assert.deepEqual(centers.map((_, i) => restingPillX(centers, i, pw)),
    [9, 83, 157, 231, 305]);
  centers.forEach((c, i) =>
    assert.equal(restingPillX(centers, i, pw) + pw / 2, c));
  // Estrecho 320px de pantalla: barra 296px, padding 2px, botones
  // de 58,4px; indicador 56px (tw-8 acotado). Centros exactos.
  const narrow = [31.2, 89.6, 148, 206.4, 264.8];
  narrow.forEach((c, i) =>
    assert.ok(Math.abs(restingPillX(narrow, i, 56) + 28 - c) < 1e-9));
  // El dedo decide pestaña por el punto medio entre centros reales.
  assert.equal(tabIndexAtX(0, centers), 0);
  assert.equal(tabIndexAtX(77, centers), 0);
  assert.equal(tabIndexAtX(79, centers), 1);
  assert.equal(tabIndexAtX(378, centers), 4);
});

test('v240 la geometría mide los centros de los botones', () => {
  const g = read('gestures.js');
  assert.match(g, /centers: rects\.map\(r => r\.left - rect\.left \+ r\.width \/ 2\)/);
  assert.match(g, /const restingX = idx => restingPillX\(geom\(\)\.centers, idx, pillW\(\)\)/);
  assert.doesNotMatch(g, /idx \* tabW\(\) \+ \(tabW\(\) - pillW\(\)\) \/ 2/);
});

test('v240 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v242.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v242.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): barra flotante tipo YouTube, sin nombres,
// como su captura. Interpretación: cápsula flotante opaca de 64px,
// solo iconos iOS fijos centrados, indicador pastilla tras el
// activo viajando con el muelle de siempre, sin ripple Material y
// Añadir conservando el círculo silver con el trisquel oscuro.
// Los nombres siguen en aria-label.
test('v242 barra YouTube flotante sin nombres, trisquel silver', () => {
  const css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1], g = read('gestures.js');
  assert.doesNotMatch(g, /class="tab-label"/);
  assert.match(g, /Pulsación larga: bote de hoy/); // v261: Añadir lo anuncia
  assert.doesNotMatch(g, /rip\.className = 'ripple'/);
  assert.match(css, /#tabbar\{[^}]*min-height:52px;border-radius:26px/);
  assert.match(css, /#tabbar \.tabs\{min-height:52px;height:52px/);
  assert.match(css, /#tabbar \.tab\{[^}]*justify-content:center[^}]*min-height:52px;padding:0/);
  assert.match(css, /#tabbar \.tab \.svg-ico\{width:26px;height:26px/);
  assert.match(css, /#tabbar \.pill-bg\{top:6px;height:40px/);
  assert.match(css, /#tabbar \.tab\.add>\.ico\{width:28px;height:28px;margin:0;border-radius:50%;background:transparent/);
  assert.doesNotMatch(css, /#tabbar \.tab-label\{/);
});

test('v242 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v243.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v243.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Puedes hacerla exactamente igual?» a la barra
// de YouTube de su captura. Medida sobre la captura (515×1120,
// escala a 390pt): cápsula inset ~16, alto ~56, radio completo,
// cristal negro translúcido con borde claro, pastilla gris ocupando
// casi todo el alto, iconos blancos ~26 (casa maciza, resto trazo),
// Añadir como círculo de trazo con el trisquel dentro. Cinco
// pestañas nuestras: la pastilla se estrecha a su segmento.
test('v243 barra YouTube exacta: cristal, medidas e iconos', () => {
  const css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1], g = read('gestures.js');
  assert.match(css, /#tabbar\{left:max\(20px,env\(safe-area-inset-left\)\);right:max\(20px,env\(safe-area-inset-right\)\)[^}]*min-height:52px;border-radius:26px[^}]*background:rgba\(15,15,15,\.48\)[^}]*backdrop-filter:blur\(18px\) saturate\(160%\)[^}]*border:0;overflow:hidden;box-shadow:inset 0 0 0 1px rgba\(255,255,255,\.16\)/);
  assert.match(css, /#tabbar \.tabs\{min-height:52px;height:52px;padding:0 4px\}/);
  assert.match(css, /#tabbar \.tab\{[^}]*color:rgb\(255,255,255\)[^}]*min-height:52px/);
  assert.match(css, /#tabbar \.tab \.svg-ico\{width:26px;height:26px;stroke-width:1\.8\}/);
  assert.match(css, /#tabbar \.pill-bg\{top:6px;height:40px;background:rgba\(255,255,255,\.20\);border-radius:20px/);
  assert.match(css, /#tabbar\.dragging \.pill-bg\{height:40px;top:6px;border-radius:20px;background:rgba\(255,255,255,\.20\)/);
  // Añadir: círculo de trazo tipo «+» de YouTube, trisquel blanco.
  assert.match(css, /#tabbar \.tab\.add>\.ico\{width:28px;height:28px;margin:0;border-radius:50%;background:transparent;color:rgb\(255,255,255\);box-shadow:none;border:2px solid currentColor\}/);
  assert.match(css, /#tabbar \.tab\.add \.svg-ico\{width:18px;height:18px;stroke-width:1\.6\}/);
  assert.doesNotMatch(css, /linear-gradient\(135deg,rgb\(241,243,244\)/);
  // Casa siempre igual (v237); desde v246 house SF en contorno, ya no maciza YouTube.
  assert.match(g, /hoy: \{ label: 'Hoy', ico: 'home' \}/);
  assert.doesNotMatch(g, /class="tab-label"/);
});

test('v243 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v244.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v244.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): la barra de YouTube de su captura está un poco
// más arriba y es un poco translúcida; dejarla exactamente igual.
// Medida sobre la captura (515×1120): borde inferior de la cápsula a
// ~42px del borde de pantalla, que escalado a 390–402pt son ~32px.
// El cristal deja ver el contenido: alfa .55 en oscuro (antes .78).
test('v244 barra YouTube: 32px sobre el borde y cristal translúcido', () => {
  const css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /#tabbar\{[^}]*bottom:max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)[^}]*background:rgba\(15,15,15,\.48\)[^}]*backdrop-filter:blur\(18px\) saturate\(160%\)/);
  assert.match(css, /@supports \(height:100dvh\)\{#tabbar\{top:100dvh;bottom:auto;transform:translateY\(calc\(-100% - max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)\)\) translateZ\(0\)\}\}/);
  assert.match(css, /html\[data-theme="light"\] #tabbar\{background:rgba\(248,248,248,\.55\)/);
  assert.match(css, /html:not\(\[data-theme="light"\]\) #tabbar\{background:rgba\(15,15,15,\.48\);background-color:rgba\(15,15,15,\.48\)\}/);
  assert.doesNotMatch(css, /rgba\(18,18,18,\.78\)/);
});

test('v244 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v245.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v245.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): en v244 la barra sigue sin estar como la de
// YouTube o no va fluida. Medida fina de su captura (515×1120,
// escalada a 402pt): cápsula inset ~21, alto ~51, pastilla ancha
// (~80×39, casi todo el segmento) y cristal que deja ver el
// contenido. La nuestra era inset 16, alto 56 y pastilla estrecha
// 64×48: por eso no se parecía. Fluidez: blur 28px sobre toda la
// cápsula obliga a Safari a repintar el cristal cada frame y el
// muelle (k=340) tardaba ~0,45s en asentarse.
test('v245 barra YouTube: cápsula baja, pastilla ancha, cristal ligero', () => {
  const css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /#tabbar\{left:max\(20px[^}]*min-height:52px;border-radius:26px[^}]*background:rgba\(15,15,15,\.48\)[^}]*backdrop-filter:blur\(18px\) saturate\(160%\)/);
  assert.match(css, /#tabbar \.tabs\{min-height:52px;height:52px/);
  assert.match(css, /#tabbar \.tab\{[^}]*min-height:52px/);
  assert.match(css, /#tabbar \.pill-bg\{top:6px;height:40px[^}]*border-radius:20px[^}]*transition:none\}/);
  assert.match(css, /html\[data-theme="light"\] #tabbar\{background:rgba\(248,248,248,\.55\)/);
  assert.match(css, /html:not\(\[data-theme="light"\]\) #tabbar\{background:rgba\(15,15,15,\.48\);background-color:rgba\(15,15,15,\.48\)\}/);
  assert.doesNotMatch(css, /blur\(28px\)/);
  const g = read('gestures.js');
  // Pastilla ancha tipo YouTube: segmento + 4, centrada (v240) y
  // con el borde interior a ~1px en Hoy/Ajustes.
  assert.match(g, /pw: bw \/ TABS\.length \+ 4/);
  // Muelle más firme: asentamiento corto, sin flotar.
  assert.match(g, /const k = 380, c = 2 \* 0\.92 \* Math\.sqrt\(k\)/);
});

test('v245 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v246.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v246.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22): «Mismo iconos que iOS». La barra sigue siendo
// la cápsula YouTube de v245, pero los glifos pasan a los de iOS
// (SF Symbols en contorno): house, calendar, creditcard y
// slider.horizontal.3, fijos al seleccionarse (v237: solo cambian
// pastilla y color). Fuera la casa maciza de YouTube (v243) y los
// puntos del calendario. Trisquel intacto en su círculo.
test('v246 iconos de barra como iOS (SF en contorno), trisquel intacto', () => {
  const g = read('gestures.js'), u = read('util.js'), css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  for (const line of [
    "hoy: { label: 'Hoy', ico: 'home' }",
    "calendario: { label: 'Calendario', ico: 'calendar' }",
    "anadir: { label: 'Añadir', ico: 'trisquel' }",
    "finanzas: { label: 'Finanzas', ico: 'card' }",
    "ajustes: { label: 'Ajustes', ico: 'sliders' }",
  ]) assert.ok(g.includes(line), line);
  assert.doesNotMatch(g, /homeFill/);
  // house SF: tejado, paredes y puerta en contorno, sin macizo.
  assert.match(u, /home: '<path d="M3\.6 10\.8 12 3\.4l8\.4 7\.4"\/>/);
  // calendar SF: caja con colgadores y banda, sin puntos de día.
  const cal = /calendar: '([^']*)'/.exec(u)[1];
  assert.doesNotMatch(cal, /circle/);
  assert.match(cal, /rect x="3\.2" y="5" width="17\.6" height="15\.8"/);
  // creditcard y slider.horizontal.3 SF en contorno.
  assert.match(u, /card: '<rect x="2\.8" y="5\.2" width="18\.4" height="13\.6" rx="2\.8"\/><path d="M2\.8 9\.6h18\.4"\/>/);
  assert.match(u, /sliders: '<path d="M3\.6 6\.4h9M17\.6 6\.4h2\.8"\/><circle cx="15\.1" cy="6\.4" r="2\.5"\/>/);
  // Trisquel intacto, byte a byte en su arranque.
  assert.match(u, /trisquel: '<path d="M15\.01 10\.29C14\.72 10\.41/);
  // Trazo SF regular/medio, mismo en reposo y activa (v237).
  assert.match(css, /#tabbar \.tab \.svg-ico\{width:26px;height:26px;stroke-width:1\.8\}/);
  assert.match(css, /#tabbar \.tab\.active \.svg-ico,#tabbar \.tab\.focused \.svg-ico\{stroke-width:1\.8\}/);
  // Barra YouTube de v245 intacta: cápsula, cristal y pastilla.
  assert.match(css, /#tabbar\{left:max\(20px[^}]*min-height:52px;border-radius:26px[^}]*background:rgba\(15,15,15,\.48\)/);
  assert.match(css, /#tabbar \.pill-bg\{top:6px;height:40px/);
});

test('v246 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v266.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v266.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
// v266 (Adri «Rediseña y arregla todo», punto 5): modo claro completo
// y VoiceOver/accesibilidad — foco visible, objetivos ≥44, contraste.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v266-1 · foco visible y summaries ≥44 en claro y oscuro', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const block = css.slice(css.indexOf('v266'));
  assert.match(block, /:focus-visible\{[^}]*outline:2px solid var\(--accent\)/);
  assert.match(block, /summary\{[^}]*min-height:44px/);
  assert.match(block, /html\[data-theme="light"\] \.fin-tile\{[^}]*background:var\(--surface2\)/);
});

test('v266-2 · plegables anuncian estado y segmentados aria-pressed', () => {
  const fin = src('view-finanzas.js'), hoy = src('view-hoy.js');
  assert.match(fin, /fin-chart-card/);
  assert.match(fin, /aria-pressed="\$\{getFinCatKind\(\) === 'gasto'\}"/);
  assert.match(hoy, /<details class="week-fold" id="week-details"/);
});

test('v266-3 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v267.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v267.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
// v267 (Adri «Añade esa pasada de diseño»): sistema visual único —
// ritmo/tokens, cifras tabulares con decimales héroe menores, color
// con significado, iconos mismo trazo, micro-respuesta y gráficos.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v267-1 · tokens compartidos y ritmo único', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const block = css.slice(css.indexOf('v267'));
  assert.match(block, /html\{[^}]*--card:var\(--surface\)[^}]*--radius-card:20px/); // v298 --page-pad muerto fuera);
  assert.match(block, /#app \.card\{[^}]*border-radius:var\(--radius-card\)/);
});

test('v267-2 · cifras tabulares y decimales héroe un pelo menores', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const block = css.slice(css.indexOf('v267'));
  assert.match(block, /\.amount,\.fin-tile-value,\.fvalue\{[^}]*font-variant-numeric:tabular-nums/);
  assert.match(block, /\.hero-cents\{[^}]*font-size:\.62em/);
  const hoy = src('view-hoy.js');
  assert.match(hoy, /hero-cents/);
  assert.match(hoy, /aria-label="\$\{esc\(aria\)\}/); // valor accesible entero
});

test('v267-3 · color con significado, trazo único y micro-respuesta', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const block = css.slice(css.indexOf('v267'));
  assert.match(block, /#app \.pos\{color:var\(--ok\)\}/);
  assert.match(block, /#app \.neg\{color:var\(--danger\)\}/);
  assert.match(block, /\.card \.svg-ico,\.sheet \.svg-ico\{stroke-width:2\}/);
  assert.match(block, /button\.card:active,\.set-link:active\{opacity:\.72\}/); // v298 press iOS sin encoger
  assert.match(block, /prefers-reduced-motion:reduce\)\{button\.card:active/);
  assert.match(block, /#app \.fin-chart-bar\{[^}]*border-radius:6px 6px 0 0/);
});

test('v267-4 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v275.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v275.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
// v275: animaciones en iPhone — cascada, capas grandes y gestos por frame.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v275-1 · teclado: la escala de tecla anima (ios.css no recorta la lista)', () => {
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.keypad button\{[^}]*transition:transform \.16s var\(--spring-soft\),background \.2s/);
});

test('v275-2 · .btn se hunde en 90ms, no en 200', () => {
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.btn:active\{transition-duration:\.09s/);
});

test('v275-3 · filas: misma lista de transición al pulsar y al soltar', () => {
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.menu-item,\.set-row,\.row\{transition:transform \.18s var\(--ease-out\),background-color \.16s ease-out\}/); // v276 en base
});

test('v275-4 · día del calendario: feedback .96, no .9 borroso', () => {
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.day:active\{opacity:\.72\}/); // v298 press iOS
  assert.doesNotMatch(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.day:active\{transform:scale\(\.9\)\}/);
});

test('v275-5 · pulsación larga Añadir: la escala gana a la regla del icono', () => {
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /#tabbar \.tab\.add-pressing \.ico\{transform:scale\(\.92\);transition:transform \.16s var\(--ease-out\)\}/);
});

test('v275-6 · hoja sin opacity (solo translate) y entradas sin fill retenido', () => {
  const css = src('styles.css');
  assert.doesNotMatch(css, /@keyframes sheet-in/); // v298 WAAPI desde abajo, keyframe muerto fuera
  assert.doesNotMatch(css, /@keyframes sheet-(in|out|in-chained)\{[^}]*opacity/);
  assert.doesNotMatch(css, /\.sheet\{[^}]*animation:sheet-in/); // v292
  assert.match(css, /\.toast\{[^}]*animation:toast-in 300ms var\(--spring-soft\) backwards/);
});

test('v275-7 · oscurecido de hoja: solo el scrim, #app no anima opacity', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.doesNotMatch(css, /body\.sheet-(medium|tall) #app\{opacity/);
  assert.doesNotMatch(css, /#app\{[^}]*transition:opacity/);
});

test('v275-8 · cristal de la barra: v292 lo apaga solo en movimiento, fondo opaco mismo tono', () => {
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /body\.nav-animating #tabbar,body\.sheet-open #tabbar,body\.fold-animating #tabbar\{background:rgba\(15,15,15,\.94\);-webkit-backdrop-filter:none;backdrop-filter:none\}/);
});

test('v275-9 · menú contextual: blur ligero y fuera con reduced-transparency', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /\.context-menu\{[^}]*backdrop-filter:blur\(8px\) saturate\(1\.1\)/);
  assert.match(css, /prefers-reduced-transparency:reduce\)\{[\s\S]*?\.context-menu\{-webkit-backdrop-filter:none;backdrop-filter:none\}/);
});

test('v275-10 · plegable: sin doble animación rise+altura', () => {
  assert.match(src('styles.css'), /details\.fold-animating \.fold-body\{animation:none\}/);
});

test('v275-11 · pastilla sin capa permanente; will-change solo arrastrando', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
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
  assert.match(u, /foldAnimating=Math.max\(0,foldAnimating-1\)/); // v280: cuenta por animación
});

test('v275-15 · encaje sin sobrepaso: segmentado, interruptor y swipe con ease-ios', () => {
  const css = src('styles.css');
  assert.match(css, /\.seg-thumb\{[^}]*transition:transform 250ms var\(--spring-soft\)/);
  assert.match(css, /\.swipe \.content\{[^}]*transition:transform 250ms var\(--ease-ios\)/);
});

});

// ── Origen: tests/v276.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v276.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
// v276: ghosting push/pop (vídeo iPhone v275) + tiles Mi dinero tocables.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v276-1 · push/pop sin opacity de página entera; dim separado', () => {
  const g = src('gestures.js');
  const push = g.slice(g.indexOf('function createNavLayer')); // v292
  assert.doesNotMatch(push, /opacity: \.6/);
  assert.match(push, /push-dim/);
});

test('v276-2 · entrante y clon opacos a pantalla completa con misma geometría', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /body\.nav-animating #app\{padding:0/);
  assert.match(css, /\.page\.push-in[^{]*\{[^}]*min-height:100dvh/);
  assert.match(css, /\.push-out-inner\{[^}]*max-width:672px/);
});

test('v276-3 · hoja arrastrada/cerrada sin opacity de la hoja', () => {
  const s = src('sheets.js');
  assert.doesNotMatch(s, /sheetEl\.style\.opacity = String\(Math\.max\(\.55/);
  assert.doesNotMatch(s, /opacity: Math\.max\(\.55, 1 - dy \/ 700\)/);
});

test('v276-4 · tiles Banco/Efectivo de Hoy abren ajustar saldo real', () => {
  const v = src('view-hoy.js');
  assert.match(v, /<button[^>]*class="fin-tile home-account-tile"[^>]*data-action="adjust"/);
  assert.match(v, /Ajustar saldo de \$\{esc\(a\.name\)\}/);
});

test('v276-5 · total de Mi dinero destacado con etiqueta e importe', () => {
  const v = src('view-hoy.js');
  assert.match(v, /home-total-label">Total</);
  assert.match(v, /home-total-value[^>]*>\$\{M\.fmtEUR\(total\)\}/);
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.home-total-value\{[^}]*font-variant-numeric:tabular-nums/);
});

test('v276-6 · E2E cristal: regex escapada', () => {
  assert.doesNotMatch(src('tests/e2e/aine.e2e.mjs'), /\/blur\(18px\)\//);
});

test('v276: segmentado no parte «Oscuro/Sistema» con texto grande', () => {
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.segmented button\{[^}]*white-space:nowrap/);
});

test('v276: sin fantasmas en contexto/press/plegable/toast/filas', () => {
  const css = src('styles.css'), ios = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.doesNotMatch(css, /@keyframes context-(in|out)\{[^}]*opacity/);
  assert.doesNotMatch(ios, /\.btn:active[^{]*\{[^}]*opacity/);
  assert.match(ios, /\.menu-item,\.set-row,\.row\{transition:/);
  assert.doesNotMatch(css, /details\.fold \.fold-body\{[^}]*animation:rise/);
  assert.doesNotMatch(src('toast.js'), /classList\.add\('leaving'\)/);
  assert.doesNotMatch(src('gestures.js'), /cubic-bezier\(\.28,1\.03/);
});

});

// ── Origen: tests/v277.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v277.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp3;
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v277 · segmentado real (.segmented) sin partir Oscuro/Sistema a texto grande', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /\.segmented button\{[^}]*white-space:nowrap/);
  assert.match(css, /\.set-seg-inline \.segmented:has\(>button:nth-of-type\(3\)\)\{width:min\(248px,68vw\)/);
  assert.doesNotMatch(css, /\.seg button\{white-space:nowrap/);
});

});

// ── Origen: tests/v285.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v285.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
// v285 · degradado superior en Hoy (Adri, captura iPhone v284:
// «Se sigue viendo degradado»). La fecha salía difuminada y «Hoy»
// nítido: no es una capa de la app (fondo #000 uniforme, sin
// degradado superior en el CSS), es el «scroll edge effect» de
// iOS 26/27 en la PWA instalada, que pinta blur/degradado sobre
// la franja alta cuando la barra de estado es black-translucent
// y ningún elemento fijo opaco a todo ancho califica en el borde
// superior (la barra compacta oculta no califica: visibility
// hidden y fuera de pantalla). Arreglo: banda fija opaca del
// color de la página sobre el área segura (califica y WebKit
// sustituye el blur por color plano), barra de estado «default»
// en los dos temas y fecha con contraste pleno.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v285 borde superior · banda fija opaca del color de la página en standalone', () => {
  const index = src('index.html'), ios = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(index, /<div id="top-edge" aria-hidden="true"><\/div>\s*<div id="compact-bar">/,
    'la banda va antes de la barra compacta');
  // v288: sin gate standalone (la marca única era frágil y Adri
  // reinstaló el icono sin que se fuera el degradado): la banda
  // se pinta siempre, también en Safari, sobre el padding vacío.
  assert.doesNotMatch(ios, /#top-edge\{height:0/, 'la banda ya no mide 0 sin marca');
  const band = ios.match(/(?:^|\n)#top-edge\{([^}]*)\}/);
  assert.ok(band, 'banda incondicional');
  assert.match(band[1], /display:block;position:fixed;top:0;left:0;right:0;/,
    'fija, a todo ancho, pegada al borde superior');
  assert.match(band[1], /height:max\(env\(safe-area-inset-top\),18px\)/,
    'alto = área segura, mínimo 18px (v288, holgado sobre el umbral >10px)');
  assert.match(band[1], /background:#000(?:;|$)/,
    'opaca y del color literal de la página (v288, no var)');
  assert.doesNotMatch(band[1], /gradient|backdrop-filter|opacity:(?!1(?:;|$))/,
    'sin degradado, sin blur y sin translucidez propios');
  assert.match(band[1], /z-index:47/,
    'bajo la barra compacta (48) y sobre la página: al hacer scroll manda la compacta');
  assert.match(src('theme-boot.js'), /\(navigator\)\.standalone/,
    'theme-boot detecta la app instalada antes del pintado');
});

test('v285 borde superior · barra de estado sin black-translucent en ningún tema', () => {
  const index = src('index.html'), boot = src('theme-boot.js');
  assert.match(index,
    /<meta name="apple-mobile-web-app-status-bar-style" content="default">/,
    'meta en default: con black-translucent el efecto nunca se oculta');
  assert.doesNotMatch(boot, /content =[^;]*black-translucent/,
    'theme-boot ya no pone black-translucent en oscuro');
  assert.match(boot, /statusMeta\)\.content = 'default'/,
    'theme-boot deja default en claro y oscuro');
});

test('v285 Hoy · fecha con contraste pleno y compacta sin sombra en reposo', () => {
  const ios = src('styles.css').split('/* ── Fase 4d · capa iOS')[1], css = src('styles.css');
  // La fecha deja el gris atenuado (--dim) por el token de
  // contraste: en la captura salía a ~154/255 sobre negro.
  assert.match(ios, /header\.top \.date-line\{[^}]*color:var\(--contrast-dim\)/,
    'fecha con contraste pleno en las cuatro pestañas');
  // En reposo nada asoma: compacta fuera del todo y sin sombra,
  // y ningún degradado superior en ninguna de las dos hojas
  // (el único degradado de borde es el inferior, body::after).
  assert.match(css, /#compact-bar\{[^}]*transform:translate3d\(0,-120%,0\)[^}]*box-shadow:none/,
    'compacta oculta: fuera y sin sombra');
  for (const sheet of [css, ios]) {
    assert.doesNotMatch(sheet, /body::before|#app::before|header\.top::before/,
      'sin capa superior propia sobre la cabecera');
  }
});

});

// ── Origen: tests/v87-ios.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v87-ios.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const join = __imp5;
const dirname = __imp6;
const fileURLToPath = __imp7;
// v87 · la capa iOS (ios.css) bajo test. Los tests de v74 leen solo styles.css,
// pero ios.css pisa --silver, --accent, --bg (claro) y --dim (claro): sin esto
// el contraste «medido» era el de valores que la app ya no usa.

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const css = read('styles.css'), ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];

const toks = b => Object.fromEntries([...b.matchAll(/(--[a-z0-9-]+):([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const after = css.split(':root{')[1];
const iosRoot = ios.split(':root{')[1].split('}')[0];
const iosLight = ios.split('html[data-theme="light"]{')[1].split('}')[0];
const baseDark = toks(after.split('html[data-theme="light"]{')[0]);
const baseLight = { ...baseDark, ...toks(after.split('html[data-theme="light"]{')[1].split('}')[0]) };
// Valores efectivos: ios.css va después y a igual especificidad gana.
const DARK = { ...baseDark, ...toks(iosRoot) };
const LIGHT = { ...baseLight, ...toks(iosRoot), ...toks(iosLight) };

const rgba = v => {
  if (v.startsWith('#')) { let h = v.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join('');
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).concat(1); }
  const p = v.match(/rgba?\(([^)]+)\)/)[1].split(',').map(Number); return [p[0], p[1], p[2], p[3] ?? 1];
};
const over = (t, b) => [0, 1, 2].map(i => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const WHITE = [255, 255, 255, 1];

for (const [theme, T] of [['oscuro', DARK], ['claro', LIGHT]]) {
  test(`v87 · contraste AA efectivo (con ios.css) del texto sobre fondo, superficies y hoja en ${theme}`, () => {
    for (const fg of ['--text', '--dim', '--accent', '--silver', '--danger'])
      for (const bg of ['--bg', '--surface', '--surface2', '--sheet-bg']) {
        const b = rgba(T[bg]), r = ratio(over(rgba(T[fg]), b), b);
        assert.ok(r >= 4.5, `${fg} sobre ${bg} en ${theme}: ${r.toFixed(2)}:1`);
      }
  });
  test(`v87 · botón relleno (texto blanco) y botón tintado (acento) en ${theme}`, () => {
    const fill = ratio(WHITE, rgba(T['--ios-fill']));
    assert.ok(fill >= 4.5, `blanco sobre --ios-fill en ${theme}: ${fill.toFixed(2)}:1`); // v194: AA también en oscuro (#0066d6, ya no el #0a84ff literal)
    // El tintado vive sobre fondo, tarjeta y hoja. Sobre --surface2 no se usa
    // (en claro daría 4,33) y por eso no se mide ahí.
    for (const bg of ['--bg', '--surface', '--sheet-bg']) {
      const tint = over(rgba(T['--accent-soft']), rgba(T[bg]));
      const r = ratio(over(rgba(T['--accent']), tint), tint);
      assert.ok(r >= 4.5, `acento sobre tinte en ${bg} (${theme}): ${r.toFixed(2)}:1`);
    }
  });
}

test('v87 · tokens --sys-*: todos definidos, todos usados, y el claro redefine los que cambian', () => {
  const defined = new Set([...ios.matchAll(/(--sys-[a-z]+)\s*:/g)].map(m => m[1]));
  const used = new Set([...ios.matchAll(/var\((--sys-[a-z]+)\)/g)].map(m => m[1]));
  assert.deepEqual([...used].filter(u => !defined.has(u)), [], 'usados sin definir');
  assert.deepEqual([...defined].filter(d => !used.has(d)), [], 'definidos sin usar');
  for (const k of ['red', 'orange', 'green', 'blue', 'purple'])
    assert.ok(toks(iosLight)[`--sys-${k}`], `--sys-${k} sin valor claro`);
});

test('v87 · ios.css no repite colores de sistema en crudo fuera de los tokens', () => {
  const sinTokens = ios.replace(iosRoot, '').replace(iosLight, '');
  const crudos = [...sinTokens.matchAll(/#(?:ff453a|ff3b30|ff9f0a|ff9500|30d158|34c759|0a84ff|007aff|bf5af2|af52de|8e8e93)\b/gi)];
  assert.deepEqual(crudos.map(m => m[0]), []);
});

test('v87 · --switch-on se redefine en el bloque claro de ios.css (styles.css lo pone en su bloque claro, de mayor especificidad que :root)', () => {
  assert.match(iosLight, /--switch-on:var\(--sys-green\)/);
  assert.match(iosRoot, /--switch-on:var\(--sys-green\)/);
});

test('v87 · ios.css: llaves y paréntesis equilibrados, sin vw suelto en tamaños de fuente', () => {
  const t = ios.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal(t.split('{').length, t.split('}').length);
  assert.equal(t.split('(').length, t.split(')').length);
  assert.doesNotMatch(t, /font-size:\s*[\d.]+vw/);
});

test('v87 · theme-color: theme-boot.js, app.js, index.html y manifest coinciden con el --bg efectivo', () => {
  const dark = DARK['--bg'].toLowerCase(), light = LIGHT['--bg'].toLowerCase();
  for (const f of ['theme-boot.js', 'chrome.js']) {
    const m = read(f).match(/content = dark \? '(#[0-9a-f]{6})' : '(#[0-9a-f]{6})'/i);
    assert.ok(m, `${f}: no encuentro la asignación de theme-color`);
    assert.equal(m[1].toLowerCase(), dark, `${f} oscuro`);
    assert.equal(m[2].toLowerCase(), light, `${f} claro`);
  }
  assert.match(read('index.html'), new RegExp(`name="theme-color" content="${dark}"`, 'i'));
  assert.equal(JSON.parse(read('manifest.webmanifest')).theme_color.toLowerCase(), dark);
  assert.equal(JSON.parse(read('manifest.webmanifest')).background_color.toLowerCase(), dark);
});

});

// ── Origen: tests/v89.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v89.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const join = __imp5;
const dirname = __imp6;
const fileURLToPath = __imp7;
const M = __imp13;
const createViewAjustes = __imp22;
// v89 · Ajustes con sesión sin duplicados, filas destructivas coherentes, campo de fecha
// sin ancho heredado y Dynamic Type hasta AX2. Los topes por ancho de pantalla no deben
// actuar al tamaño por defecto de iOS (raíz 17 px, desde 320 px): lo comprueba aritmética
// aquí y el diff de píxeles en las capturas.

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1], css = read('styles.css');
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
  for (const f of ['app.js', 'sync-ui.js', 'view-ajustes.js', 'types.js'])
    assert.doesNotMatch(read(f), /syncPill|sync-pill|sync-line/, f);
  // v317: la píldora de Hoy vive en la sección iOS de styles.css.
  assert.doesNotMatch(read('styles.css').split('/* ── Fase 4d · capa iOS')[0],
    /syncPill|sync-pill|sync-line/, 'base styles.css');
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

});

// ── Origen: tests/v90.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v90.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const join = __imp5;
const dirname = __imp6;
const fileURLToPath = __imp7;
// v90 · Pulido: sin barra de desplazamiento visible, saltos de línea más limpios y cifras
// con ancho fijo en frases y detalles. Son reglas de CSS: los tests leen la fuente y llevan
// [texto] porque no miden el pintado (eso se mira en las capturas).

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const strip = s => s.replace(/\/\*[\s\S]*?\*\//g, '');
const ios = strip(read('styles.css').split('/* ── Fase 4d · capa iOS')[1]);

test('[texto] v90 · la barra de desplazamiento queda oculta en las dos sintaxis', () => {
  assert.match(ios, /\*\{scrollbar-width:none\}/);
  assert.match(ios, /\*::-webkit-scrollbar\{display:none;width:0;height:0\}/);
});

test('[texto] v90 · títulos equilibrados y textos de apoyo sin huérfanas', () => {
  assert.match(ios, /\.sheet-head h2[^{]*\{text-wrap:balance\}/);
  assert.match(ios, /\.set-hint[^{]*\.row \.detail[^{]*\{text-wrap:pretty\}/);
});

test('[texto] v90 · cifras tabulares en detalles, frases y avisos con importes', () => {
  const rule = ios.match(/([^{}]*)\{\s*font-variant-numeric:tabular-nums\s*\}/)?.[1] || '';
  for (const sel of ['.spend-sub', '.budget-line', '.row .detail', '.toast-msg', '.home-budget small'])
    assert.ok(rule.includes(sel), `falta ${sel}`);
});

test('[texto] v90 · el resto del bloque nuevo no toca anchos, desbordes ni tamaños de letra', () => {
  // El ajuste fino de v89 (topes por ancho, flex-wrap) queda como estaba.
  const from = ios.indexOf('h1,h2,.card h2');
  const block = ios.slice(from, ios.indexOf('tabular-nums}', from) + 'tabular-nums}'.length);
  assert.doesNotMatch(block, /[{;]\s*(?:width|max-width|min-width|overflow|white-space|font-size)\s*:/);
});

});

// ── Origen: tests/v94.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v94.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const join = __imp5;
const dirname = __imp6;
const fileURLToPath = __imp7;
// v94 · Estados con colores de sistema, gráficos con el acento, calendario «Puntos» y Hoy más
// tranquilo. Lo que se puede medir o renderizar se mide o se renderiza; lo que solo lee fuentes
// lleva [texto]. Los valores efectivos son los de ios.css sobre styles.css (ios.css va sin
// @layer y gana siempre), igual que en v87.

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const css = read('styles.css'), ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
const M = await import('../model.js');

const toks = b => Object.fromEntries([...b.matchAll(/(--[a-z0-9-]+):([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const after = css.split(':root{')[1];
const iosRoot = ios.split(':root{')[1].split('\n}')[0];
const iosLight = ios.split('html[data-theme="light"]{')[1].split('\n}')[0];
const baseDark = toks(after.split('html[data-theme="light"]{')[0]);
const baseLight = { ...baseDark, ...toks(after.split('html[data-theme="light"]{')[1].split('}')[0]) };
const resolve = T => Object.fromEntries(Object.entries(T).map(([k, v]) => {
  let x = v; for (let i = 0; i < 4; i++) x = x.replace(/var\((--[a-z0-9-]+)\)/g, (_, n) => T[n] ?? '');
  return [k, x];
}));
const DARK = resolve({ ...baseDark, ...toks(iosRoot) });
const LIGHT = resolve({ ...baseLight, ...toks(iosRoot), ...toks(iosLight) });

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
  test(`v94 · ok, peligro y aviso (valores efectivos) llegan a AA como texto sobre fondo y superficies en ${theme}`, () => {
    for (const fg of ['--ok', '--danger', '--amber'])
      for (const bg of ['--bg', '--surface', '--surface2', '--sheet-bg']) {
        const b = rgba(T[bg]), r = ratio(rgba(T[fg]), b);
        assert.ok(r >= 4.5, `${fg} (${T[fg]}) sobre ${bg} en ${theme}: ${r.toFixed(2)}:1`);
      }
  });
  test(`v94 · ok, peligro y aviso llegan a AA sobre su propio tinte (píldoras, avisos) en ${theme}`, () => {
    for (const [fg, tint] of [['--ok', '--ok-bg'], ['--danger', '--danger-bg'], ['--amber', '--amber-bg']])
      for (const bg of ['--surface', '--surface2', '--sheet-bg']) {
        const base = rgba(T[bg]), b = over(rgba(T[tint]), base), r = ratio(rgba(T[fg]), b);
        assert.ok(r >= 4.5, `${fg} sobre ${tint} sobre ${bg} en ${theme}: ${r.toFixed(2)}:1`);
      }
  });
  test(`v94 · las barritas de tipo de día y las barras seleccionadas pasan 3:1 (no texto) en ${theme}`, () => {
    for (const bg of ['--surface', '--surface2'])
      for (const k of ['trab', 'libre', 'vac', 'baja', 'fest']) {
        const r = ratio(rgba(T[`--p-${k}-d`]), rgba(T[bg]));
        assert.ok(r >= 3, `--p-${k}-d sobre ${bg} en ${theme}: ${r.toFixed(2)}:1`);
      }
    for (const [fg, bg] of [['--accent', '--surface'], ['--sys-gray', '--surface'], ['--ios-fill', '--surface']]) {
      const r = ratio(rgba(T[fg]), rgba(T[bg]));
      assert.ok(r >= 3, `${fg} sobre ${bg} en ${theme}: ${r.toFixed(2)}:1`);
    }
  });
}

test('[texto] v94 · ios.css es la fuente efectiva de los estados: los semánticos salen de --sys-* en oscuro', () => {
  assert.match(iosRoot, /--ok:var\(--sys-green\)/);
  assert.match(iosRoot, /--amber:var\(--sys-orange\)/);
  assert.match(iosRoot, /--overdue-dot:var\(--sys-red\)/);
  // styles.css conserva los valores antiguos: quitar el <link> de ios.css sigue devolviendo el diseño anterior.
  assert.match(css, /--ok:#a8c8ae/);
  assert.match(css, /--danger:#e2a08f/);
});

test('[texto] v94 · un solo desenfoque y una sola sombra para la barra compacta y la de pestañas', () => {
  // v234: barras opacas sin cristal; --material-blur queda para el menú contextual.
  assert.match(ios, /#tabbar\{[^}]*backdrop-filter:blur\(18px\) saturate\(160%\)/); // v243 cristal YouTube
  assert.doesNotMatch(ios, /#compact-bar[^{]*\{[^}]*backdrop-filter/);
  assert.match(ios, /#compact-bar\{background:#000/); // v288: literal de página, sin --bar-bg
  assert.match(ios, /#tabbar\{[^}]*border:0;overflow:hidden;box-shadow:inset 0 0 0 1px rgba\(255,255,255,\.16\),0 10px 30px/); // v197: --bar-shadow estaba sombreada por la sombra Liquid Glass efectiva
  assert.equal((ios.match(/blur\(18px\)/g) || []).length, 2); // v244: -webkit- y estándar, un solo desenfoque
});

test('[texto] v94 · los gráficos usan el acento y el gris de sistema, no los grises plateados --chart*', () => {
  const nuevo = ios.slice(ios.indexOf('/* v94 · Gráficos'));
  assert.doesNotMatch(nuevo.slice(0, nuevo.indexOf('/* v94 · Calendario')), /--chart[1-4]/);
  assert.doesNotMatch(nuevo, /\.evolution/); // gráfico retirado en v160
  assert.match(nuevo, /\.bar\.selected\{background:var\(--accent\)\}/);
});

// ---------- preferencia del calendario ----------
const { createViewAjustes } = await import('../view-ajustes.js');
const ctxAjustes = prefs => ({ getState: () => { const s = M.emptyState(); s.onboarded = true; return s; },
  prefs, header: t => `<header><h1>${t}</h1></header>`, field: (l, i) => i, holidayName: () => null,
  holidaysForYear: () => [], holidayYearsLoaded: () => [2026], vacMode: () => 'naturales', vacUsedCount: () => 0,
  today: () => '2026-12-14', clampPeriod: p => p, dias: n => `${n} días`, corrupt: {},
  safeGet: () => String(Date.now()), syncPill: () => '', syncStatusText: () => 'Al día', syncClient: { session: null },
  getCatKind: () => 'gasto', readHistory: () => [], localHolidayEntries: () => [], e2eState: () => 'off',
  getSubView: () => 'apariencia' }); // v195: subpantalla Apariencia

test('v94 · Ajustes ya no ofrece Puntos/Relleno: relleno fijo desde v309', () => {
  for (const prefs of [{}, { calStyle: 'puntos' }, { calStyle: 'relleno' }, undefined]) {
    const html = createViewAjustes(ctxAjustes(prefs)).renderAjustes();
    assert.doesNotMatch(html, /data-action="cal-style"|>Puntos<|>Relleno</, JSON.stringify(prefs));
  }
});

test('[texto] v94 · la preferencia local migra a relleno antes del primer pintado (v309)', () => {
  assert.match(read('theme-boot.js'), /dataset\.cal = 'relleno'/);
  assert.match(read('chrome.js'), /dataset\.cal = 'relleno'/);
  assert.doesNotMatch(read('actions.js'), /'cal-style'/);
  assert.match(read('store.js'), /prefs\.calStyle = 'relleno'/);
  assert.doesNotMatch(read('model.js'), /calStyle/);
});

test('[texto] v94 · «Relleno» devuelve las casillas de color: todas las reglas nuevas cuelgan de :not([data-cal="relleno"])', () => {
  const bloque = ios.slice(ios.indexOf('/* v94 · Calendario'), ios.indexOf('/* v94 · Hoy'));
  const reglas = bloque.replace(/\/\*[\s\S]*?\*\//g, '').split('}').map(r => r.trim()).filter(Boolean);
  assert.ok(reglas.length >= 15);
  for (const r of reglas) assert.match(r, /^html:not\(\[data-cal="relleno"\]\)/, r.slice(0, 80));
});

// ---------- Hoy: solo lo que ya toca lleva «Apuntar» ----------
test('v94 · Hoy: «Apuntar» solo en vencidos y en lo de hoy; lo demás es una fila tranquila (v195: icono, sin glifo)', async () => {
  const { createViewHoy } = await import('../view-hoy.js');
  const st = M.emptyState(); st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  // Fechas relativas al reloj real: homeModel usa new Date(), así que el test vale cualquier día.
  const d = n => M.addDays(M.todayStr(), n);
  const pago = (id, name, date) => ({ id, name, date, amountCents: 1000, kind: 'gasto', accountId: 'banco',
    category: 'Otros', paidMovementId: null });
  st.scheduled = [pago('p-vencido', 'Vencido', d(-3)), pago('p-hoy', 'Hoy', d(0)), pago('p-futuro', 'Futuro', d(3))];
  const hoy = createViewHoy({
    getState: () => st, save: () => true, render: () => {}, toast: () => {}, openSheet: () => {}, closeSheet: () => {},
    field: (l, i) => i, header: t => `<h1>${t}</h1>`, holidayName: () => null, vacUsedCount: () => 0,
    today: () => M.todayStr(), fmtSignedEUR: c => M.fmtEUR(c), dias: n => `${n} días`, prefs: {}, corrupt: {},
    safeGet: () => null, syncPill: () => '', setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {},
    openDaySheet: () => {}, syncClient: { session: null },
  });
  const html = hoy.renderHoy();
  const fila = id => { const m = html.match(new RegExp(`<div class="pay-row pay-unified home-coming-row[^"]*" data-key="[^"]*${id}[^"]*">[\\s\\S]*?</div>`)); return m?.[0] || ''; };
  const vencido = fila('p-vencido'), deHoy = fila('p-hoy'), futuro = fila('p-futuro');
  assert.ok(vencido && deHoy && futuro, 'las tres filas existen');
  for (const f of [vencido, deHoy]) {
    assert.match(f, /data-action="pay"/); assert.match(f, /more-btn[^>]*><svg/); assert.doesNotMatch(f, /home-coming-row calm/);
  }
  assert.match(futuro, /home-coming-row calm/);
  assert.doesNotMatch(futuro, /data-action="pay"/);
  assert.match(futuro, /data-action="payment-menu"[^>]*aria-label="Más acciones de Futuro"><svg/);
});

test('[texto] v94 · Hoy: tarjeta agrupada para las tres cifras y «Evolución» con indicio de botón', () => {
  const bloque = ios.slice(ios.indexOf('/* v94 · Hoy'));
  assert.doesNotMatch(bloque, /\.home-tiles?\{/); // v220: tarjeta bajo Mi dinero fuera
  assert.doesNotMatch(bloque, /\.evolution-title/);
  assert.match(bloque, /\.home-coming-row\.calm \.more-btn\{grid-column:4/);
});

});

// ── Origen: tests/v96.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v96.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const join = __imp5;
const dirname = __imp6;
const fileURLToPath = __imp7;
// v96 · El botón «Añadir» de la barra inferior lleva el trisquel de la app en vez del «+».

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const { icon } = await import('../util.js');

test('v96 · el icono trisquel existe y se pinta como SVG de tres trazos con la clase común', () => {
  const html = icon('trisquel');
  assert.match(html, /^<svg class="svg-ico"/);
  assert.equal((html.match(/<path /g) || []).length, 1); assert.equal((html.match(/M(?=[\d.])/g) || []).length, 3); // un path, tres espirales
  assert.doesNotMatch(html, /\bundefined\b|\bNaN\b/);
});

test('[texto] v96 · la pestaña «Añadir» usa el trisquel (la etiqueta y el id no cambian) y el «+» ya no está en la barra', () => {
  const g = read('gestures.js');
  // v193: el orden vive en TAB_ORDER (constants.js) y gestures solo
  // pone etiqueta e icono; id, etiqueta y trisquel no cambian.
  assert.match(read('constants.js'), /TAB_ORDER = Object\.freeze\(\['hoy', 'calendario', 'anadir', 'finanzas', 'ajustes'\]\)/);
  assert.match(g, /anadir: \{ label: 'Añadir', ico: 'trisquel' \}/);
  assert.doesNotMatch(g, /ico: 'plus'/);
});

test('[texto] v96 · el trisquel se pinta a 26 px en su círculo con 1,4 de trazo (v218 S1: trisquel en círculo)', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(ios, /#tabbar \.tab\.add \.svg-ico\{width:18px;height:18px;stroke-width:1\.6/); // v218 S1: 26px dentro del círculo de 44px
  assert.match(read('styles.css'), /#tabbar \.tab\.add \.ico\{width:35px;height:35px/);
});

});


// ── Fase 4d (v317): una sola hoja, secciones y cascada intactas ──
__describe('fase 4d css unido', () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const join = __imp5;
const dirname = __imp6;
const fileURLToPath = __imp7;
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');

test('v317 · Fase 4d: styles.css une base e iOS por secciones sin reordenar la cascada', () => {
  const index = read('index.html');
  const sw = read('sw.js');
  const css = read('styles.css');
  const iosStub = read('ios.css');
  assert.deepEqual(
    [...index.matchAll(/rel="stylesheet" href="([^"]+)"/g)].map(m => m[1]),
    ['styles.css'], 'una sola hoja enlazada');
  assert.doesNotMatch(sw, /'ios\.css'/, 'ios.css fuera de ASSETS');
  const layerAt = css.indexOf('@layer aine{');
  const foldAt = css.indexOf('/* v225: plegables fluidos');
  const iosAt = css.indexOf('/* ── Fase 4d · capa iOS');
  const tabbarAt = css.indexOf('#tabbar{', iosAt);
  assert.ok(layerAt >= 0 && foldAt > layerAt && iosAt > foldAt && tabbarAt > iosAt,
    'base en @layer, plegables y después capa iOS sin capa, en el orden histórico');
  assert.match(css.slice(iosAt), /backdrop-filter:blur\(18px\)/,
    'la barra conserva su cristal en la sección iOS');
  assert.doesNotMatch(iosStub, /[{}]/, 'ios.css queda como stub sin reglas, pendiente de borrado');
  assert.match(read('scripts/reachability.mjs'), /'ios\.css': 'stub-4d-pendiente-borrado'/);
});
});
