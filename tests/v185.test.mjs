// v185: «Este mes» sin cortar y tabla oculta del gráfico contenida.
// v196 (fase 4): la medida real (320/raíz 23, geometría) vive en el
// escenario E2E «geometría v180-v195»; aquí el DOM que la sostiene.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import { createViewHoy } from '../view-hoy.js';
import { createViewFinanzas } from '../view-finanzas.js';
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
