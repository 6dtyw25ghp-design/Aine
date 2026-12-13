// Descripción de las cifras. Siempre se parte de forecast, también para los escenarios en negativo.
import * as M from './model.js';
import {esc, icon, fmtDate, capFirst} from './util.js';
import {homeModel} from './home-model.js';
import {ui, eur, dayText, shortDate, withBadge, glyph, chevron, blank, paymentLine} from './design.js';
import {vault} from './profile.js';
const calcLine=(label,amount,cls='',sign='')=>`<div class="calc-line ${cls}"><span>${label}</span><b class="amount">${eur(amount,sign)}</b></div>`;
export function cutoffLabel(f) {return shortDate(f.dailyUntil || f.horizonDate);}
export function spendDetail(st,today,openSheet) {
  const f=M.forecast(st,today);
  const end=M.spendHorizon(st,today).monthEnd;
  const excluded=M.excludedFromSpendable(st);
  openSheet(`<h2>Cómo se calcula</h2>
    <div class="sheet-headline soft-bg">${f.puedesGastar<0?'Te faltan':'Puedes gastar'}<b>${eur(Math.abs(f.puedesGastar))}</b><span>${f.puedesGastar<0?'Para cubrir los pagos previstos':`${f.daysLeft} ${f.daysLeft===1?'día':'días'} · ${shortDate(today)} – ${cutoffLabel(f)}`}</span></div>
    <h2 class="subheading">Dinero disponible</h2>
    <div class="inset">
    ${calcLine('Saldo total',f.total)}
    ${excluded.length?calcLine('Dinero apartado',f.excludedCents,'','−'):''}
    ${calcLine('Pagos hasta el '+shortDate(f.horizonDate),f.horizonPendingCents,'','−')}
    ${calcLine('Disponible',f.puedesGastar,'strong')}
    ${f.puedesGastar>0?calcLine(`Al día hasta el ${cutoffLabel(f)}`,f.perDay,'per-day'):''}</div>
    <p class="help">${f.horizonMode==='payday'?'Repartes el saldo hasta la víspera de tu próximo cobro.':'El plazo incluye hoy y los siete primeros días del mes siguiente. Los pagos vencidos que sigan pendientes también se reservan.'} ${excluded.length?'Excluidos del margen: '+excluded.map(a=>esc(a.name)).join(', ')+' y sus pagos.':''}</p>
    ${f.pending.length?`<details class="fold"><summary>Pagos reservados <span class="fold-count">${f.pending.length}</span>${chevron()}</summary><div class="fold-body">${f.pending.map(p=>calcLine(esc(p.name)+' · '+shortDate(p.date),p.amountCents)).join('')}</div></details>`:''}
    <h2 class="subheading">Cierre estimado · ${shortDate(end)}</h2>
    <div class="inset">${calcLine('Saldo que cuenta',f.spendable)}${calcLine('Pagos hasta fin de mes',f.pendingCents,'','−')}${calcLine('Ingresos programados',f.pendingIncomeCents,'','+')}${calcLine('Botes pendientes',f.pendingBoteCents,'','+')}${calcLine('Botes estimados',f.projectedBote,'','+')}${calcLine('Cierre previsto',f.cierre,'strong')}</div>
    <p class="help">La estimación usa tu media de propinas y los turnos previstos. No añade nóminas que no hayas registrado.</p>
    <button class="btn secondary" data-action="goto" data-tab="ajustes" data-scroll="prefs-money">Ajustar el periodo</button>`);
}
export const noticeKey=(st,today)=>{
  const {coming}=homeModel(st);
  return `${today}|${coming.all.map(i=>[i.key,i.amountCents,i.group].join('-')).join('|')}`;
};
export function hasNotices(st,today){
  if(!st.onboarded)return false;
  const key=noticeKey(st,today);
  return key.length>11 && vault.getItem('aine-notifications')!==key;
}
export function openNotices(st,today,openSheet,paymentsOnly=false){
  const hm=homeModel(st);
  const items=hm.coming.all;
  const pending=items.filter(x=>x.action==='pay' && (!paymentsOnly||x.kind==='gasto'));
  const soon=M.addDays(today,6);
  const group=(label,rows)=>rows.length?`<h2 class="subheading">${label}</h2><div class="inset notice-items">${rows.map(p=>paymentLine(p,today)).join('')}</div>`:'';
  const tasks=paymentsOnly?[]:items.filter(x=>x.action!=='pay');
  const tx=tasks.map(p=>`<button class="row-line" data-action="${p.action==='bote'?'bote-hoy':'day'}" data-date="${p.date}">
    ${withBadge(esc(p.name),`${capFirst(fmtDate(p.date))} · ${p.action==='bote'?'Revisar bote':'Revisar turno'}`,p.action==='bote'?'coins':'shift',p.action==='bote'?'orange':'blue')}${p.amountCents?`<b class="amount">${eur(p.amountCents)}</b>`:''}${chevron()}</button>`).join('');
  if(!paymentsOnly){vault.setItem('aine-notifications',noticeKey(st,today));document.querySelectorAll('.unseen').forEach(el=>el.classList.remove('unseen'));}
  openSheet(`<h2>${paymentsOnly?'Próximos pagos':'Avisos'}</h2>
    ${pending.length ? `<div class="sheet-headline soft-bg">Pagos en los próximos 7 días<b>${eur(hm.tiles?.next7.cents||0)}</b><span>Del ${shortDate(today)} al ${shortDate(soon)} · Sin incluir vencidos</span></div>`:''}
    ${group('Por pagar · vencido',pending.filter(x=>x.date<today&&x.kind==='gasto'))}
    ${group('Por cobrar · vencido',pending.filter(x=>x.date<today&&x.kind==='ingreso'))}
    ${tasks.length?`<h2 class="subheading">Trabajo</h2><div class="inset notice-items">${tx}</div>`:''}
    ${group('Próximos 7 días',pending.filter(x=>x.date>=today&&x.date<=soon))}
    ${group('Más adelante',pending.filter(x=>x.date>soon))}
    ${pending.length+tasks.length===0?blank('bell','Nada pendiente','Cuando haya vencimientos o avisos, los verás aquí.'):''}
    <button class="btn secondary" data-action="finance" data-v="pagos">Gestionar pagos</button>`);
}
