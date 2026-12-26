// Vista Calendario (mes, semana, gráfica y salto de mes), extraída de app.js
// (Fase 1, Pasos 8 y 9) sin cambio de comportamiento. Factory con
// contexto inyectado: el estado se pide siempre fresco con
// getState() y la navegación con getters/setters, nunca se captura
// el objeto (deshacer, importar y la descarga de sync reasignan el
// estado entero en app.js). Las mutaciones con deshacer pasan por
// dispatch({ msg, mutate }) (Paso 10).
import * as M from './model.js';
import { $, esc, fmtDate, monthName, capFirst, announce, icon, diasConModo, sepCorto } from './util.js';
import { TYPE_LABEL, LEGEND, isPlannedOff, typeLabelFor } from './constants.js';

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createViewCalendario(ctx) {
  const { getState, render, openSheet, closeSheet, field, header, holidaysForYear,
    vacMode, vacUsedCount, today, clampPeriod, dias, getCalMonth,
    setCalMonth, getHoraShow, getChartSel, setMonthSlide, shiftPeriod,
    dayCell, getSubView, prefs, holidayName, getCalWeek } = ctx;
  // ---------- Calendario ----------
  function monthNav(actionPrefix, period, isCurrent) {
    const fin = actionPrefix === 'fin-';
    return `<div class="month-nav${fin ? ' standalone' : ''}">
      <button class="nav-btn" data-action="${actionPrefix}month" data-d="-1" aria-label="Mes anterior">${icon('chevL')}</button>
      <button class="title" data-action="${actionPrefix}month-jump" aria-label="Ir a un mes. Mes mostrado: ${capFirst(monthName(period))}">${capFirst(monthName(period))} <span class="chev" aria-hidden="true">›</span></button>
      <button class="nav-btn" data-action="${actionPrefix}month" data-d="1" aria-label="Mes siguiente">${icon('chevR')}</button>
      ${fin ? '' : `<button class="today-btn ${isCurrent ? '' : 'away'}" data-action="${actionPrefix}today">Hoy</button>`}
    </div>`;
  }
  // v255 (Adri): «Vencido» debajo del texto (detalle a todo ancho)
  // y «Copiar esta semana» al final de la lista.
  // v217 (S4): vista Semana. Reutiliza calendarWeek (modelo puro) y la
  // misma hoja del día que Mes (data-action="day"); la elección Mes|
  // Semana es pref local y nace en Mes en instalaciones existentes.
  function weekHtml() {
    const mondayOf = d => M.addDays(d, -((new Date(d + 'T12:00:00').getDay() + 6) % 7));
    const base = getCalWeek && M.isDateStr(getCalWeek()) ? getCalWeek()
      : mondayOf(getCalMonth() === today().slice(0, 7) ? today() : `${getCalMonth()}-01`);
    const w = M.calendarWeek(getState(), base, { today: today(), holidayName });
    const hours = mins => M.fmtHours(mins).replace('+', '');
    const range = `${fmtDate(w.weekStart, { day: 'numeric', month: 'short' })} – ${fmtDate(w.weekEnd, { day: 'numeric', month: 'short' })}`;
    const rows = w.days.map(d => {
      const sh = d.shift;
      const schedule = sh?.start ? `${esc(sh.start)}${sh.end ? '–' + esc(sh.end) : ''}${sh.shiftMode === 'partido' && sh.start2 ? ` y ${esc(sh.start2)}${sh.end2 ? '–' + esc(sh.end2) : ''}` : ''}` : '';
      const typeLabel = d.type ? typeLabelFor(d.type, d.date, today()) : 'Sin apuntar'; // v230: libre futuro = Libre previsto
      const detail = [schedule, d.minutes ? hours(d.minutes) : '',
        d.bote ? (d.bote.status === 'pendiente' ? 'Bote pendiente de cobrar' : `Bote ${M.fmtEUR(d.bote.amountCents)}`) : '',
        ...d.payments.map(pay => `${pay.status === 'vencido' ? 'Pago vencido' : 'Vence'}: ${esc(pay.name)} ${M.fmtEUR(pay.amountCents)}`),
      ].filter(Boolean).join(' · ');
      const aria = [fmtDate(d.date, { weekday: 'long', day: 'numeric', month: 'long' }),
        typeLabel, d.holiday ? `festivo: ${esc(d.holiday)}` : '', detail,
        d.date === today() ? 'hoy' : ''].filter(Boolean).join(', ');
      const weekend = [0, 6].includes(new Date(d.date + 'T12:00:00').getDay());
      return `<button class="row week-day-row ${esc(d.type || '')}${isPlannedOff(d.type, d.date, today()) ? ' libre-previsto' : ''}${d.date === today() ? ' today' : ''}${weekend ? ' weekend' : ''}"
        data-action="day" data-date="${esc(d.date)}" aria-label="${aria}">
        <span class="week-day-date" aria-hidden="true"><span>${capFirst(fmtDate(d.date, { weekday: 'short' }).replace('.', ''))}</span><strong>${Number(d.date.split('-').pop())}</strong></span>
        <span class="grow"><span class="title lg">${esc(d.holiday && d.type === 'festivo' ? d.holiday : typeLabel)}</span>
        <span class="detail lg">${detail || (d.type ? '' : 'Toca para marcar el día')}</span>${d.overdue ? '<span class="pill bad week-overdue-pill">Vencido</span>' : ''}</span>
        <span class="chev" aria-hidden="true">›</span></button>`;
    }).join('');
    return `<div class="month-nav week-nav">
        <button class="nav-btn" data-action="cal-week" data-d="-7" aria-label="Semana anterior">${icon('chevL')}</button>
        <span class="week-range" aria-live="polite">${range}</span>
        <button class="nav-btn" data-action="cal-week" data-d="7" aria-label="Semana siguiente">${icon('chevR')}</button>
        <button class="today-btn ${w.weekStart === mondayOf(today()) ? '' : 'away'}" data-action="cal-week-today">Hoy</button>
      </div>
      <section class="card list-card week-card" aria-label="Semana del ${range}">${rows}
        <div class="week-foot">
          <span>Horas trabajadas <strong>${hours(w.workedMinutes)}</strong>${w.contractMinutes ? ` de ${hours(w.contractMinutes)} de contrato (${w.diffMinutes >= 0 ? '+' : '−'}${hours(Math.abs(w.diffMinutes))})` : ''}${w.plannedMinutes ? ` · previstas ${hours(w.plannedMinutes)}` : ''}</span>
          <span>Bote <strong>${M.fmtEUR(w.boteCents)}</strong>${w.botePending ? ` · ${w.botePending} pendiente${w.botePending === 1 ? '' : 's'}` : ''}</span>
        </div>
      </section>
      <button class="btn secondary small-btn" data-action="copy-week" data-base="${w.weekStart}">Copiar esta semana a la siguiente</button>`;
  }
  function renderCalendario() {
    const [y, m] = getCalMonth().split('-').map(Number);
    const first = `${getCalMonth()}-01`;
    // Panel completo de un mes (letras + rejilla juntas): el swipe mueve
    // el panel entero dentro de un viewport recortado, con el mes vecino
    // ya pintado al lado. Antes solo se movía la rejilla y las letras se
    // quedaban: todo se desalineaba y asomaba fuera de la tarjeta.
    const monthPanel = (period, side = '') => {
      const [py, pm] = period.split('-').map(Number);
      const off = (new Date(`${period}-01T12:00:00`).getDay() + 6) % 7;
      const dim = M.daysInMonth(py, pm);
      const blanks = n => Array.from({ length: n }, () => '<span class="day-blank" aria-hidden="true"></span>').join('');
      let cells = blanks(off)
        + Array.from({ length: dim }, (_, i) => dayCell(`${period}-${String(i + 1).padStart(2, '0')}`)).join('')
        + blanks((7 - (off + dim) % 7) % 7);
      if (side) cells = cells.replaceAll('data-action="day"', 'tabindex="-1" aria-hidden="true" data-side-day');
      return `<div class="cal-panel${side ? ` side ${side}` : ' current'}"${side ? ' aria-hidden="true" inert' : ''}>
        <div class="weekdays" aria-hidden="true">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<span>${d}</span>`).join('')}</div>
        <div class="cal"${side ? '' : ' id="cal-grid"'}>${cells}</div></div>`;
    };
    const isCurrent = getCalMonth() === today().slice(0, 7);
    const bank = M.hoursBankMinutes(getState());
    // Vacaciones del año mostrado (v193): antes, si solo había en el
    // año siguiente, la línea saltaba a ese año sin decirlo.
    const vacUsed = vacUsedCount(y);
    const vacSoloSiguiente = !getState().shifts.some(s => s.type === 'vacaciones' && s.date.startsWith(String(y)))
      && getState().shifts.some(s => s.type === 'vacaciones' && s.date.startsWith(String(y + 1)));
    const festivos = holidaysForYear(y).filter(([d]) => d.startsWith(getCalMonth()));
    const yearLoaded = M.isHolidayYearOfficial(y, getState().settings);
    const monthBote = M.boteInRange(getState(), first, `${getCalMonth()}-${String(M.daysInMonth(y, m)).padStart(2, '0')}`);
    const workedDays = getState().shifts.filter(s => s.type === 'trabajado' && s.date.startsWith(getCalMonth())).length;
    const year = M.yearStats(getState(), y);
    const sel = getChartSel() && getChartSel().startsWith(String(y)) ? getChartSel() : (isCurrent ? getCalMonth() : null);
    const selMonth = year.months.find(x => x.period === sel);
    const weeks = isCurrent ? weekBars() : null;
    const wdNames = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
    const cmp = M.sameSpanComparison(getState(), today()); // v249: fecha efectiva
    const chartMax = Math.max(1, ...year.months.map(x => x.totalCents));

    // v250 P2-18: leyenda solo con lo presente en el mes visto
    // (antes 8 siempre, dos filas irregulares); rejilla alineada.
    const present = new Set(getState().shifts
      .filter(s => s.date.startsWith(getCalMonth())).map(s => s.type));
    if (getState().bote.some(b => b.date.startsWith(getCalMonth()))) present.add('trabajado');
    if (festivos.length) present.add('festivo');
    const legendOrder = ['trabajado', 'previsto', 'baja', 'festivo', 'libre', 'vacaciones']
      .filter(k => present.has(k));
    const librePrev = getState().shifts.some(s => s.type === 'libre'
      && s.date.startsWith(getCalMonth()) && s.date > today());
    const vencidoMes = M.allPaymentsForMonth(getState(), getCalMonth(), today())
      .some(p => p.status === 'vencido');
    const calView = prefs?.calView === 'semana' ? 'semana' : 'mes';
    const viewSwitch = `<div class="segmented cal-view-switch" role="group" aria-label="Vista del calendario">
      <button data-action="cal-view" data-v="mes" class="${calView === 'mes' ? 'active' : ''}" aria-pressed="${calView === 'mes'}">Mes</button>
      <button data-action="cal-view" data-v="semana" class="${calView === 'semana' ? 'active' : ''}" aria-pressed="${calView === 'semana'}">Semana</button>
    </div>`;
    const main = calView === 'semana' ? `${viewSwitch}${weekHtml()}` : `${viewSwitch}${monthNav('', getCalMonth(), isCurrent)}
      <section class="card cal-card">
        <div class="cal-viewport"><div class="cal-track" id="cal-track">${monthPanel(shiftPeriod(getCalMonth(), -1), 'prev')}${monthPanel(getCalMonth())}${monthPanel(shiftPeriod(getCalMonth(), 1), 'next')}</div></div>
      </section>
      <div class="legend legend-${legendOrder.length + (librePrev ? 1 : 0) + (vencidoMes ? 1 : 0)}" aria-label="Leyenda del calendario">
        ${legendOrder.map(key => { const label = LEGEND.find(([k]) => k === key)[1];
          return `<span><i class="dot dot-${key === 'trabajado' ? 'trab' : key === 'previsto' ? 'prev' : key === 'libre' ? 'libre' : key === 'vacaciones' ? 'vac' : key}"></i>${label}</span>`; }).join('')}
        ${librePrev ? '<span><i class="dot dot-libre-prev"></i>Libre prev.</span>' : ''}
        ${vencidoMes ? '<span aria-label="Pago vencido"><i class="dot overdue-legend-dot"></i>Vencido</span>' : ''}
      </div>`;
    const monthShifts = getState().shifts.filter(s => s.date.startsWith(getCalMonth())).sort((a, b) => a.date.localeCompare(b.date));
    const monthBotes = getState().bote.filter(b => b.date.startsWith(getCalMonth())).sort((a, b) => a.date.localeCompare(b.date));
    const horaAll = [...getState().hora].sort((a, b) => b.date.localeCompare(a.date));
    const horaRows = horaAll.slice(0, getHoraShow());
    const fold = (title, count, rowsHtml, emptyText) => `<details class="fold">
      <summary>${title}<span class="fold-count">${count}</span><span class="chev" aria-hidden="true">›</span></summary>
      <div class="fold-body">${rowsHtml || `<div class="fold-empty">${emptyText}</div>`}</div></details>`;

    // Fase 2: Mes es calendario y leyenda (festivos plegados), Semana
    // la lista semanal y Resumen toda la analítica con listas plegables.
    const festivosFold = festivos.length ? fold(M.holidayRegion(getState().settings) === 'nacionales' ? 'Festivos nacionales estimados' : 'Festivos nacionales y valencianos',
      `${festivos.length} en el mes`, festivos.map(([d, n]) => `<button class="row" data-action="day" data-date="${d}">
        <span class="dot8 dot-fest"></span>
        <span class="grow"><span class="title lg">${esc(n)}</span>
        <span class="detail lg">${capFirst(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></span>
        <span class="chev" aria-hidden="true">›</span></button>`).join(''), '') : '';
    const festivosAviso = !yearLoaded ? `<p class="history-line">Festivos de ${y} calculados por reglas (nacionales y valencianos), sin calendario oficial cargado; los locales se editan en Ajustes.</p>`
      : y >= 2028 ? `<p class="history-line">Festivos de ${y} estimados por reglas, pendientes del DOGV oficial; los locales se editan en Ajustes.</p>` : '';
    const resumen = `
    <div class="mini-stats">
      <section class="card"><div class="label">Trabajados</div><div class="value">${workedDays}</div></section>
      <section class="card"><div class="label">Bote del mes</div><div class="value">${M.fmtEUR(monthBote.totalCents)}</div></section>
    </div>
    <p class="history-line">En ${y} llevas <strong>${M.fmtEUR(year.totalCents)}</strong> de bote en ${dias(year.days)}${year.days ? `, a <strong>${M.fmtEUR(Math.round(year.avgCents))}</strong> de media por día trabajado` : ''}.</p>
    <section class="card card-bars">
      <div class="chart-head"><h2>El bote por meses</h2><span class="chart-total">${y} · ${M.fmtEUR(year.totalCents)}</span></div>
      <div class="bars">${year.months.map((mo, bi) => {
        const h = Math.max(2, Math.round(mo.totalCents / chartMax * 100));
        const cls = mo.period === sel ? 'selected' : mo.period === today().slice(0, 7) ? 'current' : '';
        return `<button class="bar-col ${mo.period === sel ? 'selected' : ''}" data-action="chart-month" data-period="${esc(mo.period)}" aria-label="${esc(capFirst(monthName(mo.period)))}: ${M.fmtEUR(mo.totalCents)}" aria-pressed="${mo.period === sel}">
          <span class="bar-track"><span class="bar ${cls}" data-h="${h}" data-i="${bi}"></span></span>
          <span class="lab">${['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'][Number(mo.period.slice(5, 7)) - 1]}</span></button>`;
      }).join('')}</div>
      <p class="chart-foot">${selMonth
        ? `<strong>${capFirst(monthName(selMonth.period))}</strong>: ${selMonth.days ? `${M.fmtEUR(selMonth.totalCents)} en ${dias(selMonth.days)} · media ${M.fmtEUR(Math.round(selMonth.totalCents / selMonth.days))}` : 'sin bote apuntado.'}${selMonth.period === today().slice(0, 7) && cmp.pct !== null ? ` Comparación justa, mismo tramo: ${cmp.pct >= 0 ? '+' : '−'}${Math.abs(cmp.pct)} % frente al mes anterior a día ${cmp.day}.` : ''}`
        : 'Toca un mes para verlo.'}</p>
    </section>
    ${weeks ? `<section class="card">
      <div class="chart-head"><h2>El bote por semanas</h2><span class="chart-total">${capFirst(monthName(today().slice(0, 7)))}</span></div>
      <div class="bars weeks">${weeks.map((w, bi) => {
        const max = Math.max(1, ...weeks.map(x => x.totalCents));
        return `<div class="bar-col"><span class="bar-value">${w.totalCents ? M.fmtEURCell(w.totalCents) : '·'}</span>
          <span class="bar-track"><span class="bar ${w.current ? 'current' : ''}" data-h="${Math.max(2, Math.round(w.totalCents / max * 100))}" data-i="${bi}"></span></span>
          <span class="lab">${esc(w.label)}</span></div>`;
      }).join('')}</div></section>` : ''}
    <section class="card"><h2>El año en cifras</h2>
      ${year.days ? `<div class="grid2">
        <div class="stat"><div class="label">Total de ${y}</div><div class="value xl">${M.fmtEUR(year.totalCents)}</div></div>
        <div class="stat"><div class="label">Media por día trabajado</div><div class="value xl">${M.fmtEUR(Math.round(year.avgCents))}</div>
          <div class="muted small">${dias(year.days)} con bote</div></div>
        <div class="stat"><div class="label">Mejor día</div><div class="value xl">${M.fmtEUR(year.best.amountCents)}</div>
          <button class="muted small best-day-btn" data-action="day" data-date="${esc(year.best.date)}">${capFirst(fmtDate(year.best.date, { weekday: 'short', day: 'numeric', month: 'short' }))} · ver el día</button></div>
        <div class="stat"><div class="label">Tu mejor día de la semana</div>
          <div class="value xl">${year.bestWeekday ? capFirst(wdNames[year.bestWeekday.weekday]) : '—'}</div>
          <div class="muted small">${year.bestWeekday ? `media de ${M.fmtEUR(Math.round(year.bestWeekday.avg))} en ${dias(year.bestWeekday.days)}` : ''}</div></div>
      </div>` : `<div class="empty"><div class="glyph"><span class="glyph-circle">${icon('calendar')}</span></div>
        <p class="empty-title">Sin bote en ${y} todavía</p><p>Cuando apuntes tu primer bote, aquí verás cómo va tu año de un vistazo.</p>
        <button class="btn" data-action="bote-hoy">Apuntar bote</button></div>`}
    </section>
    ${fold(`Turnos de ${monthName(getCalMonth()).split(' de ')[0]}`, `${monthShifts.length} en el mes`, monthShifts.map(sh =>
      `<button class="row" data-action="day" data-date="${esc(sh.date)}">
        <span class="dot8 dot8-${{ trabajado: 'trab', libre: 'libre', vacaciones: 'vac', baja: 'baja', festivo: 'fest', previsto: 'prev' }[sh.type] || 'prev'}"></span>
        <span class="grow"><span class="title lg">${esc(typeLabelFor(sh.type, sh.date, today()) || 'Día')}</span>
        <span class="detail lg">${capFirst(fmtDate(sh.date, { weekday: 'long', day: 'numeric', month: 'long' }))}${sh.start ? ` · ${esc(sh.start)}–${esc(sh.end)}${sh.shiftMode === 'partido' && sh.start2 ? ` y ${esc(sh.start2)}–${esc(sh.end2)}` : ''}` : ''}</span></span>
        <span class="chev" aria-hidden="true">›</span></button>`).join(''), 'Este mes aún no tiene turnos. Toca un día del calendario para marcarlo.')}
    ${fold('Bote del mes', `${monthBotes.length} en el mes`, monthBotes.map(b =>
      `<button class="row" data-action="day" data-date="${esc(b.date)}">
        <span class="tile-ico orange" aria-hidden="true">${icon('coins')}</span>
        <span class="grow"><span class="title lg">${capFirst(fmtDate(b.date, { weekday: 'long', day: 'numeric' }))}</span>
        <span class="detail lg">${b.status === 'pendiente' ? 'Pendiente de cobrar' : `Cobrado · ${{ efectivo: 'Efectivo', tarjeta: 'Tarjeta', mixto: 'Mixto' }[b.method || 'efectivo']}`}</span></span>
        <span class="amount">${M.fmtEUR(b.amountCents)}</span></button>`).join(''), 'Todavía no hay bote este mes. El primero se apunta en segundos.')}
    ${fold('Ajustes de bolsa', `${horaAll.length} ${horaAll.length === 1 ? 'apuntado' : 'apuntados'}`, horaRows.map(h =>
      `<button class="row" data-action="hora-edit" data-id="${esc(h.id)}"><span class="tile-ico blue" aria-hidden="true">${icon('clock')}</span><span class="grow"><span class="title lg">${esc(h.note || 'Ajuste')}</span>
        <span class="detail lg">${capFirst(fmtDate(h.date, { weekday: 'long', day: 'numeric', month: 'long' }))} · tocar para editar o borrar</span></span>
        <span class="amount">${M.fmtHours(h.minutes)}</span><span class="chev" aria-hidden="true">›</span></button>`).join('')
      + (horaAll.length > horaRows.length ? `<button class="btn secondary small-btn m-8" data-action="hora-more">Ver más (${horaAll.length - horaRows.length} restantes)</button>` : ''), 'Sin ajustes: tu bolsa se mueve sola con tus turnos.')}
    `;
    // v195 (fase 3): una sola página (mes, leyenda, festivos y bolsa
    // arriba) y la analítica en pantalla push «Resumen del año» con
    // fila de entrada; se reutiliza el push/pop y el gesto de borde.
    if (getSubView && getSubView() === 'resumen-ano') return `
    <header class="top sub-top"><button class="back-btn" data-action="pop-view" aria-label="Volver a Calendario">${icon('chevL')}Calendario</button>
      <h1>Resumen del año</h1></header>
    ${resumen}`;
    // v219 C: cabecera baja — el mes ya lo dice la navegación de mes,
    // no se duplica como línea de fecha sobre el título.
    return `<div class="cal-index">
    ${header('Calendario')}
    ${main}
    ${monthShifts.length === 0 && monthBotes.length === 0 && isCurrent ? `<section class="card empty-card">
      <p class="empty-title">Este mes aún está en blanco</p>
      <p class="muted small">Toca un día para marcar turno, libre o vacaciones, o apunta el bote de hoy.</p>
      <div class="btn-row"><button class="btn secondary" data-action="add-shift-today">Apuntar turno</button>
      <button class="btn" data-action="bote-hoy">Apuntar bote</button></div></section>` : ''}
    ${festivosAviso}${festivosFold}
    <section class="card bolsa-card">
      <div class="bolsa-head"><h2>Tu bolsa de horas</h2><div class="bolsa-saldo${bank < 0 ? ' bolsa-negative' : ''}">${M.fmtHours(bank)}</div></div>
      <div class="bolsa-lines">
        ${bank < 0 ? 'Debes tiempo a la empresa.' : bank > 0 ? 'Tiempo a tu favor.' : 'Estás a cero.'}<br>
        Saldo a ${fmtDate(today())} · jornada de referencia ${(getState().settings.workdayMinutes / 60).toString().replace('.', ',')} h/día.<br>
        Vacaciones en ${y}: ${getState().settings.vacationDays ? `${vacUsed} de ${diasConModo(getState().settings.vacationDays, vacMode())} ${getState().settings.vacationDays === 1 ? 'usado' : 'usados'}` : `${diasConModo(vacUsed, vacMode())} ${vacUsed === 1 ? 'marcado' : 'marcados'} (fija tu cupo en Ajustes)`}.${vacSoloSiguiente ? `<br>En ${y} no hay vacaciones marcadas: solo tienes vacaciones marcadas en ${y + 1}.` : ''}
        ${(() => { const w = M.weeklyContractSummary(getState(), today());
          return w.contractMinutes ? `<br>Contrato semanal: ${M.fmtHours(w.workedMinutes).replace('+', '')} trabajadas esta semana de ${M.fmtHours(w.contractMinutes).replace('+', '')} (${w.diffMinutes >= 0 ? '+' : '−'}${M.fmtHours(Math.abs(w.diffMinutes)).replace('+', '')}).` : ''; })()}
      </div>
      <div class="btn-row mt-14">
        <button class="btn secondary small-btn" data-action="hora-adjust">Ajustar bolsa</button>
        <button class="btn secondary small-btn" data-action="vac-range">Vacaciones por rango</button>
      </div>
    </section>
    <section class="card list-card push-entry-card"><button class="row push-entry" data-action="push-view" data-v="resumen-ano">
      <span class="tile-ico blue" aria-hidden="true">${icon('chart')}</span>
      <span class="grow"><span class="title lg">Resumen del año</span>
      <span class="detail lg">Gráficos del bote y tu año en cifras</span></span>
      <span class="chev" aria-hidden="true">${icon('chevR')}</span></button></section></div>`;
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
    const t = today();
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
    // v195 (fase 3): solo selector de año (‹ 2026 ›) y rejilla de 12
    // meses. Fuera el selector nativo de mes y los chips ±1 año:
    // el año se cambia sin salir de la hoja y el mes se toca directo.
    let year = Number(getCalMonth().slice(0, 4));
    const grid = () => Array.from({ length: 12 }, (_, i) => {
      const period = `${String(year).padStart(4, '0')}-${String(i + 1).padStart(2, '0')}`; // v207: año <1000
      return `<button class="chip${period === getCalMonth() ? ' active' : ''}" data-period="${esc(period)}"
        aria-pressed="${period === getCalMonth()}" aria-label="${esc(capFirst(monthName(period)))}">${capFirst(sepCorto(new Intl.DateTimeFormat('es-ES', { month: 'short' }).format(new Date(period + '-15T12:00:00')).replace('.', '')))}</button>`;
    }).join('');
    openSheet(`<h2>Ir a un mes</h2>
      <div class="mj-year">
        <button class="nav-btn" id="mj-prev-year" aria-label="Año anterior">${icon('chevL')}</button>
        <span class="mj-year-label" id="mj-year-label" aria-live="polite">${year}</span>
        <button class="nav-btn" id="mj-next-year" aria-label="Año siguiente">${icon('chevR')}</button>
      </div>
      <div class="month-grid" id="mj-grid" role="group" aria-labelledby="mj-year-label">${grid()}</div>`, sheet => {
      const paint = () => {
        $('#mj-year-label', sheet).textContent = String(year);
        $('#mj-grid', sheet).innerHTML = grid();
        sheet.querySelectorAll('[data-period]').forEach(b => b.onclick = () => {
          setMonthSlide(b.dataset.period > getCalMonth() ? 1 : -1);
          setCalMonth(clampPeriod(b.dataset.period)); closeSheet(); render();
          announce(capFirst(monthName(getCalMonth())));
        });
      };
      $('#mj-prev-year', sheet).onclick = () => { year = Math.max(1, year - 1); paint(); };
      $('#mj-next-year', sheet).onclick = () => { year = Math.min(9999, year + 1); paint(); };
      paint();
    });
  }
  return { monthNav, renderCalendario, miniLine, weekBars, openMonthJump };
}
