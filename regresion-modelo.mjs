/**
 * Auditoría de Áine · 12/12/2026. Casos de negocio, sin dependencias.
 * Node 22+ (o Node 20 con --experimental-default-type=module).
 * Solo con tu copia local del módulo model.js de Áine junto a migrations.js.
 * No hace solicitudes ni guarda archivos. Los estados son ejemplos en memoria.
 * Actualizado en v302 a la semántica vigente verificada en la suite:
 * futuro «Programado» no cuenta hasta su fecha (A06 se mide a fecha),
 * el programado desde cuenta excluida reserva margen hasta pagarse
 * (A07, comportamiento vigente; cambiarlo sería decisión de producto)
 * y las vacaciones cuentan en días naturales (v259). No evalúa DOM/nube.
 */
import { pathToFileURL } from 'node:url';
import {resolve} from 'node:path';
const src = process.argv[2] || './model.js';
const M = await import(pathToFileURL(resolve(src)));
const d0 = '2026-12-12';
const data = (b=125050,e=4950) => {
  const st=M.emptyState(); st.onboarded=true;
  M.adjustAccount(st,M.bankAccount(st).id,b,'2026-01-01');
  M.adjustAccount(st,M.cashAccount(st).id,e,'2026-01-01');
  return st;
};
let failures = 0;
const print = (name,observed,expected) => {
  const yes = JSON.stringify(observed) === JSON.stringify(expected);
  if (!yes) failures++;
  console.log(`${yes?'COINCIDE':'REVISAR'} · ${name} | observado ${JSON.stringify(observed)} | criterio ${JSON.stringify(expected)}`);
};
const difference=(a,b)=>(Date.parse(a)-Date.parse(b))/86400000;
const s=data(80000,0);
const p=data(80000,0);p.settings.spendHorizon='payday';p.settings.nextPayDate='2026-01-25';
let matches=0,paid=0,days=0;
for(let i=0;i<365;i++){
  const date = new Date(Date.UTC(2026,0,i+1)).toISOString().slice(0,10);
  const f=M.forecast(s,date), pay=M.forecast(p,date);
  const incl=difference(f.horizonDate,date)+1, exc=difference(pay.nextPayDate,date);
  if (Math.trunc(80000/incl)===f.perDay) matches++;
  if (Math.trunc(80000/exc)===pay.perDay) paid++;
  days++;
}
print('A01 · Ritmos diarios que cubren también el día final anunciado (365)',matches,days);
print('Control · Hasta la víspera del próximo cobro (365)',paid,days);
const f=M.forecast(s,'2026-12-31');
print('A01 · 31 de diciembre: divisor y céntimos/día si se gasta hasta el 7 de enero incluido',[f.daysLeft,f.perDay],[8,10000]);
const t=data(); M.upsertBote(t,{date:d0,amountCents:3500,status:'pendiente'});
print('Control · 35 € pendientes: saldo, cierre en céntimos',[M.totalBalance(t),M.forecast(t,d0).cierre],[130000,133500]);
// En el cierre v75, la vista vuelve a enviar el importe sin confirmar estado.
M.closeDay(t,{date:d0,worked:true,start:'09:00',end:'17:00',boteCents:3500});
print('A02 · Cierre sin indicar que se ha cobrado',[t.bote[0].status,M.totalBalance(t)],['pendiente',130000]);
const u=data(); u.movements.push({id:'nomina',date:'2026-12-20',kind:'ingreso',amountCents:90000,accountId:M.bankAccount(u).id,category:'Nómina',note:'Nómina',link:null});
M.adjustAccount(u,M.bankAccount(u).id,125050,d0);
print('A06 · Saldo de Banco a fecha tras fijarlo con un movimiento futuro (céntimos)',M.accountBalance(u,M.bankAccount(u),d0),125050);
const v=data();M.cashAccount(v).excludeFromSpendable=true;
v.scheduled.push({id:'bus',kind:'gasto',name:'Bus',accountId:M.cashAccount(v).id,category:'Transporte',amountCents:3000,date:d0,paidMovementId:null});
const antes=M.forecast(v,d0).puedesGastar;M.payScheduled(v,'bus');
print('A07 · Margen antes (reserva el programado) y después de pagar desde cuenta excluida',[antes,M.forecast(v,d0).puedesGastar],[122050,125050]);
print('Control · Turno nocturno, descanso de 30 minutos',M.shiftMinutes({start:'22:00',end:'06:30',breakMinutes:30}),480);
print('Control · Turno partido',M.shiftMinutes({start:'12:00',end:'16:00',start2:'19:00',end2:'23:30',shiftMode:'partido'}),510);
const x=data();const plan=M.vacationRangePlan(x,'2026-12-24','2026-12-28',{mode:'laborables',holidayName:d=>d==='2026-12-25'?'Fiesta':null});
print('Control · Vacaciones naturales entre el 24 y el 28 de diciembre (v259)',plan.countable,5);
if (failures) {
  console.error(`FALLO: ${failures} criterio(s) no coinciden.`);
  process.exitCode = 1;
} else {
  console.log('OK: 10 comprobaciones de regresión del modelo. Importes en céntimos y jornadas en minutos.');
}
console.log('Estas pruebas cubren reglas del modelo; no sustituyen las comprobaciones visuales o de privacidad del navegador.');
