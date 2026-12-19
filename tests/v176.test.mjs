// v176: el extra del horizonte en Hoy va en su propio párrafo.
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
test('v176: Hoy separa la frase de gasto y el extra del horizonte',()=>{
  const st=seed(); const today=M.todayStr();
  const paid={}; let p=M.prevPeriod(today.slice(0,7));
  for(let i=0;i<3;i++){paid[p]='m'+i;p=M.prevPeriod(p);}
  paid[today.slice(0,7)]='m-hoy';
  st.recurring.push({id:'r1',name:'Coche',amountCents:32735,day:3,kind:'gasto',
    accountId:'banco',category:'Transporte',createdAt:M.addDays(today,-90),
    endDate:null,paidPeriods:paid});
  const html=hoyHtml(st);
  const sub=html.match(/<p class="spend-sub">([\s\S]*?)<\/p>/)[1];
  assert.doesNotMatch(sub,/Incluye/,'el extra no va pegado a la frase');
  assert.match(html,/<p class="spend-extra">Incluye /,'extra en su párrafo');
});
test('v176: sin pagos del horizonte no hay párrafo extra vacío',()=>{
  const html=hoyHtml(seed());
  assert.match(html,/<p class="spend-sub">/);
  assert.doesNotMatch(html,/spend-extra/);
});
