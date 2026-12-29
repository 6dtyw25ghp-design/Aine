import { mock } from 'node:test';
mock.timers.enable({ apis:['Date'], now:new Date(2026,11,28,10,0) });
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
 assert.match(src('constants.js'),/VERSION = 'aine-v313'/);
 assert.match(src('sw.js'),/CACHE = 'aine-v313'/);
 assert.match(src('CAMBIOS.md'),/^# Cambios · aine-v313$/m);
});
