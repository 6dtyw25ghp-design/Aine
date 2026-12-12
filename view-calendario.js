import * as M from './model.js';
import { $, esc, fmtDate, monthName, capFirst, announce, icon } from './util.js';
import { TYPE_LABEL, LEGEND } from './constants.js';
import {ui,eur,duration,workingHours,glyph,chevron,shortDate,dateTitle,dayText,ordered,blank,titleBar,group,withBadge} from './design.js';

export function createViewCalendario(ctx){
  const {getState, render, openSheet, closeSheet, field, header, holidayName, holidaysForYear, vacMode, vacUsedCount, today, clampPeriod, dias, getCalMonth, setCalMonth, getHoraShow, setMonthSlide, shiftPeriod, dayCell}=ctx;
  function monthNav(prefix,period,isCurrent){
    const title=capFirst(monthName(period)).replace(' de ',' ');
    return `<div class="month-nav"><button class="month-title" type="button" data-action="${prefix}month-jump" aria-label="${title} · Elegir mes">${title}${icon('down')}</button>
      <div class="month-tools"><button class="today-btn ${isCurrent?'current':''}" data-action="${prefix}today">${prefix?'Este mes':'Hoy'}</button>
      <button class="nav-btn" data-action="${prefix}month" data-d="-1" aria-label="Mes anterior">${icon('chevL')}</button><button class="nav-btn" data-action="${prefix}month" data-d="1" aria-label="Mes siguiente">${icon('chevR')}</button></div></div>`;
  }
  function panel(period,side=''){
    const [y,m]=period.split('-').map(Number),off=(new Date(period+'-01T12:00:00').getDay()+6)%7;
    const n=M.daysInMonth(y,m);
    const cells=Array.from({length:Math.ceil((off+n)/7)*7},(_,i)=>i<off||i>=n+off?'<span class="day-blank"></span>':dayCell(`${period}-${String(1+i-off).padStart(2,'0')}`)).join('');
    return `<div class="cal-panel ${side?'side '+side:'current'}" ${side?'aria-hidden="true" inert':''}><div class="weekdays" aria-hidden="true">${[...'LMXJVSD'].map(d=>`<span>${d}</span>`).join('')}</div><div class="cal" ${side?'':'id="cal-grid"'}>${side?cells.replaceAll('data-action="day"','data-side-day tabindex="-1"'):cells}</div></div>`;
  }
  function calendar(period){
    const st=getState();
    const missed=M.paymentsUntil(st,today(),M.addDays(today(),-1)).some(p=>p.date.startsWith(period));
    return `<section class="card cal-card">${monthNav('',period,period===today().slice(0,7))}
    <div class="cal-viewport"><div class="cal-track" id="cal-track">${panel(shiftPeriod(period,-1),'prev')}${panel(period)}${panel(shiftPeriod(period,1),'next')}</div></div>
    <div class="legend">${LEGEND.filter(([type])=>type!=='baja'||st.shifts.some(x=>x.type===type)).map(([type,label])=>`<span><i class="dot dot-${type==='trabajado'?'trab':type==='previsto'?'prev':type==='vacaciones'?'vac':type}"></i>${label}</span>`).join('')}${missed?'<span><i class="dot over"></i>Pago vencido</span>':''}</div></section>`;
  }
  function monthShifts(period,onlyWorked=false){
    const shifts=getState().shifts.filter(sh=>sh.date.startsWith(period)&&(!onlyWorked||sh.type==='trabajado')).sort((a,b)=>a.date.localeCompare(b.date));
    const items=onlyWorked?ordered(shifts):[...shifts.filter(x=>x.date>=today()),...shifts.filter(x=>x.date<today()).reverse()];
    const line=sh=>{
      const kind=sh.type;
      const worked=kind==='trabajado',time=workingHours(sh);
      const impact=sh.date<=today()?M.shiftImpact(getState(),sh):0;
      const impactLabel=onlyWorked?`${M.fmtHours(impact)}`:time?duration(M.shiftMinutes(sh)):'', sub=onlyWorked&&time?` · ${duration(M.shiftMinutes(sh))}`:'';
      return `<button class="row-line" data-action="day" data-date="${sh.date}"><span class="date-tile ${kind}"><span>${fmtDate(sh.date,{weekday:'short'}).replace('.','')}</span><b>${+sh.date.slice(-2)}</b></span>
        <span class="grow"><span class="title">${dayText(sh.date,today())}${time?' · '+time:''}</span><span class="detail">${TYPE_LABEL[kind]}${sub}${sh.breakMinutes?' · '+sh.breakMinutes+' min de pausa':''}</span></span>
        ${impactLabel?`<span class="amount ${onlyWorked&&impact?(impact>0?'positive':'negative'):''}">${impactLabel}</span>`:''}${chevron()}</button>`;
    };
    return `<section class="card cal-agenda">${titleBar(onlyWorked?'Jornadas trabajadas':'Turnos del mes','add-shift-today','Añadir')}<div class="row-list">${items.slice(0,onlyWorked?31:5).map(line).join('')||blank('calendar','Sin turnos','Elige un día para registrar tu jornada o planificar un turno.')}</div>${items.length>5&&!onlyWorked?`<details class="fold" data-fold="turnos-${period}"><summary>Ver los ${items.length} días${chevron()}</summary><div class="row-list">${items.slice(5).map(line).join('')}</div></details>`:''}</section>`;
  }
  function hoursStatus(full=false){
    const st=getState(),t=today(),total=M.hoursBankMinutes(st,t),week=M.weeklyContractSummary(st,t);
    const pct=week.contractMinutes?week.workedMinutes/week.contractMinutes*100:0;
    return `<section class="card hour-status ${full?'big':''}"><div class="section-title"><h2>Bolsa de horas</h2>${glyph('clock','purple')}</div>
      <button class="time-amount" data-action="${full?'hora-adjust':'calendar'}" data-v="horas"><b>${M.fmtHours(total)}</b>${full?icon('pencil'):chevron()}</button>
      <p>${total>0?'A tu favor':total===0?'Sin diferencias':'Por recuperar'} · ${shortDate(t)}</p><div class="weekly-contract">
      <div class="between"><span>Esta semana</span><b>${duration(week.workedMinutes)}${week.contractMinutes?` <span class="muted">de ${duration(week.contractMinutes)}</span>`:''}</b></div>
      ${week.contractMinutes?`<div class="bar-track"><i data-w="${Math.min(100,pct)}"></i></div>`:''}</div>
      ${full?`<div class="time-foot"><span>Jornada de referencia · ${duration(st.settings.workdayMinutes)}</span><button class="text-link" data-action="goto" data-tab="ajustes" data-scroll="prefs-work">Cambiar</button></div><button class="btn secondary" data-action="hora-adjust">${icon('plus')}Ajustar bolsa</button>`:''}</section>`;
  }
  function vacation(y){
    const used=vacUsedCount(y),limit=getState().settings.vacationDays,mode=vacMode();
    const subtitle=limit?`${used} de ${limit} días ${mode}`:'Configura los días de vacaciones';
    return `<section class="card vac-card"><div class="section-title"><h2>Vacaciones</h2><span class="muted">${y}</span></div>
      <button class="row-line" data-action="goto" data-tab="ajustes" data-scroll="prefs-work">${withBadge(limit?`${dias(Math.abs(limit-used))} ${limit>=used?'disponibles':'de más'}`:'Días al año',subtitle,'vac','orange')}${chevron()}</button>
      <button class="btn secondary" data-action="vac-range">${icon('calendarplus')}Marcar vacaciones</button></section>`;
  }
  function holidays(y,p){
    const holidays=holidaysForYear(y).filter(([d])=>d.startsWith(p));
    const official=M.isHolidayYearOfficial(y,getState().settings);
    return `<section class="card holiday-list">${titleBar('Festivos','goto','Editar','data-tab="ajustes" data-scroll="prefs-holidays"')}
      <div class="row-list">${holidays.map(([d,n])=>`<button class="row-line" data-action="day" data-date="${d}">${withBadge(esc(n),dateTitle(d),'sun','pink')}${chevron()}</button>`).join('')||'<p class="muted">Sin festivos registrados este mes.</p>'}</div>
      <p class="help">${esc(M.HOLIDAY_REGIONS[M.holidayRegion(getState().settings)])}${official?'':' · Fechas estimadas'}</p></section>`;
  }
  function botes(p,y,month){
    const st=getState(),all=ordered(st.bote.filter(b=>b.date.startsWith(p)));
    const stats=M.yearStats(st,y),wd=['Domingo','Lunes','Martes','Miércoles','Jueves','Viernes','Sábado'];
    const max=Math.max(...stats.months.map(m=>m.totalCents),1);
    const bars=weekBars(),maxWeek=Math.max(1,...bars.map(w=>w.totalCents));
    const pending=all.filter(x=>x.status==='pendiente').reduce((s,b)=>s+b.amountCents,0);
    const kpi=(label,value)=>`<div class="kpi"><span>${label}</span><b>${value}</b></div>`;
    return `<div class="two-cols"><div class="stack">
      <section class="card cal-fin-over">${monthNav('',p,p===today().slice(0,7))}
      <div class="trio">${kpi('Cobrado',eur(month.totalCents))}${kpi('Pendiente',eur(pending))}${kpi('Media diaria',eur(month.days?Math.round(month.totalCents/month.days):0))}</div>
      <h2 class="subheading">Bote por semanas</h2><div class="week-bars">${bars.map((w,i)=>`<div><b>${eur(w.totalCents,'',true)}</b><div class="bar-slot"><i class="${w.current?'current':''}" data-h="${Math.max(1,w.totalCents/maxWeek*100)}" data-i="${i}"></i></div><span>${w.label}</span></div>`).join('')}</div></section>
      <section class="card">${titleBar('Botes del mes','bote-hoy','Añadir')}
      <div class="row-list">${all.map(b=>`<button class="row-line" data-action="bote-hoy" data-date="${b.date}">${withBadge(capFirst(fmtDate(b.date,{weekday:'long',day:'numeric'})),(b.status==='pendiente'?'Pendiente de cobro':`Cobrado · ${({efectivo:'Efectivo',tarjeta:'Tarjeta',mixto:'Mixto'})[b.method]||'Efectivo'}`),'coins','orange')}<span class="amount">${eur(b.amountCents)}</span>${chevron()}</button>`).join('')||blank('coins','Sin botes este mes','Registra lo recibido o marca el bote como pendiente.','bote-hoy','Apuntar bote')}</div></section></div>
      <div class="stack"><section class="card year-summary">${titleBar('Bote de '+y)}<p class="annual-figure">${eur(stats.totalCents)}</p><p class="muted">${dias(stats.days)} con bote</p>
        <div class="year-bars">${stats.months.map((m,i)=>`<button aria-label="${monthName(m.period)}: ${eur(m.totalCents)}" data-action="chart-month" data-period="${m.period}" aria-pressed="${p===m.period}"><span class="bar-slot"><i class="${p===m.period?'current':''}" data-h="${Math.max(1,m.totalCents/max*100)}" data-i="${i}"></i></span><span>${'EFMAMJJASOND'[i]}</span></button>`).join('')}</div>
      ${stats.days?`<div class="row-list"><div class="row-line">${withBadge('Media por día con bote',eur(Math.round(stats.avgCents)),'chart','indigo')}</div><button class="row-line" data-action="day" data-date="${stats.best.date}">${withBadge('Mejor día',shortDate(stats.best.date)+' · '+eur(stats.best.amountCents),'star','orange')}${chevron()}</button>
        ${stats.bestWeekday?`<div class="row-line">${withBadge('Mejor día de la semana',wd[stats.bestWeekday.weekday]+' · '+eur(Math.round(stats.bestWeekday.avg))+' de media','calendar','mint')}</div>`:''}</div>`:''}
      </section><button class="btn secondary" data-action="export-csv-bote">${icon('download')}Exportar botes en CSV</button></div></div>`;
  }
  function hours(p,y){
    const rows=ordered(getState().hora),initial=rows.slice(0,getHoraShow());
    return `<div class="two-cols"><div class="stack">${hoursStatus(true)}<section class="card compact-month">${monthNav('',p,p===today().slice(0,7))}</section>${monthShifts(p,true)}</div>
      <div class="stack"><section class="card">${titleBar('Ajustes de bolsa','hora-adjust','Añadir')}<div class="row-list">${initial.map(h=>`<button class="row-line" data-action="hora-edit" data-id="${esc(h.id)}">${withBadge(esc(h.note||'Ajuste manual'),dateTitle(h.date),'history','purple')}<b class="amount">${M.fmtHours(h.minutes)}</b>${chevron()}</button>`).join('')||blank('clock','Sin ajustes manuales','Los turnos trabajados actualizan tu bolsa automáticamente.')}</div>
       ${initial.length<rows.length?`<button class="btn secondary" data-action="hora-more">Ver más (${rows.length-initial.length})</button>`:''}</section>${vacation(y)}</div></div>`;
  }
  function renderCalendario(){
    const period=getCalMonth(),[y,m]=period.split('-').map(Number),st=getState();
    const month=M.boteInRange(st,period+'-01',period+'-'+M.daysInMonth(y,m));
    const work=st.shifts.filter(s=>s.date.startsWith(period)&&s.type==='trabajado'&&s.date<=today());
    const content=ui.cal==='botes'?botes(period,y,month):ui.cal==='horas'?hours(period,y):
      `<div class="two-cols cal-layout"><div class="stack cal-main">${calendar(period)}
        <section class="card cal-metrics"><div class="trio"><div><span>Trabajados</span><b>${dias(work.length)}</b></div><div><span>Horas</span><b>${duration(work.reduce((s,x)=>s+M.shiftMinutes(x),0))}</b></div><button data-action="calendar" data-v="botes"><span>Bote del mes</span><b>${eur(month.totalCents)}</b></button></div></section>
        ${monthShifts(period)}</div>
        <div class="stack cal-side">${hoursStatus()}${vacation(y)}${holidays(y,period)}
        <section class="card cal-actions"><button class="row-line" data-action="copy-week" data-base="${M.weeklyContractSummary(st,today()).weekStart}">${withBadge('Copiar esta semana','Repetir en los días sin turno de la próxima semana.','copy','blue')}${chevron()}</button></section>
        </div></div>`;
    return `${header('Calendario')}<div class="secondary-tabs">${group('calendar',[['mes','Mes'],['botes','Botes'],['horas','Bolsa de horas']],ui.cal,'Vista de calendario')}</div><div class="subpage ${ui.sectionDir>0?'slide-next':ui.sectionDir<0?'slide-prev':''}">${content}</div>`;
  }
  function miniLine(sh) {
    if (!sh?.start || !sh?.end) return '';
    const toPct = t => { const [h, m] = t.split(':').map(Number); return (h * 60 + m) / 1440 * 100; };
    const a = toPct(sh.start), b = toPct(sh.end);
    const segs = b > a ? [[a, b]] : [[a, 100], [0, b]];
    return `<span class="mini-line block">${segs.map(([x, y2]) =>
      `<i data-left="${x}" data-w="${Math.max(2, y2 - x)}"></i>`).join('')}</span>`;
  }
  function weekBars() {
    const t = getCalMonth() === today().slice(0,7) ? today() : getCalMonth()+'-00';
    const [y, m] = t.split('-').map(Number);
    const dim = M.daysInMonth(y, m);
    const weeks = [];
    for (let start = 1; start <= dim; start += 7) {
      const end = Math.min(dim, start + 6);
      const from = `${t.slice(0, 7)}-${String(start).padStart(2, '0')}`;
      const to = `${t.slice(0, 7)}-${String(end).padStart(2, '0')}`;
      weeks.push({ label: `${start}–${end}`, current: t >= from && t <= to, ...M.boteInRange(getState(), from, to) });
    }
    return weeks;
  }
  function openMonthJump() {
    const [y] = getCalMonth().split('-').map(Number);
    openSheet(`<h2>Ir a un mes</h2>
      ${field('Mes', `<input type="month" id="mj-month" value="${getCalMonth()}" placeholder="AAAA-MM" autocomplete="off">`)}
      <button class="btn" id="mj-go">Ir</button>
      <p class="menu-context" id="mj-year-label">${y}</p>
      <div class="month-grid" role="group" aria-labelledby="mj-year-label">${Array.from({ length: 12 }, (_, i) => {
        const period = `${y}-${String(i + 1).padStart(2, '0')}`;
        return `<button class="chip${period === getCalMonth() ? ' active' : ''}" data-period="${period}"
          aria-pressed="${period === getCalMonth()}" aria-label="${esc(capFirst(monthName(period)))}">${capFirst(new Intl.DateTimeFormat('es-ES', { month: 'short' }).format(new Date(period + '-15T12:00:00')).replace('.', ''))}</button>`;
      }).join('')}</div>
      <div class="chips mt-14" role="group" aria-label="Cambiar de año">${[y - 1, y, y + 1].map(yy =>
        `<button class="chip${yy === y ? ' active' : ''}" data-year="${yy}" aria-pressed="${yy === y}">${yy}</button>`).join('')}</div>`, sheet => {
      $('#mj-go', sheet).onclick = () => {
        const v = $('#mj-month', sheet).value;
        if (/^\d{4}-(0[1-9]|1[0-2])$/.test(v) && v >= '0001-01') { setMonthSlide(v > getCalMonth() ? 1 : -1); setCalMonth(clampPeriod(v)); closeSheet(); render(); announce(capFirst(monthName(getCalMonth()))); }
      };
      sheet.querySelectorAll('[data-period]').forEach(b => b.onclick = () => {
        setMonthSlide(b.dataset.period > getCalMonth() ? 1 : -1);
        setCalMonth(clampPeriod(b.dataset.period)); closeSheet(); render(); announce(capFirst(monthName(getCalMonth())));
      });
      sheet.querySelectorAll('[data-year]').forEach(b => b.onclick = () => {
        setMonthSlide(Number(b.dataset.year) > Number(getCalMonth().slice(0, 4)) ? 1 : -1);
        setCalMonth(clampPeriod(`${b.dataset.year}-${getCalMonth().slice(5, 7)}`)); closeSheet(); render(); announce(capFirst(monthName(getCalMonth())));
      });
    });
  }
  return { monthNav, renderCalendario, miniLine, weekBars, openMonthJump };
}
