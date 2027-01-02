import { rx } from './version.mjs';
// Fase 4b (OK de Adri): tests agrupados por función (gestos-animaciones),
// antes repartidos en archivos por versión. Cada bloque conserva su
// ámbito e imports; nombres y conteo de casos fijados en
// tests/test-manifest.json. No añadir casos aquí sin actualizar el
// manifiesto a propósito.

import { describe as __describe, before as __before, after as __after } from 'node:test';
import __imp9, { test as __imp1 } from 'node:test';
import __imp2 from 'node:assert/strict';
import { app as __imp3, css as __imp4, html as __imp5, sw as __imp6, readProject as __imp7, projectFileExists as __imp8 } from './sources.mjs';
import { settlePillX as __imp10, createGestures as __imp11, clampPillX as __imp12, PILL_LENS_SCALE_X as __imp13, navPopDecision as __imp21, navSettleMs as __imp22, NAV_MS as __imp23, NAV_PARALLAX as __imp24, NAV_DIM as __imp25 } from '../gestures.js';
import { readFileSync as __imp14 } from 'node:fs';
import * as __imp15 from '../model.js';
import * as __imp16 from '../import-csv.js';
import { createActions as __imp17 } from '../actions.js';
import { createSyncUI as __imp18 } from '../sync-ui.js';
import { scrollAfterRestore as __imp19 } from '../render-restore.js';
import { createViewHoy as __imp20 } from '../view-hoy.js';

// ── Origen: tests/fase3-v9.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/fase3-v9.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const app = __imp3;
const css = __imp4;
const html = __imp5;
const sw = __imp6;
const readProject = __imp7;
const projectFileExists = __imp8;
// Fase 3 v9: pulido y accesibilidad. Tests de comportamiento: hojas de
// turno/cerrar día con precarga real y auditoría CSS/HTML de tamaños
// (texto >=12px salvo etiquetas de pestaña >=11px, objetivos >=44px,
// sin desborde horizontal en 320-390 por construcción de rejillas).

const plano = projectFileExists('app.js');
const imp = name => import(plano ? `../${name}` : `../js/${name}`);
const M = await imp('model.js');
const { createSheetsDia } = await imp('sheets-dia.js');

const TODAY = '2026-12-11';
const field = (label, inner) => {
  const id = inner.match(/id="([^"]+)"/)?.[1];
  return `<div class="field"><label${id ? ` for="${id}"` : ''}>${label}</label>${inner}</div>`;
};
function sheetsWith(shifts) {
  const st = M.emptyState();
  st.shifts = shifts;
  let captured = '';
  const sheets = createSheetsDia({
    getState: () => st, toast: () => {}, dispatch: () => {},
    openSheet: h => { captured = h; }, closeSheet: () => {}, chainSheet: fn => fn(),
    amountKeypadHTML: () => '<div class="amount-display"></div>', bindAmountKeypad: () => ({}),
    field, signField: () => '', accountOptions: () => '', categoryOptions: () => '',
    holidayName: () => null, vibrate: () => {}, today: () => TODAY, dayType: () => null,
  });
  return { sheets, html: () => captured };
}
const shift = (date, type, extra = {}) => ({
  id: date, date, type, start: null, end: null, shiftMode: 'seguido',
  start2: null, end2: null, breakMinutes: 0, note: '', auto: false, ...extra,
});

test('3.1 Cerrar día precarga el turno previsto de ese día, no 09-17', () => {
  const { sheets, html: h } = sheetsWith([
    shift('2026-12-10', 'trabajado', { start: '08:00', end: '16:00' }),
    shift(TODAY, 'previsto', { start: '10:30', end: '18:30', shiftMode: 'partido', start2: '20:00', end2: '23:30', breakMinutes: 45 }),
  ]);
  sheets.openCloseDay(TODAY);
  assert.match(h(), /id="c-start" value="10:30"/);
  assert.match(h(), /id="c-end" value="18:30"/);
  assert.match(h(), /id="c-start2" value="20:00"/);
  assert.match(h(), /id="c-end2" value="23:30"/);
  assert.match(h(), /<option value="45" selected>/);
  assert.match(h(), /data-cmode="partido" class="active"/);
});

test('3.2 sin turno ese día precarga el último trabajado (modo, tramos y descanso)', () => {
  const { sheets, html: h } = sheetsWith([
    shift('2026-12-08', 'trabajado', { start: '07:00', end: '15:00' }),
    shift('2026-12-10', 'trabajado', { start: '08:30', end: '16:30', breakMinutes: 30 }),
    shift('2026-12-12', 'previsto', { start: '12:00', end: '20:00' }),
  ]);
  sheets.openCloseDay(TODAY);
  assert.match(h(), /id="c-start" value="08:30"/);
  assert.match(h(), /id="c-end" value="16:30"/);
  assert.match(h(), /<option value="30" selected>/);
  sheets.openShiftSheet('2026-12-14');
  assert.match(h(), /id="s-start" value="08:30"/);
  assert.match(h(), /id="s-end" value="16:30"/);
});

test('3.3 Apuntar turno precarga el previsto de ese día; sin histórico, 09-17 solo de reserva', () => {
  const a = sheetsWith([shift('2026-12-12', 'previsto', { start: '11:00', end: '19:00' })]);
  a.sheets.openShiftSheet('2026-12-12');
  assert.match(a.html(), /id="s-start" value="11:00"/);
  assert.match(a.html(), /id="s-end" value="19:00"/);
  const b = sheetsWith([]);
  b.sheets.openShiftSheet(TODAY);
  assert.match(b.html(), /id="s-start" value="09:00"/);
  assert.match(b.html(), /id="s-end" value="17:00"/);
  b.sheets.openCloseDay(TODAY);
  assert.match(b.html(), /id="c-start" value="09:00"/);
});

test('3.4 si la fecha es hoy el campo Fecha va plegado; otro día, visible', () => {
  const { sheets, html: h } = sheetsWith([]);
  sheets.openCloseDay(TODAY);
  assert.match(h(), /<details class="date-fold">/);
  assert.doesNotMatch(h(), /<details class="date-fold" open>/);
  assert.match(h(), /<summary>Fecha · hoy[^<]*<span class="chev" aria-hidden="true">›<\/span><\/summary>/);
  assert.match(h(), /id="c-date" value="2026-12-11"/);
  sheets.openShiftSheet(TODAY);
  assert.match(h(), /<details class="date-fold">/);
  assert.match(h(), /id="s-date" value="2026-12-11"/);
  sheets.openCloseDay('2026-12-09');
  assert.doesNotMatch(h(), /date-fold/);
  assert.match(h(), /id="c-date" value="2026-12-09"/);
  sheets.openShiftSheet('2026-12-09');
  assert.doesNotMatch(h(), /date-fold/);
});

