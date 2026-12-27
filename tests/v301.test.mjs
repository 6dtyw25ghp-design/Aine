import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
const clone = x => JSON.parse(JSON.stringify(x));
function base() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts.push({ id:'extra', name:'Extra', type:'otra', openingCents:0,
    openingDate:null, openingBaselineCents:0, confirmed:true });
  st.movements.push({ id:'m1', date:'2026-12-01', kind:'gasto', amountCents:1200,
    accountId:'banco', category:'Comida', note:'base', link:null });
  st.settings.budgets.gasto.Comida = 30000;
  M.stampStateChanges(M.emptyState(), st, 1000);
  return st;
}
const device = (b, at, edit) => { const st=clone(b); edit(st);
  M.stampStateChanges(b, st, at); return st; };
const merge = (a,b) => M.mergeStates(clone(a), clone(b), 10000, {baseAt:1500});

test('v301 · fusión sin Efectivo no inventa cuenta y queda conflicto', () => {
  const b=base();
  // Estado alcanzable por borrados cruzados/importación: A quita la
  // Efectivo por defecto y B quita la otra efectivo/extra según el caso.
  b.accounts.push({id:'caja',name:'Caja',type:'efectivo',openingCents:0,
    openingDate:null,openingBaselineCents:0,confirmed:true});
  M.stampStateChanges(M.emptyState(), b, 1000);
  const a=device(b,2000,st=>{st.accounts=st.accounts.filter(x=>x.id!=='efectivo');});
  const c=device(b,3000,st=>{st.accounts=st.accounts.filter(x=>x.id!=='caja');});
  const r=merge(a,c);
  assert.ok(!r.state.accounts.some(x=>x.type==='efectivo' && x.confirmed===false),
    'no debe aparecer una Efectivo sintética');
  assert.ok(r.conflicts.some(x=>x.c==='accounts'),
    'la falta de Efectivo debe decidirse, no aplicarse en silencio');
  assert.ok(M.assertInvariants(r.state).some(p=>/Efectivo/.test(p)));
});

test('v301 · fusión con cero cuentas no recrea Banco/Efectivo', () => {
  const b=base();
  const a=device(b,2000,st=>{st.accounts=st.accounts.filter(x=>x.id==='extra');});
  const c=device(b,3000,st=>{st.accounts=st.accounts.filter(x=>x.id!=='extra');});
  const r=merge(a,c);
  assert.equal(r.state.accounts.length,0);
  assert.ok(r.conflicts.some(x=>x.c==='accounts'));
  // Referencia huérfana conservada para recuperación, no remapeada.
  assert.equal(r.state.movements[0].accountId,'banco');
});

test('v301 · movimiento creado con categoría renombrada se mapea', () => {
  const b=base();
  const a=device(b,2000,st=>M.renameCategory(st,'gasto','Comida','Alimentación'));
  const c=device(b,3000,st=>st.movements.push({id:'m2',date:'2026-12-02',
    kind:'gasto',amountCents:500,accountId:'efectivo',category:'Comida',
    note:'nuevo',link:null}));
  const r=merge(a,c);
  assert.ok(!r.state.categories.gasto.includes('Comida'));
  assert.equal(r.state.movements.find(m=>m.id==='m2').category,'Alimentación');
  assert.equal(r.state.movements.find(m=>m.id==='m2').amountCents,500);
  assert.equal(r.state.settings.budgets.gasto['Alimentación'],30000);
  const round=M.importBackup(M.exportBackup(a));
  assert.ok(round.categoryRenames?.some(x=>x.from==='Comida' && x.to==='Alimentación'));
});

test('v301 · campos distintos de la misma fila se unen', () => {
  const b=base();
  const a=device(b,2000,st=>{st.movements[0].note='nota A';});
  const c=device(b,3000,st=>{st.movements[0].category='Casa';});
  const r=merge(a,c);
  assert.deepEqual(r.conflicts,[]);
  assert.equal(r.state.movements[0].note,'nota A');
  assert.equal(r.state.movements[0].category,'Casa');
  assert.equal(r.discarded,0);
});

test('v301 · mismo campo editado en ambos: manda reciente y se cuenta', () => {
  const b=base();
  const a=device(b,2000,st=>{st.movements[0].amountCents=1300;});
  const c=device(b,3000,st=>{st.movements[0].amountCents=1400;});
  const r=merge(a,c);
  assert.deepEqual(r.conflicts,[]);
  assert.equal(r.state.movements[0].amountCents,1400);
  assert.equal(r.discarded,1);
});

