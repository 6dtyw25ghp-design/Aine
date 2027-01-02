import { rx } from './version.mjs';
// Fase 4b (OK de Adri): tests agrupados por función (finanzas-informes),
// antes repartidos en archivos por versión. Cada bloque conserva su
// ámbito e imports; nombres y conteo de casos fijados en
// tests/test-manifest.json. No añadir casos aquí sin actualizar el
// manifiesto a propósito.

import { describe as __describe, before as __before, after as __after } from 'node:test';
import __imp1, { mock as __imp10, test as __imp11 } from 'node:test';
import __imp2 from 'node:assert/strict';
import * as __imp3 from '../model.js';
import { createViewHoy as __imp4 } from '../view-hoy.js';
import { createViewFinanzas as __imp5 } from '../view-finanzas.js';
import { readFileSync as __imp6 } from 'node:fs';
import { readFile as __imp7 } from 'node:fs/promises';
import { monthlyTotals as __imp8 } from '../home-model.js';
import { buildSeed as __imp9 } from './seed.mjs';
import { css as __imp12, readProject as __imp13, projectFileExists as __imp14 } from './sources.mjs';
import { join as __imp15, dirname as __imp16 } from 'node:path';
import { fileURLToPath as __imp17 } from 'node:url';

// ── Origen: tests/v185.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v185.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const M = __imp3;
const createViewHoy = __imp4;
const createViewFinanzas = __imp5;
// v185: «Este mes» sin cortar y tabla oculta del gráfico contenida.
// v196 (fase 4): la medida real (320/raíz 23, geometría) vive en el
// escenario E2E «geometría v180-v195»; aquí el DOM que la sostiene.
const withFolds = v => v.renderFinanzas() + (v.renderInformes?.() || '') + ['ingresos-mes','mes-a-mes','chart','categorias'].map(k => v.renderFinanzasFold(k)).join(''); // v293: plegables perezosos, como al abrirlos

const header=(t,o={})=>`<header><p>${o.dateLine||''}</p><h1>${t}</h1></header>`;
function seed(){const st=M.emptyState();st.onboarded=true;
  st.accounts.forEach(a=>{a.confirmed=true;a.openingDate='2026-01-01';a.openingCents=100000;});
  return st;}
const base=st=>({getState:()=>st,render:()=>{},openSheet:()=>{},closeSheet:()=>{},
  field:(l,i)=>`<div>${l}${i}</div>`,header,
  holidaysForYear:()=>[['2026-12-25','Navidad']],holidayName:()=>null,
  vacMode:()=>'naturales',vacUsedCount:()=>0,today:()=>'2026-12-11',
  clampPeriod:p=>p,dias:n=>`${n} ${n===1?'día':'días'}`,
  getCalMonth:()=>'2026-12',setCalMonth:()=>{},getHoraShow:()=>8,
  getChartSel:()=>null,setMonthSlide:()=>{},
  shiftPeriod:(p,d)=>d>0?M.nextPeriod(p):M.prevPeriod(p),
  dayCell:d=>`<button class="day">${Number(d.slice(8))}</button>`,
  prefs:{},corrupt:{},safeGet:()=>null,syncStatusText:()=>'',
  syncClient:{session:null},localHolidayEntries:()=>[],readHistory:()=>[],
  readErrorLog:()=>[],getSubView:()=>null});
const hoyView=st=>createViewHoy({...base(st),save:()=>true,toast:()=>{},
  fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
  setTab:()=>{},setFinMonth:()=>{},openBoteSheet:()=>{},openDaySheet:()=>{},
  swipeRow:i=>i,syncAlertState:()=>({})});
const finanzasHtml=st=>withFolds(createViewFinanzas({...base(st),
  categorySummaryRows:()=>[],freqLabel:()=>'Día 5 de cada mes',
  fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
  getFinMonth:()=>'2026-12',getFinCatKind:()=>'gasto',monthNav:()=>'',
  getFinFilter:()=>({accountId:'',category:'',range:'mes',pendingOnly:false}),
  swipeRow:i=>i,getFinShow:()=>120,getFinFiltersOpen:()=>false}));

