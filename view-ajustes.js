import * as M from './model.js';
import {esc,fmtDate,capFirst,icon} from './util.js';
import {VERSION, APP_NAME} from './constants.js';
import {SUPABASE_URL,SUPABASE_PUBLISHABLE_KEY} from './sync.js';
import {demo,displayName} from './profile.js';
import {avatar,chevron,withBadge,group,duration,ui} from './design.js';

const settingSwitch=(action,label,sub,on)=>`<div class="row-line setting-line"><span class="grow"><span class="title">${label}</span>${sub?`<span class="detail">${sub}</span>`:''}</span><button class="switch ${on?'on':''}" data-action="${action}" role="switch" aria-label="${label}" aria-checked="${!!on}"></button></div>`;
const pref=(id,title,detail,symbol,color,contents)=>`<details id="prefs-${id}" data-fold="prefs-${id}" class="preference"><summary class="row-line">${withBadge(title,detail,symbol,color)}${chevron()}</summary><div class="setting-body">${contents}</div></details>`;
const actionLine=(action,title,sub,symbol,color)=>`<button data-action="${action}" class="row-line">${withBadge(title,sub,symbol,color)}${chevron()}</button>`;
const localTime=when=>{const d=new Date(when);return Number.isNaN(d.getTime())?'Fecha no disponible':d.toLocaleString('es-ES',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})};
export function createViewAjustes(ctx){
  const {getState,field,vacMode,header,today,dias,corrupt,safeGet,syncPill,syncStatusText,syncClient,e2eState,localHolidayEntries,readHistory,readErrorLog,gesturesOff,autoBackupInfo}=ctx;
  const cloud=!!(SUPABASE_URL&&SUPABASE_PUBLISHABLE_KEY&&!demo);
  const unit=(label,id,text,unit,mode='decimal',ph='')=>field(label,`<span class="suffix-wrap block"><input inputmode="${mode}" autocomplete="off" id="set-${id}" value="${esc(text)}" placeholder="${ph}"><span class="suffix">${unit}</span></span>`);
  function appearance(s){
    return `<section class="card appearance"><div class="section-title"><h2>Apariencia</h2></div>
      <div class="theme-picks" role="group" aria-label="Aspecto de Áine">${[['light','Claro'],['dark','Oscuro'],['system','Sistema']].map(([v,l])=>`<button data-action="theme" data-v="${v}" aria-pressed="${v===s.theme}"><span class="mini-device ${v}" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span>${l}</span><span class="theme-check">${v===s.theme?icon('check'):''}</span></button>`).join('')}</div>
      <div class="row-list">${settingSwitch('privacy-mask','Ocultar importes','Disimula las cifras en las vistas de resumen.',ui.private)}${settingSwitch('gestures-toggle','Gestos avanzados','Desliza filas y arrastra las hojas para cerrarlas.',!gesturesOff())}${'vibrate' in navigator?settingSwitch('vibration','Vibración suave','En dispositivos compatibles.',s.vibration):''}</div></section>`;
  }
  const fieldGroup=(title,act,opts,which)=>`<div class="field"><span class="label">${title}</span>${group(act,opts,which,title)}</div>`;
  function preferences(s){
    const workH=min=>min%60===0?min/60:`${Math.floor(min/60)}:${String(min%60).padStart(2,'0')}`;
    const time=pref('work','Jornada y vacaciones',`${duration(s.workdayMinutes)} al día · ${dias(s.vacationDays)} ${vacMode()}`,'shift','orange',`
      <div class="pair">${unit('Jornada de referencia','work',workH(s.workdayMinutes),'h/día')}${unit('Contrato semanal','weekly-contract',s.weeklyContractMinutes?workH(s.weeklyContractMinutes):'','h','decimal','Opcional')}</div>
      <p class="help">Usa 7,5 o 7:30 para siete horas y media. Al cambiar la referencia, los días ya trabajados conservan la anterior.</p>
      ${unit('Hora de cambio de día','day-cutoff',s.dayCutoffHour||0,':00','numeric')}
      <p class="help">Elige entre 0 y 12. Si sales de madrugada y eliges 4, hasta las 04:00 «Cerrar el día» se refiere a ayer.</p>
      ${unit('Vacaciones al año','vac',s.vacationDays,'días','numeric')}
      ${fieldGroup('Cómputo de vacaciones','vac-mode',[['naturales','Naturales'],['laborables','Laborables']],vacMode())}<p class="help">En días laborables no se descuentan fines de semana ni festivos.</p>`);
    const hol=M.holidayRegion(s);
    const holiday=pref('holidays','Festivos',esc(s.municipality||M.HOLIDAY_REGIONS[hol]),'calendar','red',`
      ${fieldGroup('Calendario de referencia','holiday-region',[['nacionales','Nacionales'],['comunitat-valenciana','C. Valenciana']],hol)}
      <p class="help">${hol==='nacionales'?'Fechas nacionales estimadas. Añade también los festivos autonómicos y locales.':'Calendario oficial de la Comunitat Valenciana para 2026 y 2027. Las demás fechas son estimadas.'}</p>
      ${field('Municipio',`<input id="set-municipality" value="${esc(s.municipality||'')}" maxlength="60" placeholder="Tu municipio">`)}
      ${localHolidayEntries().sort(([a],[b])=>a.localeCompare(b)).map(([d,n])=>`<div class="row-line"><span class="grow"><span class="title">${esc(n)}</span><span class="detail">${capFirst(fmtDate(d,{day:'numeric',month:'long',year:'numeric'}))}</span></span><button class="chip-del" data-action="del-local-holiday" data-date="${esc(d)}" aria-label="Quitar ${esc(n)}">${icon('trash')}</button></div>`).join('')}
      <div class="pair">${field('Fecha',`<input type="date" id="lh-date" value="${today()}">`)}${field('Nombre',`<input id="lh-name" maxlength="80" placeholder="Fiesta local">`)}</div>
      <button class="btn secondary" data-action="add-local-holiday">${icon('plus')}Añadir festivo</button>`);
    const payday=s.spendHorizon==='payday';
    const money=pref('money','Dinero y previsión',payday?'Hasta el próximo cobro':'Hasta el día 7 del próximo mes','wallet','green',`
      ${fieldGroup('Hasta cuándo calcular «Puedes gastar»','spend-horizon',[['month','Fin de mes + 7'],['payday','Próximo cobro']],payday?'payday':'month')}
      ${payday?field('Fecha de tu próximo cobro',`<input type="date" id="set-next-pay" value="${esc(s.nextPayDate||'')}">`):''}
      <p class="help">${payday?'Descontamos los pagos hasta la víspera de tu cobro. Después, usamos el mismo día del mes siguiente.':'Reservamos lo que vence hasta el día 7 del próximo mes, incluido, y repartimos el resto entre todos esos días.'}</p>
      ${unit('Salario de referencia','salary',s.salaryCents?(s.salaryCents/100).toFixed(2).replace('.',','):'','€/mes','decimal','Opcional')}
      <p class="help">Es solo una referencia. No se suma a tu previsión.</p>
      ${settingSwitch('bote-income','Sumar bote a ingresos','Al cobrarlo, se registra en la cuenta que elijas.',s.boteIncome)}`);
    return `<section class="card settings-card pref-card"><h2>Preferencias</h2><div class="setting-group">${time}${holiday}${money}</div><p class="help save-note">Los cambios se guardan al salir de cada campo.</p></section>`;
  }
  function backups(){
    const exported=Number(safeGet('aine-last-export')||safeGet('argent-last-export'));
    const {rows,warning}=autoBackupInfo();
    return `<section class="card settings-card backup-card" id="prefs-backups"><h2>Copias y datos</h2><div class="row-list">
      ${actionLine('export','Exportar copia',exported?'Última: '+localTime(exported):'Todos tus datos en un archivo JSON','download','blue')}
      ${actionLine('import','Importar copia','Recuperar datos desde un JSON','upload','indigo')}</div>
      <div class="setting-group">${pref('csv','Exportar CSV','Para Excel o Numbers','table','green',`<div class="btn-row"><button class="btn secondary" data-action="export-csv-movements">Movimientos</button><button class="btn secondary" data-action="export-csv-bote">Botes</button></div><p class="help">El CSV es para consultar tus registros. Para restaurarlos usa el JSON.</p>`)}
      ${pref('auto','Copias automáticas',rows.length?localTime(rows[0].at):'Sin copias todavía','history','purple',`<p class="help">Se conservan hasta tres copias en este dispositivo. También conviene guardar un JSON fuera de la app.</p>${rows.map((row,i)=>`<div class="row-line"><span class="grow"><span class="title">${i===0?'Más reciente':'Copia anterior'}</span><span class="detail">${localTime(row.at)}</span></span><button class="text-link" data-action="${['restore-auto','restore-auto-prev','restore-auto-prev2'][i]}">Restaurar</button></div>`).join('')}`)}
      </div>${warning?`<p class="help">${esc(warning)}</p>`:''}${corrupt.raw?`<button class="btn secondary" data-action="export-corrupt">Exportar texto original dañado</button><button class="btn secondary" data-action="corrupt-accept">Seguir con lo recuperado</button>`:''}
      <p class="help save-note">${cloud?'Guarda los archivos en un lugar seguro.':'Los datos se guardan en este dispositivo. Antes de borrar datos del navegador o de cambiar de dispositivo, exporta una copia.'}</p></section>`;
  }
  function info(st){
    const errors=readErrorLog().slice(-5).reverse(),history=readHistory().slice(0,8);
    const rows=(items,t,del)=>items.map(r=>`<div class="row-line"><span class="grow"><span class="title">${esc(r.message||r.label)}</span><span class="detail">${localTime(r.at)}</span></span></div>`).join('')+`<button class="btn secondary" data-action="${del}">${t}</button>`;
    return `<section class="card settings-card info-card"><h2>Acerca de Áine</h2><div class="setting-group">
    ${actionLine('help-install','Instalar en el iPhone','Añadir a la pantalla de inicio','phone','indigo')}
    ${pref('privacy','Privacidad y espacio',cloud?'Sincronización opcional':'Almacenamiento local','secure','mint',`<p class="desc">${cloud?'Con una cuenta, si no activas el cifrado, quien administra la nube puede leer tus datos.':'Esta versión no sincroniza con la nube. Tus registros se guardan en el navegador o en la app instalada.'} Los archivos exportados contienen tus cifras en texto legible. Guárdalos en un lugar seguro.</p><p id="storage-usage" class="help"></p>`)}
    ${pref('history','Historial de cambios','Últimas acciones en este dispositivo','scroll','orange',history.length?rows(history,'Borrar historial','history-clear'):'<p class="help">Todavía no se han registrado cambios.</p>')}
    ${pref('diagnostics','Diagnóstico',`${st.movements.length} movimientos · ${st.shifts.length} turnos`,'gauge','slate',`<p class="help">Versión ${APP_NAME} · ${VERSION}</p>${errors.length?`<button class="btn secondary" data-action="export-error-log">Exportar registro de errores</button>${rows(errors,'Vaciar registro','clear-error-log')}`:'<p class="desc">Sin errores registrados en este dispositivo.</p>'}`)}
    </div></section>`;
  }
  function syncOptions(){return `
    <section class="card settings-card"><h2>Cuenta y sincronización</h2>
      ${syncClient.session ? `
      <p class="desc">Sesión iniciada como <strong>${esc(syncClient.session.user.email || 'tu cuenta')}</strong>.
      Tus cambios se suben solos a Supabase; si entras en otro aparato con la misma cuenta, se descargan allí.
      Las demás cuentas no pueden verlos.</p>
      <p class="desc sync-line" aria-live="polite">${syncPill()}<span>${esc(syncStatusText())}</span></p>
      <p class="desc enc-line">${e2eState && e2eState() !== 'off'
        ? '<strong>Cifrado de extremo a extremo activado:</strong> lo de la nube va cifrado con tu frase y quien administra el proyecto no puede leerlo.'
        : '<strong>Sin cifrado de extremo a extremo:</strong> quien administra el proyecto puede leer tus datos; puedes activarlo abajo con una frase tuya.'}</p>
      <div class="backup-grid">
        <button class="btn" data-action="sync-now">Sincronizar ahora</button>
        <button class="btn secondary" data-action="sync-logout">Cerrar sesión</button>
      </div>
      <button class="btn secondary mt-10" data-action="sync-e2e">${e2eState && e2eState() === 'locked' ? 'Desbloquear el cifrado' : e2eState && e2eState() === 'on' ? 'Cifrado activado' : 'Activar cifrado de extremo a extremo'}</button>
      <details class="privacy-fold adv-fold">
        <summary>Opciones avanzadas<span class="chev" aria-hidden="true">›</span></summary>
        <p class="desc">Puedes exportar una copia abajo antes de borrar nada. Borrar tus datos de la nube no elimina tu cuenta de acceso; para eso está el segundo botón.</p>
        <button class="btn danger" data-action="sync-delete-cloud">Borrar mis datos de la nube</button>
        <button class="btn danger mt-10" data-action="sync-delete-account">Borrar mi cuenta</button>
      </details>` : `
      <p class="desc">Sin cuenta, tus datos no salen de este aparato. Con cuenta se guardan
      también en Supabase y Áine los sincroniza sola entre aparatos. Por defecto
      sin cifrado de extremo a extremo: quien administra el proyecto puede
      leerlos; puedes activarlo con una frase tuya tras entrar.</p>
      <div class="backup-grid">
        <button class="btn" data-action="sync-login">Entrar</button>
        <button class="btn secondary" data-action="sync-signup">Crear cuenta</button>
      </div>`}
    </section>
  `;}
  function renderAjustes(){
    const st=getState();
    return `${header('Ajustes')}
    <div class="two-cols settings-layout"><div class="stack">
      <section class="card account-card"><button data-action="profile" class="row-line profile-row">${avatar()}<span class="grow"><span class="title">${esc(displayName())}</span><span class="detail">${demo?'Datos de ejemplo · Cambiar perfil':'Perfil personal · Editar nombre'}</span></span>${chevron()}</button></section>
      ${appearance(st.settings)}${preferences(st.settings)}
    </div><div class="stack">${cloud?syncOptions():''}${backups()}${info(st)}<div class="app-version"><img src="icon-192.png" alt="" width="27" height="27"> ${APP_NAME}</div></div></div>`;
  }
  return {renderAjustes};
}
