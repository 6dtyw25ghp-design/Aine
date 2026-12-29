// Hojas de dinero. Factory: estado fresco con getState(), nunca capturado.
import * as M from './model.js';
import { $, esc, fmtDate, announce, parseIntStrict, markInvalid } from './util.js';

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createSheetsDinero(ctx) {
  const { getState, toast, dispatch, openSheet, closeSheet, openSheetAfterClose, amountKeypadHTML,
    bindAmountKeypad, field, signField, accountOptions, categoryOptions, renameCategoryEverywhere,
    deleteCategoryReassignEverywhere, recurringStart, today, getFinMonth, openBoteSheet,
    openContextMenu, prefs = {}, savePrefs = () => {} } = ctx;
  function openTransferSheet(draft = null) {
    const [first] = getState().accounts;
    // v283: Hasta se conserva en el borrador y por defecto es otra
    // cuenta distinta de Desde (antes nacía Desde=Hasta si Desde era
    // la segunda cuenta).
    const fromId = draft?.accountId && getState().accounts.some(a => String(a.id) === String(draft.accountId))
      ? draft.accountId : first?.id;
    const toId = draft?.toAccountId && String(draft.toAccountId) !== String(fromId)
      && getState().accounts.some(a => String(a.id) === String(draft.toAccountId))
      ? draft.toAccountId
      : getState().accounts.find(a => String(a.id) !== String(fromId))?.id || fromId;
    // v219 A1: misma hoja que Gasto/Ingreso (segmentado, importe
    // grande y teclado propio), no un formulario con input decimal:
    // el teclado completo entra sin scroll a 375×667 y el importe se
    // teclea igual en las tres. La mutación no cambia.
    openSheet(`<h2>Transferencia</h2>
      <div class="segmented movement-kind"><button type="button" data-kind="gasto">Gasto</button>
        <button type="button" data-kind="ingreso">Ingreso</button>
        <button type="button" data-kind="mover" class="active">Transferencia</button></div>
      ${amountKeypadHTML('t', { compact: true, part: 'display' })}
      <div class="sheet-group movement-fields">
        <label class="sheet-row"><span>Desde</span><select id="t-from" aria-label="Desde">${accountOptions(fromId)}</select><span class="chev" aria-hidden="true">›</span></label>
        <label class="sheet-row"><span>Hasta</span><select id="t-to" aria-label="Hasta">${accountOptions(toId)}</select><span class="chev" aria-hidden="true">›</span></label>
        <label class="sheet-row"><span>Fecha</span><input type="date" id="t-date" value="${esc(draft?.date || today())}" aria-label="Fecha"><span class="chev" aria-hidden="true">›</span></label>
      </div>
      ${amountKeypadHTML('t', { compact: true, part: 'keys' })}
      <button class="btn" id="t-save">Hacer transferencia</button>`, sheet => {
      const amount = bindAmountKeypad(sheet, 't', { initialCents: draft?.cents || 0, source: 'gasto' });
      sheet.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => {
        if (b.dataset.kind !== 'mover') {
          const draft2 = { cents: amount.cents(), date: $('#t-date', sheet).value,
            accountId: $('#t-from', sheet).value, toAccountId: $('#t-to', sheet).value,
            note: draft?.note || '', category: draft?.category || '' };
          openSheetAfterClose(() => openMovementSheet(null, b.dataset.kind, draft2));
        }
      });
      $('#t-save', sheet).onclick = () => {
        const from = $('#t-from', sheet).value, to = $('#t-to', sheet).value;
        const cents = amount.cents();
        const date = $('#t-date', sheet).value;
        if (from === to) { toast('Elige dos cuentas distintas.', null, { kind: 'error' }); markInvalid($('#t-to', sheet)); return; }
        if (!M.isDateStr(date) || !(cents > 0)) { toast('Revisa la fecha y el importe.', null, { kind: 'error' }); markInvalid(!M.isDateStr(date) ? $('#t-date', sheet) : $('#t-display', sheet)?.parentElement); return; }
        const nameOf = id => getState().accounts.find(a => a.id === id)?.name || '';
        dispatch({ msg: 'Transferencia hecha.', mutate: () => {
          const linkId = M.uid();
          getState().movements.push(
            { id: M.uid(), date, kind: 'gasto', amountCents: cents, accountId: from, category: 'Transferencia', note: `Transferencia a ${nameOf(to)}`, link: { type: 'transfer', id: linkId } },
            { id: M.uid(), date, kind: 'ingreso', amountCents: cents, accountId: to, category: 'Transferencia', note: `Transferencia de ${nameOf(from)}`, link: { type: 'transfer', id: linkId } },
          );
        } }) !== false && closeSheet();
      };
    }, { nav: 'cancel', detent: 'tall', className: 'movement-sheet' });
  }
  function openAddAccount() {
    let type = 'tarjeta';
    let exclude = false;
    openSheet(`<h2>Otra cuenta</h2>
      ${field('Nombre', `<input id="ac-name" placeholder="Tarjeta de ahorro, otra tarjeta…">`)}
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
        const amountRaw = $('#ac-amount', sheet).value.trim();
        const cents = M.parseEUR(amountRaw);
        if (!name) { toast('Ponle un nombre a la cuenta.', null, { kind: 'error' }); markInvalid($('#ac-name', sheet)); return; }
        // Saldo tecleado ilegible no se convierte en «sin fijar» (v199).
        if (amountRaw && cents === null) { toast('Revisa el saldo de hoy o déjalo vacío.', null, { kind: 'error' }); markInvalid($('#ac-amount', sheet)); return; }
        if (getState().accounts.some(a => M.normalizeText(a.name) === M.normalizeText(name))) {
          toast('Ya tienes una cuenta con ese nombre.', null, { kind: 'error' }); markInvalid($('#ac-name', sheet)); return;
        }
        dispatch({ msg: 'Cuenta añadida.', mutate: () => getState().accounts.push({
          id: M.uid(), name, type,
          openingCents: cents || 0, openingDate: cents === null ? null : today(),
          openingBaselineCents: 0, confirmed: cents !== null,
          ...(exclude ? { excludeFromSpendable: true } : {}),
        }) }) !== false && closeSheet();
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
    return dispatch({ msg: 'Movimiento borrado.', mutate: () => {
      // Rebuscar en el estado fresco (v199), no la fila capturada.
      const target = getState().movements.find(x => x.id === id);
      if (!target) return;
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
  function openMovementSheet(existing = null, presetKind = 'gasto', draft = null) {
    // El movimiento del bote se edita desde su hoja, para que nunca se desincronicen.
    if (existing?.link?.type === 'bote') { openBoteSheet(existing.date); return; }
    // v250 P2-15: última categoría/cuenta de ese tipo, pref local del
    // aparato (aine-prefs-v1); sin pref, Otros/Banco como siempre.
    const last = !existing ? prefs.lastMovement?.[presetKind] : null;
    const lastCat = last && M.categoriesFor(getState(), presetKind).includes(last.category)
      ? last.category : 'Otros';
    const lastAcc = last && getState().accounts.some(a => String(a.id) === String(last.accountId))
      ? last.accountId : M.bankAccount(getState()).id;
    const m = existing || { date: draft?.date || today(), kind: presetKind, amountCents: draft?.cents || 0,
      accountId: draft?.accountId && getState().accounts.some(a => String(a.id) === String(draft.accountId)) ? draft.accountId : lastAcc,
      category: draft?.category && M.categoriesFor(getState(), presetKind).includes(draft.category) ? draft.category : lastCat,
      note: draft?.note || '' };
    let kind = m.kind;
    const title = existing ? 'Editar movimiento' : kind === 'ingreso' ? 'Nuevo ingreso' : 'Nuevo gasto';
    openSheet(`<h2>${title}</h2>
      <div class="segmented movement-kind"><button type="button" data-kind="gasto" class="${kind === 'gasto' ? 'active' : ''}">Gasto</button>
        <button type="button" data-kind="ingreso" class="${kind === 'ingreso' ? 'active' : ''}">Ingreso</button>
        ${existing ? '' : '<button type="button" data-kind="mover">Transferencia</button>'}</div>
      ${amountKeypadHTML('m', { compact: true, part: 'display' })}
      <div class="sheet-group movement-fields">
        <label class="sheet-row"><span>Categoría</span><select id="m-category" aria-label="Categoría">${categoryOptions(m.category, kind)}</select><span class="chev" aria-hidden="true">›</span></label>
        <label class="sheet-row"><span>Cuenta</span><select id="m-account" aria-label="Cuenta">${accountOptions(m.accountId)}</select><span class="chev" aria-hidden="true">›</span></label>
        <label class="sheet-row"><span>Fecha</span><input type="date" id="m-date" value="${esc(m.date)}" aria-label="Fecha"><span class="chev" aria-hidden="true">›</span></label>
        <label class="sheet-row"><span>Nota</span><input id="m-note" value="${esc(m.note)}" placeholder="Opcional" aria-label="Nota"></label>
      </div>
      <p class="muted small" id="m-opening-warn" role="status" hidden></p>
      ${amountKeypadHTML('m', { compact: true, part: 'quick' })}
      ${amountKeypadHTML('m', { compact: true, part: 'keys' })}
      <button class="btn" id="m-save">${existing ? 'Guardar' : kind === 'ingreso' ? 'Guardar ingreso' : 'Guardar gasto'}</button>
      ${existing ? '<button class="btn danger mt-10" id="m-delete">Borrar movimiento</button>' : ''}`, sheet => {
      // Aviso de saldo fijado (Fase 2.3): fecha anterior o igual al corte.
      let amount = null; // bindAmountKeypad avisa antes de devolver (importe vacío)
      const paintOpeningWarn = cents => {
        const box = $('#m-opening-warn', sheet);
        if (!box) return;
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
      amount = bindAmountKeypad(sheet, 'm', { initialCents: existing ? m.amountCents : draft?.cents || 0,
        source: kind, onChange: paintOpeningWarn });
      paintOpeningWarn();
      // v283: la categoría de un movimiento existente ya está elegida;
      // ir y volver de tipo no la sustituye por la recordada. Y la
      // tecleada sobrevive a pasar por Transferencia (savedCategory).
      let catTouched = !!existing || !!draft?.category;
      let savedCategory = draft?.category || '';
      $('#m-category', sheet).addEventListener('change', e => {
        catTouched = true; savedCategory = e.target.value; });
      $('#m-date', sheet).addEventListener('change', () => paintOpeningWarn());
      $('#m-account', sheet).addEventListener('change', () => paintOpeningWarn());
      sheet.querySelectorAll('[data-kind]').forEach(b => b.onclick = () => {
        if (b.dataset.kind === 'mover') {
          const draft2 = { cents: amount.cents(), date: $('#m-date', sheet).value,
            accountId: $('#m-account', sheet).value, toAccountId: draft?.toAccountId,
            note: $('#m-note', sheet).value,
            category: savedCategory || $('#m-category', sheet).value };
          openSheetAfterClose(() => openTransferSheet(draft2)); return;
        }
        kind = b.dataset.kind;
        if (!existing) {
          sheet.querySelector('.sheet-head h2').textContent = kind === 'ingreso' ? 'Nuevo ingreso' : 'Nuevo gasto';
          $('#m-save', sheet).textContent = kind === 'ingreso' ? 'Guardar ingreso' : 'Guardar gasto';
        }
        sheet.querySelectorAll('[data-kind]').forEach(x => x.classList.toggle('active', x === b));
        amount.setSource(kind); // rápidos aprendidos de ese tipo
        const catSel = $('#m-category', sheet);
        const remembered = prefs.lastMovement?.[kind]?.category;
        if (catSel) catSel.innerHTML = categoryOptions(
          savedCategory && M.categoriesFor(getState(), kind).includes(savedCategory)
            ? savedCategory
            : !catTouched && remembered && M.categoriesFor(getState(), kind).includes(remembered)
            ? remembered : catSel.value, kind);
        paintOpeningWarn();
      });
      const delBtn = $('#m-delete', sheet);
      if (delBtn) delBtn.onclick = () => { if (deleteMovement(existing.id) !== false) closeSheet(); };
      $('#m-save', sheet).onclick = () => {
        const cents = amount.cents();
        const date = $('#m-date', sheet).value;
        if (!M.isDateStr(date) || !(cents > 0)) { toast('Revisa la fecha y el importe.', null, { kind: 'error' }); markInvalid(!M.isDateStr(date) ? $('#m-date', sheet) : $('#m-display', sheet)?.parentElement); return; }
        const linkType = existing?.link?.type;
        if (linkType && kind !== existing.kind) {
          toast('Ese movimiento está enlazado a un pago o transferencia: no puede cambiar de gasto a ingreso.', null, { kind: 'error' }); return;
        }
        if (linkType === 'transfer' && $('#m-account', sheet).value !== existing.accountId) {
          toast('Para cambiar la cuenta, borra la transferencia y créala de nuevo.', null, { kind: 'error' }); return;
        }
        if (existing && !getState().movements.some(m => m.id === existing.id)) {
          toast('Ese movimiento ya no está: cierra y vuelve a abrirlo.', null, { kind: 'error' }); return;
        }
        dispatch({ msg: 'Movimiento guardado.', mutate: () => {
          const data = { date, kind, amountCents: cents, accountId: $('#m-account', sheet).value, category: $('#m-category', sheet).value, note: $('#m-note', sheet).value.trim() };
          const row = existing ? getState().movements.find(m => m.id === existing.id) : null;
          if (row) {
            Object.assign(row, data);
            if (linkType === 'transfer') {
              // Las dos patas siempre iguales: editar una edita la otra.
              for (const leg of getState().movements)
                if (leg.id !== row.id && leg.link?.type === 'transfer' && leg.link.id === row.link.id) {
                  leg.amountCents = cents; leg.date = date;
                }
            }
            if (linkType === 'scheduled') {
              // El pago con fecha es ese pago concreto: si su movimiento se
              // edita, el pago sigue al movimiento (importe, fecha, cuenta),
              // no al revés al abrir su hoja después.
              const pay = getState().scheduled.find(x => x.id === row.link.id);
              if (pay) Object.assign(pay, { amountCents: cents, date,
                accountId: data.accountId, category: data.category, name: data.note || pay.name });
            }
          } else if (!existing) getState().movements.push({ id: M.uid(), ...data, origin: 'manual', link: null });
        } }) !== false && (() => {
          prefs.lastMovement = { ...(prefs.lastMovement || {}),
            [kind]: { category: $('#m-category', sheet).value,
              accountId: $('#m-account', sheet).value } };
          savePrefs(); closeSheet();
        })();
      };
    }, { nav: 'cancel', detent: 'tall', className: 'movement-sheet' });
  }
  function openRecurringSheet(existing = null) {
    const r = existing || { name: '', amountCents: 0, day: 1, kind: 'gasto', accountId: M.bankAccount(getState()).id, category: 'Otros', endDate: null, everyMonths: 1, anchorPeriod: getFinMonth() };
    let kind = r.kind || 'gasto';
    openSheet(`<h2>${existing ? 'Editar pago fijo' : 'Pago fijo'}</h2>
      <div class="segmented"><button type="button" data-rkind="gasto" class="${kind === 'gasto' ? 'active' : ''}">Gasto</button>
        <button type="button" data-rkind="ingreso" class="${kind === 'ingreso' ? 'active' : ''}">Ingreso</button></div>
      ${field('Nombre', `<input id="r-name" value="${esc(r.name)}" placeholder="Coche, dentista…">`)}
      ${amountKeypadHTML('r', { compact: true, part: 'display' })}
      ${amountKeypadHTML('r', { compact: true, part: 'quick' })}
      ${amountKeypadHTML('r', { compact: true, part: 'keys' })}
      <div class="row plain"><span class="grow"><span class="title lg">Último día del mes</span>
        <span class="detail lg">28 o 29 en febrero, 30 o 31 según el mes</span></span>
        <button type="button" class="switch ${r.lastDay ? 'on' : ''}" id="r-lastday" role="switch" aria-label="Último día del mes" aria-checked="${!!r.lastDay}"></button></div>
      <div class="grid2">
        ${field('Día del mes', `<input id="r-day" inputmode="numeric" min="1" max="31" value="${r.day}" ${r.lastDay ? 'disabled' : ''}>`)}
        ${field('Frecuencia', `<select id="r-every">${[[1, 'Cada mes'], [2, 'Cada 2 meses'], [3, 'Cada 3 meses'], [6, 'Cada 6 meses'], [12, 'Cada año']].map(([v, l]) =>
          `<option value="${v}" ${Number(r.everyMonths || 1) === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`)}
      </div>
      ${field('Mes en que empieza', `<input type="month" id="r-anchor" value="${esc(r.anchorPeriod || recurringStart(r))}">`)}
      ${field('Cuenta', `<select id="r-account">${accountOptions(r.accountId)}</select>`)}
      ${field('Categoría', `<select id="r-category">${categoryOptions(r.category, kind)}</select>`)}
      ${field('Último pago (opcional)', `<input type="date" id="r-end" value="${esc(r.endDate || '')}">`)}
      <button class="btn" id="r-save">Guardar</button>
      ${existing ? '<button class="btn danger mt-10" id="r-delete">Borrar pago fijo</button>' : ''}`, sheet => {
      const amount = bindAmountKeypad(sheet, 'r',
        { initialCents: existing ? r.amountCents : 0, source: kind });
      sheet.querySelectorAll('[data-rkind]').forEach(b => b.onclick = () => {
        kind = b.dataset.rkind;
        sheet.querySelectorAll('[data-rkind]').forEach(x => x.classList.toggle('active', x === b));
        $('#r-category', sheet).innerHTML = categoryOptions($('#r-category', sheet).value, kind);
        amount.setSource(kind);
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
        const cents = amount.cents();
        const day = parseIntStrict($('#r-day', sheet).value); // v206: «5abc»/0/32 ya no se clampa en silencio
        const anchor = $('#r-anchor', sheet).value;
        if (!(cents > 0) || !$('#r-name', sheet).value.trim() || (!lastDay && !(day >= 1 && day <= 31))) { toast('Revisa el nombre, el importe y el día del mes.', null, { kind: 'error' }); markInvalid(!$('#r-name', sheet).value.trim() ? $('#r-name', sheet) : !(cents > 0) ? $('#r-display', sheet)?.parentElement : $('#r-day', sheet)); return; }
        if (!M.isPeriodStr(anchor)) { toast('Revisa el primer mes.', null, { kind: 'error' }); markInvalid($('#r-anchor', sheet)); return; }
        const endDate = $('#r-end', sheet).value || null;
        if (endDate && endDate.slice(0, 7) < anchor) { toast('El último pago es anterior al primer mes: revisa las fechas.', null, { kind: 'error' }); markInvalid($('#r-end', sheet)); return; }
        // Cambiar gasto↔ingreso con meses apuntados dejaba esos movimientos
        // del tipo contrario y al recargar se desapuntaban solos: el pago
        // volvía a pendiente y se podía apuntar dos veces.
        if (existing && kind !== (existing.kind || 'gasto') &&
            Object.keys(existing.paidPeriods || {}).length) {
          toast('Ya tiene meses apuntados: desapúntalos antes de cambiarlo de gasto a ingreso.', null, { kind: 'error' }); return;
        }
        if (existing && !getState().recurring.some(r => r.id === existing.id)) {
          toast('Ese pago ya no está: cierra y vuelve a abrirlo.', null, { kind: 'error' }); return;
        }
        dispatch({ msg: M.recurringAnchorWarning(existing, anchor, today()) || 'Pago fijo guardado.', mutate: () => {
          const data = { name: $('#r-name', sheet).value.trim(), amountCents: cents, day: day ?? r.day ?? 1, lastDay, kind, accountId: $('#r-account', sheet).value, category: $('#r-category', sheet).value, endDate, everyMonths: Number($('#r-every', sheet).value) || 1, anchorPeriod: anchor };
          const row = existing ? getState().recurring.find(r => r.id === existing.id) : null;
          if (row) Object.assign(row, data);
          else if (!existing) getState().recurring.push({ id: M.uid(), ...data, createdAt: today(), paidPeriods: {} });
        } }) !== false && closeSheet();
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
        dispatch({ msg: 'Pago borrado.', mutate: () => M.deletePayment(getState(), type, id) }) !== false && closeSheet();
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
  function capturePayRowExit(type, id, period) {
    if (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
    const btn = [...document.querySelectorAll('[data-action="pay"],[data-action="payment-menu"]')]
      .find(el => { const d = /** @type {HTMLElement} */ (el).dataset;
          return d.type === type && d.id === String(id) && (d.period || '') === (period || ''); });
    const row = /** @type {HTMLElement|undefined} */ (btn?.closest('.pay-row'));
    if (!row) return null;
    const rect = row.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const clone = /** @type {HTMLElement} */ (row.cloneNode(true));
    clone.classList.add('pay-row-exit');
    clone.setAttribute('aria-hidden', 'true');
    clone.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
    Object.assign(clone.style, { left: `${rect.left}px`, top: `${rect.top}px`,
      width: `${rect.width}px`, height: `${rect.height}px` });
    return clone;
  }
  function playPayRowExit(clone) {
    if (!clone) return;
    document.body.append(clone);
    const done = () => clone.remove();
    clone.animate([
      { opacity: 1, transform: 'translateY(0)' },
      { opacity: 0, transform: 'translateY(-6px)' },
    ], { duration: 240, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' }).finished.then(done, done);
    setTimeout(done, 300);
  }
  function openPaySheet(type, id, period) {
    const pay = type === 'recurring' ? getState().recurring.find(r => r.id === id) : getState().scheduled.find(p => p.id === id);
    if (!pay) return;
    const already = type === 'recurring' ? !!pay.paidPeriods?.[period] : !!pay.paidMovementId;
    if (already) return;
    openSheet(`<h2>Apuntar ${esc(pay.name)}</h2>
      <p class="muted">${(pay.kind || 'gasto') === 'ingreso' ? 'Ingreso' : 'Gasto'} previsto de ${M.fmtEUR(pay.amountCents)}. Si este mes ha sido otro importe, pon el real.</p>
      ${amountKeypadHTML('pay', { compact: true, label: 'Importe real' })}
      <button class="btn" id="pay-confirm">Apuntar</button>`, sheet => {
      const amount = bindAmountKeypad(sheet, 'pay',
        { initialCents: pay.amountCents, source: pay.kind || 'gasto' });
      $('#pay-confirm', sheet).onclick = () => {
        const cents = amount.cents();
        if (!(cents > 0)) { toast('Importe no válido.', null, { kind: 'error' }); markInvalid($('#pay-display', sheet)?.parentElement); return; }
        const exitClone = capturePayRowExit(type, id, period);
        try {
          const dispatchOk = dispatch({ msg: 'Pago apuntado.', mutate: () => {
            if (type === 'recurring') {
              M.payRecurring(getState(), id, period, cents);
              const rec = getState().recurring.find(r => r.id === id);
              const mv = getState().movements.find(m => m.id === rec?.paidPeriods?.[period]);
              if (mv && mv.amountCents !== cents) mv.amountCents = cents;
            } else {
              M.payScheduled(getState(), id);
              const row = getState().scheduled.find(p => p.id === id);
              const mv = getState().movements.find(m => m.id === row?.paidMovementId);
              if (mv && mv.amountCents !== cents) mv.amountCents = cents;
              if (row) row.amountCents = cents; // es un pago concreto: su importe es el real
            }
          } });
          if (dispatchOk) { closeSheet(); playPayRowExit(exitClone); }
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
      ${field('Nombre', `<input id="p-name" value="${esc(p.name)}" placeholder="Taller, cuota…">`)}
      ${amountKeypadHTML('p', { compact: true, part: 'display' })}
      ${amountKeypadHTML('p', { compact: true, part: 'quick' })}
      ${amountKeypadHTML('p', { compact: true, part: 'keys' })}
      ${field('Fecha', `<input type="date" id="p-date" value="${esc(p.date)}">`)}
      ${field('Cuenta', `<select id="p-account">${accountOptions(p.accountId)}</select>`)}
      ${field('Categoría', `<select id="p-category">${categoryOptions(p.category, kind)}</select>`)}
      <button class="btn" id="p-save">Guardar</button>
      ${existing ? '<button class="btn danger mt-10" id="p-delete">Borrar pago</button>' : ''}`, sheet => {
      const amount = bindAmountKeypad(sheet, 'p',
        { initialCents: existing ? p.amountCents : 0, source: kind });
      sheet.querySelectorAll('[data-pkind]').forEach(b => b.onclick = () => {
        kind = b.dataset.pkind;
        sheet.querySelectorAll('[data-pkind]').forEach(x => x.classList.toggle('active', x === b));
        $('#p-category', sheet).innerHTML = categoryOptions($('#p-category', sheet).value, kind);
        amount.setSource(kind);
      });
      const del = $('#p-delete', sheet);
      if (del) del.onclick = () => confirmDeletePayment('scheduled', existing.id, existing.name);
      $('#p-save', sheet).onclick = () => {
        const cents = amount.cents();
        const date = $('#p-date', sheet).value;
        if (!M.isDateStr(date) || !(cents > 0) || !$('#p-name', sheet).value.trim()) { toast('Revisa nombre, fecha e importe.', null, { kind: 'error' }); markInvalid(!$('#p-name', sheet).value.trim() ? $('#p-name', sheet) : !M.isDateStr(date) ? $('#p-date', sheet) : $('#p-display', sheet)?.parentElement); return; }
        if (existing?.paidMovementId && kind !== (existing.kind || 'gasto')) { toast('Ya está apuntado: desapúntalo antes de cambiarlo de gasto a ingreso.', null, { kind: 'error' }); return; }
        if (existing && !getState().scheduled.some(p => p.id === existing.id)) {
          toast('Ese pago ya no está: cierra y vuelve a abrirlo.', null, { kind: 'error' }); return;
        }
        dispatch({ msg: 'Pago guardado.', mutate: () => {
          const data = { name: $('#p-name', sheet).value.trim(), amountCents: cents, date, kind, accountId: $('#p-account', sheet).value, category: $('#p-category', sheet).value };
          const row = existing ? getState().scheduled.find(p => p.id === existing.id) : null;
          if (row) {
            Object.assign(row, data);
            const mv = row.paidMovementId ? getState().movements.find(m => m.id === row.paidMovementId) : null;
            if (mv) Object.assign(mv, { date, amountCents: cents, accountId: data.accountId, category: data.category, note: data.name, kind });
          } else if (!existing) getState().scheduled.push({ id: M.uid(), ...data, paidMovementId: null });
        } }) !== false && closeSheet();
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
    // v283: el único Banco también es papel único; convertirlo a Otra
    // hacía que el bote por tarjeta cayera en otra cuenta sin avisar.
    const soleBank = a.type === 'banco' &&
      !getState().accounts.some(x => x.id !== a.id && x.type === 'banco');
    // Efectivo y Banco son papeles únicos (ahí entra el bote por método):
    // convertir otra cuenta en un segundo Efectivo/Banco hacía que las patas
    // del bote cayeran en la cuenta equivocada según el orden de la lista.
    const typeOptions = soleCash ? [['efectivo', 'Efectivo']]
      : soleBank ? [['banco', 'Banco']]
      : [['efectivo', 'Efectivo'], ['banco', 'Banco'], ['tarjeta', 'Tarjeta'], ['otra', 'Otra']]
        .filter(([v]) => v === a.type ||
          !['efectivo', 'banco'].includes(v) ||
          !getState().accounts.some(x => x.id !== a.id && x.type === v));
    openSheet(`<h2>${esc(a.name)}</h2>
      <p class="muted">Saldo actual en Áine: <strong class="text-strong">${M.fmtEUR(M.accountBalance(getState(), a))}</strong>.
      ${a.openingDate ? `Saldo de partida desde el ${fmtDate(a.openingDate)}.` : 'Todavía sin fijar.'}${M.accountProgrammedCents(getState(), a) ? ` Programado: ${M.fmtEUR(M.accountProgrammedCents(getState(), a))} (aún no cuenta).` : ''}</p>
      ${signField('Tu saldo real hoy (€)', 'a-amount', 'placeholder="Déjalo vacío si no lo ajustas"')}
      ${field('Nombre', `<input id="a-name" value="${esc(a.name)}">`)}
      <div class="field"><label>Tipo</label><div class="segmented seg-${typeOptions.length}" id="a-type">
        ${typeOptions.map(([v, l]) =>
          `<button type="button" data-a-type="${v}" class="${type === v ? 'active' : ''}">${l}</button>`).join('')}
      </div></div>
      <div class="row plain"><span class="grow"><span class="title lg">No contar en «puedes gastar»</span>
        <span class="detail lg">Útil para ahorro o dinero que no quieres tocar</span></span>
        <button type="button" class="switch ${exclude ? 'on' : ''}" id="a-exclude" role="switch" aria-label="No contar en «puedes gastar»" aria-checked="${exclude}"></button></div>
      <button class="btn mb-10" id="a-save">Guardar cuenta</button>
      ${blocker
        ? `<p class="muted small">${esc(blocker)}</p>`
        : '<button class="btn danger" id="a-delete">Borrar cuenta</button>'}`, sheet => {
      sheet.querySelectorAll('[data-a-type]').forEach(b => b.onclick = () => {
        type = b.dataset.aType;
        sheet.querySelectorAll('[data-a-type]').forEach(x => x.classList.toggle('active', x === b));
      });
      $('#a-exclude', sheet).onclick = e => { exclude = !exclude;
        e.currentTarget.classList.toggle('on', exclude);
        e.currentTarget.setAttribute('aria-checked', String(exclude)); };
      // v282: un solo guardar — saldo tecleado, nombre, tipo y «no
      // contar» se aplican juntos; vacío = no ajustar el saldo.
      $('#a-save', sheet).onclick = () => {
        const name = $('#a-name', sheet).value.trim();
        if (!name) { toast('Ponle un nombre a la cuenta.', null, { kind: 'error' }); markInvalid($('#a-name', sheet)); return; }
        if (getState().accounts.some(x => x.id !== a.id && M.normalizeText(x.name) === M.normalizeText(name))) {
          toast('Ya tienes otra cuenta con ese nombre.', null, { kind: 'error' }); markInvalid($('#a-name', sheet)); return;
        }
        const raw = $('#a-amount', sheet).value.trim();
        const cents = raw ? M.parseEUR(raw) : null;
        if (raw && cents === null) { toast('Importe no válido.', null, { kind: 'error' }); markInvalid($('#a-amount', sheet)); return; }
        const saved = dispatch({ msg: cents === null ? 'Cuenta actualizada.' : `${name} ajustado.`, mutate: () => {
          const row = getState().accounts.find(x => x.id === a.id);
          if (!row) return;
          row.name = name; row.type = type;
          if (exclude) row.excludeFromSpendable = true; else delete row.excludeFromSpendable;
          if (cents !== null) M.adjustAccount(getState(), a.id, cents, today());
        } }) !== false;
        if (saved && cents !== null) announce(`Saldo de ${name} ajustado a ${M.fmtEUR(cents)}.`);
        saved && closeSheet();
      };
      const del = $('#a-delete', sheet);
      if (del) del.onclick = () => {
        try {
          dispatch({ msg: 'Cuenta borrada.', mutate: () => M.deleteAccount(getState(), a.id) }) !== false && closeSheet();
        } catch (err) { toast(err.message, null, { kind: 'error' }); }
      };
    });
  }
  function openCategoryMenu(kind, name) {
    const currentBudget = M.budgetsFor(getState())[kind][name];
    openContextMenu(`${name} · ${kind === 'gasto' ? 'Gasto' : 'Ingreso'}`, [
      { ico: 'wallet', label: currentBudget ? `Sobre: ${M.fmtEUR(currentBudget)} al mes` : 'Poner un sobre mensual', fn: () => openSheet(`<h2>Sobre de ${esc(name)}</h2>
        <p class="muted">Un techo mensual suave: Áine te avisa al acercarte y al pasarte, sin bloquear nada.</p>
        ${amountKeypadHTML('budget', { compact: true, label: 'Techo al mes' })}
        <button class="btn" id="budget-save">Guardar sobre</button>
        ${currentBudget ? '<button class="btn secondary mt-10" id="budget-clear">Quitar sobre</button>' : ''}`, sheet => {
        const amount = bindAmountKeypad(sheet, 'budget',
          { initialCents: currentBudget || 0, source: kind });
        $('#budget-save', sheet).onclick = () => {
          const cents = amount.cents();
          if (!(cents > 0)) { toast('Pon un importe mayor que cero, o quita el sobre.', null, { kind: 'error' }); markInvalid($('#budget-display', sheet)?.parentElement); return; }
          dispatch({ msg: 'Sobre guardado.', mutate: () => M.setBudget(getState(), kind, name, cents) }) !== false && closeSheet();
        };
        const clear = $('#budget-clear', sheet);
        if (clear) clear.onclick = () => {
          dispatch({ msg: 'Sobre quitado.', mutate: () => M.setBudget(getState(), kind, name, null) }) !== false && closeSheet();
        };
      }) },
      { ico: 'sliders', label: 'Renombrar categoría', fn: () => openSheet(`<h2>Renombrar categoría</h2>
        ${field('Nuevo nombre', `<input id="cat-new" value="${esc(name)}">`)}
        <button class="btn" id="cat-rename">Renombrar en todo</button>`, sheet => {
        $('#cat-rename', sheet).onclick = () => {
          const v = $('#cat-new', sheet).value.trim().slice(0, 80);
          if (!v) { toast('Ponle un nombre.', null, { kind: 'error' }); markInvalid($('#cat-new', sheet)); return; }
          if (v === '__proto__') { toast('Ese nombre de categoría no se puede usar.', null, { kind: 'error' }); markInvalid($('#cat-new', sheet)); return; }
          if (M.normalizeText(v) !== M.normalizeText(name)
            && M.normalizeCategories(getState().categories)[kind].some(c => M.normalizeText(c) === M.normalizeText(v))) {
            toast('Ya existe una categoría con ese nombre.', null, { kind: 'error' }); markInvalid($('#cat-new', sheet)); return;
          }
          dispatch({ msg: 'Categoría renombrada.', mutate: () => renameCategoryEverywhere(kind, name, v) }) !== false && closeSheet();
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
        dispatch({ msg: 'Categoría borrada y reasignada.', mutate: () => deleteCategoryReassignEverywhere(kind, name, target) }) !== false && closeSheet();
      };
    }));
  }
  return { openTransferSheet, openAddAccount, openMovementContext, deleteMovement, openMovementSheet, openRecurringSheet, confirmDeletePayment, openPaymentContext, openPaySheet, openScheduledSheet, openAdjustSheet, openCategoryMenu, openDeleteCategory };
}
