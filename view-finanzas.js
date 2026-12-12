import * as M from './model.js';
import {esc,fmtDate,capFirst,icon,monthName} from './util.js';
import {ui, eur, glyph, mask, chevron, blank, activityStyle, dayText, shortDate, dateTitle, titleBar, spendingChart, budgetBlock, group, withBadge, actionsStrip, movementRow, ordered, accountTitle, paymentLine} from './design.js';

export function createViewFinanzas(ctx) {
  const {getState,header,categorySummaryRows,freqLabel,today,dias,getFinMonth,getFinCatKind,monthNav,getFinFilter,swipeRow,getFinShow,getFinFiltersOpen,getChartSel}=ctx;
  const allPaymentsForMonth=period=>M.allPaymentsForMonth(getState(),period,today());
  const navigator=period=>monthNav('fin-',period,period===today().slice(0,7));
  const accIcon=a=>({efectivo:'cash',tarjeta:'card',banco:'bank',otra:'wallet'})[a.type]||'wallet';
  const accColor=a=>({efectivo:'green',tarjeta:'purple',banco:'blue',otra:'orange'})[a.type]||'blue';
  const smallLink=(v,title)=>`<button class="inline-link" data-action="finance" data-v="${v}"><span>${title}</span>${chevron()}</button>`;
  function accountsMini(st){
    return `<section class="card compact-list">${titleBar('Mis cuentas','finance','Ver todo','data-v="cuentas"')}
      <div class="row-list">${st.accounts.map(a=>`<button class="row-line" data-action="adjust" data-id="${esc(a.id)}">${withBadge(esc(a.name),a.excludeFromSpendable?'Fuera del disponible':'',accIcon(a),accColor(a))}<span class="amount">${eur(M.accountBalance(st,a))}</span>${chevron()}</button>`).join('')}</div>
      <button class="summary-line" data-action="finance" data-v="cuentas"><span>Saldo total</span><b>${eur(M.totalBalance(st))}</b>${chevron()}</button></section>`;
  }
  function balance(st,p){
    const ms=M.monthSummary(st,p),proj=M.forecastBote(st,p,today()),isCurrent=p===today().slice(0,7);
    const months=Array.from({length:6},(_,i)=>{const period=M.addPeriods(p,i-5);return {period,...M.monthSummary(st,period)}});
    const selected=months.find(r=>r.period===getChartSel())||months[5];
    const max=Math.max(...months.flatMap(r=>[r.entra,r.sale]),1);
    const detail=M.monthEntraDetail(st,p);
    return `<section class="card balance-card">${navigator(p)}
      <div class="main-stat"><span>Balance del mes</span><strong>${eur(ms.queda,ms.queda>0?'+':'')}</strong>${mask()}</div>
      <div class="balance-strip">
      <button data-action="finance" data-v="movimientos" data-kind="ingreso">${glyph('arrowDownLeft','green')}<span>Ingresos<b>${eur(ms.entra)}</b></span>${chevron()}</button>
      <button data-action="finance" data-v="movimientos" data-kind="gasto">${glyph('arrowUpRight','red')}<span>Gastos<b>${eur(ms.sale)}</b></span>${chevron()}</button></div>
      <button class="row-line money-tips" data-action="calendar" data-v="botes" data-period="${p}">${withBadge('Botes del mes',proj?`Previsión al cierre: ${eur(proj)}`:`${dias(ms.bote.days)} con bote`,'coins','orange')}
        <span class="amount">${eur(ms.bote.totalCents)}</span>${chevron()}</button>
      ${detail.boteEnEntra||detail.botePendiente?`<p class="help">${detail.boteEnEntra?`Los ingresos incluyen ${eur(detail.boteEnEntra)} de botes.`:''}${detail.botePendiente?` ${eur(detail.botePendiente)} pendientes de cobrar.`:''}</p>`:''}</section>
      ${actionsStrip(false)}
      <section class="card flow-chart">${titleBar('Ingresos y gastos')}
      <div class="chart-caption between"><span>${capFirst(monthName(selected.period))}</span><div class="caption-values"><span><i class="dot come"></i>${eur(selected.entra)}</span><span><i class="dot leave"></i>${eur(selected.sale)}</span></div></div>
      <div class="comparison-chart">${months.map((r,i)=>`<button data-action="fin-chart-month" data-period="${r.period}" aria-pressed="${r===selected}" aria-label="${capFirst(fmtDate(r.period+'-01',{month:'short'}))}: ${monthName(r.period)}. Ingresos ${eur(r.entra)}. Gastos ${eur(r.sale)}."><span class="bar-slot"><i class="come" data-i="${i}" data-h="${Math.max(1,r.entra*100/max)}"></i><i class="leave" data-i="${i}" data-h="${Math.max(1,r.sale*100/max)}"></i></span><span>${capFirst(fmtDate(r.period+'-01',{month:'short'}))}</span></button>`).join('')}</div>
      <div class="mini-legend"><span><i class="dot come"></i>Ingresos</span><span><i class="dot leave"></i>Gastos</span></div></section>`;
  }
  function summaries(st,p){
    const rows=ordered(st.movements.filter(m=>m.date.startsWith(p))).slice(0,4);
    return `<div class="two-cols"><div class="stack">${balance(st,p)}
      <section class="card recent">${titleBar('Movimientos','finance','Ver todo','data-v="movimientos" data-period="'+p+'"')}
      <div class="row-list">${rows.map(m=>movementRow(st,m,today(),swipeRow)).join('')||blank('receipt','Sin movimientos este mes','Registra el primero para ver el resumen del periodo.','add-movement','Añadir movimiento')}</div></section></div>
      <div class="stack">${accountsMini(st)}${spendingChart(st,p)}${budgetBlock(st,p)}${smallLink('categorias','Categorías y presupuestos')}</div></div>`;
  }
  function paymentRow(p){
    const done=p.status==='pagado',skip=p.status==='omitido',now=p.status==='hoy',late=p.status==='vencido';
    const rec=p.type==='recurring',src=(rec?getState().recurring:getState().scheduled).find(x=>x.id===p.id);
    const t=done?'Desapuntar':skip?'Reactivar':'Apuntar';
    const attr=`data-type="${p.type}" data-id="${esc(p.id)}" data-period="${esc(p.period||'')}"`;
    const status=done?'Apuntado':skip?'Omitido':late?'Vencido':now?'Vence hoy':'Pendiente';
    const detail=[shortDate(p.date),rec?'Fijo':'Puntual',status].join(' · ');
    const main=`<div class="pay-row"><button class="row-line pay-main" data-action="edit-payment" ${attr}>${withBadge(esc(p.name),`<span class="${late?'negative':done?'positive':''}">${detail}</span>`,...activityStyle({...src,...p}))}<span class="amount ${p.kind==='ingreso'?'positive':''}">${eur(p.amountCents,p.kind==='ingreso'?'+':'−')}</span></button>
      <div class="pay-tools"><button aria-label="${t} ${esc(p.name)}" class="pay-btn ${done||skip?'secondary':''}" data-action="${done?'unpay':skip?'skip-payment':'pay'}" ${skip?'data-v="unskip"':''} ${attr}>${t}</button>
      <button class="more" aria-label="Opciones de ${esc(p.name)}" data-action="payment-menu" ${attr}>${icon('dots')}</button></div></div>`;
    return swipeRow(main,`<button data-action="edit-payment" ${attr}>${icon('pencil')}Editar</button><button class="del" data-action="delete-payment" ${attr}>${icon('trash')}Borrar</button>`);
  }
  function payments(st,p){
    const rows=allPaymentsForMonth(p);
    const due=rows.filter(x=>!['pagado','omitido'].includes(x.status)),done=rows.filter(x=>x.status==='pagado'),skipped=rows.filter(x=>x.status==='omitido');
    const block=(name,items)=>items.length?`<h2 class="subheading">${name} · ${items.length}</h2><div class="row-list payment-list">${items.map(paymentRow).join('')}</div>`:'';
    const total=kind=>due.filter(x=>kind===x.kind).reduce((s,x)=>s+x.amountCents,0);
    const manage=(items,type,title,add)=>`<section class="card compact-list">${titleBar(title,add,'Añadir')}
      <div class="row-list">${items.map(x=>`<button class="row-line" data-action="edit-payment" data-type="${type}" data-id="${esc(x.id)}" data-period="${p}">${withBadge(esc(x.name),type==='recurring'?esc(freqLabel(x)):shortDate(x.date)+' · '+x.date.slice(0,4),...activityStyle(x))}<span class="amount">${eur(x.amountCents,x.kind==='ingreso'?'+':'−')}</span>${chevron()}</button>`).join('')||'<p class="help">'+(type==='recurring'?'Programa un pago que se repita cada mes o cada varios meses.':'Añade un pago o ingreso para una fecha concreta.')+'</p>'}</div></section>`;
    return `<div class="two-cols"><div class="stack"><section id="fin-pagos" class="card payments-card">${navigator(p)}
      <div class="balance-strip"><div>${glyph('arrowUpRight','red')}<span>Por pagar<b>${eur(total('gasto'))}</b></span></div><div>${glyph('arrowDownLeft','green')}<span>Por cobrar<b>${eur(total('ingreso'))}</b></span></div></div>
      ${block('Pendientes',due)}${block('Apuntados',done)}${block('Omitidos',skipped)}${!rows.length?blank('calendarcheck','Sin pagos este mes','Programa un pago fijo o uno con fecha desde los botones de abajo.','add-recurring','Programar pago'):''}
      <div class="btn-row payment-buttons"><button class="btn secondary" data-action="add-recurring">${icon('repeat')}Pago fijo</button><button class="btn secondary" data-action="add-scheduled">${icon('calendarplus')}Fecha exacta</button></div></section>
      <button class="inline-link" data-action="notices">${icon('bell')}Ver todos los vencimientos${chevron()}</button></div><div class="stack">${manage(st.recurring,'recurring','Pagos fijos','add-recurring')}${manage(st.scheduled.filter(s=>!s.paidMovementId).sort((a,b)=>a.date.localeCompare(b.date)),'scheduled','Programados','add-scheduled')}</div></div>`;
  }
  function accountList(st){
    const rows=ordered(st.movements).slice(0,4);
    const excluded=M.excludedFromSpendable(st);
    return `<div class="two-cols"><div class="stack"><section class="card accounts-card" id="fin-cuentas">${titleBar('Mis cuentas','add-account','Añadir')}
    <div class="main-stat"><span>Saldo total</span><strong>${eur(M.totalBalance(st))}</strong>${mask()}</div>
    ${excluded.length?`<p class="help">${excluded.map(a=>esc(a.name)).join(', ')}: el saldo y los pagos de estas cuentas no afectan a «Puedes gastar».</p>`:''}
    <div class="account-list">${[...st.accounts].sort((a,b)=>(a.type==='banco'?0:1)-(b.type==='banco'?0:1)).map(a=>`<div class="account-row"><button class="account-main" data-action="adjust" data-id="${esc(a.id)}">
    <span class="acct-img ${a.type}">${icon(accIcon(a))}</span><span class="grow"><span class="title">${esc(a.name)}</span><span class="detail">${!a.confirmed&&!a.openingDate?'Saldo sin fijar':a.excludeFromSpendable?'Dinero apartado':'Disponible'}</span></span>
    <span class="amount">${eur(M.accountBalance(st,a))}</span>${chevron()}</button><div class="account-links"><button data-action="finance" data-account="${esc(a.id)}" data-v="movimientos">Movimientos</button><button data-action="adjust" data-id="${esc(a.id)}">Ajustar saldo</button></div></div>`).join('')}</div>
    <div class="btn-row"><button class="btn secondary" data-action="add-account">${icon('plus')}Cuenta</button><button class="btn" data-action="transfer">${icon('transfer')}Mover dinero</button></div></section></div>
    <div class="stack"><section class="card recent">${titleBar('Últimos movimientos','finance','Ver todo','data-v="movimientos"')}<div class="row-list">${rows.map(m=>movementRow(st,m,today(),swipeRow)).join('')||blank('wallet','Cuenta al día','Los movimientos de esta cuenta se listarán aquí.','add-movement','Añadir movimiento')}</div></section>
    <button class="inline-link" data-action="hero-detail">${icon('info')}Cómo se calcula el disponible${chevron()}</button></div></div>`;
  }
  function categoryList(st,p){
    const kind=getFinCatKind(),budgets=M.budgetsFor(st)[kind];
    const rows=M.categoriesFor(st,kind),summary=categorySummaryRows(p,kind);
    return `<div class="two-cols"><div class="stack"><section class="card category-card" id="fin-categorias">${titleBar('Categorías')}
    ${group('fin-cat-kind',[['gasto','Gastos'],['ingreso','Ingresos']],kind,'Tipo de categoría')}
    <div class="category-add"><input placeholder="Nueva categoría" id="new-category" maxlength="80" aria-label="Nueva categoría"><button class="btn secondary" data-action="add-category" data-kind="${kind}">Añadir</button></div>
    <p class="help">Toca una categoría para cambiar su presupuesto, renombrarla o borrarla.</p>
    <div class="row-list">${rows.map(c=>{
      const current=summary.find(x=>x.category===c);
      const budget=budgets[c];
      return `<button class="row-line" data-action="category-menu" data-kind="${kind}" data-c="${esc(c)}">${withBadge(esc(c),budget?'Presupuesto · '+eur(budget):'',...activityStyle({category:c,kind}))}<span class="amount">${eur(current?.totalCents||0)}</span>${chevron()}</button>`;
    }).join('')}</div></section></div><div class="stack"><section class="card compact-month">${navigator(p)}</section>${spendingChart(st,p)}${M.budgetStatus(st,p).length?budgetBlock(st,p):''}</div></div>`;
  }
  function movements(st,p){
    const cats=[...new Set([...M.categoriesFor(st,'gasto'),...M.categoriesFor(st,'ingreso'),'Bote'])];
    const filter={...getFinFilter()};
    if(!st.accounts.some(a=>a.id===filter.accountId)) filter.accountId='';
    if(!cats.includes(filter.category))filter.category='';
    const inMonth=filter.range==='mes';
    const range=filter.range==='todo'?{}:filter.range==='3m'?{from:M.addPeriods(today().slice(0,7),-2)+'-01',to:today()}:filter.range==='30d'?{from:M.addDays(today(),-29),to:today()}:{period:p};
    const {movements:all,pending}=M.filterMovements(st,{...range,accountId:filter.accountId,category:filter.category,kind:filter.kind||null,pendingOnly:filter.pendingOnly,today:today()});
    const rows=filter.pendingOnly?pending:all;
    const n=getFinShow();const visible=rows.slice(0,n);
    const grouped=new Map();
    for(const m of visible){if(!grouped.has(m.date))grouped.set(m.date,[]);grouped.get(m.date).push(m);}
    const select=(k,name,options,value)=>`<label>${name}<select id="fin-f-${k}">${options.map(([v,l])=>`<option value="${esc(v)}" ${value===v?'selected':''}>${esc(l)}</option>`).join('')}</select></label>`;
    const count=[filter.accountId,filter.kind,filter.category].filter(Boolean).length;
    const open=getFinFiltersOpen();
    const ranges=[['mes','Mes elegido'],['30d','Últimos 30 días'],['3m','Últimos 3 meses'],['todo','Todo el historial']];
    const title=inMonth?capFirst(monthName(p)):ranges.find(([v])=>v===filter.range)?.[1];
    const sums=kind=>all.filter(m=>m.kind===kind&&m.link?.type!=='transfer').reduce((s,m)=>s+m.amountCents,0);
    return `<div class="two-cols"><div class="stack"><section class="card activity-card" id="fin-movimientos">
      ${titleBar('Movimientos','add-movement','Añadir')}
      <div class="filter-toggles"><button class="chip ${open||count?'active':''}" aria-expanded="${open}" data-action="fin-filters">${icon('filter')}Filtros${count?' · '+count:''}</button><button class="chip ${filter.pendingOnly?'active':''}" data-action="fin-pending" aria-pressed="${!!filter.pendingOnly}">${icon('clock')}Pendientes</button></div>
      ${open?`<div class="filter-panel">
      ${select('range','Periodo',ranges,filter.range)}${select('kind','Tipo',[['','Todos'],['gasto','Gastos'],['ingreso','Ingresos']],filter.kind)}
      ${select('account','Cuenta',[['','Todas'],...st.accounts.map(a=>[a.id,a.name])],filter.accountId)}${select('category','Categoría',[['','Todas'],...cats.map(c=>[c,c])],filter.category)}
      <button class="text-link" data-action="fin-clear-filters">Limpiar filtros</button></div>`:''}
      ${count&&!open?`<button class="filter-summary" data-action="fin-clear-filters">${[filter.accountId&&esc(accountTitle(st,filter.accountId)),filter.category&&esc(filter.category),filter.kind==='gasto'?'Gastos':filter.kind==='ingreso'?'Ingresos':''].filter(Boolean).join(' · ')} ${icon('x')}</button>`:''}
      ${inMonth?navigator(p):`<p class="fine slab">${title}${filter.pendingOnly&&filter.range==='todo'?' · Hasta fin de mes':''} · ${rows.length} resultados</p>`}
      <div class="activity-days">${[...grouped].map(([d,items])=>`<h2 class="subheading">${d===today()||d===M.addDays(today(),-1)?dayText(d,today())+' · ':''}${dateTitle(d)}${d.slice(0,4)!==today().slice(0,4)?' '+d.slice(0,4):''}</h2><div class="row-list">${items.map(m=>filter.pendingOnly?m.type==='bote'?`<button class="row-line" data-action="bote-hoy" data-date="${d}">${withBadge('Bote pendiente',shortDate(d),'coins','orange')}<span class="amount">${eur(m.amountCents)}</span>${chevron()}</button>`:paymentRow(m):movementRow(st,m,today(),swipeRow,false,true)).join('')}</div>`).join('')||blank('receipt','Sin resultados',open||count?'Prueba con otros filtros.':'Todavía no hay nada para este periodo.','fin-clear-filters','Restablecer filtros')}</div>
      ${n<rows.length?`<button class="btn secondary" data-action="fin-more">Mostrar más (${rows.length-n} restantes)</button>`:''}</section></div>
      <div class="stack">${!filter.pendingOnly?`<section class="card compact-list">${titleBar('Selección')}<div class="fine">${title} · ${rows.length} movimientos</div><div class="row-list">${['ingreso','gasto'].map(k=>`<div class="row-line">${withBadge(k==='gasto'?'Gastos':'Ingresos','',k==='gasto'?'arrowUpRight':'arrowDownLeft',k==='gasto'?'red':'green')}<b class="amount">${eur(sums(k))}</b></div>`).join('')}</div><div class="summary-line"><span>Balance sin transferencias</span><b>${eur(sums('ingreso')-sums('gasto'))}</b></div></section>`:''}${smallLink('categorias','Categorías y presupuestos')}<button class="inline-link" data-action="export-csv-movements">${icon('download')}Exportar todo en CSV${chevron()}</button></div></div>`;
  }
  function renderFinanzas(){
    const st=getState(),p=getFinMonth(),active=ui.fin;
    const sections={movimientos:movements,pagos:payments,cuentas:accountList,resumen:summaries,categorias:categoryList};
    return `${header('Finanzas')}<div class="secondary-tabs finance-tabs">${active==='categorias'?`<button class="back-fin text-link" data-action="finance" data-v="resumen">${icon('chevL')}Volver al resumen</button>`:group('finance',[['resumen','Resumen'],['movimientos','Actividad'],['pagos','Pagos'],['cuentas','Cuentas']],active,'Vista de finanzas')}</div>
      <div class="subpage ${ui.sectionDir>0?'slide-next':ui.sectionDir<0?'slide-prev':''}">${(sections[active]||summaries)(st,p)}</div>`;
  }
  return {paymentRow,allPaymentsForMonth,renderFinanzas};
}
