// v176: el extra del horizonte en Hoy va en su propio párrafo.
// v214 (Adri): ese banner se mudó a Finanzas; en Hoy manda Patrimonio
// y el extra del horizonte ya no se pinta (el horizonte sigue en
// «Cómo se calcula» como margen y en el banner de Finanzas).
// v196 (fase 4): comportamiento pintando Hoy, sin regex sobre la fuente.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import { createViewHoy } from '../view-hoy.js';

const header=(t,o={})=>`<header><p>${o.dateLine||''}</p><h1>${t}</h1></header>`;
function hoyHtml(st){
  return createViewHoy({getState:()=>st,render:()=>{},openSheet:()=>{},closeSheet:()=>{},
    header,holidayName:()=>null,today:()=>M.todayStr(),
    fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
    prefs:{},corrupt:{},safeGet:()=>null,setTab:()=>{},setFinMonth:()=>{},
    openBoteSheet:()=>{},openDaySheet:()=>{},syncClient:{session:null},
    swipeRow:i=>i,syncAlertState:()=>({}),save:()=>true,toast:()=>{}}).renderHoy();
}
function seed(){
  const st=M.emptyState(); st.onboarded=true;
  st.accounts.forEach(a=>{a.confirmed=true;a.openingDate='2026-01-01';a.openingCents=100000;});
  return st;
}
test('v176: Hoy sin frase de gasto ni extra del horizonte (v214)',()=>{
  const st=seed(); const today=M.todayStr();
  const paid={}; let p=M.prevPeriod(today.slice(0,7));
  for(let i=0;i<3;i++){paid[p]='m'+i;p=M.prevPeriod(p);}
  paid[today.slice(0,7)]='m-hoy';
  st.recurring.push({id:'r1',name:'Coche',amountCents:32735,day:3,kind:'gasto',
    accountId:'banco',category:'Transporte',createdAt:M.addDays(today,-90),
    endDate:null,paidPeriods:paid});
  const html=hoyHtml(st);
  assert.match(html,/Patrimonio total/,'Patrimonio manda en Hoy');
  assert.doesNotMatch(html,/puedes gastar|spend-extra|Incluye /i,'sin banner ni extra en Hoy');
  assert.match(html,/da tu margen hasta el /,'el horizonte sigue en el cálculo');
});
test('v176: sin pagos del horizonte no hay párrafo extra vacío',()=>{
  const html=hoyHtml(seed());
  assert.match(html,/Patrimonio total[\s\S]*?2\.000,00/,'patrimonio entero');
  assert.doesNotMatch(html,/spend-extra|puedes gastar/i);
});
