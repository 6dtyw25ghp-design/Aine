import {watchDraft} from './interactions.js';
import {demo} from './profile.js';
import {ui, actionsStrip, spendingChart, eur, mask, glyph, chevron, dayText, shortDate, dateTitle, ordered, movementRow, titleBar, blank, paymentLine, withBadge, workingHours, duration, parseHours, budgetBlock} from './design.js';
import {cutoffLabel} from './overview.js';
import * as M from './model.js';
import { $, esc, fmtDate, monthName, capFirst, icon } from './util.js';
import { TYPE_LABEL, TYPE_SHORT } from './constants.js';
import { homeModel } from './home-model.js';

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createViewHoy(ctx) {
  const { getState, save, render, dispatch, toast, openSheet, closeSheet, field, header, holidayName,
    vacUsedCount, today, fmtSignedEUR, dias, prefs, corrupt, safeGet, syncPill, setTab,
    setFinMonth, openBoteSheet, openDaySheet, syncClient, swipeRow, syncAlertState } = ctx;
  // Vencidos por fecha para el punto del calendario: se calcula una vez
  // y se reutiliza en las ~126 celdas de los tres paneles del mes. La
  // firma cubre todo lo que puede cambiar el resultado (hoy, fijos con
  // sus periodos pagados y cuotas), así que apuntar un pago lo quita
  // del calendario en el siguiente pintado sin capturar el estado.
  // Firma una vez por pintado: la caché se invalida por
  // identidad de las colecciones y el día, sin serializar recurring y
  // scheduled en cada celda. Mutar una fila en sitio no cambia la
  // identidad, así que la firma incluye longitudes y una marca barata
  // de periodos pagados/omitidos por pago.
  let overdueCache = { key: null, map: new Map() };
  function overdueOn(date) {
    const st = getState();
    const t = today();
    const c = overdueCache.key;
    const fresh = c && c.t === t && c.rec === st.recurring && c.sch === st.scheduled
      && c.sig === overdueSig(st);
    if (!fresh)
      overdueCache = { key: { t, rec: st.recurring, sch: st.scheduled, sig: overdueSig(st) },
        map: M.overduePaymentsByDate(st, t) };
    return overdueCache.map.get(date) || [];
  }
  const overdueSig = st => (st.recurring || []).map(r =>
      `${r.id}:${Object.keys(r.paidPeriods || {}).length}:${(r.skippedPeriods || []).length}:${r.amountCents}`)
    .join('|') + '#' + (st.scheduled || []).map(p =>
      `${p.id}:${p.paidMovementId || ''}:${p.amountCents}`).join('|');
  // ---------- Hoy (v13 Bloque A: centrada en el dinero) ----------
  // view-hoy solo pinta homeModel(): cero reglas de negocio aquí.
  let lastElevatedKey = '';
  function model(opts={}) {
    const lastExport = Number(safeGet('aine-last-export') || safeGet('argent-last-export') || 0);
    const remindAt = Number(prefs?.backupRemindAt || 0);
    const backupStale = getState().onboarded && !syncClient.session
      && (!lastExport || Date.now() - lastExport > 30 * 864e5) && Date.now() >= remindAt;
    return homeModel(getState(), opts.now || new Date(), {
      corrupt, sync: syncAlertState ? syncAlertState() : {},
      backup: { stale: backupStale, lastExport }, holidayName,
      weekOpen: !!prefs.weekOpen });
  }
  function pendingItems(pays = null) {
    // Compatibilidad con actions.js: misma clave estable, acción por grupo.
    return model().coming.all.map(x => ({ kind:x.group, key:x.key, date:x.date,
      text: x.group==='vencido' ? `${x.name} vencido: ${M.fmtEUR(x.amountCents)}`
        : x.group==='bote-pendiente' ? `Bote pendiente de cobrar: ${fmtDate(x.date)}`
        : x.group==='bote-falta' ? `Te falta el bote del ${fmtDate(x.date)}`
        : x.name,
      action: () => x.action==='pay'
        ? (setFinMonth(x.date.slice(0,7)), setTab('finanzas','fin-pagos'), render())
        : x.action==='bote' ? openBoteSheet(x.date) : openDaySheet(x.date) }));
  }
  function dayType(date) {
    const sh = getState().shifts.find(s => s.date === date);
    if (sh) return sh.type;
    if (holidayName(date)) return 'festivo';
    return null;
  }
  const relDate = (date, today) => {
    const diff = Math.round((new Date(date+'T12:00:00').getTime() - new Date(today+'T12:00:00').getTime())/864e5);
    return diff===0 ? 'hoy' : diff===1 ? 'mañana' : diff===-1 ? 'venció ayer'
      : diff<0 ? `venció hace ${-diff} días` : `en ${diff} días`;
  };
  function alertHtml(hm) {
    if (!hm.alert) return '';
    const a = hm.alert;
    const action = a.action==='goto-ajustes'
      ? `<button class="alert-action" data-action="goto" data-tab="ajustes">${a.actionLabel}</button>`
      : `<button class="alert-action" data-action="${a.action}">${a.actionLabel}</button>`;
    const extra = a.kind==='corrupt'
      ? `<button class="alert-action secondary" data-action="corrupt-accept">Seguir con lo recuperado</button>` : '';
    return `<section class="critical-alert" role="alert" aria-label="Aviso importante">
      <span class="critical-icon" aria-hidden="true">${icon('bolt')}</span>
      <span class="grow">${esc(a.text)}</span>${extra}${action}</section>`;
  }
  function hero(hm) {
    const f=hm.hero.forecast;
    if (hm.setup) return `<section class="hero-card hero-empty"><div><h2>Tu dinero, al día</h2><p>Indica tus saldos para calcular el disponible.</p><button class="btn" data-action="setup">Fijar mi dinero</button></div></section>`;
    const inDebt=f.puedesGastar<0;
    const explanation=inDebt?`Para cubrir los pagos hasta el ${shortDate(f.horizonDate)}`:f.puedesGastar===0?'Sin margen después de los pagos':`<strong>${eur(f.perDay)} al día</strong> hasta el ${cutoffLabel(f)}`;
    return `<section class="hero-card" aria-label="Dinero disponible">
      <div class="hero-heading"><button class="hero-link" data-action="hero-detail" aria-label="Cómo se calcula. ${inDebt?'Te faltan':'Puedes gastar'} ${eur(Math.abs(f.puedesGastar))}. ${esc(explanation.replace(/<[^>]*>/g,''))}">
        <span class="hero-label">${inDebt?'Te faltan':'Puedes gastar'}${icon('info')}</span>
        <span class="hero-total ${Math.abs(f.puedesGastar)>=1e7?'hero-long':''}">${eur(Math.abs(f.puedesGastar))}</span>
        <span class="hero-sub">${explanation}</span>
        </button>${mask()}</div>
      <div class="hero-metrics">
        <button data-action="finance" data-v="cuentas"><span>${icon('wallet')}Saldo total</span><b>${eur(f.total)}</b>${chevron()}</button>
        <button data-action="hero-detail"><span>${icon('trendup')}Cierre previsto</span><b>${eur(f.cierre)}</b>${chevron()}</button>
      </div></section>`;
  }
  function dayCell(date,strip=false) {
    const st=getState();
    const sh=st.shifts.find(v=>v.date===date),bote=st.bote.find(v=>v.date===date);
    const t=today(),fest=holidayName(date);
    const type=sh?.type||(fest?'festivo':'');
    const timeText=workingHours(sh);
    const amount=bote?eur(bote.amountCents,'',true):'';
    const weekday='LMXJVSD'[(new Date(date+'T12:00:00').getDay()+6)%7];
    const overdue=overdueOn(date);
    const selected=(ui.weekDay||t)===date;
    const meta=amount|| (timeText?duration(M.shiftMinutes(sh)):TYPE_SHORT[type]);
    const dayNumber=Number(date.slice(-2));
    const nameId=`day-name-${strip?'week':'month'}-${date}`,descriptionId=`day-description-${strip?'week':'month'}-${date}`;
    const accessibleName=strip?`${weekday}${dayNumber}`:`${dayNumber}${meta?' '+meta:''}`;
    const description=[dateTitle(date),date===t?'Hoy':'',TYPE_LABEL[type],fest,timeText,timeText?duration(M.shiftMinutes(sh)):'',sh?.breakMinutes?`Descanso de ${sh.breakMinutes} minutos`:'',bote?`Bote ${amount}${bote.status==='pendiente'?' por cobrar':''}`:'',overdue.length?'Pago vencido':''].filter(Boolean).join(', ');
    return `<button class="day ${type} ${t===date?'today':''} ${strip&&selected?'selected':''}" aria-labelledby="${nameId}" aria-describedby="${descriptionId}" data-date="${date}" data-action="${strip?'week-day':'day'}" ${strip?'aria-pressed="'+selected+'"':''} ${t===date?'aria-current="date"':''}>
      ${strip?`<span class="weekday-letter" aria-hidden="true">${weekday}</span>`:''}<span class="num" aria-hidden="true">${dayNumber}</span>
      ${!strip?`<span class="cal-note ${bote?.status==='pendiente'?'pending':''}" aria-hidden="true">${meta||''}</span>`:''}
      <span class="day-dots" aria-hidden="true">${type?'<i></i>':''}${overdue.length?'<i class="overdue"></i>':''}</span></button><span class="sr-only" id="${nameId}">${esc(accessibleName)}</span><span class="sr-only" id="${descriptionId}">${esc(description)}</span>`;
  }
  function week(hm){
    const st=getState(),td=hm.today;
    const selected=ui.weekDay||td;
    const first=M.weeklyContractSummary(st,selected).weekStart;
    const here=first===hm.work.monday;
    const days=Array.from({length:7},(_,i)=>M.addDays(first,i));
    const strip=(offset,side)=>{
      const cells=days.map(d=>dayCell(offset?M.addDays(d,offset):d,true)).join('');
      return `<div class="week-strip cal-panel ${side?'side '+side:'current'}" ${side?'aria-hidden="true" inert':'id="home-week"'}>${side?cells.replaceAll('data-action="week-day"','tabindex="-1"'):cells}</div>`;
    };
    const sh=st.shifts.find(s=>s.date===selected);
    const work=sh&&['trabajado','previsto'].includes(sh.type);
    const closed=!!sh?.closed;
    const isToday=selected===td;
    const free=sh&&!work;
    const h=workingHours(sh);
    const what=closed?'Día cerrado':work?(isToday?'Turno de hoy':`Turno · ${shortDate(selected)}`):free?TYPE_LABEL[sh.type]:'Sin turno';
    const detail=h?`${h} · ${duration(M.shiftMinutes(sh))}`:free?dateTitle(selected):holidayName(selected)||dayText(selected,td);
    const a=selected>td?'day':!sh?'new-shift':closed||free?'day':'close-day';
    const [label,symbol]=a==='day'?['Ver el día','calendar']:a==='new-shift'?['Añadir turno','plus']:['Cerrar el día','night'];
    const name=here?'Mi semana':shortDate(first)+' – '+shortDate(days.at(-1));
    return `<section class="card week-card" aria-label="Mi semana"><div class="section-title"><h2>${name}</h2>
      <div class="week-controls">${!isToday?'<button class="text-link" data-action="week-move" data-d="0">Hoy</button>':''}
      <button aria-label="Semana anterior" data-action="week-move" data-d="-1">${icon('chevL')}</button><button aria-label="Semana siguiente" data-action="week-move" data-d="1">${icon('chevR')}</button></div></div>
      <div class="week-overflow"><div class="cal-track ${ui.weekDir>0?'slide-next':ui.weekDir<0?'slide-prev':''}" id="week-track">${strip(-7,'prev')}${strip(0)}${strip(7,'next')}</div></div>
      <button class="row-line shift-line" data-action="day" data-date="${selected}">
      ${withBadge(esc(what),esc(detail),free?'sun':closed?'circlecheck':'shift',free?'green':closed?'green':'blue')}${chevron()}</button>
      <button class="week-cta" data-action="${a}" data-date="${selected}">${icon(symbol)}${label}</button></section>`;
  }
  function recent(st,t){
    const rows=ordered(st.movements).slice(0,5);
    return `<section class="card recent">${titleBar('Últimos movimientos','finance','Ver todo','data-v="movimientos"')}
      <div class="row-list">${rows.map(m=>movementRow(st,m,t,swipeRow)).join('')||blank('receipt','Sin movimientos aún','Cuando registres un gasto o un ingreso, aparecerá aquí.','add-movement','Añadir movimiento')}</div>
    </section>`;
  }
  function ahead(hm){
    const alerts=hm.coming.all.filter(x=>x.action!=='pay');
    const payments=hm.coming.all.filter(x=>x.action==='pay'&&x.kind==='gasto');
    const sorted=payments.slice(0,3);
    const reserve=hm.tiles?.next7;
    return `<section class="card upcoming">${titleBar('Próximos pagos','upcoming','Ver todo')}
    <div class="row-list">${sorted.map(p=>paymentLine(p,hm.today)).join('')||blank('calendarcheck','Nada pendiente','No hay pagos en los próximos días.','add-scheduled','Programar un pago')}</div>
    ${reserve&&sorted.length?`<button class="summary-line" data-action="upcoming"><span>Próximos 7 días</span><b>${eur(reserve.cents)}</b>${chevron()}</button>`:''}</section>
    ${alerts.length?`<section class="card">${titleBar('Por revisar','notices','Ver todo')}<div class="row-list">${alerts.slice(0,2).map(x=>`<button class="row-line" data-action="${x.action==='bote'?'bote-hoy':'day'}" data-date="${x.date}">${withBadge(x.name,dayText(x.date,hm.today),x.action==='bote'?'coins':'clock','orange')}${chevron()}</button>`).join('')}</div></section>`:''}`;
  }
  function activity(hm){
    const {entra,sale,bote}=hm.month.summary;
    return `<section class="card at-glance">${titleBar('Este mes','finance','Resumen','data-v="resumen"')}
      <div class="trio">${[['Ingresos',eur(entra),'finance','movimientos','ingreso'],['Gastos',eur(sale),'finance','movimientos','gasto'],['Botes',eur(bote.totalCents),'calendar','botes','']].map(([label,value,action,v,k])=>`<button data-action="${action}" data-v="${v}" data-kind="${k}"><span>${label}</span><b>${value}</b></button>`).join('')}</div></section>`;
  }
  function renderHoy(){
    const st=getState(), hm=model(), top=header('Hoy',{hoy:true});
    if(!st.onboarded)return `${top}${alertHtml(hm)}${onboardingCard()}`;
    const notice=hm.coming.overdueCount?`<button class="critical-alert" data-action="notices">${icon('calendarClock')}<span>${hm.coming.overdueCount===1?'Hay un vencimiento pendiente':`Hay ${hm.coming.overdueCount} vencimientos pendientes`}</span>Revisar ${chevron()}</button>`:'';
    return `${top}${alertHtml(hm)}${notice}<div class="home-grid">
      <div class="home-main">${hero(hm)}${actionsStrip()}${recent(st,hm.today)}${activity(hm)}
        ${M.budgetStatus(st,hm.period).length?budgetBlock(st,hm.period,true):''}</div>
      <div class="home-side">${week(hm)}${spendingChart(st,hm.period,{home:true})}${ahead(hm)}
      ${!demo&&hm.soft?`<section class="card reminder"><div class="row-line">${withBadge('Guarda una copia','Conserva tus datos al cambiar de dispositivo.','database','blue')}</div><div class="btn-row"><button class="btn secondary" data-action="backup-remind">En 7 días</button><button class="btn" data-action="export">Exportar</button></div></section>`:''}</div></div>`;
  }
  function onboardingCard(){
    return `<section class="welcome card"><div class="welcome-scene"><img alt="" src="icon-192.png"><h2>Te damos la<br>bienvenida a Áine</h2></div>
      <div class="welcome-content"><div class="welcome-benefits"><div>${withBadge('Tu dinero, de un vistazo','Consulta el disponible tras reservar tus pagos.','wallet')}</div><div>${withBadge('Tu jornada en orden','Turnos, botes, horas y vacaciones en un calendario.','calendar','purple')}</div><div>${withBadge('Sin cuenta y sin conexión','Los datos se guardan en este dispositivo.','secure','green')}</div></div>
      <div class="intro-actions"><button class="btn" data-action="setup">Empezar</button><button class="btn secondary" data-action="import">Importar una copia</button><button class="text-link" data-action="use-demo">Explorar con datos de ejemplo</button></div></div></section>`;
  }
  function openSetup(){
    const st=getState(),bank=M.bankAccount(st),cash=M.cashAccount(st),same=bank.id===cash.id;
    const draft={bank:'',cash:'',work:String(st.settings.workdayMinutes/60).replace('.',','),vac:st.settings.vacationDays?String(st.settings.vacationDays):'',region:st.settings.region||'nacionales'};
    let step=0;
    const input=(key,label,ph)=>field(label,`<input id="su-${key}" autocomplete="off" value="${esc(draft[key])}" inputmode="${key==='vac'?'numeric':'decimal'}" placeholder="${ph}">`);
    const steps=[['wallet','¿Cuánto tienes ahora?','Indica al menos un saldo. Podrás añadir más cuentas en Finanzas.',()=> (same?'':input('bank','En el banco (€)','0,00'))+input('cash','En efectivo (€)','0,00')],
      ['clock','Tu jornada habitual','La diferencia entre tus horas de trabajo y esta jornada se suma a tu bolsa.',()=>input('work','Horas al día','8')+'<p class="help">Para siete horas y media puedes usar 7,5 o 7:30.</p>'],
      ['vac','Tus vacaciones','Cuántos días naturales te corresponden al año. Puedes cambiar a días laborables desde Ajustes.',()=>input('vac','Días al año','Ej. 30')+field('Festivos de referencia',`<select id="su-region">${Object.entries(M.HOLIDAY_REGIONS).map(([k,v])=>`<option value="${k}" ${k===draft.region?'selected':''}>${v}</option>`).join('')}</select>`)]];
    openSheet(`<h2>Configurar Áine</h2><div class="setup-dots"></div><div class="setup-body"></div><div class="btn-row setup-nav"><button id="su-back" class="btn secondary">Atrás</button><button id="su-next" class="btn">Continuar</button></div>`,sheet=>{
      watchDraft(sheet,st=>[st.onboarded,st.settings.workdayMinutes,st.settings.vacationDays,st.accounts.map(a=>[a.id,M.accountBalance(st,a)])]);
      const body=$('.setup-body',sheet),next=$('#su-next',sheet),back=$('#su-back',sheet);
      const paint=()=>{
        const [sym,title,subtitle,fields]=steps[step];
        $('.setup-dots',sheet).innerHTML=steps.map((x,i)=>`<i class="${i<=step?'active':''}"></i>`).join('');
        body.innerHTML=`<div class="setup-step">${glyph(sym)}<span>Paso ${step+1} de 3</span><h3>${title}</h3><p class="muted">${subtitle}</p></div>${(typeof fields==='function'?fields():fields)}<p class="field-error" id="su-error" role="alert"></p>`;
        back.hidden=!step;next.textContent=step===2?'Guardar y empezar':'Continuar';
        const control=body.querySelector('input');
        const scroll=$('.sheet-scroll',sheet);
        $('.setup-step',body).id='su-caption';control.setAttribute('aria-describedby','su-caption');
        scroll.scrollTop=0;control.focus({preventScroll:true});control.select();
      };
      function err(key,message){const el=$('#su-'+key,sheet);el.setAttribute('aria-invalid','true');el.setAttribute('aria-describedby','su-error');$('#su-error',sheet).textContent=message;el.focus();}
      function collect(){body.querySelectorAll('input,select').forEach(el=>{draft[el.id.slice(3)]=el.value.trim();el.removeAttribute('aria-invalid');el.removeAttribute('aria-describedby')})}
      paint();
      back.onclick=()=>{collect();step=Math.max(0,step-1);paint()};
      next.onclick=()=>{
        collect(); const b=M.parseEUR(draft.bank),c=M.parseEUR(draft.cash),w=parseHours(draft.work);
        if(step===0){
          if((draft.bank&&b===null)||(draft.cash&&c===null))return err(draft.bank&&b===null?'bank':'cash','Revisa el saldo. Usa como máximo dos decimales, por ejemplo 1250,50.');
          if(b===null&&c===null)return err(same?'cash':'bank','Indica al menos un saldo, aunque sea 0.');
        }
        if(step===1&&!w)return err('work','Indica una jornada válida de hasta 24 horas.');
        if(step<2){step++;paint();return;}
        if(!/^\d{1,3}$/.test(draft.vac)||Number(draft.vac)>366)return err('vac','Escribe un número entero de días entre 0 y 366.');
        const ok=dispatch({undo:false,msg:'Áine está lista.',mutate:()=>{
          const current=getState();
          if(b!==null)M.adjustAccount(current,bank.id,b,today());if(c!==null)M.adjustAccount(current,cash.id,c,today());
          M.changeReference(current,w,today());
          Object.assign(current.settings,{vacationDays:Number(draft.vac),region:draft.region});current.onboarded=true;
        }});if(ok)closeSheet();
      };
      body.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();next.click()}};
    });
  }
  return {pendingItems,dayType,renderHoy,onboardingCard,openSetup,dayCell,overdueOn};
}
