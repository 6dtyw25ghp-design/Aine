import {buildIndex,compileQuery} from "./search.js";
import {chevron,activityStyle,ordered,blank,eur,withBadge,dateTitle} from "./design.js";
import {vault as localStorage, prefix} from './profile.js';
// Hojas misceláneas (menú Añadir, búsqueda y copia de seguridad), extraída de app.js
// sin cambio de comportamiento. Factory con
// contexto inyectado: el estado se pide siempre fresco con
// getState() y la navegación con getters/setters, nunca se captura
// el objeto (deshacer, importar y la descarga de sync reasignan el
// estado entero en app.js). Las mutaciones con deshacer pasan por
// dispatch({ msg, mutate }) (Paso 10).
import * as M from './model.js';
import { $, esc, fmtDate, capFirst, announce, icon } from './util.js';
import { TYPE_LABEL } from './constants.js';

// Problemas graves tras importar: importBackup ya reconcilia casi todo
// (patas, enlaces, duplicados…), así que lo que quede aquí es una copia
// incoherente y no se aplica. Único tolerado: un pago fijo apuntado fuera
// de su ciclo actual —el movimiento existe y el dinero es real; puede venir
// de Argent o de cambiar la frecuencia tras apuntarlo, y la app lo muestra
// como pagado—. El chequeo va aquí y en sync-ui, no dentro de importBackup:
// normalizeState lo usa al arrancar y un rechazo ahí vaciaría lo local.
const graveImportProblems = st =>
  M.assertInvariants(st).filter(p => !/apuntado fuera de ciclo/.test(p));

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createSheetsMisc(ctx) {
  const { getState, setState, save, render, toast, snapshot, pushUndo, openSheet, closeSheet, chainSheet,
    holidayName, freqLabel, today, dias, corrupt, safeGet, saveAutoBackup, getAutoBackups, getTab, setTab, setCalMonth,
    setCatKind, setSkipTypedOnce, openHoraAdjust, openBoteSheet,
    openShiftSheet, openCloseDay, openDaySheet, openTransferSheet, openMovementSheet,
    openRecurringSheet, openScheduledSheet, openCategoryMenu } = ctx;
  // ---------- Hojas de acción ----------
  function openAddMenu(){
    const entries={
      gasto:['arrowUpRight','Gasto','Registrar una compra',()=>openMovementSheet(null,'gasto')],
      ingreso:['arrowDownLeft','Ingreso','Nómina u otro cobro',()=>openMovementSheet(null,'ingreso')],
      bote:['coins','Bote','Cobrado o pendiente',()=>openBoteSheet(today())],
      shift:['calendarplus','Turno o día','Trabajo, descanso o vacaciones',()=>openShiftSheet(today())],
      transfer:['transfer','Transferencia','Mover dinero entre cuentas',openTransferSheet],
      hora:['clock','Bolsa de horas','Añadir o restar tiempo',()=>openHoraAdjust()],
      scheduled:['calendarClock','Programar pago','Gasto o ingreso con fecha',()=>openScheduledSheet()],
      recurring:['repeat','Pago fijo','Repetir cada mes o con otra frecuencia',()=>openRecurringSheet()]
    };
    const line=k=>{const [ic,label,detail]=entries[k];return `<button class="menu-item" data-menu="${k}"><span class="ico">${icon(ic)}</span><span class="grow">${label}<span class="menu-detail">${detail}</span></span>${chevron()}</button>`};
    const order=getTab()==='calendario'?['shift','bote','hora','gasto','ingreso','transfer']:['gasto','ingreso','bote','shift','transfer','hora'];
    openSheet(`<h2>Añadir</h2><button class="add-hero" data-menu="close-day"><span class="ico">${icon('night')}</span>
      <span class="grow">Cerrar el día<span class="menu-detail">Turno, bote y gastos de la jornada</span></span>${chevron()}</button>
      <div class="add-list">${order.map(line).join('')}</div>
      <div class="plan-buttons"><button class="chip" data-menu="scheduled">${icon('calendarClock')}Programar</button><button class="chip" data-menu="recurring">${icon('repeat')}Pago fijo</button></div>`,sheet=>{
      sheet.querySelectorAll('[data-menu]').forEach(btn=>btn.onclick=()=>{
        const id=btn.dataset.menu;
        if(id==='close-day')openCloseDay(today());else entries[id][3]();
      });
    });
  }
  function openSearch(){
    let index=null;
    const st=getState(),t=today();
    const recent=ordered(st.movements).slice(0,4).map(source=>({source,group:'Movimientos',date:source.date}));
    const groups=['Movimientos','Botes','Pagos','Días','Categorías'];
    openSheet(`<h2>Buscar</h2>
      <div class="search-holder">${icon('search')}<input class="search-input" id="q" type="search" aria-label="Buscar en Áine" placeholder="Concepto, importe o fecha" autocomplete="off" autocapitalize="none" autocorrect="off" spellcheck="false" enterkeyhint="search"></div>
      <p class="sr-only" id="q-status" role="status"></p><div id="q-results"></div>`,sheet=>{
      const input=$('#q',sheet),results=$('#q-results',sheet),status=$('#q-status',sheet),limits=new Map();
      const build=()=>index??=buildIndex(st,t,holidayName,freqLabel);
      const draw=({source:r,group,date,payment})=>{
        const d=date?capFirst(fmtDate(date))+(date.slice(0,4)!==t.slice(0,4)?' '+date.slice(0,4):''):'';
        const button=(mode,attr,title,detail,img,cents,sign='')=>`<button class="row-line" data-go="${mode}" ${attr}>${withBadge(esc(title),esc(detail),...img)}${cents!=null?`<b class="amount ${sign==='+'?'positive':''}">${eur(cents,sign)}</b>`:''}${chevron()}</button>`;
        const id='data-id="'+esc(r.id)+'"';
        if(group==='Movimientos')return button('movement',id,r.note||r.category,d,activityStyle(r),r.amountCents,r.kind==='ingreso'?'+':'−');
        if(group==='Pagos')return button('payment',`${id} data-type="${payment}"`,r.name,payment==='recurring'?freqLabel(r):d,activityStyle(r),r.amountCents,r.kind==='ingreso'?'+':'−');
        if(group==='Categorías')return button('category',`data-c="${esc(r.category)}" data-kind="${r.kind}"`,r.category,r.kind==='gasto'?'Categoría de gastos':'Categoría de ingresos',activityStyle(r));
        if(group==='Botes')return button('tip',`data-date="${date}"`,d,r.status==='pendiente'?'Pendiente':'Cobrado',['coins','orange'],r.amountCents);
        return button('day',`data-date="${date}"`,dateTitle(date),[TYPE_LABEL[r.type],holidayName(date)].filter(Boolean).join(' · '),['calendar','purple']);
      };
      const paint=()=>{
        const raw=input.value.trim();
        if(!raw){
          status.textContent='';
          results.innerHTML=`<div class="chips search-picks" aria-label="Sugerencias">${['Hoy','Ayer','Bote','Comida','Transporte'].map(x=>`<button type="button" class="chip" data-term="${x}">${x}</button>`).join('')}</div>
          ${recent.length?`<h3 class="search-group-title">Movimientos recientes</h3><div class="row-list">${recent.map(draw).join('')}</div>`:blank('search','Busca en tus registros','Prueba con una categoría, 12,50 € o una fecha como «12 diciembre».')}`;
          return;
        }
        const match=compileQuery(raw),grouped=new Map(groups.map(k=>[k,[]]));
        let total=0;for(const entry of build())if(match(entry)){total++;grouped.get(entry.group).push(entry)}
        status.textContent=total===1?'Un resultado':`${total} resultados`;
        results.innerHTML=total?[...grouped].map(([name,rows])=>{
          if(!rows.length)return '';
          const max=limits.get(name)||7;
          return `<h3 class="search-group-title">${name} · ${rows.length}</h3><div class="row-list">${rows.slice(0,max).map(draw).join('')}</div>${max<rows.length?`<button class="btn secondary small-btn search-more" data-more="${name}">Ver más (${rows.length-max} restantes)</button>`:''}`;
        }).join(''):blank('search','Sin resultados','Prueba con otra categoría, un importe o una fecha como «12 diciembre».');
      };
      input.oninput=()=>{limits.clear();paint();$('.sheet-scroll',sheet).scrollTop=0};
      input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();results.querySelector('[data-go]')?.click()}};
      results.onclick=e=>{
        const btn=e.target.closest('button');if(!btn)return;
        const {more,term,go,id,date,type,c,kind}=btn.dataset;
        if(more){limits.set(more,(limits.get(more)||7)+20);paint();return;}
        if(term){input.value=term;input.oninput();input.focus();return;}
        if(go==='movement')openMovementSheet(st.movements.find(x=>x.id===id));
        if(go==='payment'){if(type==='recurring')openRecurringSheet(st.recurring.find(x=>x.id===id));else openScheduledSheet(st.scheduled.find(x=>x.id===id));}
        if(go==='category')openCategoryMenu(kind,c);
        if(go==='day')openDaySheet(date);
        if(go==='tip')openBoteSheet(date);
      };
      paint();
      const warm=()=>{if(sheet.isConnected&&st.movements.length<15000)build()};
      if(window.requestIdleCallback)window.requestIdleCallback(warm,{timeout:400});else setTimeout(warm,180);
    });
  }
  // ---------- Copia de seguridad ----------
  let lastExportAt = 0;
  async function shareOrDownload(blob, filename) {
    // iPhone: compartir el archivo (Archivos, AirDrop, correo) es lo fiable;
    // si no se puede, descarga con el enlace en el DOM (Safari lo exige).
    try { navigator.storage?.persist?.()?.catch?.(() => {}); } catch { /* sin persistencia */ }
    const file = new File([blob], filename, { type: blob.type || 'application/json' });
    if (navigator.canShare?.({ files: [file] }) && navigator.share) {
      try { await navigator.share({ files: [file], title: filename }); return 'shared'; }
      catch (e) { if (e?.name === 'AbortError') return 'cancelled'; /* otro fallo: cae a descarga */ }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return 'downloaded';
  }
  async function exportBackup() {
    if (Date.now() - lastExportAt < 1200) return;
    lastExportAt = Date.now();
    const blob = new Blob([M.exportBackup(getState())], { type: 'application/json' });
    const result = await shareOrDownload(blob, `aine-copia-${today()}.json`);
    if (result === 'cancelled') { toast('Exportación cancelada: no se ha guardado ninguna copia.', null, { kind: 'error' }); return; }
    try { localStorage.setItem('aine-last-export', String(Date.now())); } catch { /* sin marca */ }
    toast(result === 'shared' ? 'Copia compartida. Guárdala donde quieras.' : 'Copia exportada.', null, { kind: 'ok' }); announce('Copia de seguridad exportada.');
    render();
  }
  async function exportCSV(kind) {
    const isBote = kind === 'bote';
    const blob = new Blob([isBote ? M.boteCSV(getState()) : M.movementsCSV(getState())],
      { type: 'text/csv;charset=utf-8' });
    const result = await shareOrDownload(blob,
      `aine-${isBote ? 'bote' : 'movimientos'}-${today()}.csv`);
    toast(result === 'cancelled' ? 'Exportación cancelada.'
      : isBote ? 'CSV del bote exportado.' : 'CSV de movimientos exportado.',
      null, { kind: result === 'cancelled' ? 'info' : 'ok' });
  }
  async function exportRawText(raw, filename) {
    if (!raw) { toast('No hay texto original que exportar.', null, { kind: 'error' }); return; }
    const result = await shareOrDownload(new Blob([raw], { type: 'text/plain' }), filename);
    toast(result === 'cancelled' ? 'Exportación cancelada.' : 'Texto original exportado, tal cual estaba guardado.', null, { kind: result === 'cancelled' ? 'info' : 'ok' });
  }
  // Importar/restaurar reemplaza todo: primero resumen y confirmación.
  // Lo actual queda en la copia automática (intercambio al restaurar) y
  // deshacer sigue disponible; nada se aplica solo por elegir el archivo.
  function confirmReplace(next, title, doneMsg) {
    const total = M.totalBalance(next);
    openSheet(`<h2>${title}</h2>
      <p class="muted">La copia trae <strong class="text-strong">${next.movements.length} movimientos</strong>,
      <strong class="text-strong">${dias(next.bote.length)} de bote</strong> y un saldo total de
      <strong class="text-strong">${M.fmtEUR(total)}</strong>. Sustituye a lo que tienes ahora en este aparato;
      lo actual queda guardado como copia automática por si quieres volver.</p>
      ${M.droppedTotal(next.normalizeReport) > 0 ? `<p class="muted"><strong class="text-amber">Ojo:</strong>
      ${M.droppedTotal(next.normalizeReport)} filas de esta copia no se han podido leer y no entrarán.</p>` : ''}
      <button class="btn" id="imp-yes">Sí, sustituir mis datos</button>
      <button class="btn secondary mt-10" id="imp-no">Cancelar</button>`, sheet => {
      $('#imp-no', sheet).onclick = () => closeSheet();
      $('#imp-yes', sheet).onclick = async () => {
        try { await saveAutoBackup(M.exportBackup(getState())); }
        catch { toast('No se pudo guardar la copia automática previa: no se ha sustituido nada.', null, { kind: 'error' }); return; }
        const before = snapshot();
        const wasCorruptPending = corrupt.decisionPending;
        setState(next);
        corrupt.decisionPending = false; // una copia válida es la decisión
        if (!save()) {
          setState(JSON.parse(before));
          corrupt.decisionPending = wasCorruptPending;
          render(); return;
        }
        closeSheet();
        setSkipTypedOnce(true); render();
        announce(doneMsg); pushUndo(doneMsg, before);
      };
    });
  }
  function importFromFile(file) {
    if (file.size > 15 * 1024 * 1024) { toast('El archivo es demasiado grande para ser una copia de Áine.', null, { kind: 'error' }); return; }
    file.text().then(text => {
      let next;
      try { next = M.importBackup(text); }
      catch (e) { toast(e.message || 'No se pudo importar la copia.', null, { kind: 'error' }); return; }
      const grave = graveImportProblems(next);
      if (grave.length) { toast(`La copia está dañada (${grave[0]}) No se ha importado nada.`, null, { kind: 'error' }); return; }
      confirmReplace(next, 'Importar esta copia',
        `Copia importada: ${next.movements.length} ${next.movements.length === 1 ? 'movimiento' : 'movimientos'}, ${dias(next.bote.length)} de bote.`);
    }).catch(() => toast('No se pudo leer el archivo.', null, { kind: 'error' }));
  }
  async function restoreAutoBackup(which) {
    const rows = getAutoBackups ? await getAutoBackups() : [];
    const raw = rows[which === 'prev2' ? 2 : which === 'prev' ? 1 : 0]?.text
      || (which ? null : safeGet('argent-auto-backup'));
    if (!raw) { toast('No hay copia automática guardada.', null, { kind: 'error' }); return; }
    let next;
    try { next = M.importBackup(raw); } catch { toast('La copia automática no es válida.', null, { kind: 'error' }); return; }
    if (graveImportProblems(next).length) { toast('La copia automática está dañada: no se ha restaurado nada.', null, { kind: 'error' }); return; }
    confirmReplace(next, 'Restaurar copia automática', 'Copia automática restaurada.');
  }
  const getLastExportAt = () => lastExportAt;
  return { openAddMenu, openSearch, shareOrDownload, exportBackup, exportCSV, exportRawText, importFromFile, restoreAutoBackup, getLastExportAt };
}
