import * as M from './model.js';
import {icon,esc,$,reducedMotion,announce,fmtDate,capFirst,scrollTopSmooth} from './util.js';
import {demo,displayName,vault,switchProfile,ephemeral} from './profile.js';
import {ui,glyph,avatar,chevron,withBadge,dateTitle,dayText,eur} from './design.js';
import {spendDetail,openNotices,hasNotices} from './overview.js';
export function topbar(title, opts={}, state,today) {
  const {dateLine,hoy}=opts;
  const caption=dateLine || (hoy?dateTitle(today):'');
  return `<header class="top ${hoy?'home-top':''}"><div class="date-title">
    ${caption?`<p class="date-line">${esc(caption)}</p>`:''}
    <div class="heading-wrap"><h1>${esc(title)}</h1>${demo&&hoy?'<button data-action="profile" class="demo-indicator" aria-label="Datos de ejemplo · Abrir perfil">Ejemplo</button>':''}</div></div>
    <div class="tools">
    <button class="tool" data-action="search" title="Buscar" aria-label="Buscar">${icon('search')}</button>
    <button class="tool bell ${hasNotices(state,today)?'unseen':''}" data-action="notices" title="Avisos" aria-label="${hasNotices(state,today)?'Avisos · Hay novedades':'Avisos'}">${icon('bell')}</button>
    <button class="add-button" data-action="add" aria-label="Añadir" aria-haspopup="dialog">${icon('plus')}Añadir</button>
    <button class="profile-tool" aria-label="Perfil${demo?' de ejemplo':''}" data-action="profile">${avatar()}</button></div></header>
    ${ephemeral?'<div class="critical-alert">Este navegador no puede guardar datos aquí. Abre Áine en una pestaña normal antes de introducir información real.</div>':''}`;
}
const topItems=[['hoy','home','Hoy'],['calendario','calendar','Calendario'],['finanzas','wallet','Finanzas'],['ajustes','settings','Ajustes']];
const pinned=[['finance','movimientos','list','Movimientos'],['finance','pagos','calendarClock','Pagos'],['calendar','botes','coins','Botes'],['calendar','horas','clock','Bolsa de horas']];
export function paintSidebar(tab) {
  const side=$('#sidebar');
  const dark=document.documentElement.dataset.theme==='dark';
  const row=topItems.findIndex(([id])=>tab===id);
  const old=side.querySelector('.sidebar-selection');
  const oldY=old?.getBoundingClientRect().top;
  side.innerHTML=`<div class="sidebar-top"><button class="brand" data-action="goto" data-tab="hoy" aria-label="Áine · Ir a Hoy"><img width="40" height="40" src="icon-192.png" alt=""><span>Áine</span></button></div>
    <div class="sidebar-scroll"><div class="sidebar-items"><div class="sidebar-selection" data-i="${Math.max(row,0)}"></div>
    ${topItems.map(([id,symbol,text])=>`<button type="button" data-action="goto" data-tab="${id}" class="nav-row ${tab===id?'active':''}" ${tab===id?'aria-current="page"':''}>${icon(id==='hoy'&&tab===id?'homefill':symbol)}<span>${text}</span></button>`).join('')}</div>
    <div class="pinned"><h2>Accesos rápidos</h2>
    ${pinned.map(([act,id,symbol,text])=>`<button class="nav-row" type="button" data-action="${act}" data-v="${id}">${icon(symbol)}<span>${text}</span></button>`).join('')}</div></div>
    <div class="sidebar-bottom"><button data-action="switch-light" class="mode-switch nav-row" role="switch" aria-checked="${dark}" aria-label="Modo claro">${icon('moon')}<span>Modo oscuro</span><span class="toggle ${dark?'on':''}"></span></button>
    <button class="side-profile" data-action="profile">${avatar()}<span class="grow"><span class="title">${esc(displayName())}</span><span class="detail">${demo?'Datos de ejemplo':'Perfil personal'}</span></span>${chevron()}</button></div>`;
  const cursor=side.querySelector('.sidebar-selection');
  cursor.style.setProperty('--i',row);
  const r=cursor.getBoundingClientRect();
  if(r.width&&oldY!==undefined&&oldY!==r.top&&!reducedMotion())cursor.animate([{translate:`0 ${oldY-r.top}px`,scale:'1 .98'},{translate:'0 0',scale:'1 1'}],{duration:365,easing:'cubic-bezier(.2,1.08,.36,1)'});
}
export function nativeActions(ctx) {
  const {getState,openSheet,closeSheet,render,dispatch,savePrefs,today,openDaySheet,openAddMenu,toast,setTab,getTab,nav}=ctx;
  const closeIfOpen=()=>{if($('.sheet'))closeSheet()};
  const select=(tab,scroll=null,focusTop=true)=>{
    closeIfOpen();
    setTab(tab,scroll);savePrefs();render();
    if (!scroll&&focusTop)window.scrollTo({top:0,behavior:'instant'});
  };
  function onProfile(){
    const next=demo?'personal':'demo';
    const name=demo?'Álex García':vault.getItem('aine-display-name')||'';
    openSheet(`<h2>${demo?'Perfil de ejemplo':'Mi perfil'}</h2>
    <div class="profile-hero">${avatar()}<h3>${esc(displayName())}</h3><p>${demo?'Espacio de prueba':'En este dispositivo'}</p></div>
    ${demo?`<p class="help profile-info">Este perfil contiene datos ficticios. Puedes editarlo y probar todos los flujos locales sin modificar tu perfil personal.</p>`:
    `<div class="field"><label for="profile-name">Nombre para mostrar</label><input autocomplete="off" id="profile-name" value="${esc(name)}" maxlength="48" placeholder="Tu nombre"></div><button class="btn" id="profile-save">Guardar nombre</button>`}
    ${!demo?`<div class="inset"><button class="row-line" data-action="goto" data-tab="ajustes" data-scroll="prefs-backups">${withBadge('Copias de seguridad','Exportar e importar datos','database','blue')}${chevron()}</button></div>`:''}
    <button class="btn ${demo?'':'secondary'}" id="profile-switch">${demo?'Usar mis datos':'Explorar con datos de ejemplo'}</button>
    ${demo?'<button class="btn secondary" id="reset-demo">Restablecer ejemplo</button>':''}`,sheet=>{
      if($('#profile-save',sheet)) $('#profile-save',sheet).onclick=()=>{vault.setItem('aine-display-name',$('#profile-name',sheet).value.trim());closeSheet();render();toast('Nombre guardado.',null,{kind:'ok'});};
      $('#profile-switch',sheet).onclick=()=>{if(!switchProfile(next))toast('Abre la app en una pestaña para guardar datos.',null,{kind:'error'})};
      if($('#reset-demo',sheet))$('#reset-demo',sheet).onclick=()=>openSheet(`<h2>Restablecer ejemplo</h2><p class="muted">Se borrarán los cambios hechos en el ejemplo. Tu perfil personal no cambiará.</p><button class="btn danger" id="clear-example">Restablecer</button><button class="btn secondary" id="keep-example">Cancelar</button>`,s=>{
        $('#clear-example',s).onclick=()=>switchProfile('reset');$('#keep-example',s).onclick=()=>closeSheet();
      });
    });
  }
  const jump=(tab,v,items,scroll)=>{
    const k=tab==='finanzas'?'fin':'cal';
    const old=items.indexOf(ui[k]);
    ui.sectionDir=getTab()===tab?Math.sign(items.indexOf(v)-old):0;
    ui[k]=v;
    select(tab,scroll);
  };
  return {
    add:()=>openAddMenu(),profile:onProfile,
    'privacy-mask':()=>{ui.private=!ui.private;vault.setItem('aine-hidden',ui.private?'1':'0');render();announce(ui.private?'Importes ocultos':'Importes visibles')},
    'switch-light':()=>dispatch({undo:false,mutate:()=>{getState().settings.theme=document.documentElement.dataset.theme==='dark'?'light':'dark'}}),
    'hero-detail':()=>spendDetail(getState(),today(),openSheet),
    'notices':()=>openNotices(getState(),today(),openSheet),
    'upcoming':()=>openNotices(getState(),today(),openSheet,true),
    'use-demo':()=>switchProfile('demo'),
    'goto':el=>{
      const {tab,scroll}=el.dataset;
      // Push iOS desde Ajustes (Cuentas/Presupuestos/Categorías): la
      // pantalla entra desde la derecha y el borde izquierdo vuelve.
      if(el.dataset.push && getTab()==='ajustes' && tab!==getTab()){ nav.pushFrom=getTab(); nav.pushBack=getTab(); }
      else if(!el.dataset.push){ nav.pushFrom=null; nav.pushBack=null; }
      if(tab==='finanzas'){ui.fin=({'fin-cuentas':'cuentas','fin-pagos':'pagos','fin-movimientos':'movimientos','fin-categorias':'categorias'})[scroll]||'resumen';}
      if(tab==='calendario'){ui.cal='mes';if(getTab()!==tab)nav.calMonth=today().slice(0,7)}
      if(tab==='hoy')ui.weekDay=null;
      select(tab,scroll||null);
    },
    finance:el=>{
      const {v,c,kind,period,scroll}=el.dataset;
      if(getTab()!=='finanzas')nav.finMonth=today().slice(0,7);
      if(period)nav.finMonth=period;
      if(v==='movimientos'&&(getTab()!=='finanzas'||c||kind||!el.closest('.segmented'))){
        nav.finFilter={range:kind||c||period?'mes':'todo',accountId:el.dataset.account||'',category:c||'',kind:kind||'',pendingOnly:false};
        nav.finShow=40;nav.finFiltersOpen=false;
      }
      jump('finanzas',v||'resumen',['resumen','movimientos','pagos','cuentas','categorias'],scroll||null);
    },
    calendar:el=>{
      if(getTab()!=='calendario')nav.calMonth=today().slice(0,7);
      if(el.dataset.period)nav.calMonth=el.dataset.period;
      jump('calendario',el.dataset.v||'mes',['mes','botes','horas'],el.dataset.scroll||null);
    },
    'fin-today':()=>{nav.finMonth=today().slice(0,7);render()},
    'week-day':el=>{if(ui.weekDay===el.dataset.date||(!ui.weekDay&&el.dataset.date===today()))openDaySheet(el.dataset.date);else{ui.weekDay=el.dataset.date;render();announce(dateTitle(ui.weekDay));}},
    'week-move':el=>{const dir=Number(el.dataset.d)||0; ui.weekDir=dir;ui.weekDay=dir?M.addDays(ui.weekDay||today(),dir*7):null;render();announce(dateTitle(ui.weekDay||today()));},
    'new-shift':el=>ctx.openShiftSheet(el.dataset.date||today()),
    'calendar-month':el=>{nav.calMonth=el.dataset.date.slice(0,7);jump('calendario','mes',['mes','botes','horas']);},
    'help-install':()=>openSheet(`<h2>Instalar en el iPhone</h2><div class="profile-hero"><img class="brand-image" alt="" src="icon-192.png"><h3>Áine</h3></div><div class="inset"><div class="row-line">${withBadge('1. Abre la web en Safari','Usa la dirección de la aplicación, no un visor integrado.','globe')}</div><div class="row-line">${withBadge('2. Pulsa Compartir','En la barra de herramientas de Safari.','share')}</div><div class="row-line">${withBadge('3. Añadir a pantalla de inicio','Elige «Abrir como app web» si aparece y pulsa Añadir.','circleplus')}</div></div><p class="help">Ábrela con conexión la primera vez. La aplicación instalada puede usar un almacenamiento diferente al del navegador: guarda una copia JSON de tus datos antes de cambiar.</p>`),
  };
}