test('v185: Hoy pinta el resumen «Este mes» con importes enteros',()=>{
  const html=hoyView(seed()).renderHoy();
  assert.match(html,/home-month-tiles/); // v261
  assert.match(html,/Este mes/);
});
test('v185: Finanzas pinta gráfico y su tabla accesible oculta',()=>{
  const st=seed();
  st.movements.push({id:'m1',date:'2026-12-05',kind:'gasto',amountCents:5000,
    accountId:'banco',category:'Comida',note:''});
  const html=finanzasHtml(st);
  assert.match(html,/fin-chart/);
  assert.match(html,/table class="visually-hidden"/,'tabla para lector de pantalla');
});

});

// ── Origen: tests/v187.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v187.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const M = __imp3;
const createViewHoy = __imp4;
const createViewFinanzas = __imp5;
// v187: etiquetas de barra y gráfico sin solapar ni cortar.
// v196 (fase 4): la medida real (320/raíz 23, geometría) vive en el
// escenario E2E «geometría v180-v195»; aquí el DOM que la sostiene.
const withFolds = v => v.renderFinanzas() + (v.renderInformes?.() || '') + ['ingresos-mes','mes-a-mes','chart','categorias'].map(k => v.renderFinanzasFold(k)).join(''); // v293: plegables perezosos, como al abrirlos

const header=(t,o={})=>`<header><p>${o.dateLine||''}</p><h1>${t}</h1></header>`;
function seed(){const st=M.emptyState();st.onboarded=true;
  st.accounts.forEach(a=>{a.confirmed=true;a.openingDate='2026-01-01';a.openingCents=100000;});
  return st;}
const base=st=>({getState:()=>st,render:()=>{},openSheet:()=>{},closeSheet:()=>{},
  field:(l,i)=>`<div>${l}${i}</div>`,header,
  holidaysForYear:()=>[['2026-12-25','Navidad']],holidayName:()=>null,
  vacMode:()=>'naturales',vacUsedCount:()=>0,today:()=>'2026-12-11',
  clampPeriod:p=>p,dias:n=>`${n} ${n===1?'día':'días'}`,
  getCalMonth:()=>'2026-12',setCalMonth:()=>{},getHoraShow:()=>8,
  getChartSel:()=>null,setMonthSlide:()=>{},
  shiftPeriod:(p,d)=>d>0?M.nextPeriod(p):M.prevPeriod(p),
  dayCell:d=>`<button class="day">${Number(d.slice(8))}</button>`,
  prefs:{},corrupt:{},safeGet:()=>null,syncStatusText:()=>'',
  syncClient:{session:null},localHolidayEntries:()=>[],readHistory:()=>[],
  readErrorLog:()=>[],getSubView:()=>null});
const hoyView=st=>createViewHoy({...base(st),save:()=>true,toast:()=>{},
  fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
  setTab:()=>{},setFinMonth:()=>{},openBoteSheet:()=>{},openDaySheet:()=>{},
  swipeRow:i=>i,syncAlertState:()=>({})});
const finanzasHtml=st=>withFolds(createViewFinanzas({...base(st),
  categorySummaryRows:()=>[],freqLabel:()=>'Día 5 de cada mes',
  fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
  getFinMonth:()=>'2026-12',getFinCatKind:()=>'gasto',monthNav:()=>'',
  getFinFilter:()=>({accountId:'',category:'',range:'mes',pendingOnly:false}),
  swipeRow:i=>i,getFinShow:()=>120,getFinFiltersOpen:()=>false}));

test('v187: Finanzas pinta etiquetas del gráfico anual',()=>{
  const st=seed();
  st.movements.push({id:'m1',date:'2026-12-05',kind:'gasto',amountCents:5000,
    accountId:'banco',category:'Comida',note:''});
  const html=finanzasHtml(st);
  assert.match(html,/fin-chart/);
  assert.ok((html.match(/fin-chart-bar/g)||[]).length>=1,'barras presentes');
});

});

