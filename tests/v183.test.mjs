// v183: texto grande sin recortes en Hoy.
// v196 (fase 4): la medida real (320/raíz 23, geometría) vive en el
// escenario E2E «geometría v180-v195»; aquí el DOM que la sostiene.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import { createViewHoy } from '../view-hoy.js';
import { createViewFinanzas } from '../view-finanzas.js';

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
const finanzasHtml=st=>createViewFinanzas({...base(st),
  categorySummaryRows:()=>[],freqLabel:()=>'Día 5 de cada mes',
  fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
  getFinMonth:()=>'2026-12',getFinCatKind:()=>'gasto',monthNav:()=>'',
  getFinFilter:()=>({accountId:'',category:'',range:'mes',pendingOnly:false}),
  swipeRow:i=>i,getFinShow:()=>120,getFinFiltersOpen:()=>false}).renderFinanzas();

test('v183: Hoy pinta tiles con etiqueta e importe completos',()=>{
  const html=hoyView(seed()).renderHoy();
  const tiles=[...html.matchAll(/<button class="home-tile[^"]*"[^>]*>([\s\S]*?)<\/button>/g)];
  assert.equal(tiles.length,2,'tiles presentes'); // v214: Cierre y Próx. 7 días; Patrimonio es el hero
  for(const [,inner] of tiles){
    assert.match(inner,/<span>[^<]+<\/span>/,'etiqueta entera');
    assert.match(inner,/<strong[^>]*>[^<]*€<\/strong>/,'importe entero con €');
  }
});
