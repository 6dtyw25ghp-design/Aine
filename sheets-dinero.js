import { watchDraft } from './interactions.js';
// Hojas de dinero (movimientos, pagos, cuentas y categorías), extraída de app.js
// sin cambio de comportamiento. Factory con
// contexto inyectado: el estado se pide siempre fresco con
// getState() y la navegación con getters/setters, nunca se captura
// el objeto (deshacer, importar y la descarga de sync reasignan el
// estado entero en app.js). Las mutaciones con deshacer pasan por
// dispatch({ msg, mutate }) (Paso 10).
import * as M from './model.js';
import { $, esc, fmtDate, announce, icon } from './util.js';

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createSheetsDinero(ctx) {
  const { getState, toast, dispatch, openSheet, closeSheet, openSheetAfterClose, amountKeypadHTML,
    bindAmountKeypad, field, signField, accountOptions, categoryOptions, renameCategoryEverywhere,
    deleteCategoryReassignEverywhere, recurringStart, today, getFinMonth, openBoteSheet,
    openContextMenu } = ctx;
  const accountsOf=st=>st.accounts.map(a=>[a.id,a.type,a.name]);
  // Los campos de la hoja no se reconstruyen con los de otra pestaña.
  // Si cambia su registro fuente se ocultan las acciones hasta resolverlo.
  const watchPayment=(sheet,kind,existing)=>watchDraft(sheet,st=>{
    const row=existing&&st[kind].find(r=>r.id===existing.id);
    return [accountsOf(st),row?.updatedAt,row?.id,row?.name,row?.amountCents,row?.paidMovementId,row?.paidPeriods];
  });
  function openTransferSheet() {
    const [first, second] = getState().accounts;
    openSheet(`<h2>Mover dinero</h2>
      ${field('Desde', `<select id="t-from">${accountOptions(first?.id)}</select>`)}
      ${field('Hasta', `<select id="t-to">${accountOptions(second?.id || first?.id)}</select>`)}
      ${field('Importe (€)', `<input id="t-amount" inputmode="decimal" placeholder="0,00">`)}
      ${field('Fecha', `<input type="date" id="t-date" max="${today()}" value="${today()}">`)}
      <button class="btn" id="t-save">Mover</button>`, sheet => {
      watchDraft(sheet,accountsOf);
      $('#t-save', sheet).onclick = () => {
        const from = $('#t-from', sheet).value, to = $('#t-to', sheet).value;
        const cents = M.parseEUR($('#t-amount', sheet).value);
        const date = $('#t-date', sheet).value;
        if (date>today()){toast('Una transferencia real no puede tener fecha futura.',null,{kind:'error'});return;}
        if (from === to) { toast('Elige dos cuentas distintas.', null, { kind: 'error' }); return; }
        if (!M.isDateStr(date) || !(cents > 0)) { toast('Revisa la fecha y el importe.', null, { kind: 'error' }); return; }
        const nameOf = id => getState().accounts.find(a => a.id === id)?.name || '';
        const ok=dispatch({ msg: 'Dinero movido.', mutate: () => {
          const linkId = M.uid();
          getState().movements.push(
            { id: M.uid(), date, kind: 'gasto', amountCents: cents, accountId: from, category: 'Transferencia', note: `Transferencia a ${nameOf(to)}`, link: { type: 'transfer', id: linkId } },
            { id: M.uid(), date, kind: 'ingreso', amountCents: cents, accountId: to, category: 'Transferencia', note: `Transferencia de ${nameOf(from)}`, link: { type: 'transfer', id: linkId } },
          );
        } });
        if(ok)closeSheet();
      };
    });
  }
  function openAddAccount() {
    let type = 'tarjeta';
    let exclude = false;
    openSheet(`<h2>Otra cuenta</h2>
      ${field('Nombre', `<input id="ac-name" maxlength="80" placeholder="Tarjeta de ahorro, otra tarjeta…">`)}
      <div class="field"><label>Tipo</label><div class="segmented m-0" id="ac-type">
        ${[['tarjeta', 'Tarjeta'], ['otra', 'Otra']].map(([v, l]) =>
          `<button type="button" data-ac-type="${v}" class="${type === v ? 'active' : ''}">${l}</button>`).join('')}
      </div></div>
      ${field('Saldo de hoy (€)', `<input id="ac-amount" inputmode="decimal" placeholder="0,00">`)}
      <div class="row plain"><span class="grow"><span class="title lg">No contar en «puedes gastar»</span>
        <span class="detail lg">Útil para ahorro o dinero que no quieres tocar</span></span>
        <button type="button" class="switch" id="ac-exclude" role="switch" aria-label="No contar en «puedes gastar»" aria-checked="false"></button></div>
      <button class="btn" id="ac-save">Añadir cuenta</button>`, sheet => {
      $('#ac-exclude', sheet).onclick = e => { exclude = !exclude;
        e.currentTarget.classList.toggle('on', exclude);
        e.currentTarget.setAttribute('aria-checked', String(exclude)); };
      sheet.querySelectorAll('[data-ac-type]').forEach(b => b.onclick = () => {
        type = b.dataset.acType;
        sheet.querySelectorAll('[data-ac-type]').forEach(x => x.classList.toggle('active', x === b));
      });
      $('#ac-save', sheet).onclick = () => {
        const name = $('#ac-name', sheet).value.trim();
        const cents = M.parseEUR($('#ac-amount', sheet).value);
        if(cents===null&&$('#ac-amount',sheet).value.trim()){toast('Revisa el saldo. Usa como máximo dos decimales.',null,{kind:'error'});return;}
        if (!name) { toast('Ponle un nombre a la cuenta.', null, { kind: 'error' }); return; }
        if (getState().accounts.some(a => M.normalizeText(a.name) === M.normalizeText(name))) {
          toast('Ya tienes una cuenta con ese nombre.', null, { kind: 'error' }); return;
        }
        const ok=dispatch({ msg: 'Cuenta añadida.', mutate: () => getState().accounts.push({
          id: M.uid(), name, type,
          openingCents: cents || 0, openingDate: cents === null ? null : today(),
          openingBaselineCents: 0, confirmed: cents !== null,
          ...(exclude ? { excludeFromSpendable: true } : {}),
        }) });
        if(ok)closeSheet();
      };
    });
  }
  function openMovementContext(id) {
    const m = getState().movements.find(x => x.id === id);
    if (!m) return;
    openContextMenu(m.note || m.category, [
      { ico: 'wallet', label: 'Editar movimiento', fn: () => openMovementSheet(m) },
      { ico: 'trash', label: 'Borrar movimiento', danger: true, fn: () => deleteMovement(id) },
    ]);
  }
  function deleteMovement(id) {
    const target = getState().movements.find(x => x.id === id);
    if (!target) return;
    dispatch({ msg: 'Movimiento borrado.', mutate: () => {
      // Borrar una pata de transferencia borra las dos; el movimiento del bote borra el bote.
      if (target?.link?.type === 'transfer') {
        getState().movements = getState().movements.filter(x => !(x.link?.type === 'transfer' && x.link.id === target.link.id));
        return;
      }
      if (target?.link?.type === 'bote') {
        const b = getState().bote.find(x => x.movementId === id || x.movementIds?.includes(id));
        if (b) { M.deleteBote(getState(), b.date); return; }
      }
      getState().movements = getState().movements.filter(x => x.id !== id);
      for (const b of getState().bote) { if (b.movementId === id) b.movementId = null; if (b.movementIds) b.movementIds = b.movementIds.filter(x => x !== id); }
      for (const r of getState().recurring) for (const k in r.paidPeriods) if (r.paidPeriods[k] === id) delete r.paidPeriods[k];
      for (const p of getState().scheduled) if (p.paidMovementId === id) p.paidMovementId = null;
    } });
  }
  function openMovementSheet(existing = null, presetKind = 'gasto') {
    // El movimiento del bote se edita desde su hoja, para que nunca se desincronicen.
    if (existing?.link?.type === 'bote') { openBoteSheet(existing.date); return; }
    const fallbackCategory = kind=>kind==='ingreso'?'Otros ingresos':'Otros';
    const m = existing || { date: today(), kind: presetKind, amountCents: 0, accountId: M.bankAccount(getState()).id, category: fallbackCategory(presetKind), note: '' };
    const scheduledDate = d=>M.isDateStr(d)&&d>today();
    const canSchedule=!existing||(!m.link&&m.origin!=='cierre-dia');
    let kind = m.kind;
    openSheet(`<h2>${existing ? 'Editar movimiento' : 'Nuevo movimiento'}</h2>
      <div class="segmented"><button type="button" data-kind="gasto" class="${kind === 'gasto' ? 'active' : ''}">Gasto</button>
        <button type="button" data-kind="ingreso" class="${kind === 'ingreso' ? 'active' : ''}">Ingreso</button></div>
      ${amountKeypadHTML('m', { compact: true })}
      <div class="pair">
        ${field('Cuenta', `<select id="m-account">${accountOptions(m.accountId)}</select>`)}
        ${field('Categoría', `<select id="m-category">${categoryOptions(m.category, kind)}</select>`)}
      </div>
      ${field('Concepto', `<input id="m-note" value="${esc(m.note)}" maxlength="500" placeholder="${kind==='ingreso'?'Por ejemplo, nómina':'Por ejemplo, supermercado'}">`)}
      <div class="date-line-input">${field('Fecha', `<input type="date" id="m-date" ${canSchedule?'':'max="'+today()+'"'} value="${m.date}">`)}</div>
      <p class="help status-copy" id="m-opening-warn" role="status" hidden></p>
      <p class="form-notice" id="m-future" hidden role="status"></p>
      <button class="btn" id="m-save">Guardar</button>
      ${existing ? '<button class="btn danger mt-10" id="m-delete">Borrar movimiento</button>' : ''}`, sheet => {
      const getRow=st=>existing?st.movements.find(x=>x.id===m.id):null;
      watchDraft(sheet,st=>{
        const x=getRow(st);
        return [accountsOf(st),x&&[x.id,x.amountCents,x.note,x.date,x.kind,x.accountId,x.category,x.link?.type,x.link?.id]];
      },{
        message:st=>{
          const row=getRow(st);
          return row?`Otra pestaña ha guardado «${(row.note||row.category).slice(0,65)}» · ${M.fmtEUR(row.amountCents)}. Usar tu versión no lo sustituye hasta que pulses Guardar.`:existing?'Este movimiento se ha borrado en otra pestaña. Puedes copiar tu texto antes de salir.':'Las cuentas han cambiado. Abre de nuevo el formulario antes de guardar.';
        },
        allow:st=>{const row=getRow(st);return !!row&&!row.link&&!m.link&&st.accounts.some(a=>a.id===$('#m-account',sheet).value);},
        reload:st=>getRow(st)?openMovementSheet(getRow(st)):closeSheet(),
      });
      // Aviso de saldo fijado: fecha anterior o igual al corte.
      let amount = null; // bindAmountKeypad avisa antes de devolver (importe vacío)
      const paintOpeningWarn = cents => {
        const box = $('#m-opening-warn', sheet);
        if (!box) return;
        const next=$('#m-date',sheet).value;
        const future=scheduledDate(next);
        const nextMsg=$('#m-future',sheet),btn=$('#m-save',sheet);
        btn.textContent=future&&canSchedule?(kind==='ingreso'?'Programar ingreso':'Programar gasto'):existing?'Guardar cambios':kind==='ingreso'?'Guardar ingreso':'Guardar gasto';
        btn.disabled=future&&!canSchedule;
        nextMsg.hidden=!future;
        if(future){
          box.hidden=true;
          nextMsg.textContent=canSchedule?(existing?'Se quitará del saldo actual y quedará pendiente. ':'No cambia tu saldo actual. ')+(kind==='ingreso'?'Verás el ingreso pendiente en Pagos.':'Se reservará en «Puedes gastar» si vence dentro del periodo.'):'Este movimiento está enlazado. Elige una fecha de hoy o anterior.';
          return;
        }
        const warn = M.openingBalanceWarning(getState(), {
          accountId: $('#m-account', sheet)?.value || m.accountId,
          date: $('#m-date', sheet)?.value || m.date, kind,
          amountCents: cents ?? amount?.cents() ?? m.amountCents });
        const yaEstaba = existing && warn &&
          existing.date <= warn.openingDate &&
          String(existing.accountId) === String(warn.accountId);
        box.hidden = !warn || !!yaEstaba;
        if (warn && !yaEstaba)
          box.textContent = `Ojo: el saldo fijado de ${warn.accountName} (${fmtDate(warn.openingDate)}) ${warn.text}.`;
      };
      amount = bindAmountKeypad(sheet, 'm', { initialCents: existing ? m.amountCents : 0,
        source: kind, onChange: paintOpeningWarn });
      paintOpeningWarn();
      $('#m-date', sheet).addEventListener('change', () => paintOpeningWarn());
      $('#m-account', sheet).addEventListener('change', () => paintOpeningWarn());
      sheet.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => {
        kind = b.dataset.kind;
        sheet.querySelectorAll('[data-kind]').forEach(x => x.classList.toggle('active', x === b));
        amount.setSource(kind); // rápidos aprendidos de ese tipo
        const catSel = $('#m-category', sheet);
        if (catSel) catSel.innerHTML = categoryOptions(kind===m.kind?m.category:fallbackCategory(kind), kind);
        $('#m-note',sheet).placeholder=kind==='ingreso'?'Por ejemplo, nómina':'Por ejemplo, supermercado';
        paintOpeningWarn();
      });
      const delBtn = $('#m-delete', sheet);
      if (delBtn) delBtn.onclick = () => { deleteMovement(existing.id); closeSheet(); };
      $('#m-save', sheet).onclick = () => {
        const cents = amount.cents();
        const date = $('#m-date', sheet).value;
        if (!M.isDateStr(date) || !(cents > 0)) { toast('Revisa la fecha y el importe.', null, { kind: 'error' }); return; }
        if(!getState().accounts.some(a=>a.id===$('#m-account',sheet).value)){
          toast('La cuenta ya no está disponible.',null,{kind:'error'});return;
        }
        if(existing){
          existing=getRow(getState());
          if(!existing){toast('El movimiento se ha eliminado.',null,{kind:'error'});return;}
        }
        const linkType = existing?.link?.type;
        if (linkType && kind !== existing.kind) {
          toast('Ese movimiento está enlazado a un pago o transferencia: no puede cambiar de gasto a ingreso.', null, { kind: 'error' }); return;
        }
        if (linkType === 'transfer' && $('#m-account', sheet).value !== existing.accountId) {
          toast('Para cambiar la cuenta, borra la transferencia y créala de nuevo.', null, { kind: 'error' }); return;
        }
        if(scheduledDate(date)){
          if(!canSchedule){toast('Elige una fecha de hoy o anterior.',null,{kind:'error'});return;}
          const category=$('#m-category',sheet).value, concept=$('#m-note',sheet).value.trim()||category;
          if(concept.length>80){toast('El concepto programado admite hasta 80 caracteres.',null,{kind:'error'});return;}
          const ok=dispatch({msg:kind==='ingreso'?'Ingreso programado en Pagos.':'Gasto programado en Pagos.',mutate:()=>{
            const st=getState();
            if(existing)st.movements=st.movements.filter(x=>x.id!==m.id);
            st.scheduled.push({id:M.uid(),date,kind,amountCents:cents,accountId:$('#m-account',sheet).value,category,name:concept,paidMovementId:null});
          }});
          if(ok)closeSheet();return;
        }
        const ok=dispatch({ msg: 'Movimiento guardado.', mutate: () => {
          const data = { date, kind, amountCents: cents, accountId: $('#m-account', sheet).value, category: $('#m-category', sheet).value, note: $('#m-note', sheet).value.trim() };
          if (existing) {
            Object.assign(existing, data);
            if (linkType === 'transfer') {
              // Las dos patas siempre iguales: editar una edita la otra.
              for (const leg of getState().movements)
                if (leg !== existing && leg.link?.type === 'transfer' && leg.link.id === existing.link.id) {
                  leg.amountCents = cents; leg.date = date;
                }
            }
            if (linkType === 'scheduled') {
              // Editar el apunte cambia la fecha real, no el vencimiento previsto.
              const pay = getState().scheduled.find(x => x.id === existing.link.id);
              if (pay) Object.assign(pay, { amountCents: cents,
                accountId: data.accountId, category: data.category, name: data.note || pay.name });
            }
          } else getState().movements.push({ id: M.uid(), ...data, origin: 'manual', link: null });
        } });
        if(ok)closeSheet();
      };
    });
  }
  function openRecurringSheet(existing = null) {
    const r = existing || { name: '', amountCents: 0, day: 1, kind: 'gasto', accountId: M.bankAccount(getState()).id, category: 'Otros', endDate: null, everyMonths: 1, anchorPeriod: getFinMonth() };
    let kind = r.kind || 'gasto';
    openSheet(`<h2>${existing ? 'Editar pago fijo' : 'Pago fijo'}</h2>
      <div class="segmented"><button type="button" data-rkind="gasto" class="${kind === 'gasto' ? 'active' : ''}">Gasto</button>
        <button type="button" data-rkind="ingreso" class="${kind === 'ingreso' ? 'active' : ''}">Ingreso</button></div>
      ${field('Nombre', `<input id="r-name" maxlength="80" value="${esc(r.name)}" placeholder="Coche, dentista…">`)}
      ${field('Importe (€)', `<input id="r-amount" inputmode="decimal" value="${existing ? (r.amountCents / 100).toFixed(2).replace('.', ',') : ''}">`)}
      <div class="row plain"><span class="grow"><span class="title lg">Último día del mes</span>
        <span class="detail lg">28 o 29 en febrero, 30 o 31 según el mes</span></span>
        <button type="button" class="switch ${r.lastDay ? 'on' : ''}" id="r-lastday" role="switch" aria-label="Último día del mes" aria-checked="${!!r.lastDay}"></button></div>
      <div class="grid2">
        ${field('Día del mes', `<input id="r-day" inputmode="numeric" min="1" max="31" value="${r.day}" ${r.lastDay ? 'disabled' : ''}>`)}
        ${field('Frecuencia', `<select id="r-every">${[[1, 'Cada mes'], [2, 'Cada 2 meses'], [3, 'Cada 3 meses'], [6, 'Cada 6 meses'], [12, 'Cada año']].map(([v, l]) =>
          `<option value="${v}" ${Number(r.everyMonths || 1) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      </div>
      ${field('Primer mes', `<input type="month" id="r-anchor" value="${esc(r.anchorPeriod || recurringStart(r))}">`)}
      ${field('Cuenta', `<select id="r-account">${accountOptions(r.accountId)}</select>`)}
      ${field('Categoría', `<select id="r-category">${categoryOptions(r.category, kind)}</select>`)}
      ${field('Último pago (opcional)', `<input type="date" id="r-end" value="${r.endDate || ''}">`)}
      <button class="btn" id="r-save">Guardar</button>
      ${existing ? '<button class="btn danger mt-10" id="r-delete">Borrar pago fijo</button>' : ''}`, sheet => {
      watchPayment(sheet,'recurring',existing);
      sheet.querySelectorAll('[data-rkind]').forEach(b => b.onclick = () => {
        kind = b.dataset.rkind;
        sheet.querySelectorAll('[data-rkind]').forEach(x => x.classList.toggle('active', x === b));
        $('#r-category', sheet).innerHTML = categoryOptions(kind===r.kind?r.category:(kind==='ingreso'?'Otros ingresos':'Otros'),kind);
      });
      let lastDay = !!r.lastDay;
      $('#r-lastday', sheet).onclick = e => {
        lastDay = !lastDay;
        e.currentTarget.classList.toggle('on', lastDay);
        e.currentTarget.setAttribute('aria-checked', String(lastDay));
        $('#r-day', sheet).disabled = lastDay;
      };
      const del = $('#r-delete', sheet);
      if (del) del.onclick = () => confirmDeletePayment('recurring', existing.id, existing.name);
      $('#r-save', sheet).onclick = () => {
        const cents = M.parseEUR($('#r-amount', sheet).value);
        const rawDay=$('#r-day',sheet).value.trim();
        const day=lastDay?31:Number(rawDay);
        if(!lastDay&&(!/^\d{1,2}$/.test(rawDay)||day<1||day>31)){toast('El día del mes debe ser un entero entre 1 y 31.',null,{kind:'error'});return;}
        const anchor = $('#r-anchor', sheet).value;
        if (!(cents > 0) || !$('#r-name', sheet).value.trim()) { toast('Revisa el nombre y el importe.', null, { kind: 'error' }); return; }
        if (!M.isDateStr(anchor+'-01')||($('#r-end',sheet).value&&$('#r-end',sheet).value<anchor+'-01')) { toast('Revisa el primer mes.', null, { kind: 'error' }); return; }
        // Cambiar gasto↔ingreso con meses apuntados dejaba esos movimientos
        // del tipo contrario y al recargar se desapuntaban solos: el pago
        // volvía a pendiente y se podía apuntar dos veces.
        if (existing && kind !== (existing.kind || 'gasto') &&
            Object.keys(existing.paidPeriods || {}).length) {
          toast('Ya tiene meses apuntados: desapúntalos antes de cambiarlo de gasto a ingreso.', null, { kind: 'error' }); return;
        }
        const ok=dispatch({ msg: 'Pago fijo guardado.', mutate: () => {
          const data = { name: $('#r-name', sheet).value.trim(), amountCents: cents, day, lastDay, kind, accountId: $('#r-account', sheet).value, category: $('#r-category', sheet).value, endDate: $('#r-end', sheet).value || null, everyMonths: Number($('#r-every', sheet).value) || 1, anchorPeriod: anchor };
          if (existing) Object.assign(getState().recurring.find(x=>x.id===r.id), data);
          else getState().recurring.push({ id: M.uid(), ...data, createdAt: today(), paidPeriods: {} });
        } });
        if(ok)closeSheet();
      };
    });
  }
  function confirmDeletePayment(type, id, name) {
    openSheetAfterClose(() => openSheet(`<h2>Borrar pago</h2>
      <p class="muted">¿Borrar «${esc(name || 'este pago')}»? Los movimientos ya apuntados se quedan en tu historial.</p>
      <button class="btn danger" id="dp-yes">Sí, borrar</button>
      <button class="btn secondary mt-10" id="dp-no">Cancelar</button>`, sheet => {
      $('#dp-no', sheet).onclick = () => closeSheet();
      $('#dp-yes', sheet).onclick = () => {
        const ok=dispatch({ msg: 'Pago borrado.', mutate: () => {
          if (type === 'recurring') getState().recurring = getState().recurring.filter(r => r.id !== id);
          else getState().scheduled = getState().scheduled.filter(p => p.id !== id);
        } });
        if(ok)closeSheet();
      };
    }));
  }
  // Menú del pago (pulsación larga en su fila): apuntar, omitir este mes
  // con deshacer, editar y borrar, sin depender solo del swipe.
  function openPaymentContext(type, id, period) {
    const pay = type === 'recurring'
      ? getState().recurring.find(r => r.id === id)
      : getState().scheduled.find(p => p.id === id);
    if (!pay) return;
    const status = type === 'recurring' && period
      ? M.recurringStatus(getState(), pay, period, today())
      : pay.paidMovementId ? 'pagado' : 'pendiente';
    const items = [];
    if (status === 'pagado')
      items.push({ ico: 'check', label: 'Desapuntar', fn: () => dispatch({
        msg: 'Pago desapuntado.', mutate: () => type === 'recurring'
          ? M.unpayRecurring(getState(), id, period)
          : M.unpayScheduled(getState(), id) }) });
    else if (status === 'omitido')
      items.push({ ico: 'check', label: 'Volver a contar este mes', fn: () => dispatch({
        msg: 'Pago contado otra vez.', mutate: () => M.unskipRecurring(getState(), id, period) }) });
    else {
      items.push({ ico: 'check', label: type === 'recurring' ? 'Apuntar con otro importe' : 'Apuntar', fn: () => openPaySheet(type, id, period) });
      if (type === 'recurring' && period)
        items.push({ ico: 'clock', label: 'Omitir este mes', fn: () => {
          try { dispatch({ msg: 'Mes omitido.',
            mutate: () => M.skipRecurring(getState(), id, period) }); }
          catch (err) { toast(err.message, null, { kind: 'error' }); }
        } });
    }
    items.push({ ico: 'wallet', label: 'Editar pago', fn: () => type === 'recurring'
      ? openRecurringSheet(pay) : openScheduledSheet(pay) });
    items.push({ ico: 'trash', label: 'Borrar pago', danger: true,
      fn: () => confirmDeletePayment(type, id, pay.name) });
    openContextMenu(pay.name, items);
  }
  function openPaySheet(type, id, period) {
    const pay = type === 'recurring' ? getState().recurring.find(r => r.id === id) : getState().scheduled.find(p => p.id === id);
    if (!pay) return;
    const already = type === 'recurring' ? !!pay.paidPeriods?.[period] : !!pay.paidMovementId;
    if (already) return;
    const isIncome=pay.kind==='ingreso';
    const due=type==='recurring'?M.recurringDueDate(pay,period):pay.date;
    const account=getState().accounts.find(a=>a.id===pay.accountId);
    openSheet(`<h2>${isIncome?'Confirmar ingreso':'Confirmar pago'}</h2>
      <div class="sheet-headline"><span>${esc(pay.name)}</span><b>${M.fmtEUR(pay.amountCents)}</b><span>${esc(account?.name||'Cuenta')} · Previsto el ${fmtDate(due,{day:'numeric',month:'long',year:'numeric'})}</span></div>
      <p class="muted small">${isIncome?'Confirma solo si ya lo has cobrado.':'Confirma solo si ya lo has pagado.'}${account?.excludeFromSpendable?' La cuenta está fuera de «Puedes gastar».':''}</p>
      ${field(isIncome?'Fecha del cobro':'Fecha del pago',`<input type="date" id="pay-date" max="${today()}" value="${due>today()?today():due}">`)}
      ${field('Importe real (€)', `<input id="pay-amount" inputmode="decimal" value="${(pay.amountCents / 100).toFixed(2).replace('.', ',')}">`)}
      <button class="btn" id="pay-confirm">${isIncome?'Ya lo he cobrado':'Ya lo he pagado'}</button>`, sheet => {
      watchPayment(sheet,type==='recurring'?'recurring':'scheduled',pay);
      $('#pay-confirm', sheet).onclick = () => {
        const cents = M.parseEUR($('#pay-amount', sheet).value);
        const paidAt=$('#pay-date',sheet).value;
        if(!M.isDateStr(paidAt)||paidAt>today()){toast('La fecha real no puede ser futura.',null,{kind:'error'});return;}
        if (!(cents > 0)) { toast('Importe no válido.', null, { kind: 'error' }); return; }
        try {
          const ok=dispatch({ msg: isIncome?'Ingreso cobrado.':'Pago apuntado.', mutate: () => {
            const mv=type==='recurring'?M.payRecurring(getState(),id,period,cents):M.payScheduled(getState(),id);
            mv.date=paidAt;mv.amountCents=cents;
            if(type!=='recurring')getState().scheduled.find(x=>x.id===id).amountCents=cents;
          } });
          if(ok)closeSheet();
        } catch (err) { toast(err.message, null, { kind: 'error' }); }
      };
    });
  }
  function openScheduledSheet(existing = null) {
    const p = existing || { name: '', amountCents: 0, date: today(), kind: 'gasto', accountId: M.bankAccount(getState()).id, category: 'Otros' };
    let kind = p.kind || 'gasto';
    openSheet(`<h2>${existing ? 'Editar pago' : 'Pago con fecha exacta'}</h2>
      <div class="segmented"><button type="button" data-pkind="gasto" class="${kind === 'gasto' ? 'active' : ''}">Gasto</button>
        <button type="button" data-pkind="ingreso" class="${kind === 'ingreso' ? 'active' : ''}">Ingreso</button></div>
      ${field('Nombre', `<input id="p-name" maxlength="80" value="${esc(p.name)}" placeholder="Taller, cuota…">`)}
      ${field('Importe (€)', `<input id="p-amount" inputmode="decimal" value="${existing ? (p.amountCents / 100).toFixed(2).replace('.', ',') : ''}">`)}
      ${field('Fecha', `<input type="date" id="p-date" value="${p.date}">`)}
      ${field('Cuenta', `<select id="p-account">${accountOptions(p.accountId)}</select>`)}
      ${field('Categoría', `<select id="p-category">${categoryOptions(p.category, kind)}</select>`)}
      <button class="btn" id="p-save">Guardar</button>
      ${existing ? '<button class="btn danger mt-10" id="p-delete">Borrar pago</button>' : ''}`, sheet => {
      watchPayment(sheet,'scheduled',existing);
      sheet.querySelectorAll('[data-pkind]').forEach(b => b.onclick = () => {
        kind = b.dataset.pkind;
        sheet.querySelectorAll('[data-pkind]').forEach(x => x.classList.toggle('active', x === b));
        $('#p-category', sheet).innerHTML = categoryOptions(kind===p.kind?p.category:(kind==='ingreso'?'Otros ingresos':'Otros'),kind);
      });
      const del = $('#p-delete', sheet);
      if (del) del.onclick = () => confirmDeletePayment('scheduled', existing.id, existing.name);
      $('#p-save', sheet).onclick = () => {
        const cents = M.parseEUR($('#p-amount', sheet).value);
        const date = $('#p-date', sheet).value;
        if (!M.isDateStr(date) || !(cents > 0) || !$('#p-name', sheet).value.trim()) { toast('Revisa nombre, fecha e importe.', null, { kind: 'error' }); return; }
        if (existing?.paidMovementId && kind !== (existing.kind || 'gasto')) { toast('Ya está apuntado: desapúntalo antes de cambiarlo de gasto a ingreso.', null, { kind: 'error' }); return; }
        const ok=dispatch({ msg: 'Pago guardado.', mutate: () => {
          const data = { name: $('#p-name', sheet).value.trim(), amountCents: cents, date, kind, accountId: $('#p-account', sheet).value, category: $('#p-category', sheet).value };
          if (existing) {
            Object.assign(getState().scheduled.find(x=>x.id===p.id), data);
            const mv = existing.paidMovementId ? getState().movements.find(m => m.id === existing.paidMovementId) : null;
            if (mv) Object.assign(mv, { amountCents: cents, accountId: data.accountId, category: data.category, note: data.name, kind });
          } else getState().scheduled.push({ id: M.uid(), ...data, paidMovementId: null });
        } });
        if(ok)closeSheet();
      };
    });
  }
  function openAdjustSheet(accountId) {
    const a = getState().accounts.find(x => x.id === accountId);
    if (!a) return;
    let type = a.type;
    let exclude = !!a.excludeFromSpendable;
    const blocker = M.accountDeleteBlocker(getState(), a.id);
    const soleCash = a.type === 'efectivo' &&
      !getState().accounts.some(x => x.id !== a.id && x.type === 'efectivo');
    // Efectivo y Banco son papeles únicos (ahí entra el bote por método):
    // convertir otra cuenta en un segundo Efectivo/Banco hacía que las patas
    // del bote cayeran en la cuenta equivocada según el orden de la lista.
    const typeOptions = soleCash ? [['efectivo', 'Efectivo']]
      : [['efectivo', 'Efectivo'], ['banco', 'Banco'], ['tarjeta', 'Tarjeta'], ['otra', 'Otra']]
        .filter(([v]) => v === a.type ||
          !['efectivo', 'banco'].includes(v) ||
          !getState().accounts.some(x => x.id !== a.id && x.type === v));
    openSheet(`<h2>${esc(a.name)}</h2>
      <p class="muted">Saldo actual en Áine: <strong class="text-strong">${M.fmtEUR(M.accountBalance(getState(), a))}</strong>.
      ${a.openingDate ? `Saldo de partida desde el ${fmtDate(a.openingDate)}.` : 'Todavía sin fijar.'}</p>
      ${signField('Tu saldo real hoy (€)', 'a-amount', 'placeholder="0,00"')}
      <p class="help">Deja el campo en blanco si solo quieres cambiar los datos de la cuenta.</p>
      ${field('Nombre', `<input id="a-name" maxlength="80" value="${esc(a.name)}">`)}
      <div class="field"><label>Tipo</label><div class="segmented seg-${typeOptions.length}" id="a-type">
        ${typeOptions.map(([v, l]) =>
          `<button type="button" data-a-type="${v}" class="${type === v ? 'active' : ''}">${l}</button>`).join('')}
      </div></div>
      <div class="row plain"><span class="grow"><span class="title lg">No contar en «puedes gastar»</span>
        <span class="detail lg">Útil para ahorro o dinero que no quieres tocar</span></span>
        <button type="button" class="switch ${exclude ? 'on' : ''}" id="a-exclude" role="switch" aria-label="No contar en «puedes gastar»" aria-checked="${exclude}"></button></div>
      <button class="btn" id="a-save">Guardar cuenta</button>
      ${blocker
        ? `<p class="muted small mt-10">${esc(blocker)}</p>`
        : '<button class="btn danger" id="a-delete">Borrar cuenta</button>'}`, sheet => {
      watchDraft(sheet,st=>{
        const item=st.accounts.find(x=>x.id===accountId);
        return [accountsOf(st),item?.excludeFromSpendable,item&&M.accountBalance(st,item)];
      });
      sheet.querySelectorAll('[data-a-type]').forEach(b => b.onclick = () => {
        type = b.dataset.aType;
        sheet.querySelectorAll('[data-a-type]').forEach(x => x.classList.toggle('active', x === b));
      });
      $('#a-exclude', sheet).onclick = e => { exclude = !exclude;
        e.currentTarget.classList.toggle('on', exclude);
        e.currentTarget.setAttribute('aria-checked', String(exclude)); };
      $('#a-save', sheet).onclick=()=>{
        const raw=$('#a-amount',sheet).value.trim(),cents=M.parseEUR(raw),name=$('#a-name',sheet).value.trim();
        if(raw&&cents===null){toast('Revisa el saldo. Usa como máximo dos decimales.',null,{kind:'error'});return;}
        if(!name){toast('Ponle un nombre a la cuenta.',null,{kind:'error'});return;}
        if(getState().accounts.some(x=>x.id!==a.id && M.normalizeText(x.name)===M.normalizeText(name))){toast('Ya tienes otra cuenta con ese nombre.',null,{kind:'error'});return;}
        const ok=dispatch({msg:'Cuenta actualizada.', mutate:()=>{
          const a=getState().accounts.find(x=>x.id===accountId);
          a.name=name;a.type=type;
          if(exclude)a.excludeFromSpendable=true;else delete a.excludeFromSpendable;
          if(cents!==null)M.adjustAccount(getState(),a.id,cents,today());
        }});
        if(ok){if(cents!==null)announce(`Saldo de ${name} ajustado a ${M.fmtEUR(cents)}.`);closeSheet();}
      };
      const del = $('#a-delete', sheet);
      if (del) del.onclick = () => {
        try {
          const ok=dispatch({ msg: 'Cuenta borrada.', mutate: () => M.deleteAccount(getState(), a.id) });
          if(ok)closeSheet();
        } catch (err) { toast(err.message, null, { kind: 'error' }); }
      };
    });
  }
  function openCategoryMenu(kind, name) {
    const currentBudget = M.budgetsFor(getState())[kind][name];
    openContextMenu(`${name} · ${kind === 'gasto' ? 'Gasto' : 'Ingreso'}`, [
      { ico: 'wallet', label: currentBudget ? `Presupuesto: ${M.fmtEUR(currentBudget)} al mes` : 'Fijar un presupuesto mensual', fn: () => openSheet(`<h2>Presupuesto de ${esc(name)}</h2>
        <p class="muted">El resumen del mes te muestra el progreso sin bloquear tus movimientos.</p>
        ${field('Importe mensual (€)', `<input id="budget-amount" inputmode="decimal" placeholder="Sin presupuesto" value="${currentBudget ? (currentBudget / 100).toFixed(2).replace('.', ',') : ''}">`)}
        <button class="btn" id="budget-save">Guardar presupuesto</button>
        ${currentBudget ? '<button class="btn secondary mt-10" id="budget-clear">Quitar presupuesto</button>' : ''}`, sheet => {
        $('#budget-save', sheet).onclick = () => {
          const cents = M.parseEUR($('#budget-amount', sheet).value);
          if (!(cents > 0)) { toast('Pon un importe mayor que cero, o quita el presupuesto.', null, { kind: 'error' }); return; }
          const ok=dispatch({ msg: 'Presupuesto guardado.', mutate: () => M.setBudget(getState(), kind, name, cents) });
          if(ok)closeSheet();
        };
        const clear = $('#budget-clear', sheet);
        if (clear) clear.onclick = () => {
          const ok=dispatch({ msg: 'Presupuesto eliminado.', mutate: () => M.setBudget(getState(), kind, name, null) });
          if(ok)closeSheet();
        };
      }) },
      { ico: 'sliders', label: 'Renombrar categoría', fn: () => openSheet(`<h2>Renombrar categoría</h2>
        ${field('Nuevo nombre', `<input id="cat-new" value="${esc(name)}">`)}
        <button class="btn" id="cat-rename">Renombrar en todo</button>`, sheet => {
        $('#cat-rename', sheet).onclick = () => {
          const v = $('#cat-new', sheet).value.trim().slice(0, 80);
          if (!v) { toast('Ponle un nombre.', null, { kind: 'error' }); return; }
          if (M.normalizeText(v) !== M.normalizeText(name)
            && M.normalizeCategories(getState().categories)[kind].some(c => M.normalizeText(c) === M.normalizeText(v))) {
            toast('Ya existe una categoría con ese nombre.', null, { kind: 'error' }); return;
          }
          const ok=dispatch({ msg: 'Categoría renombrada.', mutate: () => renameCategoryEverywhere(kind, name, v) });
          if(ok)closeSheet();
        };
      }) },
      { ico: 'trash', label: 'Borrar reasignando…', danger: true, fn: () => openDeleteCategory(kind, name) },
    ]);
  }
  function openDeleteCategory(kind, name) {
    const others = M.normalizeCategories(getState().categories)[kind].filter(c => c !== name);
    const target0 = others.includes('Otros') ? 'Otros' : others[0];
    openSheetAfterClose(() => openSheet(`<h2>Borrar «${esc(name)}»</h2>
      <p class="muted">Sus movimientos y pagos pasan a la categoría que elijas; no se borra dinero.</p>
      ${field('Reasignar a', `<select id="cat-target">${others.map(c => `<option ${c === target0 ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>`)}
      <button class="btn danger" id="cat-del">Borrar y reasignar</button>`, sheet => {
      $('#cat-del', sheet).onclick = () => {
        const target = $('#cat-target', sheet).value;
        if (!target) { toast('No queda otra categoría a la que reasignar.', null, { kind: 'error' }); return; }
        const ok=dispatch({ msg: 'Categoría borrada y reasignada.', mutate: () => deleteCategoryReassignEverywhere(kind, name, target) });
        if(ok)closeSheet();
      };
    }));
  }
  return { openTransferSheet, openAddAccount, openMovementContext, deleteMovement, openMovementSheet, openRecurringSheet, confirmDeletePayment, openPaymentContext, openPaySheet, openScheduledSheet, openAdjustSheet, openCategoryMenu, openDeleteCategory };
}
