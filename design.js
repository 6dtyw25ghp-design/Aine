// Componentes visuales de Áine. El estado de navegación no forma parte de los datos de usuario.
import * as M from './model.js';
import {esc,fmtDate,capFirst,icon} from './util.js';
import {vault,demo,displayName} from './profile.js';
export const ui={cal:'mes',fin:'resumen',weekDay:null,weekDir:0,sectionDir:0,activeCategory:'',private:vault.getItem('aine-hidden')==='1',details:new Set()};
export const chevron=()=>`<span class="accessory">${icon('chevR')}</span>`;
export const glyph=(name,tone='blue',extra='')=>`<span class="glyph ${tone} ${extra}">${icon(name)}</span>`;
export const shortDate=d=>fmtDate(d,{day:'numeric',month:'short'}).replace('.','');
export const dateTitle=d=>capFirst(fmtDate(d,{weekday:'long',day:'numeric',month:'long'}));
export const avatar=()=>demo?'<img alt="" class="avatar demo-avatar" src="assets/alex.webp">':`<span class="avatar">${vault.getItem('aine-display-name')?esc(displayName().trim().split(' ').filter(Boolean).slice(0,2).map(s=>s[0].toUpperCase()).join('')):icon('person')}</span>`;
export const dayText=(d,t)=>d===t?'Hoy':d===M.addDays(t,-1)?'Ayer':d===M.addDays(t,1)?'Mañana':shortDate(d);
export const eur=(amount,sign='',compact=false)=>ui.private?'••••':(amount && sign?sign:'')+(compact?M.fmtEURCell:M.fmtEUR)(amount);
export const mask=()=>`<button class="reveal" type="button" data-action="privacy-mask" aria-label="${ui.private?'Mostrar importes':'Ocultar importes'}" aria-pressed="${ui.private}">${icon(ui.private?'eyeoff':'eye')}</button>`;
export const group=(action, values,cur,desc)=>`<div class="segmented" role="group" aria-label="${esc(desc)}">${values.map(([v,label])=>`<button class="${v===cur?'active':''}" data-action="${action}" data-v="${v}" aria-pressed="${v===cur}">${label}</button>`).join('')}</div>`;
export const titleBar=(title, action='',label='Ver todo',attrs='')=>`<div class="section-title"><h2>${title}</h2>${action?`<button type="button" class="text-link" data-action="${action}" ${attrs} aria-label="${esc(label+' · '+title)}">${label}</button>`:''}</div>`;
export const blank=(symbol,title,text,action='',label='')=>`<div class="placeholder" role="status">${glyph(symbol)}<h3>${title}</h3><p>${text}</p>${action?`<button type="button" data-action="${action}" class="btn secondary placeholder-cta">${label}</button>`:''}</div>`;
export const withBadge=(title,subtitle='',symbol='clock',tone='blue')=>`${glyph(symbol,tone)}<span class="grow"><span class="title">${title}</span>${subtitle?`<span class="detail">${subtitle}</span>`:''}</span>`;
export const workingHours=sh=>{
  if(!sh?.start || !sh?.end) return '';
  return [sh.start+' – '+sh.end,sh.shiftMode==='partido'&&sh.start2&&sh.end2?sh.start2+' – '+sh.end2:''].filter(Boolean).join(' / ');
};
export const duration=n=>`${Math.floor(n/60)}${n%60?':'+String(n%60).padStart(2,'0'):''} h`;
export const parseHours=(v,max=1440)=>{
  const trimmed=String(v).trim();
  const pair=/^(\d{1,3}):([0-5]\d)$/.exec(trimmed);
  const min=pair?Number(pair[1])*60+Number(pair[2]):/^\d{1,3}(?:[.,]\d{1,2})?$/.test(trimmed)?Math.round(Number(trimmed.replace(',','.'))*60):0;
  return min>0&&min<=max?min:null;
};
export function activityStyle(m) {
  if (M.isBoteMovement(m)) return ['coins','orange'];
  if (m.link?.type==='transfer') return ['transfer','indigo'];
  if (m.kind==='ingreso') return [m.category==='Nómina'?'bank':'arrowDownLeft','green'];
  const name=M.normalizeText(m.note||m.name||'');
  const rules=[[/mercad|frute|compra semanal|lidl|carref|aldi|market|super/,'cart','blue'],[/cafe|tostada|desayun|merienda/,'coffee','brown'],[/tren|transpor|metro|bus|abono/,'bus','purple'],[/alquiler|hipotec/,'home','blue'],[/factura de luz|electr|luz/,'bolt','orange'],[/internet|fibra|wifi/,'wifi','blue'],[/gimnas|piscina|gym/,'gym','mint'],[/ropa|tienda|zapatilla/,'bag','pink'],[/cine|teatr|pelic|netflix/,'film','pink'],[/gasol|taxi|coche/,'car','purple'],[/restau|comida|pizza|cena/,'food','orange'],[/concier|music|spotify/,'music','purple']];
  const found=rules.find(([regex])=>regex instanceof RegExp && regex.test(name));
  if(found)return found.slice(1);
  return ({'Comida':['food','orange'],'Transporte':['bus','purple'],'Compras':['bag','pink'],'Ocio':['ticket','indigo'],'Salud':['health','red'],'Casa':['home','blue'],'Suscripciones':['repeat','mint']})[m.category]||['receipt','slate'];
}
export const ordered=rows=>[...rows].reverse().sort((a,b)=>b.date.localeCompare(a.date));
export const accountTitle=(st,id)=>st.accounts.find(a=>a.id===id)?.name||'Cuenta';
export function movementRow(st,m,today,swipeRow,showDate=true,menu=false) {
  const linked=M.isBoteMovement(m), transfer=m.link?.type==='transfer';
  const title=linked?'Bote del turno':m.note || m.category;
  const detail=[showDate?dayText(m.date,today):'',accountTitle(st,m.accountId),!showDate&&!linked&&!transfer&&title!==m.category?m.category:''].filter(Boolean).join(' · ');
  const income=m.kind==='ingreso';const id=esc(m.id);
  const html=`<div class="movement"><button type="button" class="row-line" data-action="movement" data-id="${id}">${withBadge(esc(title),esc(detail),...activityStyle(m))}<span class="amount ${!transfer&&income?'positive':''}">${eur(m.amountCents,income?'+':'−')}</span>${!menu?chevron():''}</button>${menu?`<button data-action="movement-menu" data-id="${id}" class="more" aria-label="Opciones de ${esc(title)}">${icon('dots')}</button>`:''}</div>`;
  return swipeRow?swipeRow(html,`<button data-action="movement" data-id="${id}">${icon('pencil')}Editar</button><button class="del" data-action="delete-movement" data-id="${id}">${icon('trash')}Borrar</button>`):html;
}
export function actionsStrip(includeShift=true){
  const actions=[['quick-gasto','arrowUpRight','Gasto','red'],['quick-ingreso','arrowDownLeft','Ingreso','green'],['bote-hoy','coins','Bote','orange'],includeShift?['add-shift-today','calendarplus','Turno','purple']:['transfer','transfer','Transferencia','purple']];
  return `<div class="quick-actions" aria-label="Añadir rápidamente">${actions.map(([a,ic,t,c])=>`<button type="button" class="press-card" data-action="${a}" aria-haspopup="dialog">${glyph(ic,c)}${t}</button>`).join('')}</div>`;
}
const polar=(angle,r=50)=>[60+r*Math.cos(angle),60+r*Math.sin(angle)].map(x=>+x.toFixed(3));
function arc(from,to) {
  const d=to-from; if(d<.005)return '';
  const space=Math.min(.026,d*.115);
  return `M${polar(from+space).join(' ')}A50 50 0 ${d-space*2>Math.PI?1:0} 1 ${polar(to-space).join(' ')}`;
}
export function spendingChart(st,period,{home=false}={}) {
  let rows = M.categorySummary(st,period,'gasto').filter(r=>r.totalCents>0).sort((a,b)=>b.totalCents-a.totalCents);
  const total=rows.reduce((v,r)=>v+r.totalCents,0);
  const max=home?4:7;
  if (rows.length>max) rows=rows.slice(0,max-1).concat({category:'Resto',totalCents:rows.slice(max-1).reduce((v,r)=>v+r.totalCents,0),all:true});
  let pos=-Math.PI/2;
  const arcs=rows.map(({totalCents},i)=>{
    const prev=pos;pos+=Math.PI*2*totalCents/total;
    return rows.length===1?`<circle class="c0" cx="60" cy="60" r="50"/>`:`<path class="c${i}" d="${arc(prev,pos)}"/>`;
  }).join('');
  const ttl=home?'Gastos del mes':'Gastos por categoría';
  return `<section class="card spend-analysis"><div class="section-title"><h2>${ttl}</h2>${home?`<button class="more chart-detail" data-action="finance" data-v="resumen" aria-label="Ver resumen de gastos">${icon('chevR')}</button>`:''}</div>
  ${!rows.length?blank('pie','Sin gastos','Al apuntar un gasto verás aquí el reparto.','quick-gasto','Añadir gasto'):`<div class="analysis-inner">
    <button class="donut" data-action="finance" data-v="movimientos" data-kind="gasto" aria-labelledby="spend-total-label" aria-describedby="spend-chart-description">
    <svg viewBox="0 0 120 120" aria-hidden="true">${arcs}</svg>
    <span class="donut-center" id="spend-total-label"><span>Total</span><b class="${total>=100000?'many':''}">${eur(total)}</b></span>
    <span class="sr-only" id="spend-chart-description">Gastos del mes. Ver movimientos por categoría.</span></button>
    <div class="chart-keys">${rows.map((r,i)=>`<button data-action="finance" data-v="movimientos" data-kind="gasto" ${r.all?'':`data-c="${esc(r.category)}"`}><i class="dot c${i}"></i><span>${esc(r.category)}</span><b>${eur(r.totalCents)}</b></button>`).join('')}</div>
  </div>`}</section>`;
}
export function paymentLine(p,today) {
  const paid=p.status==='pagado';
  return `<button class="row-line" data-action="${paid?'payment-menu':'pay'}" data-type="${esc(p.type)}" data-id="${esc(p.id)}" data-period="${esc(p.period||'')}">${withBadge(esc(p.name),`<span class="${p.date<today&&!paid?'negative':''}">${dayText(p.date,today)}${p.date<today&&!paid?' · Vencido':''}</span>`,...activityStyle(p))}<span class="amount ${p.kind==='ingreso'?'positive':''}">${eur(p.amountCents,p.kind==='ingreso'?'+':'−')}</span>${chevron()}</button>`;
}
export function budgetBlock(st,month,home=false){
  const items=M.budgetStatus(st,month);
  return `<section id="fin-budgets" class="card budgets">${titleBar('Presupuestos','finance',home?'Ver todos':'Gestionar','data-v="categorias"')}
  ${items.length?items.slice(0,home?2:items.length).map((b,i)=>`<button class="budget" data-action="category-menu" data-kind="${b.kind}" data-c="${esc(b.category)}"><span class="between"><span class="budget-name">${esc(b.category)} ${b.kind==='ingreso'?'· Ingresos':''}</span><span>${eur(b.spentCents)} <span class="muted">de ${eur(b.limitCents)}</span></span></span>
    <span class="bar-track"><i class="${b.pct>100?'over':b.pct>=80?'near':''}" data-w="${Math.min(b.pct,100)}"></i></span>
    <span class="between fine"><span>${ui.private?'':Math.round(b.pct)+' %'}</span><span>${b.kind==='ingreso'?'Objetivo':b.pct>100?'Exceso':'Quedan'} ${eur(b.kind==='ingreso'?b.limitCents:Math.abs(b.limitCents-b.spentCents))}</span></span></button>`).join(''):blank('target','Tu primer presupuesto','Elige una categoría para fijar cuánto quieres gastar o ingresar este mes.')}
  </section>`;
}
