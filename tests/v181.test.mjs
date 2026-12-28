// v181: el € del bote en la celda no se corta (sin espacio antes);
// la medida real a 320/raíz 23 vive en el E2E de geometría.
// v196 (fase 4): comportamiento con dayCell real.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import { createViewHoy } from '../view-hoy.js';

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

function hoyView(st){
  return createViewHoy({...base(st),save:()=>true,toast:()=>{},
    fmtSignedEUR:(c,s)=>c?`${s}${M.fmtEUR(Math.abs(c))}`:M.fmtEUR(0),
    setTab:()=>{},setFinMonth:()=>{},openBoteSheet:()=>{},openDaySheet:()=>{},
    swipeRow:i=>i,syncAlertState:()=>({})});
}
test('v181: importe de bote en celda termina en € sin espacio',()=>{
  const st=seed();
  st.bote.push({id:'b1',date:'2026-12-10',amountCents:1234,status:'recibido'});
  const cell=hoyView(st).dayCell('2026-12-10');
  const amt=cell.match(/<span class="meta amt[^"]*">([\s\S]*?)<\/span><\/span>|<span class="meta amt">([^<]+)<\/span>/)
    .slice(1).find(Boolean).replace(/<[^>]+>/g,''); // v302 amt-lines
  assert.ok(amt.endsWith('€'),amt);
  assert.equal(amt,'12,34\u00A0€','v223 compacto de celda: '+amt);
});
test('v181: bote pendiente se rotula «pend.» en la celda',()=>{
  const st=seed();
  st.bote.push({id:'b1',date:'2026-12-10',amountCents:0,status:'pendiente'});
  assert.match(hoyView(st).dayCell('2026-12-10'),/meta amt">pend\.</);
});