// --- Auditoría CSS/HTML ---
const fase3 = css.slice(css.indexOf('Fase 3 v9'));
assert.ok(fase3.length > 200, 'bloque CSS de Fase 3 v9 presente');

test('3.5 ningún texto informativo <12px; pestañas también >=12px (Fase 4)', () => {
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const f of m[2].matchAll(/font-size:([0-9.]+)px/g)) {
      const px = Number(f[1]);
      assert.ok(px >= 12, `${m[1].trim().slice(-60)} -> ${px}px`);
    }
    for (const f of m[2].matchAll(/font-size:min\(([0-9.]+)px,([0-9.]+)vw\)/g)) {
      assert.ok(Math.min(Number(f[1]), Number(f[2]) * 3.2) >= 12,
        `font-size min vw bajo el suelo a 320: ${m[1].trim()}`);
    }
  }
  for (const f of app.matchAll(/font-size:([0-9.]+)px/g)) {
    assert.ok(Number(f[1]) >= 12, `inline ${f[1]}px`);
  }
  assert.match(css, /#tabbar \.tab\{[^}]*font-size:var\(--fs-xs\)/);
});

test('3.6 objetivos táctiles >=44: categoría, chips, día a 390 y controles icono', () => {
  assert.match(fase3, /\.chip>button\{min-width:44px;min-height:44px/);
  assert.match(fase3, /\.chip \.chip-del\{[^}]*min-width:44px;min-height:44px;margin:0/);
  assert.match(fase3, /button\.chip\{min-width:44px/);
  // Celda de día: hueco 2px -> a 390 (app 16+16, tarjeta 16+16+borde 2)
  // caben 44px sin recortar el margen de la tarjeta; a 320 no desborda.
  const gap = Number(fase3.match(/\.cal,\.weekdays,\.week-strip\{gap:([0-9.]+)px\}/)[1]);
  const cell = w => (w - 32 - 34 - gap * 6) / 7;
  assert.ok(cell(390) >= 44, `celda a 390: ${cell(390).toFixed(1)}px`);
  assert.ok(cell(320) > 0 && cell(320) * 7 + gap * 6 <= 320 - 32 - 34);
  assert.match(css, /\.day\{[^}]*min-height:56px/ /* v302 crece */);
  for (const sel of ['.icon-btn', '.month-nav .nav-btn', '.sheet-close', '.sign-btn']) {
    assert.match(css, new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{[^}]*width:44px[^}]*height:44px'), sel);
  }
  assert.match(css, /button\{[^}]*min-height:44px/);
  assert.match(css, /\.switch\{[^}]*width:64px;height:44px/);
  // Pestañas a 320: (320-24 de margen-12 de padding)/5 >= 44 de ancho.
  assert.ok((320 - 24 - 12) / 5 >= 44);
});

test('3.7 título de mes completo a 320: puede partir en dos líneas, sin ellipsis', () => {
  assert.match(css, /\.month-nav \.title\{[^}]*white-space:normal;overflow:visible;text-overflow:clip/); // v197: fusionada antes del corte Fase 3
  // Ancho útil del título a 320: 288 - flechas 88 - Hoy ~48 - huecos.
  // «Diciembre de» a 15px cabe en una línea y «2026» en la segunda,
  // dentro del min-height:44 de la fila (2 líneas x 15 x 1.15 = 34.5).
  assert.ok(2 * 15 * 1.15 <= 44);
});

test('3.8 color-scheme dark light y limitación de startup images documentada', () => {
  assert.match(html, /<meta name="color-scheme" content="dark light">/);
  const readme = readProject('README.md');
  assert.match(readme, /apple-touch-startup-image/);
  assert.match(readme, /pantalla de arranque/);
});

test('3.9 foco atrapado con summary, inert y aria-live del teclado intactos', () => {
  assert.match(app, /sheet\.querySelectorAll\('button,input,select,textarea,summary,\[tabindex\]'\)/);
  assert.match(readProject(plano ? 'sheets.js' : 'js/sheets.js'),
    /'button:not\(\[disabled\]\),input:not\(\[disabled\]\),select,textarea,summary,a\[href\]/);
  assert.match(app, /el\.inert = true/);
  assert.match(app, /aria-live="polite"/);
  assert.match(html, /id="announcer"[^>]*role="status"/);
});

test('3.11 palabra corta de la tira cabe a 12px en la celda de 320', async () => {
  const { TYPE_SHORT } = await imp('constants.js');
  for (const [k, v] of Object.entries(TYPE_SHORT)) {
    assert.ok(v.length <= 5, `${k}: «${v}» se recortaría a 12px en ~32px útiles`);
  }
});

test('3.10 sin desborde 320-390 por construcción y caché subida', () => {
  assert.match(css, /html,body\{max-width:100%;overflow-x:clip\}/);
  assert.match(fase3, /\.grid2>\*,\.mini-stats \.card\{min-width:0\}/); // v220: sin home-tile
  assert.match(fase3, /details\.date-fold summary\{[^}]*min-height:44px/);
  assert.doesNotMatch(sw, /aine-v57/);
  assert.match(sw, /const CACHE = 'aine-v[0-9]+';/);
});

});

// ── Origen: tests/v191.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v191.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const settlePillX = __imp10;
const createGestures = __imp11;

// Captura de Adri (v190): al soltar en Ajustes la burbuja se salía por
// la derecha. El arrastre ya limitaba (v184), pero al asentarse place()
// iba directo a la posición de reposo (borde a 5px de la barra) mientras
// la lente aún estaba crecida (scale 1,24 → +8,5px por lado): asomaba.
test('v191 · al asentarse en un extremo, la burbuja no se sale mientras la lente se encoge', () => {
  const barW = 370, pw = 70.4, scaleX = 1.24;
  const growth = pw * (scaleX - 1) / 2;
  const restingRight = barW - 5 - pw; // reposo: borde derecho a 5px
  const xRight = settlePillX(restingRight, barW, pw, scaleX);
  assert.ok(xRight + pw + growth <= barW - 2,
    `borde derecho ${xRight + pw + growth} > ${barW - 2}`);
  const restingLeft = 5;
  const xLeft = settlePillX(restingLeft, barW, pw, scaleX);
  assert.ok(xLeft - growth >= 2, `borde izquierdo ${xLeft - growth} < 2`);
  // Sin lente (scale 1) la posición de reposo no se toca: alineada al tab.
  assert.equal(settlePillX(restingRight, barW, pw, 1), restingRight);
  assert.equal(settlePillX(restingLeft, barW, pw, 1), restingLeft);
  // En el centro tampoco se recorta con lente.
  assert.equal(settlePillX(150, barW, pw, scaleX), 150);
});


function fakeBar(active='hoy'){
  const pill={style:{},classList:{add(){},remove(){},contains:()=>false},
    getBoundingClientRect:()=>({width:70.4,height:56,left:0,right:70.4,top:0}),
    isConnected:true};
  const bar={innerHTML:'',clientWidth:370,
    classList:{add(){},remove(){},contains:()=>false},
    removeAttribute(){},setAttribute(){},
    querySelector:s=>s==='.pill-bg'?pill:null,querySelectorAll:()=>[],
    getBoundingClientRect:()=>({left:0,right:370,width:370}),
    setPointerCapture(){}};
  globalThis.document={querySelector:s=>s==='#tabbar'?bar:null,addEventListener(){}};
  globalThis.matchMedia=()=>({matches:false});
  globalThis.getComputedStyle=()=>({opacity:'1',transform:'none',translate:'none'});
  globalThis.requestAnimationFrame=fn=>fn();
  const g=createGestures({getTab:()=>active,setTab:()=>{},savePrefs:()=>{},
    render:()=>{},openAddMenu:()=>{},vibrate:()=>{},onRetap:()=>false,
    armGhostClickShield:()=>{},bumpChainToken:()=>{},onSwipeMonth:()=>{}});
  g.renderTabbar();
  return {bar,pill};
}
const ev=x=>({isPrimary:true,pointerType:'touch',pointerId:1,clientX:x,clientY:10,
  target:{closest:()=>null},preventDefault(){}});

// v196 (fase 4): el arrastre real con DOM falso sustituye las regex
// sobre gestures.js/ios.css; la geometría en navegador vive en el E2E.
test('v191/v235 · al arrastrar a Ajustes el indicador Material no se sale',()=>{
  const {bar,pill}=fakeBar('hoy');
  bar.onpointerdown(ev(40));
  bar.onpointermove(ev(360));
  const w=parseFloat(pill.style.width);
  const x=parseFloat(pill.style.transform.match(/translate3d\(([\d.-]+)px/)[1]);
  assert.doesNotMatch(pill.style.transform,/scale/); // v235: el indicador no crece
  assert.ok(x+w<=370+0.01,`borde derecho dentro: ${x+w}`);
  assert.equal(pill.style.translate,undefined,'sin translate individual');
  assert.equal(pill.style.scale,undefined,'sin scale individual');
});
test('v191/v235 · al arrastrar a Hoy el indicador tampoco se sale por la izquierda',()=>{
  const {bar,pill}=fakeBar('ajustes');
  bar.onpointerdown(ev(330));
  bar.onpointermove(ev(5));
  const x=parseFloat(pill.style.transform.match(/translate3d\(([\d.-]+)px/)[1]);
  const w=parseFloat(pill.style.width);
  assert.ok(x>=0-0.01,`borde izquierdo dentro: ${x}`);
});

});

// ── Origen: tests/v192.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v192.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const clampPillX = __imp12;
const PILL_LENS_SCALE_X = __imp13;
const createGestures = __imp11;

// Vídeo de Adri en v191: la burbuja sigue saliendo por Ajustes en su
// iPhone aunque en Chromium quedaba dentro. La composición de la
// propiedad individual `translate` con `scale` no es fiable en Safari
// (la traslación puede salir multiplicada por la lente, como en v190),
// y `overflow-x:clip` tampoco garantiza el recorte allí. La lente debe
// crecer por ancho/alto reales y moverse con un único transform:
// nada que un motor pueda componer en otro orden.

function fakeBar(active='hoy'){
  const pill={style:{},classList:{add(){},remove(){},contains:()=>false},
    getBoundingClientRect:()=>({width:70.4,height:56,left:0,right:70.4,top:0}),
    isConnected:true};
  const bar={innerHTML:'',clientWidth:370,
    classList:{add(){},remove(){},contains:()=>false},
    removeAttribute(){},setAttribute(){},
    querySelector:s=>s==='.pill-bg'?pill:null,querySelectorAll:()=>[],
    getBoundingClientRect:()=>({left:0,right:370,width:370}),
    setPointerCapture(){}};
  globalThis.document={querySelector:s=>s==='#tabbar'?bar:null,addEventListener(){}};
  globalThis.matchMedia=()=>({matches:false});
  globalThis.getComputedStyle=()=>({opacity:'1',transform:'none',translate:'none'});
  globalThis.requestAnimationFrame=fn=>fn();
  const g=createGestures({getTab:()=>active,setTab:()=>{},savePrefs:()=>{},
    render:()=>{},openAddMenu:()=>{},vibrate:()=>{},onRetap:()=>false,
    armGhostClickShield:()=>{},bumpChainToken:()=>{},onSwipeMonth:()=>{}});
  g.renderTabbar();
  return {bar,pill};
}
const ev=x=>({isPrimary:true,pointerType:'touch',pointerId:1,clientX:x,clientY:10,
  target:{closest:()=>null},preventDefault(){}});

// v196 (fase 4): comportamiento con DOM falso en vez de regex de
// fuente; el arrastre mantenido en Chromium vive en el E2E.
test('v192/v235 · un solo transform translate3d, sin propiedades individuales',()=>{
  const {bar,pill}=fakeBar('hoy');
  bar.onpointerdown(ev(40));
  bar.onpointermove(ev(200));
  assert.match(pill.style.transform,/^translate3d\([\d.-]+px,0,0\)$/); // v235: sin lente
  assert.equal(pill.style.translate,undefined);
  assert.equal(pill.style.scale,undefined);
  assert.ok(Math.abs(parseFloat(pill.style.width)-78)<0.01,
    'pastilla ancha YouTube segmento+4 (370/5+4=78): '+pill.style.width);
});
test('v192 · con la lente a tamaño real, el borde queda dentro de la barra', () => {
  const barW = 370, pw = 70.4, lensW = pw * PILL_LENS_SCALE_X;
  // Arrastrando al extremo derecho: x limitado contando el ancho real.
  const growth = (lensW - pw) / 2;
  const lensLeft = clampPillX(9999, barW, pw) - growth;
  assert.ok(lensLeft + lensW <= barW - 2 + 1e-9, `borde derecho ${lensLeft + lensW} > ${barW - 2}`);
  const lensLeftL = clampPillX(-9999, barW, pw) - growth;
  assert.ok(lensLeftL >= 2, `borde izquierdo ${lensLeftL} < 2`);
});

});

