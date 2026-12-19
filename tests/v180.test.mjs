// v180: «Ir a un mes» con selector de año y rejilla de 12 meses; el
// importe del calendario legible se mide en el E2E de geometría.
// v196 (fase 4): comportamiento capturando la hoja real.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import { createViewCalendario } from '../view-calendario.js';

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

test('v180: Ir a un mes pinta año y 12 meses, sin selector nativo',()=>{
  let sheetHtml='';
  const view=createViewCalendario({...base(seed()),
    openSheet:html=>{sheetHtml=html;}});
  view.openMonthJump();
  assert.match(sheetHtml,/<h2>Ir a un mes<\/h2>/);
  assert.match(sheetHtml,/id="mj-prev-year"/);
  assert.match(sheetHtml,/id="mj-next-year"/);
  assert.match(sheetHtml,/id="mj-year-label"[^>]*>2026</);
  assert.equal((sheetHtml.match(/data-period=/g)||[]).length,12);
  assert.match(sheetHtml,/data-period="2026-12"[^>]*aria-pressed="true"/);
  assert.doesNotMatch(sheetHtml,/type="month"/);
  assert.doesNotMatch(sheetHtml,/mj-month|data-year-delta/,'sin chips de año');
});
test('v180: Calendario pinta el mes con sus días',()=>{
  const html=createViewCalendario(base(seed())).renderCalendario();
  assert.match(html,/Diciembre de 2026/);
  assert.equal((html.match(/class="day"/g)||[]).length>=31,true);
});
