import { watchDraft } from './interactions.js';
// Controles compartidos de calendario y jornada. Cada guardado reúne todos los cambios en una transacción.
import {duration, workingHours, dateTitle, shortDate, eur, glyph, chevron, withBadge} from './design.js';
import * as M from './model.js';
import { $, esc, fmtDate, capFirst, icon } from './util.js';
import { TYPE_LABEL } from './constants.js';

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createSheetsDia(ctx) {
  const { getState, toast, dispatch, openSheet, closeSheet, chainSheet, amountKeypadHTML,
    bindAmountKeypad, field, signField, accountOptions, categoryOptions, holidayName, vibrate,
    today, dayType } = ctx;
  // Plantilla de horario: el turno de ese día si lo hay
  // (previsto o trabajado, con horas); si no, el último trabajado con
  // horas hasta esa fecha —o el más reciente si todos son futuros—.
  // 09-17 queda solo como reserva sin histórico: tu horario real manda.
  function shiftTemplate(date) {
    const shifts = getState().shifts;
    const own = shifts.find(s => s.date === date && s.start && s.end);
    if (own) return own;
    const worked = shifts
      .filter(s => s.type === 'trabajado' && s.start && s.end)
      .sort((a, b) => b.date.localeCompare(a.date));
    return worked.find(s => s.date <= date) || worked[0] || null;
  }
  const watchDay=(sheet,date,field)=>watchDraft(sheet,st=>{
    const token=d=>{
      const sh=st.shifts.find(x=>x.date===d),b=st.bote.find(x=>x.date===d),expense=M.dayExpenseMovement(st,d);
      return [sh?.id,sh?.updatedAt,sh?.type,sh?.start,sh?.end,sh?.start2,sh?.end2,sh?.closed,b?.id,b?.updatedAt,b?.amountCents,b?.status,b?.note,expense?.id,expense?.amountCents,expense?.updatedAt];
    };
    return [token(date),field.value!==date?token(field.value):null,st.settings.boteIncome,st.accounts.map(a=>a.id)];
  });
  function openHoraAdjust(existing = null) {
    const bank = M.hoursBankMinutes(getState());
    openSheet(`<h2>${existing ? 'Editar ajuste de bolsa' : 'Ajustar bolsa'}</h2>
      <p class="muted">Saldo actual: <strong class="text-strong">${M.fmtHours(bank)}</strong>.
      ${bank < 0 ? 'Debes tiempo.' : bank > 0 ? 'Tiempo a tu favor.' : 'Estás a cero.'}</p>
      <div class="quick-amounts" role="group" aria-label="Atajos de horas">
        ${[[-120, '−2 h'], [-60, '−1 h'], [-30, '−30 min'], [30, '+30 min'], [60, '+1 h'], [120, '+2 h']].map(([v, l]) =>
          `<button type="button" data-hora-quick="${v}">${l}</button>`).join('')}
      </div>
      ${bank !== 0 ? `<button type="button" class="btn secondary mb-14" id="h-zero">Dejar la bolsa a cero (${M.fmtHours(-bank)})</button>` : ''}
      ${signField('Horas (+ a tu favor, − debes)', 'h-amount', `placeholder="-1" value="${existing ? String(Math.round(existing.minutes / 60 * 10000) / 10000).replace('.', ',') : ''}"`)}
      ${field('Fecha', `<input type="date" id="h-date" value="${existing?.date || today()}">`)}
      ${field('Concepto', `<input id="h-note" placeholder="Hora debida…" value="${esc(existing?.note || '')}">`)}
      <button class="btn" id="h-save">Guardar ajuste</button>
      ${existing ? '<button class="btn danger mt-10" id="h-delete">Borrar ajuste</button>' : ''}`, sheet => {
      watchDraft(sheet,st=>st.hora.find(h=>h.id===existing?.id)?.updatedAt);
      const amount = $('#h-amount', sheet);
      const markQuick = () => {
        const v = parseFloat(String(amount.value).replace(',', '.'));
        sheet.querySelectorAll('[data-hora-quick]').forEach(b =>
          b.classList.toggle('active', Number.isFinite(v) && Math.round(v * 60) === Number(b.dataset.horaQuick)));
      };
      sheet.querySelectorAll('[data-hora-quick]').forEach(b => b.onclick = () => {
        amount.value = (Number(b.dataset.horaQuick) / 60).toString().replace('.', ',');
        markQuick(); vibrate();
      });
      amount.oninput = markQuick;
      markQuick();
      const zero = $('#h-zero', sheet);
      if (zero) zero.onclick = () => {
        amount.value = String(Math.round(-bank / 60 * 10000) / 10000).replace('.', ',');
        if (!$('#h-note', sheet).value.trim()) $('#h-note', sheet).value = 'Puesta a cero';
        markQuick(); vibrate();
      };
      const hDel = $('#h-delete', sheet);
      if (hDel) hDel.onclick = () => {
        const ok=dispatch({ msg: 'Ajuste de bolsa borrado.', mutate: () => { getState().hora = getState().hora.filter(h => h.id !== existing.id); } });
        if(ok)closeSheet();
      };
      $('#h-save', sheet).onclick = () => {
        const raw = String(amount.value).trim();
        const v = /^-?\d+([.,]\d{1,4})?$/.test(raw) ? parseFloat(raw.replace(',', '.')) : NaN;
        const date = $('#h-date', sheet).value;
        if (!Number.isFinite(v) || v === 0 || Math.abs(v) > 744) { toast('Importe de horas no válido.', null, { kind: 'error' }); return; }
        if (!M.isDateStr(date)) { toast('Fecha no válida.', null, { kind: 'error' }); return; }
        const ok=dispatch({ msg: 'Bolsa ajustada.', mutate: () => {
          if (existing) Object.assign(getState().hora.find(h=>h.id===existing.id), { date, minutes: Math.round(v * 60), note: $('#h-note', sheet).value.trim() });
          else getState().hora.push({ id: M.uid(), date, minutes: Math.round(v * 60), note: $('#h-note', sheet).value.trim() });
        } });
        if(ok)closeSheet();
      };
    });
  }
  const shiftFor=d=>getState().shifts.find(s=>s.date===d);
  const tipFor=d=>getState().bote.find(b=>b.date===d);
  const workType=type=>['trabajado','previsto'].includes(type);
  const isoInput=(key,d,max='')=>`<input type="date" id="${key}" value="${d}" ${max?'max="'+max+'"':''}>`;
  const textEUR=n=>Number.isInteger(n)?(n/100).toFixed(2).replace('.',','):'';
  function saveDay(msg,mutate){
    try{if(dispatch({msg,mutate}))closeSheet();}catch(err){toast(err.message,null,{kind:'error'});}
  }
  function report(sheet,id,label){
    const el=$('#'+id,sheet);
    if(el){
      const parent=el.closest('details');if(parent)parent.open=true;
      el.setAttribute('aria-invalid','true');
      el.addEventListener('input',()=>el.removeAttribute('aria-invalid'),{once:true});
      el.scrollIntoView({block:'nearest',behavior:'instant'});
      if(!el.matches('input[type="date"],input[type="time"]'))el.focus({preventScroll:true});
    }
    toast(label,null,{kind:'error'});return false;
  }
  function timeForm(prefix,sh,tpl,empty=false){
    const mode=sh?.start?sh.shiftMode:tpl?.shiftMode;
    const split=mode==='partido';
    const pause=sh?.start?sh.breakMinutes||0:tpl?.breakMinutes||0;
    const time=(key,title,def)=>field(title,`<input type="time" id="${prefix}-${key}" value="${sh?.[key]||(!empty&&tpl?.[key])||def}">`);
    return `<div class="time-box" id="${prefix}-time-fields"><div class="field"><label>Horario</label>
    <div class="segmented" id="${prefix}-mode">
      <button type="button" class="${split?'':'active'}" data-mode="seguido">Seguido</button>
      <button type="button" class="${split?'active':''}" data-mode="partido">Partido</button>
    </div></div><div class="pair">${time('start','Inicio',empty?'':'09:00')}${time('end','Fin',empty?'':'17:00')}</div>
    <div id="${prefix}-second" ${split?'':'hidden'} class="pair">${time('start2','Segundo inicio','19:00')}${time('end2','Segundo fin','23:00')}</div>
    <div class="pair time-pair">${field('Descanso',`<select id="${prefix}-break">${[...new Set([0,15,30,45,60,90,120,pause])].sort((a,b)=>a-b).map(v=>`<option value="${v}" ${v===pause?'selected':''}>${v?v+' min':'Sin descanso'}</option>`).join('')}</select>`)}<div class="hours-preview"><span>Duración</span><output id="${prefix}-duration" aria-live="polite"></output></div></div></div>`;
  }
  function bindTimeForm(sheet,prefix){
    const q=k=>$('#'+prefix+'-'+k,sheet);
    const read=()=>{
      const mode=q('mode').querySelector('.active')?.dataset.mode||'seguido';
      return {start:q('start').value,end:q('end').value,shiftMode:mode,start2:mode==='partido'?q('start2').value:null,end2:mode==='partido'?q('end2').value:null,breakMinutes:Number(q('break').value)};
    };
    const paint=()=>{
      const values=read(),minutes=M.shiftMinutes(values);
      q('second').hidden=values.shiftMode!=='partido';
      q('duration').value=minutes?duration(minutes):'—';
      return values;
    };
    q('time-fields').addEventListener('input',paint);
    q('mode').addEventListener('click',paint);paint();
    return ()=>{
      const v=paint();
      if(!v.start||!v.end||v.start===v.end)return report(sheet,prefix+(!v.start?'-start':'-end'),'Revisa la hora de inicio y fin.');
      if(v.shiftMode==='partido'&&(!v.start2||!v.end2||v.start2===v.end2))return report(sheet,prefix+(!v.start2?'-start2':'-end2'),'Revisa el segundo tramo del turno.');
      if(!M.shiftMinutes(v))return report(sheet,prefix+'-break','El descanso debe ser más corto que el turno.');
      return v;
    };
  }
  function tipMethod(p,b,closing){
    const method=b?.method||'efectivo';
    return `<div class="field tip-switch"><div class="segmented" id="${p}-status" aria-label="Estado del bote">
      <button type="button" data-status="cobrado" class="${b?.status==='pendiente'?'':'active'}">Cobrado</button>
      <button type="button" data-status="pendiente" class="${b?.status==='pendiente'?'active':''}">Pendiente</button></div></div>
      <p class="help status-copy" id="${p}-hint" aria-live="polite"></p>
      <div class="field tip-method" id="${p}-method-field"><label>${closing?'Método del bote':'Método de cobro'}</label><div class="segmented" id="${p}-method">
      ${[['efectivo','Efectivo'],['tarjeta','Tarjeta'],['mixto','Mixto']].map(([k,t])=>`<button type="button" data-method="${k}" class="${k===method?'active':''}">${t}</button>`).join('')}</div></div>
      <div id="${p}-mixed" ${method==='mixto'?'':'hidden'}>
        ${field('Parte en efectivo (€)',`<input id="${p}-cash" inputmode="decimal" placeholder="0,00" value="${textEUR(b?.method==='mixto'?b.cashCents:null)}">`)}
        <p class="help" id="${p}-rest"></p>
      </div>`;
  }
  function bindTip(sheet,p,b,closing=false){
    const q=k=>$('#'+p+'-'+k,sheet);
    const status=()=>q('status').querySelector('.active').dataset.status;
    const method=()=>q('method').querySelector('.active').dataset.method;
    let value=b?.amountCents??0;
    const render=()=>{
      const pending=status()==='pendiente';
      if(closing){
        const title=$('#c-tip h3 span',sheet);
        title.textContent=pending?'Por cobrar':value>0?'':(b||!q('display').parentElement.classList.contains('empty-amount'))?'Sin bote':'Sin indicar';
      }
      const mixed=method()==='mixto';
      const cash=M.parseEUR(q('cash').value);
      q('hint').textContent=pending?'No cambia el saldo hasta que confirmes el cobro. Puedes dejar el importe sin indicar.':b?.status==='pendiente'?'Al guardar, el bote pasará a cobrado.':!getState().settings.boteIncome&&!b?.movementId?'El bote no se sumará al saldo.':'';
      q('hint').hidden=!q('hint').textContent;
      q('mixed').hidden=!mixed;
      q('rest').textContent=cash!=null&&cash>=0&&value>=cash?'Por tarjeta: '+M.fmtEUR(value-cash):'El resto se registrará por tarjeta.';
      if(!closing)q('save').textContent=pending?'Guardar pendiente':b?.status==='pendiente'?'Confirmar cobro':'Guardar bote';
    };
    const amount=bindAmountKeypad(sheet,p,{initialCents:b?.amountCents||0,source:'bote',onChange:n=>{
      value=n||0;
      render();
    }});
    q('cash').oninput=render;q('method').addEventListener('click',render);q('status').addEventListener('click',render);render();
    return ()=>{
      const pending=status()==='pendiente';
      const cents=amount.entered()?amount.cents():pending?0:null;
      if(!pending&&!(cents>0)){
        // El cero explícito y la ausencia de propina no crean apuntes de dinero ficticios.
        if(closing&&(!b||b.status==='cobrado'&&b.amountCents===0)&&(!amount.entered()||cents===0))return {boteCents:null};
        return report(sheet,p+'-display',b?'Para quitar un bote, bórralo desde su ficha.':'Indica el importe del bote o márcalo como pendiente.');
      }
      if(cents===null||cents<0||cents>M.LIMITS.MAX_CENTS)return report(sheet,p+'-display','Importe de bote no válido.');
      const cash=method()==='mixto'?M.parseEUR(q('cash').value):null;
      if(method()==='mixto'&&cents>0&&(cash===null||cash<0||cash>cents))return report(sheet,p+'-cash','El efectivo debe estar entre cero y el importe total.');
      return {boteCents:cents,boteStatus:status(),method:method(),cashCents:cash};
    };
  }
  function openBoteSheet(date=today()){
    const existing=tipFor(date);
    openSheet(`<h2>${existing?'Editar bote':'Apuntar bote'}</h2>
      <div class="date-line-input">${field('Fecha',isoInput('b-date',date,today()))}</div>
      <div id="b-conflict" class="form-notice" hidden></div>
      ${amountKeypadHTML('b',{compact:true})}
      ${tipMethod('b',existing)}
      ${field('Nota opcional',`<input id="b-note" value="${esc(existing?.note||'')}" maxlength="500" placeholder="Por ejemplo, turno de tarde">`)}
      <button class="btn" id="b-save">Guardar bote</button>
      ${existing?'<button class="btn danger" id="b-delete">Borrar bote</button>':''}`,sheet=>{
      const values=bindTip(sheet,'b',existing),input=$('#b-date',sheet),conflict=$('#b-conflict',sheet),save=$('#b-save',sheet);
      watchDay(sheet,date,input);
      const check=()=>{
        const d=input.value,target=shiftFor(d),other=tipFor(d);
        const blocked=!M.isDateStr(d)||d>today()||(d!==date&&other)||(target&&!workType(target.type));
        save.disabled=!!blocked;
        if(!blocked&&!(existing&&d!==date)){conflict.hidden=true;return true;}
        conflict.hidden=false;
        conflict.innerHTML=!M.isDateStr(d)?'Elige una fecha válida.':d>today()?'Aún no ha llegado ese día. Puedes añadir un turno previsto.':
          d!==date&&other?`Ya hay un bote de ${eur(other.amountCents)} el ${shortDate(d)}. No se sustituirá.<button type="button" class="text-link" id="b-open-other">Editar el existente</button>`:
          target&&!workType(target.type)?`Este día está marcado como ${TYPE_LABEL[target.type].toLowerCase()}. Cambia el turno antes de registrar un bote.`:
          `Se moverá el bote del ${shortDate(date)} al ${shortDate(d)}.`;
        const otherBtn=$('#b-open-other',sheet);if(otherBtn)otherBtn.onclick=()=>openBoteSheet(d);
        return !blocked;
      };
      input.onchange=check;check();
      save.onclick=()=>{
        if(!check())return;
        const d=input.value,v=values();if(!v)return;
        const note=$('#b-note',sheet).value.trim();
        const historical=existing?.status!=='pendiente'&&!!existing?.historical&&!existing?.movementId&&!existing?.movementIds?.length;
        if(v===true)return;
        saveDay(v.boteStatus==='pendiente'?'Bote pendiente guardado.':'Bote guardado.',()=>{
          if(existing&&d!==date)M.moveBote(getState(),date,d);
          M.upsertBote(getState(),{date:d,amountCents:v.boteCents,status:v.boteStatus,method:v.method,cashCents:v.cashCents,note},{historical});
        });
      };
      if(existing)$('#b-delete',sheet).onclick=()=>saveDay('Bote borrado.',()=>M.deleteBote(getState(),date));
    });
  }
  function openShiftSheet(date=today()){
    const sh=shiftFor(date),tpl=shiftTemplate(date);
    let type=sh?.type||(date>today()?'previsto':'trabajado');
    const repeatDays=new Set();
    openSheet(`<h2>${sh?'Editar turno o día':'Añadir turno o día'}</h2>
      <div class="date-line-input">${field('Fecha',isoInput('s-date',date))}</div>
      <div class="field"><label>Tipo de día</label><div class="chips" id="s-types">
      ${['trabajado','previsto','libre','vacaciones','baja','festivo'].map(v=>`<button class="chip ${v===type?'active':''}" data-type="${v}">${TYPE_LABEL[v]}</button>`).join('')}</div></div>
      <p class="help" id="s-info" aria-live="polite"></p>
      ${timeForm('s',sh,tpl)}
      <div class="field" id="repeat"><label>Repetir esta semana</label><div class="chips" id="s-repeat-days">
        ${['lunes','martes','miércoles','jueves','viernes','sábado','domingo'].map((name,i)=>`<button type="button" class="chip" data-repeat-day="${i}" aria-pressed="false" aria-label="${'LMXJVSD'[i]} · Repetir el ${name}">${'LMXJVSD'[i]}</button>`).join('')}
      </div><p class="help">Se omiten los días ocupados. Los turnos futuros se guardan como previstos.</p></div>
      <div id="s-conflict" class="form-notice" hidden></div>
      <button class="btn" id="s-save">Guardar turno</button>
      ${sh?'<button class="btn danger" id="s-delete">Borrar este día</button>':''}`,sheet=>{
      watchDay(sheet,date,$('#s-date',sheet));
      const time=bindTimeForm(sheet,'s'),input=$('#s-date',sheet),save=$('#s-save',sheet),conflict=$('#s-conflict',sheet);
      const paint=()=>{
        const d=input.value,hasTime=workType(type),other=shiftFor(d),b=tipFor(d);
        const future=d>today();
        sheet.querySelectorAll('[data-type]').forEach(x=>{x.classList.toggle('active',x.dataset.type===type);x.setAttribute('aria-pressed',String(x.dataset.type===type));x.disabled=future&&x.dataset.type==='trabajado'});
        $('#s-time-fields',sheet).hidden=$('#repeat',sheet).hidden=!hasTime;
        const note=$('#s-info',sheet);
        note.textContent=type==='previsto'?'No cuenta en tu bolsa hasta que confirmes el turno.':type==='trabajado'&&sh?.referenceMinutes?`La referencia de esta jornada es de ${duration(sh.referenceMinutes)}.`:'';
        note.hidden=!note.textContent;
        const moved=d!==date;
        const error=!M.isDateStr(d)?'Elige una fecha válida.':moved&&other?'Esa fecha ya tiene un registro. No se sustituirá.':moved&&sh&&(sh.closed||tipFor(date)||M.dayExpenseMovement(getState(),date))?'No se puede mover una jornada cerrada o con bote.':b&&type!=='trabajado'?'Este día tiene un bote. Para cambiar de tipo, quita antes el bote desde su ficha.':type==='trabajado'&&future?'Los turnos futuros deben ser previstos.':'';
        save.disabled=!!error;
        save.textContent=sh&&moved?'Mover al '+(M.isDateStr(d)?shortDate(d):'día elegido'):hasTime?'Guardar turno':'Guardar día';
        const willErase=sh?.type==='trabajado'&&type!=='trabajado'&&sh.start;
        conflict.textContent=error||(willErase?'Al cambiar este día se quitarán de la bolsa las horas de la jornada trabajada.':'');
        conflict.hidden=!conflict.textContent;
        if(error&&moved&&other){const button=document.createElement('button');button.className='text-link';button.textContent='Editar el día de destino';button.onclick=()=>openShiftSheet(d);conflict.append(button);}
        if(error&&!moved&&b){const button=document.createElement('button');button.className='text-link';button.textContent='Revisar el bote';button.onclick=()=>openBoteSheet(d);conflict.append(button);}
        const del=$('#s-delete',sheet);if(del)del.hidden=moved;
        return !error;
      };
      input.onchange=()=>{if(input.value>today()&&type==='trabajado')type='previsto';paint()};
      sheet.querySelectorAll('[data-type]').forEach(x=>x.onclick=()=>{type=x.dataset.type;paint()});
      sheet.querySelectorAll('[data-repeat-day]').forEach(c=>c.onclick=()=>{const i=Number(c.dataset.repeatDay);if(repeatDays.has(i))repeatDays.delete(i);else repeatDays.add(i);c.classList.toggle('active',repeatDays.has(i));c.setAttribute('aria-pressed',String(repeatDays.has(i)));});
      paint();
      save.onclick=()=>{
        if(!paint())return;
        const d=input.value,withTime=workType(type);
        const values=withTime?time():{start:null,end:null,breakMinutes:0,start2:null,end2:null,shiftMode:'seguido'};
        if(!values||typeof values!=='object')return;
        const shift={...(sh||{}),id:sh?.id||M.uid(),date:d,type,...values,previousType:null,convertedFromPrevisto:false,confirmedFromPrevisto:type==='trabajado'&&(sh?.type==='previsto'||!!sh?.confirmedFromPrevisto),auto:false,note:sh?.note||'',closed:!!sh?.closed&&d===date&&type===sh.type};
        if(d!==date||type!=='trabajado')delete shift.referenceMinutes;
        saveDay('Día guardado.',()=>{
          const st=getState();if(sh)st.shifts=st.shifts.filter(x=>x.date!==date);
          st.shifts.push(shift);
          if(withTime){
            const monday=M.addDays(d,-((new Date(d+'T12:00:00').getDay()+6)%7));
            for(const i of repeatDays){
              const rd=M.addDays(monday,i);if(rd===d||rd===date||!M.isDateStr(rd)||shiftFor(rd)||tipFor(rd))continue;
              st.shifts.push({id:M.uid(),date:rd,type:rd>today()?'previsto':type,.../** @type {object} */ (values),auto:false,closed:false,note:''});
            }
          }
        });
      };
      if(sh)$('#s-delete',sheet).onclick=()=>{
        if(tipFor(date))return report(sheet,'s-types','No se puede borrar un día con bote. Revisa primero el bote.');
        saveDay('Turno borrado.',()=>{getState().shifts=getState().shifts.filter(s=>s.date!==date);});
      };
    });
  }
  // Cambiar la fecha de un cierre significa abrir otro registro, nunca copiar valores al destino.
  function openCloseDay(date=today(),switched=false){
    if(date>today()){toast('Solo puedes cerrar hoy o un día anterior.',null,{kind:'error'});return;}
    const sh=shiftFor(date),b=tipFor(date),expense=M.dayExpenseMovement(getState(),date);
    const hasTime=!!sh?.start&&!!sh?.end;
    const worked=sh?workType(sh.type):null;
    const knownOther=sh&&['baja','vacaciones','festivo'].includes(sh.type);
    const word=knownOther?TYPE_LABEL[sh.type]:'No trabajé';
    const workLabel=hasTime?workingHours(sh)+' · '+duration(M.shiftMinutes(sh)):'Indicar horario';
    const billing=expense?`Gasto · ${eur(expense.amountCents)}`:'Añadir gasto';
    openSheet(`<h2>${sh?.closed?'Revisar cierre':'Cerrar el día'}</h2>
      <div class="date-line-input">${field('Fecha',isoInput('c-date',date,today()))}</div>
      <div id="c-change" class="form-notice" hidden></div>
      ${switched?`<p class="help status-copy">Se han cargado los datos del ${shortDate(date)}. No se ha modificado el día anterior.</p>`:date===today()&&date!==M.todayStr()?`<p class="help status-copy">Según tu hora de cambio de día, tu jornada corresponde al ${shortDate(date)}.</p>`:''}
      <div class="field work-decision"><div class="segmented" id="c-worked" aria-label="¿Has trabajado?">
      <button type="button" data-work="yes" ${knownOther?'disabled':''} class="${worked?'active':''}">Trabajé</button><button type="button" data-work="no" class="${worked===false?'active':''}">${word}</button></div></div>
      <p class="help status-copy" id="c-choose">Para cerrar el día, indica si trabajaste.</p>
      <details class="close-details" id="c-shift-fields" ${!hasTime?'open':''}>
        <summary><span class="inline-title">${icon('clock')}<span id="c-shift-label">${workLabel}</span></span>${chevron()}</summary>
        ${timeForm('c',sh,null,!hasTime)}
      </details>
      <div id="c-tip"><h3 class="inline-subtitle">Bote <span>${b?'':'Opcional'}</span></h3>
        ${tipMethod('c',b,true)}
        ${amountKeypadHTML('c',{compact:true})}
      </div>
      <details class="close-details" id="c-expense-details">
      <summary><span class="inline-title">${icon('receipt')}<span id="c-cost-label">${billing}</span></span>${chevron()}</summary>
      <div id="c-expense-fields">
        ${field('Gasto del día (€)',`<input id="c-expense" inputmode="decimal" placeholder="0,00" value="${textEUR(expense?.amountCents)}">`)}
        <div class="pair">${field('Categoría',`<select id="c-expense-cat">${categoryOptions(expense?.category||'Otros','gasto')}</select>`)}
        ${field('Cuenta',`<select id="c-expense-account">${accountOptions(expense?.accountId||M.cashAccount(getState()).id)}</select>`)}</div>
      </div>${expense?'<button type="button" id="clear-expense" class="text-link text-danger">Quitar este gasto</button>':''}</details>
      <button class="btn" id="c-save">${sh?.closed?'Guardar cambios':'Cerrar el día'}</button>`,sheet=>{
      const time=bindTimeForm(sheet,'c'),values=bindTip(sheet,'c',b,true);
      const save=$('#c-save',sheet),input=$('#c-date',sheet),cost=$('#c-expense',sheet),switchBox=$('#c-change',sheet);
      watchDay(sheet,date,input);
      let dirty=false,clear=false;
      const dayStatus=()=>$('#c-worked .active',sheet)?.dataset.work;
      const refresh=()=>{
        const yes=dayStatus()==='yes',unknown=!dayStatus();
        $('#c-choose',sheet).hidden=!unknown;
        $('#c-shift-fields',sheet).hidden=!yes;
        $('#c-tip',sheet).hidden=!yes;
        save.disabled=unknown||input.value!==date||!yes&&!!b;
      };
      refresh();
      $('#c-worked',sheet).addEventListener('click',()=>{
        refresh();
        if(dayStatus()==='no'&&b)report(sheet,'c-worked','Ya hay un bote registrado. Revísalo antes de marcar el día como libre.');
      });
      $('#c-shift-fields',sheet).addEventListener('toggle',()=>{
        if($('#c-shift-fields',sheet).open||!dayStatus()||dayStatus()==='no')return;
        const start=$('#c-start',sheet).value,end=$('#c-end',sheet).value;
        if(!start||!end)return;
        const val=time();if(val)$('#c-shift-label',sheet).textContent=workingHours(val)+' · '+duration(M.shiftMinutes(val));
      });
      const expenseLabel=()=>{
        const n=M.parseEUR(cost.value);
        $('#c-cost-label',sheet).textContent=clear?'Se quitará el gasto':n>0?'Gasto · '+M.fmtEUR(n):cost.value?'Revisar gasto':billing;
      };
      cost.oninput=expenseLabel;
      if(expense)$('#clear-expense',sheet).onclick=e=>{
        clear=!clear;$('#c-expense-fields',sheet).hidden=clear;
        e.currentTarget.textContent=clear?'Conservar este gasto':'Quitar este gasto';e.currentTarget.classList.toggle('text-danger',!clear);expenseLabel();
      };
      sheet.addEventListener('input',e=>{if(e.target!==input)dirty=true});
      sheet.addEventListener('keydown',e=>{if(!e.target.matches('input,select')&&/^(?:[0-9,.]|Backspace)$/.test(e.key))dirty=true});
      sheet.addEventListener('click',e=>{if(e.target.closest('[data-mode],[data-status],[data-method],[data-key],[data-quick],[data-work],#clear-expense'))dirty=true;});
      input.addEventListener('input',refresh);
      input.onchange=()=>{
        const d=input.value;
        if(d===date){switchBox.hidden=true;refresh();return;}
        save.disabled=true;
        if(!M.isDateStr(d)||d>today()){switchBox.hidden=false;switchBox.textContent='Elige hoy o una fecha anterior.';return;}
        if(!dirty){openCloseDay(d,true);return;}
        switchBox.hidden=false;switchBox.innerHTML=`Se descartarán los cambios sin guardar del ${shortDate(date)}. ¿Cargar el ${shortDate(d)}?<div class="btn-row"><button class="btn secondary" id="c-stay">Cancelar</button><button class="btn" id="c-load">Cambiar día</button></div>`;
        $('#c-stay',sheet).onclick=()=>{input.value=date;switchBox.hidden=true;refresh()};
        $('#c-load',sheet).onclick=()=>openCloseDay(d,true);
      };
      save.onclick=()=>{
        if(!dayStatus()||input.value!==date||date>today())return report(sheet,'c-date','Revisa la fecha y la jornada.');
        const yes=dayStatus()==='yes';
        if(!yes&&b)return report(sheet,'c-worked','Hay un bote registrado. Revísalo antes de cambiar el turno.');
        const schedule=yes?time():{};if(!schedule)return;
        const tip=yes?values():{};if(!tip)return;
        const raw=cost.value.trim(),expenseCents=clear||!raw?null:M.parseEUR(raw);
        if(!clear&&raw&&!(expenseCents>0))return report(sheet,'c-expense','Usa un importe positivo y un máximo de dos decimales. No se ha guardado nada.');
        if(!clear&&!raw&&expense)return report(sheet,'c-expense','Para eliminar un gasto, pulsa «Quitar este gasto».');
        const data={date,worked:yes,...schedule,...tip,expenseCents,expenseCategory:$('#c-expense-cat',sheet).value,expenseAccountId:$('#c-expense-account',sheet).value,clearExpense:clear};
        saveDay(tip.boteStatus==='pendiente'?'Día cerrado. El bote queda pendiente.':'Día cerrado.',()=>M.closeDay(getState(),data));
      };
    });
  }
  function openDaySheet(date){
    const sh=shiftFor(date),b=tipFor(date),type=dayType(date),cost=M.dayExpenseMovement(getState(),date);
    const holiday=holidayName(date),future=date>today();
    const detail=[workingHours(sh)?`${workingHours(sh)} · ${duration(M.shiftMinutes(sh))}${sh.breakMinutes?' · Pausa de '+sh.breakMinutes+' min':''}`:'',
      !future&&sh?.type==='trabajado'&&sh.start?'Bolsa '+M.fmtHours(M.shiftImpact(getState(),sh)):'',
      b?`Bote ${eur(b.amountCents)} · ${b.status==='pendiente'?'Pendiente de cobrar':({efectivo:'Efectivo',tarjeta:'Tarjeta',mixto:'Mixto'})[b.method||'efectivo']}${b.note?' · '+esc(b.note):''}`:'',
      cost?`Gasto del día · ${eur(cost.amountCents)}`:'',holiday?`Festivo: ${esc(holiday)}`:'',sh?.note?esc(sh.note):''].filter(Boolean).join('<br>');
    const row=(id,name,sym,color)=>`<button type="button" class="row-line" id="d-${id}">${withBadge(name,'',sym,color)}${chevron()}</button>`;
    openSheet(`<h2>${dateTitle(date)}${date.slice(0,4)!==today().slice(0,4)?' de '+date.slice(0,4):''}</h2>
      <div class="day-block ${type||''}"><div class="db-type">${type?TYPE_LABEL[type]:'Sin turno'}${sh?.closed?' · Día cerrado':date===today()?' · Hoy':''}</div><div class="db-detail">${detail}</div></div>
      <div class="day-nav"><button class="btn secondary" id="d-prev" aria-label="Anterior · Día anterior">${icon('chevL')}Anterior</button><button class="btn secondary" id="d-next" aria-label="Siguiente · Día siguiente">Siguiente${icon('chevR')}</button></div>
      ${sh?.type==='previsto'&&!future?'<button class="btn" id="d-confirm">Confirmar turno trabajado</button>':''}
      <div class="row-list">${row('shift',sh?'Editar turno o día':'Añadir turno o día','calendar','purple')}${!future&&(!sh||workType(sh.type))?row('bote',b?'Editar bote':'Apuntar bote','coins','orange'):''}${!future?row('close',sh?.closed?'Revisar cierre':'Cerrar el día','night','blue'):''}</div>`,sheet=>{
      const bind=(id,fn)=>{const btn=$('#d-'+id,sheet);if(btn)btn.onclick=fn};
      bind('shift',()=>openShiftSheet(date));bind('bote',()=>openBoteSheet(date));bind('close',()=>openCloseDay(date));
      for(const [id,step] of [['prev',-1],['next',1]]){
        const d=M.addDays(date,step);if(M.isDateStr(d))bind(id,()=>openDaySheet(d));else $('#d-'+id,sheet).disabled=true;
      }
      bind('confirm',()=>{if(!sh?.start||!sh?.end)return openShiftSheet(date);saveDay('Turno confirmado.',()=>M.confirmShift(getState(),date));});
    });
  }
  function openContextMenu(title, items) {
    openSheet(`<div class="context-menu">
        <div class="muted small context-title">${esc(title)}</div>
        ${items.map((it, i) => `<button class="menu-item" data-ctx="${i}">
          <span class="ico${it.danger ? ' text-danger' : ''}">${icon(it.ico)}</span><span class="grow${it.danger ? ' text-danger' : ''}">${esc(it.label)}</span></button>`).join('')}
      </div>
      <button class="context-cancel" data-ctx-cancel>Cancelar</button>`, sheet => {
      sheet.querySelectorAll('[data-ctx]').forEach(b => b.onclick = () => {
        const fn = items[Number(b.dataset.ctx)].fn;
        chainSheet(fn);
      });
      $('[data-ctx-cancel]', sheet).onclick = () => closeSheet();
    }, { context: true, label: title });
  }
  function openDayContext(date) {
    const bote = getState().bote.find(b => b.date === date);
    openContextMenu(capFirst(fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' })), [
      { ico: 'calendar', label: 'Ver el día', fn: () => openDaySheet(date) },
      ...(date<=today()&&(!shiftFor(date)||workType(shiftFor(date).type))?[{ ico: 'coins', label: bote ? 'Editar bote' : 'Apuntar bote', fn: () => openBoteSheet(date) }]:[]),
      { ico: 'clock', label: 'Editar turno o día', fn: () => openShiftSheet(date) },
      ...(date<=today()?[{ ico: 'night', label: shiftFor(date)?.closed?'Revisar cierre':'Cerrar el día', fn: () => openCloseDay(date) }]:[]),
    ]);
  }
  return { openHoraAdjust, openBoteSheet, openShiftSheet, openCloseDay, openDaySheet, openContextMenu, openDayContext };
}
