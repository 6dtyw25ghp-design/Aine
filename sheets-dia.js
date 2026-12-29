// Hojas del día. Factory: estado fresco con getState(), nunca capturado.
import * as M from './model.js';
import { $, esc, fmtDate, capFirst, icon, markInvalid } from './util.js';
import { TYPE_LABEL, isPlannedOff, typeLabelFor } from './constants.js';

// Inicio=fin no es un turno de 24 h (el modelo lo cuenta 0) y un
// descanso mayor que el turno deja la bolsa en negativo fantasma.
// Turno ya validaba el descanso pero contaba inicio=fin como 1440;
// Cerrar el día no validaba ninguno de los dos.
/** @param {{start?:string,end?:string,start2?:string,end2?:string,shiftMode?:string,breakMinutes?:number}} [o] */
export function shiftTimeProblem({ start, end, start2, end2, shiftMode, breakMinutes } = {}) {
  const partido = shiftMode === 'partido';
  if (start && end && start === end) return 'equal';
  if (partido && start2 && end2 && start2 === end2) return 'equal';
  const gross = M.shiftMinutes({ start, end, start2, end2, shiftMode, breakMinutes: 0 });
  if ((Number(breakMinutes) || 0) > gross) return 'break';
  return null;
}
const timeProblemToast = (toast, sheet, problem, ids) => {
  if (problem === 'equal') {
    toast('Inicio y fin son la misma hora: revisa el turno, no es un turno de 24 h.', null, { kind: 'error' });
    markInvalid($(`#${$(`#${ids.start}`, sheet)?.value === $(`#${ids.end}`, sheet)?.value ? ids.end : ids.end2}`, sheet));
  } else {
    toast('El descanso es mayor que el turno: revisa las horas.', null, { kind: 'error' });
    markInvalid($(`#${ids.break}`, sheet));
  }
};

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createSheetsDia(ctx) {
  const { getState, toast, dispatch, openSheet, closeSheet, chainSheet, amountKeypadHTML,
    bindAmountKeypad, field, signField, accountOptions, categoryOptions, holidayName, vibrate,
    today, dayType } = ctx;
  // Plantilla de horario (Fase 3 v9): el turno de ese día si lo hay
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
  // Fecha plegada cuando es hoy (Fase 3 v9): un resumen tocable de 44px
  // que despliega el campo; otro día el campo va visible como siempre.
  // El input sigue en el DOM con su id: guardar no cambia.
  function dateField(id, date) {
    const input = `<input type="date" id="${id}" value="${date}">`;
    if (date !== today()) return field('Fecha', input);
    const label = capFirst(fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' }));
    return `<details class="date-fold"><summary>Fecha · hoy, ${label.toLowerCase()}<span class="chev" aria-hidden="true">›</span></summary>${field('Fecha', input)}</details>`;
  }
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
      ${field('Fecha', `<input type="date" id="h-date" value="${esc(existing?.date || today())}">`)}
      ${field('Concepto', `<input id="h-note" placeholder="Hora debida…" value="${esc(existing?.note || '')}">`)}
      <button class="btn" id="h-save">Guardar ajuste</button>
      ${existing ? '<button class="btn danger mt-10" id="h-delete">Borrar ajuste</button>' : ''}`, sheet => {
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
        dispatch({ msg: 'Ajuste de bolsa borrado.', mutate: () => { getState().hora = getState().hora.filter(h => h.id !== existing.id); } }) !== false && closeSheet();
      };
      $('#h-save', sheet).onclick = () => {
        const raw = String(amount.value).trim();
        const v = /^-?\d+([.,]\d{1,4})?$/.test(raw) ? parseFloat(raw.replace(',', '.')) : NaN;
        const date = $('#h-date', sheet).value;
        // Mandan los minutos ya redondeados (v199): 0,0001 h no guarda un 0.
        const minutes = Number.isFinite(v) ? Math.round(v * 60) : NaN;
        if (!minutes || Math.abs(minutes) > 744 * 60) { toast('Importe de horas no válido.', null, { kind: 'error' }); markInvalid(amount); return; }
        if (!M.isDateStr(date)) { toast('Fecha no válida.', null, { kind: 'error' }); markInvalid($('#h-date', sheet)); return; }
        // La fila se rebusca por id (v199): si el estado se reasignó con
        // la hoja abierta, escribir en la capturada no guardaba nada.
        if (existing && !getState().hora.some(h => h.id === existing.id)) {
          toast('Ese ajuste ya no está: cierra y vuelve a abrirlo.', null, { kind: 'error' }); return;
        }
        dispatch({ msg: 'Bolsa ajustada.', mutate: () => {
          const row = existing ? getState().hora.find(h => h.id === existing.id) : null;
          if (row) Object.assign(row, { date, minutes, note: $('#h-note', sheet).value.trim() });
          else if (!existing) getState().hora.push({ id: M.uid(), date, minutes, note: $('#h-note', sheet).value.trim() });
        } }) !== false && closeSheet();
      };
    });
  }
  function openBoteSheet(date) {
    const existing = getState().bote.find(b => b.date === date);
    let pending = existing?.status === 'pendiente';
    let method = existing?.method || 'efectivo';
    openSheet(`<h2>Bote</h2>
      ${amountKeypadHTML('b')}
      ${field('Fecha', `<input type="date" id="b-date" value="${date}">`)}
      <div class="field"><label>Método</label><div class="segmented seg-3" id="b-method">
        ${[['efectivo','Efectivo'],['tarjeta','Tarjeta'],['mixto','Mixto']].map(([v,l]) =>
          `<button type="button" data-method="${v}" class="${method === v ? 'active' : ''}">${l}</button>`).join('')}
      </div></div>
      <div id="b-mixed" ${method === 'mixto' ? '' : 'hidden'}>
        ${field('En efectivo (€)', `<input id="b-cash" inputmode="decimal" placeholder="0,00" value="${(existing?.cashCents != null ? existing.cashCents : Math.round((existing?.amountCents || 0) / 2)) ? ((existing?.cashCents != null ? existing.cashCents : Math.round((existing?.amountCents || 0) / 2))/100).toFixed(2).replace('.',',') : ''}">`)}
        <p class="muted small">El resto entra por tarjeta en Banco.</p>
      </div>
      ${field('Nota (opcional)', `<input id="b-note" value="${esc(existing?.note || '')}" placeholder="Nota del bote…">`)}
      <div class="field"><label>Estado</label><div class="segmented m-0" id="b-status">
        <button type="button" data-status="cobrado" class="${pending ? '' : 'active'}">Ya cobrado</button>
        <button type="button" data-status="pendiente" class="${pending ? 'active' : ''}">Pendiente</button>
      </div></div>
      <button class="btn" id="b-save">Guardar bote</button>
      ${existing ? '<button class="btn danger mt-10" id="b-delete">Borrar bote</button>' : ''}`, sheet => {
      const amount = bindAmountKeypad(sheet, 'b', { initialCents: existing?.amountCents || 0, source: 'bote' });
      sheet.querySelectorAll('[data-method]').forEach(b => b.onclick = () => {
        method = b.dataset.method;
        sheet.querySelectorAll('[data-method]').forEach(x => x.classList.toggle('active', x === b));
        $('#b-mixed', sheet).hidden = method !== 'mixto';
      });
      sheet.querySelectorAll('[data-status]').forEach(b => b.onclick = () => {
        pending = b.dataset.status === 'pendiente';
        sheet.querySelectorAll('[data-status]').forEach(x => x.classList.toggle('active', x === b));
      });
      $('#b-save', sheet).onclick = () => {
        const d = $('#b-date', sheet).value;
        // Pendiente puede ir sin importe: aún no sabes cuánto te darán.
        const cents = amount.cents() ?? (pending ? 0 : null);
        if (!M.isDateStr(d) || cents === null || cents < 0 || (!pending && cents <= 0)) { toast('Revisa la fecha y el importe.', null, { kind: 'error' }); markInvalid(!M.isDateStr(d) ? $('#b-date', sheet) : $('#b-display', sheet)?.parentElement); return; }
        // v283: también sin bote de origen — cambiar la fecha a un día
        // con bote lo sobrescribía en silencio (saldo incluido).
        if (getState().bote.some(b => b.date === d) && !(existing && d === date)) {
          toast('Ese día ya tiene bote: edítalo o bórralo antes de apuntar este.', null, { kind: 'error' }); return;
        }
        const cashCents = method === 'mixto' ? M.parseEUR($('#b-cash', sheet).value) : null;
        if (method === 'mixto' && (cashCents === null || cashCents < 0 || cashCents > cents)) { toast('Revisa cuánto va en efectivo.', null, { kind: 'error' }); markInvalid($('#b-cash', sheet)); return; }
        dispatch({ msg: 'Bote apuntado.', mutate: () => {
          const data = { date: d, amountCents: cents, status: pending ? 'pendiente' : 'cobrado',
            method, cashCents, note: $('#b-note', sheet).value.trim() };
          // Mover conserva entrada, patas y cuentas; borrar y recrear no.
          if (existing) M.moveBote(getState(), date, data);
          else M.upsertBote(getState(), data);
        } }) !== false && closeSheet();
      };
      const del = $('#b-delete', sheet);
      if (del) del.onclick = () => { dispatch({ msg: 'Bote borrado.', mutate: () => M.deleteBote(getState(), date) }) !== false && closeSheet(); };
    });
  }
  function openShiftSheet(date) {
    const sh = getState().shifts.find(s => s.date === date);
    const tpl = shiftTemplate(date);
    let type = sh?.type || (date > today() ? 'previsto' : 'trabajado'); // v273: futuro nace previsto
    let shiftMode = (sh?.start ? sh.shiftMode : tpl?.shiftMode) || 'seguido';
    const tplBreak = sh?.start ? (sh.breakMinutes || 0) : (tpl?.breakMinutes || 0);
    openSheet(`<h2>Turno o día</h2>
      ${dateField('s-date', date)}
      <div class="field"><label>Tipo</label><div class="chips" id="s-types">
        ${Object.entries(TYPE_LABEL).map(([v, l]) => `<button class="chip ${v === type ? 'active' : ''}" data-type="${v}"${v === 'libre' ? ` aria-label="${isPlannedOff(v, date, today()) ? 'Libre previsto' : 'Libre'}"` : ''}>${v === 'libre' && isPlannedOff(v, date, today()) ? 'Libre prev.' : l}</button>`).join('')}
      </div></div>
      <div id="s-time-fields"><div class="field"><label>Turno</label><div class="segmented m-0" id="s-mode">
        ${[['seguido','Seguido'],['partido','Partido']].map(([v,l]) =>
          `<button type="button" data-mode="${v}" class="${shiftMode === v ? 'active' : ''}">${l}</button>`).join('')}
      </div></div>
      <div class="grid2">
        ${field('Inicio', `<input type="time" id="s-start" value="${esc(sh?.start || tpl?.start || '09:00')}">`)}
        ${field('Fin', `<input type="time" id="s-end" value="${esc(sh?.end || tpl?.end || '17:00')}">`)}
      </div>
      <div id="s-second" ${shiftMode === 'partido' ? '' : 'hidden'}><div class="grid2">
        ${field('Segundo tramo · inicio', `<input type="time" id="s-start2" value="${esc(sh?.start2 || tpl?.start2 || '19:00')}">`)}
        ${field('Segundo tramo · fin', `<input type="time" id="s-end2" value="${esc(sh?.end2 || tpl?.end2 || '23:00')}">`)}
      </div></div>
      ${field('Descanso', `<select id="s-break">${[...new Set([0,15,30,45,60,90,120,tplBreak])].sort((a,b)=>a-b).map(v => `<option value="${v}" ${tplBreak === v ? 'selected' : ''}>${v ? v + ' min' : 'Sin descanso'}</option>`).join('')}</select>`)}
      <div class="field"><label>Repetir esta semana</label><div class="chips" id="s-repeat-days">
        ${[['L','lunes'],['M','martes'],['X','miércoles'],['J','jueves'],['V','viernes'],['S','sábado'],['D','domingo']]
          .map(([l,n],i) => `<button type="button" class="chip" data-repeat-day="${i}" aria-pressed="false" aria-label="Repetir el ${n}">${l}</button>`).join('')}
      </div></div>
      </div><p class="muted small">Un turno previsto no cuenta en la bolsa ni se marca trabajado hasta que apuntes el bote o lo confirmes. Al repetir se salta los días ya apuntados.</p>
      <button class="btn" id="s-save">Guardar</button>
      ${sh ? '<button class="btn danger mt-10" id="s-delete">Borrar marca</button>' : ''}`, sheet => {
      const paintType = () => {
        $('#s-time-fields', sheet).hidden = !(type === 'trabajado' || type === 'previsto');
        sheet.querySelectorAll('[data-type]').forEach(x => x.classList.toggle('active', x.dataset.type === type));
        // v230: si la fecha pasa a futura, el chip Libre se nombra
        // «Libre prev.» (Libre previsto); si vuelve a hoy/pasado, Libre.
        const d = $('#s-date', sheet)?.value || date;
        const libreChip = sheet.querySelectorAll('[data-type]').find?.(x => x.dataset.type === 'libre')
          || [...sheet.querySelectorAll('[data-type]')].find(x => x.dataset.type === 'libre');
        if (libreChip) {
          const planned = isPlannedOff('libre', d, today());
          libreChip.textContent = planned ? 'Libre prev.' : 'Libre';
          libreChip.setAttribute?.('aria-label', planned ? 'Libre previsto' : 'Libre');
        }
      };
      const dateInput = $('#s-date', sheet);
      if (dateInput?.addEventListener) dateInput.addEventListener('change', paintType);
      sheet.querySelectorAll('[data-type]').forEach(c => c.onclick = () => { type = c.dataset.type; paintType(); });
      paintType();
      const repeatDays = new Set();
      sheet.querySelectorAll('[data-repeat-day]').forEach(c => c.onclick = () => {
        const i = Number(c.dataset.repeatDay);
        if (repeatDays.has(i)) repeatDays.delete(i); else repeatDays.add(i);
        c.classList.toggle('active', repeatDays.has(i));
        c.setAttribute('aria-pressed', String(repeatDays.has(i)));
      });
      sheet.querySelectorAll('[data-mode]').forEach(c => c.onclick = () => {
        shiftMode = c.dataset.mode;
        sheet.querySelectorAll('[data-mode]').forEach(x => x.classList.toggle('active', x === c));
        $('#s-second', sheet).hidden = shiftMode !== 'partido';
      });
      $('#s-save', sheet).onclick = () => {
        const d = $('#s-date', sheet).value;
        if (!M.isDateStr(d)) { toast('Fecha no válida.', null, { kind: 'error' }); markInvalid($('#s-date', sheet)); return; }
        const withTime = type === 'trabajado' || type === 'previsto';
        if (getState().bote.some(b => b.date === d) && type !== 'trabajado') {
          toast('Ese día tiene bote y queda como trabajado: elige Trabajado o borra el bote antes.', null, { kind: 'error' }); return;
        }
        if (d !== date && getState().shifts.some(x => x.date === d)) {
          toast('Ese día ya tiene una marca: edítala o bórrala antes de mover esta.', null, { kind: 'error' }); return;
        }
        if (d !== date && getState().bote.some(b => b.date === date)) {
          toast('Este día tiene bote: su marca de trabajado no se puede mover.', null, { kind: 'error' }); return;
        }
        const breakMinutes = Math.min(720, Math.max(0, parseInt($('#s-break', sheet).value, 10) || 0));
        if (withTime) {
          const problem = shiftTimeProblem({ start: $('#s-start', sheet).value,
            end: $('#s-end', sheet).value, start2: $('#s-start2', sheet).value,
            end2: $('#s-end2', sheet).value, shiftMode, breakMinutes });
          if (problem) { timeProblemToast(toast, sheet, problem,
            { start: 's-start', end: 's-end', end2: 's-end2', break: 's-break' }); return; }
        }
        dispatch({ msg: 'Día apuntado.', mutate: () => {
          getState().shifts = getState().shifts.filter(s => s.date !== d && s.date !== date);
          const shift = { ...(sh || {}), id: sh?.id || M.uid(), date: d, type,
            previousType: d === date && type === 'trabajado' && !($('#s-start', sheet).value && $('#s-end', sheet).value) ? (sh?.previousType || null) : null, // v325 horario manual
            convertedFromPrevisto: d === date && type === 'trabajado' ? !!sh?.convertedFromPrevisto : false,
            confirmedFromPrevisto: d === date && type === 'trabajado' ? !!sh?.confirmedFromPrevisto : false,
            start: withTime ? $('#s-start', sheet).value : null, end: withTime ? $('#s-end', sheet).value : null,
            shiftMode: withTime ? shiftMode : 'seguido',
            start2: withTime && shiftMode === 'partido' ? $('#s-start2', sheet).value : null,
            end2: withTime && shiftMode === 'partido' ? $('#s-end2', sheet).value : null,
            breakMinutes: withTime ? breakMinutes : 0, note: sh?.note || '', auto: false }; // v318: editar a mano limpia auto
          getState().shifts.push(shift);
          if (withTime && repeatDays.size) {
            const monday = M.addDays(d, -((new Date(d + 'T12:00:00').getDay() + 6) % 7));
            for (const i of repeatDays) {
              const rd = M.addDays(monday, i);
              if (rd === d || getState().shifts.some(x => x.date === rd)) continue;
              if (getState().bote.some(b => b.date === rd) && type !== 'trabajado') continue;
              getState().shifts.push({ ...shift, id: M.uid(), date: rd, auto: false,
                type: rd > today() && type === 'trabajado' ? 'previsto' : type, // v273: como copyWeek
                previousType: null, convertedFromPrevisto: false, confirmedFromPrevisto: false });
            }
          }
        } }) !== false && closeSheet();
      };
      const del = $('#s-delete', sheet);
      if (del) del.onclick = () => {
        if (getState().bote.some(b => b.date === date)) { toast('Ese día tiene bote: no se puede quitar la marca de trabajado.', null, { kind: 'error' }); return; }
        dispatch({ msg: 'Marca borrada.', mutate: () => { getState().shifts = getState().shifts.filter(s => s.date !== date); } }) !== false && closeSheet();
      };
    });
  }
  function openCloseDay(date) {
    // Madrugada (v12 Fase 2): si es antes de la hora de cambio de día
    // y se pidió cerrar «hoy», se cierra ayer, que es el turno que
    // acabó pasada la medianoche. La fecha sigue editable en detalles.
    const cutoff = getState().settings.dayCutoffHour || 0;
    const effective = M.effectiveToday(new Date(), cutoff);
    const madrugada = cutoff && date === M.todayStr() && effective !== date;
    if (madrugada) date = effective;
    const sh = getState().shifts.find(s => s.date === date);
    const tpl = shiftTemplate(date);
    const isFree = sh && sh.type !== 'trabajado' && sh.type !== 'previsto';
    let shiftMode = (sh?.start ? sh.shiftMode : tpl?.shiftMode) || 'seguido';
    const tplBreak = sh?.start ? (sh.breakMinutes || 0) : (tpl?.breakMinutes || 0);
    let method = getState().bote.find(b => b.date === date)?.method || 'efectivo';
    const pendientePrevio = getState().bote.find(b => b.date === date)?.status === 'pendiente';
    // v303 (Adri): el bote pendiente antiguo sigue visible al cerrar
    // el día, aunque sea de otra fecha: no se pierde de vista ni se
    // cobra solo al cerrar hoy.
    const pendientesAnteriores = getState().bote
      .filter(b => b.status === 'pendiente' && b.date !== date)
      .sort((a, b) => a.date.localeCompare(b.date));
    openSheet(`<h2>Cerrar el día</h2>
      ${pendientePrevio ? '<p class="muted">Este bote está pendiente de cobrar: seguirá pendiente al cerrar el día. Cuando lo cobres, márcalo «Ya cobrado» desde Bote.</p>' : ''}
      ${pendientesAnteriores.map(b => `<p class="muted">Bote pendiente de cobrar desde el ${fmtDate(b.date)}: sigue pendiente; cuando lo cobres, márcalo «Ya cobrado» desde Bote.</p>`).join('')}
      ${madrugada ? '<p class="muted">Es de madrugada: cerramos ayer, que es cuando acabó tu turno. Si no, cambia la fecha en «Más detalles».</p>' : ''}
      ${amountKeypadHTML('c', { label: 'Bote', compact: true })}
      <div class="field"><label>Método del bote</label><div class="segmented seg-3" id="c-method">
        ${[['efectivo','Efectivo'],['tarjeta','Tarjeta'],['mixto','Mixto']].map(([v,l]) =>
          `<button type="button" data-cmethod="${v}" class="${method === v ? 'active' : ''}">${l}</button>`).join('')}
      </div></div>
      <div id="c-mixed" ${method === 'mixto' ? '' : 'hidden'}>
        ${field('En efectivo (€)', `<input id="c-cash" inputmode="decimal" placeholder="0,00" value="${(() => { const b = getState().bote.find(x => x.date === date); const c = b?.cashCents != null ? b.cashCents : Math.round((b?.amountCents || 0) / 2); return c ? (c/100).toFixed(2).replace('.',',') : ''; })()}">`)}
      </div>
      <details class="close-details"><summary>Más detalles<span class="chev" aria-hidden="true">›</span></summary>
      ${dateField('c-date', date)}
      <div class="row"><span class="grow"><span class="title">¿Has trabajado?</span></span>
        <button class="switch ${isFree ? '' : 'on'}" id="c-worked" role="switch" aria-checked="${!isFree}" aria-label="¿Has trabajado?"></button></div>
      <div id="c-shift-fields"><div class="field"><label>Turno</label><div class="segmented m-0" id="c-mode">
        ${[['seguido','Seguido'],['partido','Partido']].map(([v,l]) =>
          `<button type="button" data-cmode="${v}" class="${shiftMode === v ? 'active' : ''}">${l}</button>`).join('')}
      </div></div>
      <div class="grid2">
        ${field('Inicio', `<input type="time" id="c-start" value="${esc(sh?.start || tpl?.start || '09:00')}">`)}
        ${field('Fin', `<input type="time" id="c-end" value="${esc(sh?.end || tpl?.end || '17:00')}">`)}
      </div>
      <div id="c-second" ${shiftMode === 'partido' ? '' : 'hidden'}><div class="grid2">
        ${field('Segundo tramo · inicio', `<input type="time" id="c-start2" value="${esc(sh?.start2 || tpl?.start2 || '19:00')}">`)}
        ${field('Segundo tramo · fin', `<input type="time" id="c-end2" value="${esc(sh?.end2 || tpl?.end2 || '23:00')}">`)}
      </div></div>
      ${field('Descanso', `<select id="c-break">${[...new Set([0,15,30,45,60,90,120,tplBreak])].sort((a,b)=>a-b).map(v => `<option value="${v}" ${tplBreak === v ? 'selected' : ''}>${v ? v + ' min' : 'Sin descanso'}</option>`).join('')}</select>`)}
      </div>
      ${field('Gasto del día (€, opcional)', `<input id="c-expense" inputmode="decimal" placeholder="0,00" value="${(() => { const g = M.dayExpenseMovement(getState(), date); return g ? (g.amountCents/100).toFixed(2).replace('.',',') : ''; })()}">`)}
      <div class="grid2">
        ${field('Categoría del gasto', `<select id="c-expense-cat">${categoryOptions(M.dayExpenseMovement(getState(), date)?.category || 'Otros', 'gasto')}</select>`)}
        ${field('Cuenta del gasto', `<select id="c-expense-account">${accountOptions(M.dayExpenseMovement(getState(), date)?.accountId || M.cashAccount(getState()).id)}</select>`)}
      </div>
      </details>
      <button class="btn" id="c-save">Cerrar el día<span class="chev" aria-hidden="true">›</span></button></div>`, sheet => {
      const existingBote = getState().bote.find(b => b.date === date);
      // v283: el gasto viene precargado del día abierto; si la fecha
      // cambia y no se tocó, no viaja al día destino ni lo borra.
      let expenseTouched = false;
      $('#c-expense', sheet)?.addEventListener?.('input', () => { expenseTouched = true; });
      const amount = bindAmountKeypad(sheet, 'c', { initialCents: existingBote?.amountCents || 0, source: 'bote' });
      let worked = !isFree;
      const paintWorked = () => {
        const sw = $('#c-worked', sheet);
        sw.classList.toggle('on', worked); sw.setAttribute('aria-checked', String(worked));
        $('#c-shift-fields', sheet).hidden = !worked;
      };
      $('#c-worked', sheet).onclick = () => { worked = !worked; paintWorked(); };
      paintWorked();
      sheet.querySelectorAll('[data-cmode]').forEach(c => c.onclick = () => {
        shiftMode = c.dataset.cmode;
        sheet.querySelectorAll('[data-cmode]').forEach(x => x.classList.toggle('active', x === c));
        $('#c-second', sheet).hidden = shiftMode !== 'partido';
      });
      sheet.querySelectorAll('[data-cmethod]').forEach(c => c.onclick = () => {
        method = c.dataset.cmethod;
        sheet.querySelectorAll('[data-cmethod]').forEach(x => x.classList.toggle('active', x === c));
        $('#c-mixed', sheet).hidden = method !== 'mixto';
      });
      $('#c-save', sheet).onclick = () => {
        const d = $('#c-date', sheet).value;
        if (!M.isDateStr(d)) { toast('Fecha no válida.', null, { kind: 'error' }); markInvalid($('#c-date', sheet)); return; }
        const bote = amount.entered() ? amount.cents() : null;
        const expenseRaw = $('#c-expense', sheet).value.trim();
        const expense = M.parseEUR(expenseRaw);
        // Texto tecleado que no es un importe válido no se traga (v199):
        // antes «abc» o «-5» cerraban el día ignorando el gasto.
        if (expenseRaw && (expense === null || expense < 0)) {
          toast('Revisa el gasto del día: pon un importe o déjalo vacío.', null, { kind: 'error' }); markInvalid($('#c-expense', sheet)); return;
        }
        const cashCents = method === 'mixto' && bote !== null ? M.parseEUR($('#c-cash', sheet).value) : null;
        if (method === 'mixto' && bote !== null && bote > 0 && (cashCents === null || cashCents < 0 || cashCents > bote)) {
          toast('Revisa cuánto va en efectivo.', null, { kind: 'error' }); markInvalid($('#c-cash', sheet)); return;
        }
        if (worked) {
          const problem = shiftTimeProblem({ start: $('#c-start', sheet).value,
            end: $('#c-end', sheet).value, start2: $('#c-start2', sheet).value,
            end2: $('#c-end2', sheet).value, shiftMode,
            breakMinutes: parseInt($('#c-break', sheet).value, 10) || 0 });
          if (problem) { timeProblemToast(toast, sheet, problem,
            { start: 'c-start', end: 'c-end', end2: 'c-end2', break: 'c-break' }); return; }
        }
        if (!worked && bote > 0) { toast('Con bote, el día queda como trabajado: activa «¿Has trabajado?» o quita el bote.', null, { kind: 'error' }); return; }
        if (!worked && getState().bote.some(b => b.date === d)) {
          toast('Ese día tiene bote: queda como trabajado. Borra el bote si no trabajaste.', null, { kind: 'error' }); return;
        }
        if (d !== date && existingBote) {
          toast('Este día ya tiene bote: muévelo desde su hoja, no desde Cerrar el día.', null, { kind: 'error' }); return;
        }
        if (d !== date && bote > 0 && getState().bote.some(b => b.date === d)) {
          toast('Ese día ya tiene bote: edítalo desde su hoja.', null, { kind: 'error' }); return;
        }
        const target0 = getState().shifts.find(s => s.date === d);
        if (worked && target0 && ['vacaciones', 'baja', 'festivo'].includes(target0.type) && !getState().bote.some(b => b.date === d)) {
          toast(`Ese día está como ${TYPE_LABEL[target0.type].toLowerCase()}: cerrar el día no lo pisa. Cámbialo desde «Editar turno o día» si de verdad trabajaste.`, null, { kind: 'error' });
          return;
        }
        dispatch({ msg: 'Día cerrado.', mutate: () => M.closeDay(getState(), {
          date: d, worked, shiftMode,
          start: worked ? $('#c-start', sheet).value : null,
          end: worked ? $('#c-end', sheet).value : null,
          start2: worked && shiftMode === 'partido' ? $('#c-start2', sheet).value : null,
          end2: worked && shiftMode === 'partido' ? $('#c-end2', sheet).value : null,
          breakMinutes: worked ? parseInt($('#c-break', sheet).value, 10) || 0 : 0,
          boteCents: bote, method, cashCents,
          expenseCents: d !== date && !expenseTouched ? null : expense > 0 ? expense : null,
          expenseCategory: $('#c-expense-cat', sheet).value,
          expenseAccountId: $('#c-expense-account', sheet).value,
          clearExpense: !(d !== date && !expenseTouched) && (!expenseRaw || expense === 0),
        }) }) !== false && closeSheet();
      };
    });
  }
  function openDaySheet(date, slideDir = 0) {
    const sh = getState().shifts.find(s => s.date === date);
    const bote = getState().bote.find(b => b.date === date);
    const type = dayType(date);
    const impact = sh ? M.shiftImpact(getState(), sh) : 0;
    openSheet(`<h2>${capFirst(fmtDate(date, { weekday: 'long', day: 'numeric', month: 'short' }))}</h2>
      <div class="day-block ${type || ''}${isPlannedOff(type, date, today()) ? ' libre-previsto' : ''}">
        <div class="db-type">${type ? typeLabelFor(type, date, today()) : 'Sin apuntar'}${date === today() ? ' · hoy' : ''}</div>
        <div class="db-detail">${[
          sh?.start ? `${esc(sh.start)}${sh.end ? '–' + esc(sh.end) : ''}${sh.shiftMode === 'partido' && sh.start2 ? ` y ${esc(sh.start2)}${sh.end2 ? '–' + esc(sh.end2) : ''}` : ''}${sh.breakMinutes ? ` · descanso ${sh.breakMinutes} min` : ''} · ${(Math.round(M.shiftMinutes(sh) / 60 * 10) / 10).toString().replace('.', ',')} h` : '',
          sh?.type === 'trabajado' && sh.start ? `Bolsa ${M.fmtHours(impact).replace(' h','')} h` : '',
          bote ? `Bote ${bote.status === 'pendiente' ? 'pendiente de cobrar' : `${M.fmtEUR(bote.amountCents)} · ${{efectivo:'Efectivo',tarjeta:'Tarjeta',mixto:'Mixto'}[bote.method || 'efectivo']}`}${bote.note ? ` · ${esc(bote.note)}` : ''}` : 'Sin bote',
          holidayName(date) ? `Festivo: ${esc(holidayName(date))}` : '',
        ].filter(Boolean).reduce((acc, x, i) => acc + (i === 1 ? ' · ' : i ? '<br>' : '') + x, '')}</div>
      </div>
      ${sh?.type === 'previsto' ? '<button class="btn mb-10" id="d-confirm">Confirmar turno trabajado</button>' : ''}
      <div class="sheet-group"><button class="menu-item" id="d-bote"><span class="ico">${icon('euro')}</span><span class="grow">${bote ? 'Editar bote' : 'Apuntar bote'}</span><span class="chev" aria-hidden="true">›</span></button>
      <button class="menu-item" id="d-shift"><span class="ico">${icon('calendar')}</span><span class="grow">Editar turno o día</span><span class="chev" aria-hidden="true">›</span></button>
      <button class="menu-item" id="d-close"><span class="ico">${icon('bolt')}</span><span class="grow">Cerrar el día</span><span class="chev" aria-hidden="true">›</span></button></div>`, sheet => {
      const go = fn => () => chainSheet(fn);
      $('#d-bote', sheet).onclick = go(() => openBoteSheet(date));
      $('#d-shift', sheet).onclick = go(() => openShiftSheet(date));
      $('#d-close', sheet).onclick = go(() => openCloseDay(date));
      sheet.querySelector('[data-sheet-prev]').onclick = () => openDaySheet(M.addDays(date, -1), -1); // v223: en sitio, deslizando
      sheet.querySelector('[data-sheet-next]').onclick = () => openDaySheet(M.addDays(date, 1), 1);
      const confirm = $('#d-confirm', sheet);
      if (confirm) confirm.onclick = () => {
        dispatch({ msg: 'Turno confirmado.', mutate: () => M.confirmShift(getState(), date) }) !== false && closeSheet();
      };
    }, { nav: 'day', detent: 'day', slide: slideDir, label: capFirst(fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' })) });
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
      { ico: 'euro', label: bote ? 'Editar bote' : 'Apuntar bote', fn: () => openBoteSheet(date) },
      { ico: 'clock', label: 'Editar turno o día', fn: () => openShiftSheet(date) },
      { ico: 'bolt', label: 'Cerrar el día', fn: () => openCloseDay(date) },
    ]);
  }
  return { openHoraAdjust, openBoteSheet, openShiftSheet, openCloseDay, openDaySheet, openContextMenu, openDayContext };
}