// ── Origen: tests/v270.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v270.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;
// v270: revisión exhaustiva, tanda UI+gestos — hoja de dinero sin
// campos recortados ni importe cortado, búsqueda legible, tiles de
// Añadir visibles, objetivos ≥44 y barra que no se corrompe tras la
// pulsación larga ni se pasa de pestaña por velocidad.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const block = () => { const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1]; return css.slice(css.indexOf('v270')); };

test('v270-1 · hoja de dinero: campos no encogen e importe acotado por ancho', () => {
  const b = block();
  assert.match(b, /\.movement-sheet \.sheet-scroll>\*\{flex:none\}/);
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /--fs-movement-amount:max\(12px,min\(56px,14\.4vw\)\)/);
  assert.match(b, /\.movement-fields \.sheet-row select[^{]*\{min-height:44px\}/);
});

test('v270-2 · búsqueda título/detalle en bloque y tiles Añadir visibles', () => {
  const b = block();
  assert.match(b, /#q-results \.title,#q-results \.detail\{display:block\}/);
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.add-tile\{[^}]*background:var\(--surface2\);box-shadow:inset 0 0 0 1px var\(--hairline\)/);
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.add-tile-label\{font-weight:650;font-size:max\(12px,min\(1\.02rem,4\.2vw\)\);white-space:nowrap\}/);
});

test('v270-3 · objetivos ≥44: cabecera Mi dinero, rápidos y gráfico', () => {
  const b = block();
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.patrimonio-head\{[^}]*min-height:44px/);
  assert.doesNotMatch(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /quick-amounts button\{min-height:40px\}/); // manda el 44 de styles.css
  assert.match(b, /fin-chart-month[^{]*::after\{[^}]*inset:0 -10px/);
});

test('v270-4 · pulsación larga: mover tras disparar no arrastra la barra', () => {
  const g = src('gestures.js');
  assert.match(g, /if \(longFired\) return;/);
  assert.match(g, /Math\.abs\(e\.clientY - startY\) > 6/);
  assert.doesNotMatch(g, /track\.vel\(\) \* 110/);
});