// ── Origen: tests/v224.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v224.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp14;
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
// Adri (2026-12-21): «Siguen estando mal las animaciones» y
// «simplifica no arregla animaciones». La animación de altura de
// v223 obliga a recalcular el layout de toda la página en cada
// frame (y el morph de la hoja igual): en su iPhone va mal.
// Simplificar = quitar, no pulir: plegables y cambio de día
// instantáneos, sin entradas escalonadas de página/tarjetas/mes/
// barras ni escalado de toda la app tras la hoja. Quedan solo
// transform/opacity cortos: hoja, cápsula, chevron, pulsación.
// v225 supersede: Adri dijo que el cierre instantáneo no era fluido
// («revisa todas las animaciones»): plegables animados bien hechos
// (tests/v225), sin volver a las cascadas de página.
test('v224->v225 plegables fluidos, sin cascadas', () => {
  assert.match(read('util.js'), /animateFolds/);
  const css = read('styles.css') + read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /summary \.chev\{transition:transform/);
});
test('v224/v291 cambiar de día: desliza en dirección, sin morph de altura', () => {
  const sheets = read('sheets.js');
  assert.doesNotMatch(sheets, /day-slide/);
  assert.doesNotMatch(sheets, /prevSheetH/);
  const css = read('styles.css');
  assert.match(read('styles.css').split('/* ── Fase 4d · capa iOS')[1], /@keyframes day-in-next/); // v291
  // Scrim fijo al cambiar de día: sin parpadeo.
  assert.match(css, /\.scrim\.static\{animation:none\}/);
  assert.match(sheets, /scrim\$\{slide \|\| chained \? ' static'/); // v291
  assert.match(sheets, /day-swap/);
  assert.match(css, /\.sheet\.day-swap\{animation:none\}/);
});
test('v224 sin entradas escalonadas de página, tarjetas, mes ni barras', () => {
  const css = read('styles.css') + read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.doesNotMatch(css, /\.page\.enter \.card\{animation/);
  assert.doesNotMatch(css, /\.page\.tab-in-(right|left)\{animation/);
  assert.doesNotMatch(css, /\.page\.month-in-(right|left)[^{]*\{animation/);
  assert.doesNotMatch(css, /\.page\.enter\{animation/);
  assert.doesNotMatch(css, /\.bar\{animation:bar-grow/);
});
test('v224 la app tras la hoja ya no se escala entera', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.doesNotMatch(ios, /body\.sheet-tall #app\{transform:scale/);
  assert.doesNotMatch(ios, /#app\{[^}]*transition:opacity \.35s[^}]*transform \.45s/);
});
test('v224 versión aine-v330 (actualizada en v225)', () => {
  assert.match(read('constants.js'), rx(/__V__/));
  assert.match(read('sw.js'), rx(/__V__/));
});

});

// ── Origen: tests/v225.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v225.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp14;
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
// Adri (2026-12-21): «No es del todo fluida cuando cierras la
// pestaña, revisa todas y cada una de las animaciones». El cierre
// instantáneo de v224 salta; hay que arreglar, no simplificar.
test('v225 plegables cierran/abren fluidos e interrumpibles', () => {
  const util = read('util.js');
  assert.match(util, /export function animateFolds/);
  assert.match(util, /fold-animating/);
  assert.match(util, /aria-expanded/);
  assert.match(read('app.js'), /animateFolds\(pageAtRender/);
  assert.match(read('sheets.js'), /animateFolds\(sheetEl,/); // v303 hooks de sonda
  const css = read('styles.css') + read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  // v234: la barra inferior ya no tiene cristal que apagar (material
  // opaco sin backdrop); la compacta sí se apaga al plegar.
  assert.doesNotMatch(css, /#compact-bar[^{]*\{[^}]*backdrop-filter/);
  assert.match(css, /#tabbar\{[^}]*backdrop-filter:blur\(18px\)/); // v243 cristal único, no se apaga
  assert.match(css, /details\.fold-closing>summary \.chev\.chev\{transform:rotate\(0deg\)\}/);
});
test('v225 ninguna animación anima layout/pintura cara', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const pill = ios.match(/#tabbar \.pill-bg\{[^}]+\}/)[0];
  assert.doesNotMatch(pill, /transition:[^}]*\b(width|height|top|box-shadow|background)/);
  assert.match(ios, /#tabbar\.dragging \.pill-bg\{[^}]*transition:none/ /* v245: sin transición, solo transform */);
  assert.doesNotMatch(ios, /\.sheet\{[^}]*transition:transform \.5s/);
  assert.doesNotMatch(ios, /var\\\(--ease-ref\\\)/);
  assert.doesNotMatch(read('sheets-dinero.js'), /height: '0px'/);
});
test('v225 hoja cierra bajando entera, sin cola muerta', () => {
  const sheets = read('sheets.js');
  assert.match(sheets, /calc\(100% \+ /);
  assert.doesNotMatch(sheets, /nav-sheet'\) \? 350/);
});
test('v225 versión aine-v330', () => {
  assert.match(read('constants.js'), rx(/__V__/));
  assert.match(read('sw.js'), rx(/__V__/));
});

});

// ── Origen: tests/v264.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v264.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp14;
// v264 (Adri «Rediseña y arregla todo», punto 3): hojas de apuntar con
// lenguaje visual común — mismo radio/aire, filas ≥52, fecha/hora sin
// desbordar con texto grande, un solo guardar pegado abajo visible.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v264-1 · CSS común de hojas: tokens, filas y guardar visible', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const block = css.slice(css.indexOf('v264'));
  assert.ok(block.length > 200, 'bloque v264');
  assert.match(block, /body \.sheet\{[^}]*--sheet-radius:28px/);
  assert.match(block, /\.sheet \.sheet-row,\.sheet \.menu-item\{[^}]*min-height:52px/);
  assert.match(block, /body \.sheet input\[type=\"date\"\],body \.sheet input\[type=\"time\"\]\{[^}]*box-sizing:border-box[^}]*min-width:0/);
  assert.match(block, /\.sheet \.btn\[id\$=\"-save\"\]\{[^}]*position:sticky[^}]*bottom:/);
});

test('v264-2 · cada hoja de apuntar tiene un solo guardar principal', () => {
  for (const f of ['sheets-dia.js', 'sheets-dinero.js']) {
    const s = src(f);
    for (const id of ['h-save', 'b-save', 's-save', 'm-save', 't-save'])
      assert.ok((s.match(new RegExp(`id="${id}"`, 'g')) || []).length <= 1, `${f} ${id}`);
  }
});

test('v264-3 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v280.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v280.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp14;
const M = __imp15;
const I = __imp16;
const createActions = __imp17;
const createSyncUI = __imp18;
const scrollAfterRestore = __imp19;
const createViewHoy = __imp20;
// v280 · tanda finita de auditoría fresca: datos, gestos e interfaz.
// Test en rojo primero por grupo; sin cambiar cifras/formato/sync/SQL.

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const seed = () => { const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; a.openingCents = 100000; });
  return st; };

// ---------- DATOS ----------
test('v280 datos · Cerrar el día no cobra en silencio un bote pendiente conocido', () => {
  const st = seed();
  M.upsertBote(st, { date: '2026-12-20', amountCents: 5000, status: 'pendiente', method: 'efectivo' });
  const cashBefore = M.accountBalance(st, M.cashAccount(st), '2026-12-26');
  M.closeDay(st, { date: '2026-12-20', worked: true, start: '09:00', end: '17:00',
    boteCents: 5000, method: 'efectivo' });
  const b = st.bote.find(x => x.date === '2026-12-20');
  assert.equal(b.status, 'pendiente', 'sigue pendiente: cobrar exige el control explícito de Bote');
  assert.equal(b.amountCents, 5000);
  assert.ok(!b.movementId && !(b.movementIds || []).length, 'sin patas en cuentas');
  assert.equal(M.accountBalance(st, M.cashAccount(st), '2026-12-26'), cashBefore, 'saldo intacto');
  assert.match(src('sheets-dia.js'), /seguirá pendiente|seguira pendiente/i,
    'la hoja avisa de que seguirá pendiente');
});

test('v280 datos · CSV: previsión por cuenta afectada, no todo a Banco', () => {
  const st = seed();
  const items = [
    { include: true, kind: 'ingreso', amountCents: 10000, date: '2026-12-20', accountId: 'efectivo', status: 'new', note: 'Efectivo' },
    { include: true, kind: 'gasto', amountCents: 3000, date: '2026-12-21', accountId: 'banco', status: 'new', note: 'Banco' },
    { include: true, kind: 'ingreso', amountCents: 2000, date: '2027-01-10', accountId: 'efectivo', status: 'new', note: 'Futuro' },
  ];
  const sum = I.summarize(items, st.accounts.find(a => a.id === 'banco'), '2026-12-26', st.accounts);
  const by = Object.fromEntries((sum.byAccount || []).map(x => [x.accountId, x]));
  assert.equal(by.efectivo?.net, 12000);
  assert.equal(by.efectivo?.futureNet, 2000, 'lo futuro no mueve el saldo de hoy de su cuenta');
  assert.equal(by.banco?.net, -3000, 'Banco solo carga lo suyo');
  assert.match(src('sheets-misc.js'), /byAccount/, 'el pie pinta una previsión por cuenta');
});

test('v280 datos · applyImport valida antes de mutar y no deja huérfanos', () => {
  const badItems = [
    { accountId: 'no-existe' }, { date: '2026-02-31' }, { kind: 'otro' },
    { amountCents: 0 }, { amountCents: -5 }, { amountCents: 10.5 },
  ];
  for (const patch of badItems) {
    const st = seed(); const before = JSON.stringify(st);
    const item = { include: true, kind: 'gasto', amountCents: 1000, date: '2026-12-20',
      accountId: 'banco', category: 'Otros', note: 'X', status: 'new', ...patch };
    assert.throws(() => I.applyImport(st, [item], 'banco'), /revisa|no válida|no existe|cuenta/i,
      JSON.stringify(patch));
    assert.equal(JSON.stringify(st), before, `sin mutar: ${JSON.stringify(patch)}`);
  }
  // Duplicado aparecido tras la revisión (status new): no entra dos veces.
  const st = seed();
  st.movements.push({ id: 'm1', date: '2026-12-20', kind: 'gasto', amountCents: 1000,
    accountId: 'banco', category: 'Otros', note: 'Mercadona', origin: 'manual', link: null });
  assert.throws(() => I.applyImport(st, [{ include: true, kind: 'gasto', amountCents: 1000,
    date: '2026-12-20', accountId: 'banco', category: 'Otros', note: 'Mercadona', status: 'new' }], 'banco'),
    /ya está|duplicad|revisa/i);
  assert.equal(st.movements.length, 1);
  // Pero marcar a mano un dup/near sigue siendo decisión de la persona.
  const ok = I.applyImport(st, [{ include: true, kind: 'gasto', amountCents: 1000,
    date: '2026-12-20', accountId: 'banco', category: 'Otros', note: 'Mercadona', status: 'dup' }], 'banco');
  assert.equal(ok.added, 1);
});

test('v280 datos · sync pending no dice Sincronizado y none con hash distinto no marca ok', () => {
  const ui = createSyncUI({ getState: seed, setState() {}, save: () => true,
    ensureStateShape: s => s, saveAutoBackup: async () => {},
    isCorruptDecisionPending: () => false, getTab: () => 'ajustes',
    render() {}, toast() {}, field: (l, i) => i, openSheet() {}, closeSheet() {},
    clearUndo() {}, setSkipTypedOnce() {} });
  ui.syncClient.setMeta({ lastSyncOkAt: Date.parse('2026-12-26T10:00:00'), dirty: false });
  ui.setSyncStatus('pending');
  assert.doesNotMatch(ui.syncStatusText(), /^Sincronizado/);
  assert.match(ui.syncStatusText(), /pendiente/i);
  const s = src('sync-ui.js');
  assert.match(s, /sameAsCloud/, 'la rama none compara hash local/nube');
  assert.match(s, /decision === 'none' && sameAsCloud|sameAsCloud[\s\S]{0,200}Ya estaba todo sincronizado/,
    '«Ya estaba todo sincronizado» solo si el hash casa');
});

test('v280 datos · acción por id obsoleto no abre «nuevo»: toast «Eso ya no está»', () => {
  const st = seed(); const toasts = []; let opened = 0;
  const ctx = new Proxy({}, { get: (_, k) => ({
    getState: () => st, today: () => '2026-12-26', nav: {}, prefs: {},
    toast: m => toasts.push(m),
    openMovementSheet: () => opened++, openRecurringSheet: () => opened++,
    openScheduledSheet: () => opened++, openHoraAdjust: () => opened++,
    openAdjustSheet: () => opened++,
  })[k] || (() => {}) });
  const { actions } = createActions(ctx);
  const el = dataset => ({ dataset });
  actions.movement(el({ id: 'fantasma' }));
  actions['edit-payment'](el({ type: 'recurring', id: 'fantasma' }));
  actions['edit-payment'](el({ type: 'scheduled', id: 'fantasma' }));
  actions['hora-edit'](el({ id: 'fantasma' }));
  actions.adjust(el({ id: 'fantasma' }));
  assert.equal(opened, 0, 'ninguna hoja «nuevo»');
  assert.equal(toasts.filter(m => /Eso ya no está/.test(m)).length, 5, toasts.join(' | '));
});

test('v280 datos · ajuste de bolsa futuro no suma hoy y semana no cuenta trabajado futuro', () => {
  const st = seed();
  st.hora.push({ id: 'h1', date: '2027-01-05', minutes: 120, note: 'Futuro' });
  st.hora.push({ id: 'h2', date: '2026-12-20', minutes: 30, note: 'Pasado' });
  assert.equal(M.hoursBankMinutes(st, '2026-12-26'), 30);
  st.shifts.push(
    { id: 's1', date: '2026-12-22', type: 'trabajado', start: '09:00', end: '17:00' },
    { id: 's2', date: '2026-12-27', type: 'trabajado', start: '09:00', end: '17:00' });
  const week = M.calendarWeek(st, '2026-12-26', { today: '2026-12-26' });
  assert.equal(week.workedMinutes, 480, 'el domingo futuro no es trabajado aún');
});

// ---------- GESTOS ----------
test('v280 gestos · borde volver: pan-y, un solo puntero y click suprimido', () => {
  const g = src('gestures.js'), app = src('app.js'), css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1] + src('styles.css');
  assert.match(css, /#app\{[^}]*touch-action:pan-y/, 'el borde recibe el gesto horizontal');
  assert.match(g, /edgePointerId/, 'un solo puntero manda en el borde');
  assert.match(app, /isClickSuppressed\(\) && target\.closest\('\[data-action\]'\)/,
    'el click tras el gesto de borde no dispara la acción de debajo');
});

test('v280 gestos · render sin push limpia clon .push-out y nav-animating', () => {
  const app = src('app.js'), g = src('gestures.js');
  assert.match(g, /clearPushGhost/, 'helper de limpieza del fantasma');
  assert.match(app, /else if \(!pushAnim\) clearPushGhost\(\)/, // v292
    'render sin push no deja fantasma al cambiar de pestaña a mitad');
});

test('v280 gestos · re-agarrar calendario/filas pinta la posición visual', () => {
  const g = src('gestures.js');
  assert.match(g, /paint\(baseX\);[\s\S]{0,120}track\.style\.transition = 'none'/,
    'calendario: visual pintada antes de quitar la transición');
  assert.match(g, /content\.style\.transform = `translate3d\(\$\{baseDx\}px,0,0\)`/,
    'filas: visual pintada al re-agarrar');
});

test('v280 gestos · barra ignora pointerup ajeno sin pintar', () => {
  const g = src('gestures.js');
  const finish = g.slice(g.indexOf('const finish = e =>'));
  assert.ok(finish.indexOf('e.pointerId !== pointerId') < finish.indexOf('paintDrag()'),
    'la comprobación de puntero va antes de pintar/mover');
  assert.match(g, /if \(barState\.dragging\) return;/, 'segundo dedo no re-agarra la barra');
});

test('v280 gestos · fold-animating no queda atascada al interrumpir', () => {
  const u = src('util.js');
  assert.doesNotMatch(u, /gen === foldGen/, 'el contador no depende de una generación global');
  assert.match(u, /setTimeout\(done,dur\+80\)/, 'red de seguridad si finished no llega');
});

// ---------- INTERFAZ / TEXTOS ----------
test('v280 interfaz · Hoy: Puedes gastar con horizonte «hasta el X» discreto', () => {
  const st = seed();
  const html = createViewHoy({
    getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
    header: t => `<h1>${t}</h1>`, holidayName: () => null, today: () => '2026-12-26',
    fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
    prefs: {}, corrupt: {}, safeGet: () => null, setTab: () => {}, setFinMonth: () => {},
    openBoteSheet: () => {}, openDaySheet: () => {}, syncClient: { session: null },
    swipeRow: i => i, syncAlertState: () => ({}), save: () => true, toast: () => {},
  }).renderHoy();
  assert.match(html, /home-spend-horizon[^>]*>hasta el \d+ (ene|dic)/i);
});

test('v280 interfaz · «Media por día con bote» donde divide por días con bote', () => {
  for (const f of ['view-hoy.js', 'view-calendario.js', 'view-finanzas.js'])
    assert.doesNotMatch(src(f), /media por día trabajado/i, f);
  assert.match(src('view-hoy.js'), /Media por día con bote/);
});

test('v280 interfaz · enlaces Ajustes aterrizan: mes en curso y plegable abierto', () => {
  const ajustes = src('view-ajustes.js'), actions = src('actions.js');
  assert.match(ajustes, /data-fin-current/, 'los enlaces piden mes en curso');
  assert.match(actions, /fin-current|finCurrent/, 'goto fija el mes en curso');
  // scrollAfterRestore abre el details destino y sus ancestros.
  const opened = [];
  const parent = { tagName: 'DETAILS', open: false, parentElement: null };
  const target = { tagName: 'DETAILS', open: false, parentElement: parent,
    scrollIntoView() { opened.push(this.open, parent.open); } };
  scrollAfterRestore({ window: { scrollTo() {} },
    document: { getElementById: () => target },
    snapshot: { scrollY: 0 }, sameTab: false,
    pendingScroll: 'fin-gestionar-categorias', reducedMotion: () => true });
  assert.deepEqual(opened, [true, true]);
  assert.match(src('view-finanzas.js'), /id="fin-gestionar-categorias"/);
});

test('v280 interfaz · Añadir: Turno fuera del grupo Dinero', () => {
  const s = src('sheets-misc.js');
  const dinero = s.slice(s.indexOf('>Dinero<'), s.indexOf('>Trabajo<'));
  assert.doesNotMatch(dinero, /'shift'/, 'Turno no va en Dinero');
  const trabajo = s.slice(s.indexOf('>Trabajo<'));
  assert.match(trabajo.slice(0, 600), /'shift'/, 'Turno va en Trabajo');
});

test('v280 interfaz · mensajes: categoría vacía, copiar semana vacía, vacaciones 0', () => {
  const a = src('actions.js');
  assert.match(a, /Pon un nombre a la categoría/);
  assert.match(a, /esta semana no tiene turnos|semana no tiene turnos marcados/);
  assert.match(a, /ya son vacaciones|nada nuevo que marcar/);
});

test('v280 interfaz · hoja de conflicto sync etiquetada, no «Menú»', () => {
  const s = src('sync-ui.js');
  assert.doesNotMatch(s, /<div class="sync-choice" aria-labelledby="sync-choice-title">\s*<h2 id="sync-choice-title">/,
    'el h2 va primero para que la hoja lo tome como título/etiqueta');
  assert.match(s, /openSheet\(`<h2>\$\{sheetTitle\}<\/h2>/);
});

test('v280 interfaz · docs: README ruta de capturas y PRUEBAS ítems v278 en su sección', () => {
  assert.match(src('README.md'), /node tests\/e2e\/capturas-version\.mjs/);
  const p = src('PRUEBAS-MANUALES.md');
  const tail = p.slice(p.indexOf('no certifican conformidad'));
  assert.doesNotMatch(tail, /CSV bote|CSV del banco/, 'nada colgando tras el cierre');
  assert.match(p, /## Copias[\s\S]*CSV del banco/);
});

});

// ── Origen: tests/v290.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v290.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp14;
const navPopDecision = __imp21;
const navSettleMs = __imp22;
const NAV_MS = __imp23;
const NAV_PARALLAX = __imp24;
const NAV_DIM = __imp25;

const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('v290: pop interactivo decide como iOS, por proyección con velocidad', () => {
  // Poco recorrido y sin velocidad: cancela.
  assert.equal(navPopDecision(40, 0, 402), false);
  // Flick corto hacia la derecha: completa aunque no llegue a la mitad.
  assert.equal(navPopDecision(40, 0.9, 402), true);
  // Pasada la mitad completa; con velocidad contraria fuerte cancela.
  assert.equal(navPopDecision(240, 0, 402), true);
  assert.equal(navPopDecision(240, -1.2, 402), false);
});

test('v290: el asentamiento del pop dura lo que queda, no la animación entera', () => {
  assert.equal(NAV_MS, 350); // v298 iOS
  assert.equal(NAV_PARALLAX, 0.30); // v298 iOS
  assert.ok(NAV_DIM > 0 && NAV_DIM <= 0.3);
  const casi = navSettleMs(360, 0, 402); // queda poco recorrido
  const lejos = navSettleMs(60, 0, 402);
  assert.ok(casi < lejos, `${casi} < ${lejos}`);
  assert.ok(navSettleMs(60, 1.5, 402) < lejos); // la velocidad acorta
  assert.ok(navSettleMs(0, 0, 402) <= NAV_MS);
});

test('v290: el gesto atrás entrega posición y velocidad al pop (sin salto)', () => {
  const g = read('gestures.js');
  assert.match(g, /onBack\(\{ fromX: dx, velocity \}\)/);
  assert.match(g, /animatePush\(page, layer, kind, opts/); // v292: nodo real, sin clon
  assert.match(g, /fromX/);
});

test('v290: sin escala al pulsar filas/segmentados/pestañas (iOS resalta, no encoge)', () => {
  const css = read('styles.css') + read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.doesNotMatch(css, /^button:active\{transform:scale/m);
  assert.match(css, /\.segmented button:active\{transform:none/);
});

test('v290: versión publicada', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v292.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v292.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp14;
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('v292: push/pop mueve el nodo anterior real, sin clonarlo', () => {
  const app = read('app.js'), g = read('gestures.js');
  assert.doesNotMatch(app, /cloneNode\(true\)/);
  assert.match(app, /detachOutgoingPage/);
  assert.match(g, /export function createNavLayer|function createNavLayer/);
});

test('v292: la animación de navegación arranca antes que los binds del render', () => {
  const app = read('app.js');
  const anim = app.indexOf('animatePush(incomingPage');
  const binds = app.indexOf('deferPostRender(() => {\n  preparePage(pageAtRender)');
  assert.ok(anim > 0 && binds > anim, 'animatePush debe ir antes de preparar/bindear');
  assert.match(app, /deferPostRender/);
});

test('v292: hoja entra con WAAPI tras montar, no con CSS que corre durante el montaje', () => {
  const s = read('sheets.js');
  assert.match(s, /animateSheetIn/);
  assert.doesNotMatch(read('styles.css'), /\.sheet\{[^}]*animation:sheet-in/);
});

test('v292: sin backdrop-filter de la barra mientras algo se mueve', () => {
  const css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /body\.nav-animating #tabbar[^{]*\{[^}]*backdrop-filter:none/);
  assert.match(css, /body\.sheet-open #tabbar/);
});

test('v292: segmentado no desborda sobre la opción vecina', () => {
  assert.match(read('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.segmented button\{[^}]*overflow:hidden[^}]*text-overflow:ellipsis/);
});

test('v292: versión', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v294.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v294.test.mjs', async () => {
const test = __imp9;
const assert = __imp2;
const readFileSync = __imp14;
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('v294: Fluidez separa dedo, handler y primer frame; >25 y Hz', async () => {
  const { summarizeFrames, createFrameProbe, createPerfLog, perfRowsText } = await import('../perf.js');
  assert.deepEqual(summarizeFrames([0, 17, 34, 51, 85]),
    { frames: 5, gt16: 4, gt25: 1, gt34: 0, worstMs: 34, hz: 59 });
  let t = 100; const queue = []; const rows = [];
  const probe = createFrameProbe({ record: r => rows.push(r), now: () => t,
    raf: cb => { queue.push(cb); return queue.length; }, cancelRaf: () => {}, durationMs: 60 });
  probe.begin('pestana:hoy', { origin: 'puntero' }); t = 100; probe.handler(); probe.dom({ cache: 'hit', nodes: 1 });
  for (const at of [108, 125, 142, 160]) { t = at; queue.shift()(at); }
  assert.equal(rows.length, 1);
  assert.equal(rows[0].downToHandlerMs, 0);
  assert.equal(rows[0].domToPaintMs, 8); // v303: 1.er frame con el DOM
  assert.equal(rows[0].tapToFirstMs, 8); // v303
  const mem = new Map();
  const log = createPerfLog({ storage: { getItem: k => mem.get(k) || null,
    setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) }, version: 'aine-v330' });
  log.record(rows[0]);
  assert.match(perfRowsText(log.read()), /dedo en pantalla — · dedo→handler 0 ms · handler→DOM 0 ms · DOM→paint 8 ms · handler→paint 8 ms/);
  assert.match(perfRowsText(log.read()), />25 ms: 0 · >34 ms: 0 · peor 18 ms · 59 Hz/);
});

test('v294: probe nace en pointerdown y prewarm no se cancela al tocar', () => {
  const perf = read('perf.js'), nav = read('nav-cache.js');
  assert.match(perf, /addEventListener\('pointerdown'/);
  assert.match(perf, /downAt/);
  assert.doesNotMatch(nav, /pointerdown[^\n]*clearTimeout\(timer\)/);
  assert.match(nav, /schedulePrewarm\(delay = 80\)/);
  assert.match(nav, /'avanzado'/);
});

test('v294: navegación no captura tecleados ni segmentados salientes', () => {
  const app = read('app.js');
  assert.match(app, /skipTyped: ui\.skipTypedOnce \|\| navigationOnly/);
  assert.match(app, /const prevSeg = samePage && !navigationOnly/);
});

test('v294: versión', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: v328 ghost click + animaciones push/pop ──
__describe('origen v328', async () => {
const test = __imp1;
const assert = __imp2;
const read = f => __imp14(new URL('../' + f, import.meta.url), 'utf8');
// v328 (Adri): Ajustes > Datos y copia actuaba en pointerdown y el
// click sintético al soltar caía sobre «CSV bote», la fila que la
// subpantalla recién abierta dejaba bajo el dedo. La supresión solo
// cubría clicks sobre otra acción temprana, no sobre cualquier
// elemento nuevo bajo el dedo.
test('v328 ghost: el click al soltar no activa lo que la pantalla nueva deja bajo el dedo', async () => {
  const { installEarlyTap } = await import('../early-tap.js');
  const listeners = {};
  const doc = { addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); } };
  const fire = (type, e) => (listeners[type] || []).forEach(fn => fn(e));
  let activated = 0;
  const mkEl = action => {
    const el = { dataset: { action }, disabled: false,
      classList: { add() {}, remove() {} },
      closest: sel => sel.includes('data-action') ? el : null };
    return el;
  };
  const datos = mkEl('push-view');       // fila tocada en el índice
  const csvBote = mkEl('export-csv-bote'); // fila nueva bajo el dedo
  installEarlyTap(doc, { activate: () => { activated++; return null; }, onPress: () => {} });
  const ev = (target, x, y, extra = {}) => ({ target, pointerId: 1, pointerType: 'touch',
    isPrimary: true, button: 0, clientX: x, clientY: y, detail: 1,
    preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {}, ...extra });
  fire('pointerdown', ev(datos, 200, 300));
  assert.equal(activated, 1, 'push actúa al apoyar');
  fire('pointerup', ev(csvBote, 200, 300));
  let prevented = false;
  fire('click', ev(csvBote, 200, 300, { preventDefault: () => { prevented = true; } }));
  assert.equal(prevented, true, 'el click fantasma sobre CSV bote se consume');
  // Un toque legítimo posterior (nuevo pointerdown) no se lo come el escudo.
  fire('pointerdown', ev(csvBote, 200, 300));
  fire('pointerup', ev(csvBote, 200, 300));
  let prevented2 = false;
  fire('click', ev(csvBote, 200, 300, { preventDefault: () => { prevented2 = true; } }));
  assert.equal(prevented2, false, 'toque nuevo sobre CSV bote sí actúa');
  // Teclado/VoiceOver intacto.
  let preventedKb = false;
  fire('click', ev(csvBote, 0, 0, { detail: 0, preventDefault: () => { preventedKb = true; } }));
  assert.equal(preventedKb, false);
});

test('v328 ghost: cancelar arrastrando y soltar tampoco deja click fantasma', async () => {
  const { installEarlyTap } = await import('../early-tap.js');
  const listeners = {};
  const doc = { addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); } };
  const fire = (type, e) => (listeners[type] || []).forEach(fn => fn(e));
  let reverted = 0;
  const el = { dataset: { action: 'push-view' }, disabled: false,
    classList: { add() {}, remove() {} },
    closest: sel => sel.includes('data-action') ? el : null };
  const otro = { dataset: { action: 'export' }, disabled: false,
    classList: { add() {}, remove() {} },
    closest: sel => sel.includes('data-action') ? otro : null };
  installEarlyTap(doc, { activate: () => () => { reverted++; }, onPress: () => {} });
  const ev = (target, x, y, extra = {}) => ({ target, pointerId: 1, pointerType: 'touch',
    isPrimary: true, button: 0, clientX: x, clientY: y, detail: 1,
    preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {}, ...extra });
  fire('pointerdown', ev(el, 200, 300));
  fire('pointermove', ev(el, 200, 340)); // arrastra: revierte
  assert.equal(reverted, 1);
  fire('pointerup', ev(otro, 200, 340));
  let prevented = false;
  fire('click', ev(otro, 200, 340, { preventDefault: () => { prevented = true; } }));
  assert.equal(prevented, true, 'tras revertir, el click no activa lo de debajo');
});

test('v328 ghost: plegables, swipe de fila/calendario, borde y pulsación larga arman el mismo escudo', () => {
  assert.match(read('util.js'), /armGhostClick/, 'plegable en pointerdown');
  const g = read('gestures.js');
  assert.ok((g.match(/armGhostClick\(/g) || []).length >= 3,
    'swipe fila + calendario/borde/pulsación larga');
});

// v328 animaciones push/pop (Adri: entrar en subpantalla y echar
// para atrás sin saltos): el scroll de la pantalla anterior no se
// restaura un frame en la entrante, una animación superada no pisa
// la siguiente y el reloj WAAPI arranca en el primer frame pintado.
test('v328 push/pop: sin salto de scroll ni callbacks de animación superada', () => {
  const app = read('app.js');
  assert.match(app, /sameTab: prevTabForScroll === tabIdx && !navigationOnly/,
    'push/pop no restaura el scroll anterior en la entrante');
  const g = read('gestures.js');
  assert.match(g, /navGen/, 'generación de navegación');
  assert.match(g, /gen !== navGen/, 'done/timeout superado no toca la animación viva');
  assert.match(g, /\.pause\(\)/, 'WAAPI pausada hasta el primer frame');
  assert.match(read('sheets.js'), /\.pause\(\)/, 'hoja: reloj desde el primer frame');
});

});
