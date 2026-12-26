import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import { homeModel, HOME_ELEVATION } from '../home-model.js';
import { buildSeed } from './seed.mjs';

const at = (date, hh, mm = 0) => new Date(`${date}T${String(hh).padStart(2,'0')}:${String(mm).padStart(2,'0')}:00`);
function base(today='2026-12-12') { const st=buildSeed(M,today); return st; }

test('A hero coherente, próximos 7 días sin vencidos y cada elemento una vez', () => {
  const st=base(); const hm=homeModel(st, at('2026-12-12',10));
  const f=M.forecast(st,'2026-12-12');
  assert.equal(hm.hero.puedesGastar, f.puedesGastar);
  assert.equal(hm.tiles.next7.cents, M.paymentsUntil(st,'2026-12-12','2026-12-19').filter(p=>p.kind==='gasto'&&p.date>='2026-12-12').reduce((s,p)=>s+p.amountCents,0));
  const keys=hm.coming.all.map(x=>x.key); assert.equal(new Set(keys).size, keys.length);
  assert.ok(hm.coming.visible.length<=4);
  assert.equal(hm.evolution.at(-1).cents, f.puedesGastar);
  assert.equal(hm.evolution.reduce((s,x)=>s+x.deltaCents,0), -f.horizonPendingCents);
});
test('A2 elevación por hora y cutoff', () => {
  for (const [h,m,cut,exp] of [[0,30,4,true],[6,0,0,false],[14,0,0,false],[17,30,0,true],[21,0,0,true],[23,59,0,true]]) {
    const st=base('2026-12-12'); st.settings.dayCutoffHour=cut;
    st.bote=[]; st.shifts=st.shifts.filter(s=>s.date!=='2026-12-12'&&s.date!=='2026-12-11');
    st.shifts.push({id:'x',date:cut&&h<cut?'2026-12-11':'2026-12-12',type:'previsto',start:'09:00',end:'17:00'});
    const hm=homeModel(st, at('2026-12-12',h,m));
    assert.equal(hm.work.elevated,exp,`${h}:${m} cutoff ${cut}`);
    // v261: franja del día tras hero, antes de Este mes y Lo que viene.
    assert.ok(hm.sections.indexOf('workday') < hm.sections.indexOf('month'));
    assert.ok(hm.sections.indexOf('workday') < hm.sections.indexOf('coming'));
  }
  assert.equal(HOME_ELEVATION.noEndHour,20);
});
test('A3 estados primer uso, cero, negativo, nada pendiente y avisos prioridad', () => {
  let st=M.emptyState(); let hm=homeModel(st,at('2026-12-12',10));
  assert.equal(hm.hero.state,'setup'); assert.equal(hm.tiles,null);
  st=base(); st.scheduled=[]; st.recurring=[]; st.bote=[]; st.shifts=[];
  M.adjustAccount(st,'banco',0,'2026-12-12'); M.adjustAccount(st,'efectivo',0,'2026-12-12');
  hm=homeModel(st,at('2026-12-12',10)); assert.equal(hm.hero.state,'zero'); assert.equal(hm.coming.empty,true);
  st.scheduled.push({id:'p',name:'Alquiler',date:'2026-12-13',amountCents:60000,kind:'gasto',accountId:'banco',category:'Casa',paidMovementId:null});
  hm=homeModel(st,at('2026-12-12',10)); assert.equal(hm.hero.state,'negative'); assert.ok(hm.hero.causes.length);
  hm=homeModel(st,at('2026-12-12',10),{corrupt:{decisionPending:true,report:{dropped:{movements:1}}},sync:{status:'locked',e2e:'locked',cloudDeleted:true,conflict:true}});
  assert.equal(hm.alert.kind,'corrupt');
  hm=homeModel(st,at('2026-12-12',10),{sync:{status:'locked',e2e:'locked',cloudDeleted:true}});
  assert.equal(hm.alert.kind,'locked');
});
test('A sobres, excluidas, payday y cambio de año', () => {
  const st=base('2026-12-31'); st.accounts.push({id:'ahorro',name:'Ahorro',type:'otra',openingCents:420000,openingDate:'2026-12-01',excludeFromSpendable:true});
  let hm=homeModel(st,at('2026-12-31',10));
  assert.equal(hm.tiles.total.excludedCount,1); assert.ok(hm.month.budgets.length<=2);
  st.settings.budgets={gasto:{},ingreso:{}}; hm=homeModel(st,at('2026-12-31',10)); assert.deepEqual(hm.month.budgets,[]);
  st.settings.spendHorizon='payday'; st.settings.nextPayDate='2027-01-05';
  hm=homeModel(st,at('2026-12-31',10)); assert.equal(hm.hero.horizonDate,'2027-01-04'); assert.equal(hm.evolution.at(-1).payday,true);
});
test('D monthlyTotals puro con meses vacíos', async () => {
  const { monthlyTotals } = await import('../home-model.js');
  const st=base('2026-12-12'); const rows=monthlyTotals(st,6,'2026-12-12');
  assert.equal(rows.length,6); assert.equal(rows.at(-1).period,'2026-12');
  assert.ok(rows.some(r=>r.entra===0&&r.sale===0));
});