test('v301 · onboarded puede volver a false con marca posterior', () => {
  const b=base();
  const a=device(b,2000,st=>{st.onboarded=false;});
  const r=merge(a,b);
  assert.equal(r.state.onboarded,false);
  const c=device(a,3000,st=>{st.onboarded=true;});
  assert.equal(merge(c,a).state.onboarded,true);
});

test('v301 · borrar un campo y editar otro se unen; renombre en cadena', () => {
  const b=base();
  const a=device(b,2000,st=>{delete st.movements[0].note;});
  const c=device(b,3000,st=>{st.movements[0].category='Casa';});
  const r=merge(a,c);
  assert.equal(r.state.movements[0].note,'');
  assert.equal(r.state.movements[0].category,'Casa');
  const a2=device(b,2000,st=>M.renameCategory(st,'gasto','Comida','Alimentación'));
  const a3=device(a2,3000,st=>M.renameCategory(st,'gasto','Alimentación','Mercado'));
  const c2=device(b,4000,st=>st.movements.push({id:'m9',date:'2026-12-03',
    kind:'gasto',amountCents:700,accountId:'banco',category:'Comida',note:'',link:null}));
  const r2=merge(a3,c2);
  assert.equal(r2.state.movements.find(m=>m.id==='m9').category,'Mercado');
});

test('v301 · categoría recreada tras renombrar no se remapea', () => {
  const b=base();
  const a=device(b,2000,st=>M.renameCategory(st,'gasto','Comida','Alimentación'));
  const a2=device(a,3000,st=>{st.categories.gasto.push('Comida');});
  const c=device(a2,4000,st=>st.movements.push({id:'m8',date:'2026-12-03',
    kind:'gasto',amountCents:700,accountId:'banco',category:'Comida',note:'',link:null}));
  assert.equal(merge(a2,c).state.movements.find(m=>m.id==='m8').category,'Comida');
});

test('v301 · metadata sobrevive export/import e invariantes', () => {
  const b=base();
  const a=device(b,2000,st=>{st.movements[0].note='x';
    M.renameCategory(st,'gasto','Comida','Alimentación'); st.onboarded=false;});
  const round=M.importBackup(M.exportBackup(a));
  assert.ok(round.rowFieldUpdatedAt['movements:m1'].note);
  assert.ok(round.categoryRenames.length);
  assert.equal(round.onboarded,false);
  assert.ok(round.onboardedUpdatedAt);
  assert.deepEqual(M.assertInvariants(round),[]);
});

test('v301 · referencia a cuenta extra borrada no se reubica a Banco', () => {
  const b=base(); b.accounts.push({id:'otra',name:'Otra',type:'otra',
    openingCents:0,openingDate:null,confirmed:true});
  M.stampStateChanges(M.emptyState(),b,1000);
  const a=device(b,2000,st=>{st.accounts=st.accounts.filter(x=>x.id!=='otra');});
  const c=device(b,3000,st=>st.movements.push({id:'m7',date:'2026-12-03',
    kind:'gasto',amountCents:900,accountId:'otra',category:'Casa',note:'',link:null}));
  const r=merge(a,c);
  assert.equal(r.state.movements.find(m=>m.id==='m7').accountId,'otra');
  assert.ok(r.conflicts.some(x=>x.c==='accounts'));
});

test('v301 · fusión sin Banco no convierte Efectivo en Banco en silencio', () => {
  const b=base();
  const a=device(b,2000,st=>{st.accounts=st.accounts.filter(x=>x.id!=='banco');});
  const r=merge(a,clone(b));
  assert.ok(r.conflicts.some(x=>x.c==='accounts'));
  assert.ok(!r.state.accounts.some(x=>x.type==='banco'));
});

test('v301 · sobre editado con nombre viejo compite en el destino', () => {
  const b=base(); b.settings.budgets={gasto:{Comida:30000},ingreso:{}};
  M.stampStateChanges(M.emptyState(),b,1000);
  const a=device(b,2000,st=>M.renameCategory(st,'gasto','Comida','Alimentación'));
  const c=device(b,3000,st=>{st.settings.budgets.gasto.Comida=35000;
    st.movements.push({id:'m6',date:'2026-12-03',kind:'gasto',amountCents:700,
      accountId:'banco',category:'Comida',note:'',link:null});});
  const r=merge(a,c);
  assert.deepEqual(r.state.settings.budgets.gasto,{Alimentación:35000});
  assert.equal(r.state.movements.find(m=>m.id==='m6').category,'Alimentación');
});