test('v270-5 · feedback de presión con selector real y thumb centrado', () => {
  const b = block();
  assert.match(b, /#tabbar \.tab\.add-pressing \.ico\{transform:scale\(\.92\)/); // v275: especificidad que gana al icono fijo
  assert.match(src('styles.css'), /\.seg-thumb\{position:absolute;top:2px;bottom:2px;left:2px;/);
});

test('v270-6 · gráfico Finanzas: activo visual y aria-controls en filtros', () => {
  const fin = src('view-finanzas.js');
  assert.match(fin, /fin-chart-month"[^>]*class="\$\{r\.period===chartSel\.period \? 'active' : ''\}"/);
  assert.match(fin, /data-action="fin-filters" aria-expanded="\$\{filtersOpen\}" aria-controls="fin-filtros"/);
  assert.match(fin, /<section class="card fin-filters" id="fin-filtros"/);
});

test('v270-7 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v311.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v311.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFile = __imp7;
const M = __imp3;
const monthlyTotals = __imp8;
const buildSeed = __imp9;

test('v311 gráfico separa mes final y fecha efectiva', () => {
  const st = buildSeed(M, '2026-12-28');
  const dec = monthlyTotals(st, 6, '2026-12', '2026-12-28').at(-1);
  assert.deepEqual(
    { period: dec.period, entra: dec.entra, sale: dec.sale },
    { period: '2026-12', entra: 150860, sale: 7230 },
  );
});

test('v311 gráfico de un mes pasado usa hoy como corte y excluye futuros', () => {
  const st = buildSeed(M, '2026-12-28');
  st.movements.push(
    { id: 'v311-nov-in', date: '2026-11-20', kind: 'ingreso', amountCents: 12345, accountId: 'banco', category: 'Otros' },
    { id: 'v311-nov-out', date: '2026-11-21', kind: 'gasto', amountCents: 2345, accountId: 'banco', category: 'Otros' },
    { id: 'v311-future', date: '2026-12-29', kind: 'ingreso', amountCents: 99999, accountId: 'banco', category: 'Otros' },
  );
  const rows = monthlyTotals(st, 6, '2026-11', '2026-12-28');
  assert.equal(rows.at(-1).period, '2026-11');
  assert.equal(rows.at(-1).entra, 12345);
  assert.equal(rows.at(-1).sale, 2345);
  assert.equal(monthlyTotals(st, 6, '2026-12', '2026-12-28').at(-1).entra, 150860);
});

test('v311 Finanzas pasa mes mostrado y hoy por separado', async () => {
  const src = await readFile(new URL('../view-finanzas.js', import.meta.url), 'utf8');
  assert.match(src, /monthlyTotals\(getState\(\), 6, getFinMonth\(\), today\(\)\)/);
  assert.doesNotMatch(src, /getFinMonth\(\)\}-15/);
});

});

// ── Origen: tests/v313.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v313.test.mjs', async () => {
const mock = __imp10;
const test = __imp11;
const assert = __imp2;
const readFileSync = __imp6;
__before(() => { mock.timers.enable({ apis:['Date'], now:new Date(2026,11,28,10,0) }); });
__after(() => { mock.timers.reset(); });
const M = await import('../model.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const src=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const fmtSignedEUR=(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0);
function view(){
 const st=M.emptyState(); st.onboarded=true;
 st.accounts.forEach(a=>{a.confirmed=true;a.openingDate='2026-01-01';});
 st.movements.push(
  {id:'n',date:'2026-12-24',kind:'ingreso',amountCents:145000,category:'Nómina',note:'Nómina',accountId:st.accounts[1].id},
  {id:'g',date:'2026-12-05',kind:'gasto',amountCents:32735,category:'Coche',accountId:st.accounts[1].id},
  {id:'old',date:'2026-02-03',kind:'gasto',amountCents:10000,category:'Casa',accountId:st.accounts[1].id});
 st.bote.push({id:'b',date:'2026-12-05',amountCents:2500,status:'cobrado'});
 return createViewFinanzas({getState:()=>st,header:t=>`<header><h1>${t}</h1></header>`,
 categorySummaryRows:(p,k)=>M.categorySummary(st,p,k,'2026-12-28').filter(x=>x.totalCents>0),
 freqLabel:()=>'Cada mes',today:()=>'2026-12-28',fmtSignedEUR,dias:n=>`${n} días`,
 getFinMonth:()=>'2026-12',getFinCatKind:()=>'gasto',monthNav:()=>'<nav>Mes</nav>',
 getFinFilter:()=>({accountId:'',category:'',range:'mes',pendingOnly:false}),swipeRow:i=>i,
 getFinShow:()=>30,getFinFiltersOpen:()=>false,getChartSel:()=>null});
}
test('v313 Finanzas orden aprobado e Informes fuera',()=>{
 const v=view(), html=v.renderFinanzas();
 const marks=['fin-hero','fin-cuentas','id="fin-movimientos"','id="fin-pagos"','id="fin-categorias"','data-action="push-view" data-v="informes"'];
 const at=marks.map(m=>html.indexOf(m));
 assert.ok(at.every(i=>i>=0),marks.filter((_,i)=>at[i]<0).join(','));
 assert.deepEqual(at,[...at].sort((a,b)=>a-b));
 assert.doesNotMatch(html,/Resumen financiero|Ingresos y gastos · 6 meses|Mes a mes/);
 assert.match(html,/fin-hero compact/); assert.match(html,/spend-banner compact/);
 assert.match(html,/data-action="spend-breakdown"/); assert.match(html,/data-action="adjust"/);
});
test('v313 Informes orden y cifras conservadas',()=>{
 const v=view(); assert.equal(typeof v.renderInformes,'function');
 const html=v.renderInformes()+['ingresos-mes','mes-a-mes','chart'].map(k=>v.renderFinanzasFold(k)).join('');
 const marks=['Resumen financiero','Ingresos y gastos · 6 meses','De dónde entra','Categorías del año'];
 const at=marks.map(m=>html.indexOf(m));
 assert.ok(at.every(i=>i>=0),marks.filter((_,i)=>at[i]<0).join(','));
 assert.deepEqual(at,[...at].sort((a,b)=>a-b));
 assert.match(html,/data-action="pop-view"[^>]*>.*Finanzas/s);
 assert.ok(html.includes(M.fmtEUR(147500))); assert.ok(html.includes('Casa'));
});
test('v313 navegación push Informes y atrás Finanzas',()=>{
 const app=src('app.js'), nav=src('nav-cache.js');
 assert.match(app,/informes: 'Informes'/); assert.match(app,/renderInformes/);
 assert.match(app,/Volver a \$\{ui\.tab === 'finanzas' \? 'Finanzas' : 'Ajustes'\}/);
 assert.match(nav,/\['finanzas', 'informes'\]/);
});
test('v313 versión',()=>{
 assert.match(src('constants.js'),rx(/VERSION = '__V__'/));
 assert.match(src('sw.js'),rx(/CACHE = '__V__'/));
 assert.match(src('CAMBIOS.md'),rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v75.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v75.test.mjs', async () => {
const test = __imp11;
const assert = __imp2;
const css = __imp12;
const readProject = __imp13;
const projectFileExists = __imp14;
// v75 (Apple Balanced, fase 4): guardas de código de los arreglos de
// diseño. El comportamiento pintado (alineación, recortes, jerarquía) lo
// comprueban los escenarios «v75 …» de tests/e2e; esto solo vigila que las
// reglas y la clase no se pierdan. Todo [texto]: lee fuentes.
const plano = projectFileExists('app.js');
const cal = readProject(plano ? 'view-calendario.js' : 'js/view-calendario.js');

test('[texto] 1.1 gráfico anual: tarjeta con clase propia (sin :has) y huecos que caben a 375', () => {
  assert.match(cal, /<section class="card card-bars">\s*<div class="chart-head"><h2>El bote por meses/);
  assert.match(css, /\.card\.card-bars\{[^}]*padding-left:12px/);
  assert.match(css, /\.bars:not\(\.weeks\)\{gap:2px\}/);
  // WebKit: minmax(0,1fr) evita scroll horizontal; el E2E comprueba ≥24 px reales a ≥375.
  assert.match(css, /minmax\(0,1fr\)/, 'columnas flexibles sin forzar scroll');
});

test('[texto] 1.2 filas de pago en dos niveles: Hoy global, Finanzas en ≤430 px', () => {
  assert.match(css, /\.home-coming-row\{[^}]*display:grid;grid-template-columns:minmax\(0,1fr\) auto auto/);
  assert.match(css, /\.home-coming-row \.title\{[^}]*font-weight:600/);
  assert.match(css, /\.pay-row:not\(\.home-coming-row\) \.pay-main\{display:grid/);
  assert.match(css, /\.pay-row:not\(\.home-coming-row\) \.more-btn\{margin-left:auto\}/);
});

test('[texto] 1.3 ayudas sueltas de Ajustes, «Cerrar el día» y barra a 320 px', () => {
  assert.match(css, /\.settings-card>\.help\{color:var\(--dim\)/);
  assert.match(css, /@media \(max-width:340px\)\{[^}]*#tabbar\{[^}]*\}/); // v211: sin etiqueta visible
});

});

// ── Origen: tests/v98.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v98.test.mjs', async () => {
const test = __imp11;
const assert = __imp2;
const readFileSync = __imp6;
const join = __imp15;
const dirname = __imp16;
const fileURLToPath = __imp17;
// v98 · «Pagos del mes» de Finanzas: «Apuntar» solo donde ya toca; lo que aún no vence es una fila
// tranquila con estado, importe y «›». Se renderiza con una fecha fija inyectada (today).

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const M = await import('../model.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const TODAY = '2026-12-11';

function vista() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  const pago = (id, name, date, extra = {}) => ({ id, name, date, amountCents: 1500, kind: 'gasto',
    accountId: 'banco', category: 'Otros', paidMovementId: null, ...extra });
  st.movements = [{ id: 'm9', date: '2026-12-04', kind: 'gasto', category: 'Otros', accountId: 'banco', amountCents: 1500, note: 'Pagado' }];
  st.scheduled = [pago('p-venc', 'Vencido', '2026-12-03'), pago('p-hoy', 'DeHoy', TODAY),
    pago('p-fut', 'Futuro', '2026-12-20'), pago('p-pag', 'Pagado', '2026-12-04', { paidMovementId: 'm9' })];
  return createViewFinanzas({
    getState: () => st, save: () => true, render: () => {}, toast: () => {}, openSheet: () => {}, closeSheet: () => {},
    header: t => `<h1>${t}</h1>`, field: (l, i) => i, today: () => TODAY,
    fmtSignedEUR: (c, s) => `${s}${M.fmtEUR(Math.abs(c))}`, dias: n => `${n} días`,
    categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
    freqLabel: r => `Día ${r.day} de cada mes`, getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
    getFinFiltersOpen: () => false, monthNav: () => '<div class="month-nav"></div>',
    getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
    swipeRow: inner => inner, getFinShow: () => 120, getChartSel: () => null });
}
const fila = (html, nombre) => {
  const trozos = html.split('<div class="pay-row').slice(1).map(t => '<div class="pay-row' + t.split('\n    </div>')[0]);
  return trozos.find(t => t.includes(`<span class="title lg">${nombre}</span>`)) || '';
};

test('v98 · Finanzas: vencido y de hoy conservan «Apuntar» y menú; lo futuro es una fila tranquila (v195: iconos, sin glifos)', () => {
  const html = vista().renderFinanzas();
  const venc = fila(html, 'Vencido'), hoy = fila(html, 'DeHoy'), fut = fila(html, 'Futuro');
  assert.ok(venc && hoy && fut, 'las tres filas existen');
  for (const f of [venc, hoy]) {
    assert.match(f, /data-action="pay"/); assert.match(f, /more-btn[^>]*><svg/); assert.doesNotMatch(f, /pay-calm/);
  }
  assert.match(fut, /class="pay-row pay-unified calm pay-calm"/);
  assert.doesNotMatch(fut, /data-action="pay"|data-action="pay-other"/);
  assert.match(fut, /data-action="payment-menu"[^>]*aria-label="Más acciones de Futuro"><svg/);
  assert.match(fut, /Pendiente/); // el estado sigue a la vista
});

test('v98 · Finanzas: lo ya apuntado conserva «Desapuntar» y nunca es una fila tranquila', () => {
  const pag = fila(vista().renderFinanzas(), 'Pagado');
  assert.match(pag, /data-action="unpay"/);
  assert.doesNotMatch(pag, /pay-calm/);
});

test('v98 · Finanzas: el menú «›» de un pago futuro sigue ofreciendo apuntarlo (no se pierde la acción)', () => {
  const src = read('sheets-dinero.js');
  assert.match(src, /label: type === 'recurring' \? 'Apuntar con otro importe' : 'Apuntar', fn: \(\) => openPaySheet/);
  assert.match(read('actions.js'), /'payment-menu': el => openPaymentContext/);
});

test('[texto] v98 · el botón «Apuntar con otro importe» sigue en la vista para las filas que sí lo llevan', () => {
  assert.match(read('actions.js'), /'pay-other': el => openPaySheet/); // vive en el menú ⋯, no en la fila (v160)
});

test('[texto] v98 · la fila tranquila va en una línea, sin envolver, y no toca la de Hoy (.home-coming-row.calm)', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1], bloque = ios.slice(ios.indexOf('/* v98 ·'), ios.indexOf('/* v100 ·'));
  assert.match(bloque, /\.pay-row\.pay-calm\{flex-wrap:nowrap;align-items:center\}/);
  assert.match(bloque, /\.pay-row\.pay-calm \.pay-main\{flex:1 1 0;min-width:0\}/);
  assert.doesNotMatch(bloque, /home-coming-row/);
  assert.match(read('tests/e2e/aine.e2e.mjs'), /classList\.contains\('pay-calm'\)/);
});

});
