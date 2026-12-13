// Índice efímero por sesión de búsqueda: las fechas se preparan una vez por día,
// no se formatean de nuevo por registro ni por tecla.
import * as M from './model.js';
import {fmtDate} from './util.js';
import {TYPE_LABEL} from './constants.js';
const months='enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const wordsOf=v=>M.normalizeText(v).replace(/[;,]/g,' ').split(/\s+/).filter(w=>w&&!['del','de','el'].includes(w));
const digit=/^\d{1,2}$/;
export function compileQuery(raw){
  const q=M.normalizeText(raw).trim();
  const amount=M.parseEUR(q);
  const words=wordsOf(q);
  let day=null,month=null,year=null;
  for(let i=0;i<words.length;i++){
    const w=words[i];
    const ix=w.length>=3 ? months.findIndex(s=>s.startsWith(w.replace(/\.$/,''))) : -1;
    if(ix===-1)continue;
    const adj=digit.test(words[i-1])?i-1:digit.test(words[i+1])?i+1:-1;
    if(adj===-1)continue;
    day=Number(words[adj]);month=ix+1;words.splice(Math.min(i,adj),2);break;
  }
  const iso=words.findIndex(w=>/^\d{4}-\d{2}-\d{2}$/.test(w)||/^\d\d?[/.-]\d\d?(?:[/.-]\d{4})?$/.test(w));
  if(iso>=0){
    const d=words.splice(iso,1)[0].split(/[/.-]/).map(Number);
    if(d[0]>31)[year,month,day]=d;else [day,month,year]=d;
  }
  const dateKey=day!==null?`-${String(month).padStart(2,'0')}-${String(day).padStart(2,'0')}`:null;
  return row=>{
    if(dateKey&&(!row.date?.endsWith(dateKey)||year&&Number(row.date.slice(0,4))!==year))return false;
    if(!dateKey&&amount!==null&&amount!==0&&Math.abs(amount)===row.value)return true;
    if(!dateKey&&amount!==null&&/[.,]/.test(q))return row.text.includes(q);
    if(!dateKey&&!words.length)return row.text.includes(q);
    return words.every(w=>row.text.includes(w));
  };
}
export function buildIndex(st,today,holidayName,freqLabel){
  const dates=new Map(),results=[];
  const yesterday=M.addDays(today,-1),tomorrow=M.addDays(today,1);
  const key=d=>{
    if(!d)return '';
    if(!dates.has(d))dates.set(d,`${d} ${fmtDate(d,{weekday:'long',day:'numeric',month:'long',year:'numeric'})} ${d===today?'hoy':d===yesterday?'ayer':d===tomorrow?'manana':''}`);
    return dates.get(d);
  };
  const add=(group,source,words,date=source.date,extra={})=>results.push({group,source,date,text:M.normalizeText(words+' '+key(date)),value:source.amountCents,...extra});
  const accounts=new Map(st.accounts.map(a=>[a.id,a.name]));
  for(const m of st.movements)add('Movimientos',m,`${m.note||''} ${m.category} ${m.kind} ${accounts.get(m.accountId)||''}`);
  for(const b of st.bote)add('Botes',b,`bote ${b.note||''} ${b.method||''} ${b.status||''}`);
  for(const s of st.scheduled)add('Pagos',s,`${s.name} ${s.category} ${s.kind} pago`,s.date,{payment:'scheduled'});
  for(const r of st.recurring)add('Pagos',r,`${r.name} ${r.category} ${r.kind} pago fijo ${freqLabel(r)}`,M.recurringDueDate(r,today.slice(0,7)),{payment:'recurring'});
  for(const sh of st.shifts)add('Días',sh,`${TYPE_LABEL[sh.type]} ${sh.note||''} ${holidayName(sh.date)||''} ${sh.start||''} ${sh.end||''}`);
  for(const kind of ['gasto','ingreso'])for(const c of M.categoriesFor(st,kind))add('Categorías',{category:c,kind},c);
  return results.reverse().sort((a,b)=>(b.date||'').localeCompare(a.date||''));
}
