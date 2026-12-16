import * as M from './model.js';
import {demo, vault} from './profile.js';

// Perfil autónomo y editable: se construye una vez, respecto de la fecha del dispositivo.
export function prepareDemo() {
  if (!demo || vault.getItem('aine-data-v1')) return;
  const st = M.emptyState();
  const today=M.todayStr(), offset=d=>M.addDays(today,d), p=today.slice(0,7), since=p+'-01';
  const previous=i=>offset(-i)<since ? since:offset(-i);
  st.onboarded=true;
  Object.assign(st.settings,{theme:'system', workdayMinutes:480,vacationDays:30,weeklyContractMinutes:2400,boteIncome:true,region:'nacionales'});
  const bank=M.bankAccount(st).id, cash=M.cashAccount(st).id;
  M.adjustAccount(st,bank,26410,offset(-230));M.adjustAccount(st,cash,8620,offset(-230));
  const movement=(date, note, amountCents, category, accountId=bank, kind='gasto')=>st.movements.push({id:M.uid(),date,note,amountCents,category,accountId,kind,link:null});
  // Datos de meses anteriores para comparar ingresos, consumos y botes.
  for (const i of [5,4,3,2,1]) {
    const period=M.addPeriods(p,-i);
    movement(period+'-01','Nómina',156000+i*1700,'Nómina',bank,'ingreso');
    movement(period+'-03','Alquiler',85000,'Casa');
    movement(period+'-10','Alimentación',24100+i*670,'Comida');
    movement(period+'-23','Compras',8000+7350*(i%3),'Compras');
    movement(period+'-16','Transporte',8400,'Transporte');
    movement(period+'-26','Ocio',19000+7300*((i+2)%3),'Ocio');
    for(let j=1;j<=5;j++) {
      const date=`${period}-${String(j*4).padStart(2,'0')}`;
      if(date>=offset(-8))continue;
      st.shifts.push({id:M.uid(),date,type:'trabajado',start:'08:00',end:'16:00',breakMinutes:0,shiftMode:'seguido',note:'',closed:true});
      M.upsertBote(st,{date, amountCents:2000+200*((3*i+j)%9),status:'cobrado',method:'efectivo'});
    }
  }
  for(let i=-8;i<=9;i++){
    const date=offset(i);
    const type=[-6,-3,1,4,8].includes(i)?'libre':i<0?'trabajado':'previsto';
    const late=i%3===0;
    st.shifts.push({id:M.uid(),date,type,start:type==='libre'?null:late?'14:00':'09:00',end:type==='libre'?null:late?'22:00':i===-2?'18:30':'17:00',breakMinutes:0,shiftMode:'seguido',note:'',closed:i<0});
    if(type==='trabajado' && i< -1) M.upsertBote(st,{date, amountCents:2200+(i+8)*200,status:'cobrado',method:'efectivo'});
  }
  for(let i=14;i<=17;i++)st.shifts.push({id:M.uid(),date:offset(i),type:'vacaciones',note:''});
  st.hora.push({id:M.uid(),date:offset(-8),minutes:180,note:'Saldo de la semana anterior'});
  movement(since,'Nómina',184000,'Nómina',bank,'ingreso');
  movement(previous(10),'Compra semanal',9325,'Comida');
  movement(previous(9),'Cena con amigos',4480,'Ocio',cash);
  movement(previous(8),'Frutería',2415,'Comida');
  movement(previous(8),'Gasolina',5800,'Transporte');
  movement(previous(7),'Material de casa',7995,'Compras');
  movement(previous(6),'Mercado',4550,'Comida');
  movement(previous(5),'Concierto',3300,'Ocio');
  movement(previous(4),'Zapatillas',6995,'Compras');
  movement(previous(4),'Taxi',1750,'Transporte');
  movement(previous(3),'Restaurante',3890,'Comida');
  movement(previous(2),'Abono transporte',2275,'Transporte');
  movement(previous(2),'Cine',1200,'Ocio');
  movement(previous(1),'Café y tostada',450,'Comida',cash);
  M.upsertBote(st,{date:offset(-1),amountCents:3500,status:'cobrado',method:'efectivo',note:'Turno de tarde'});
  movement(today,'Supermercado',4280,'Comida');
  const plan=(name,amountCents,days,category,rec=false)=>{
    const date=offset(days);
    const x={name,kind:'gasto',category,accountId:bank,id:M.uid(),amountCents};
    if(rec)st.recurring.push({...x,day:Number(date.slice(-2)),everyMonths:1,createdAt:today,anchorPeriod:date.slice(0,7),paidPeriods:{},skippedPeriods:[]});
    else st.scheduled.push({...x,date,paidMovementId:null});
  };
  plan('Internet y móvil',3990,2,'Suscripciones',true);
  plan('Gimnasio',2999,4,'Salud',true);
  plan('Factura de luz',6420,6,'Casa');
  plan('Alquiler',74000,10,'Casa');
  const margin=148635;
  const desired=margin+M.forecast(st,today).horizonPendingCents;
  M.cashAccount(st).openingCents+=12470-M.accountBalance(st,M.cashAccount(st));
  M.bankAccount(st).openingCents+=desired-M.totalBalance(st);
  M.setBudget(st,'gasto','Comida',36000);M.setBudget(st,'gasto','Ocio',15000);
  vault.setItem('aine-data-v1',JSON.stringify(st));
}
