// Vista Calendario. Factory: estado fresco con getState(), nunca capturado.
import * as M from './model.js';
import { $, esc, fmtDate, monthName, capFirst, announce, icon, sepCorto } from './util.js';
import { TYPE_LABEL, LEGEND, isPlannedOff, typeLabelFor } from './constants.js';

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createViewCalendario(ctx) {
  const { getState, render, openSheet, closeSheet, field, header, holidaysForYear,
    vacMode, vacUsedCount, today, clampPeriod, dias, getCalMonth,
    setCalMonth, getHoraShow, getChartSel, setMonthSlide, shiftPeriod,
    dayCell, prepareDayCells, getSubView, prefs, holidayName, getCalWeek } = ctx;
  // ---------- Calendario ----------
  // v260 (Adri, rediseño Calendario): el botón Hoy sube a la cabecera
  // de Calendario; la navegación de mes queda flechas + mes grande.
  function monthNav(actionPrefix, period) {
    const fin = actionPrefix === 'fin-';
    return `<div class="month-nav${fin ? ' standalone' : ''}">
      <button class="nav-btn" data-action="${actionPrefix}month" data-d="-1" aria-label="Mes anterior">${icon('chevL')}</button>
      <button class="title" data-action="${actionPrefix}month-jump" aria-label="Ir a un mes. Mes mostrado: ${capFirst(monthName(period))}">${capFirst(monthName(period))} <span class="chev" aria-hidden="true">›</span></button>
      <button class="nav-btn" data-action="${actionPrefix}month" data-d="1" aria-label="Mes siguiente">${icon('chevR')}</button>
    </div>`;
  }
  // v255 (Adri): «Vencido» debajo del texto (detalle a todo ancho)
  // y «Copiar esta semana» al final de la lista.
  // v217 (S4): vista Semana. Reutiliza calendarWeek (modelo puro) y la
  // misma hoja del día que Mes (data-action="day"); la elección Mes|
  // Semana es pref local y nace en Mes en instalaciones existentes.
  function weekHtml(viewSwitch = '') {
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
    const futureWeek = w.weekStart > today();
    const currentWeek = !futureWeek && w.weekEnd >= today();
    return `<div class="month-nav week-nav">
        <button class="nav-btn" data-action="cal-week" data-d="-7" aria-label="Semana anterior">${icon('chevL')}</button>
        <span class="week-range" aria-live="polite">${range}</span>
        <button class="nav-btn" data-action="cal-week" data-d="7" aria-label="Semana siguiente">${icon('chevR')}</button>
      </div>${viewSwitch}
      <section class="card list-card week-card" aria-label="Semana del ${range}">${rows}
        <div class="week-foot">
          ${futureWeek
            ? `<span>Semana futura · horas previstas <strong>${hours(w.plannedMinutes)}</strong>${w.contractMinutes ? ` de ${hours(w.contractMinutes)} de contrato` : ''}</span>
          <span>Bote: aún no ha llegado</span>`
            : `<span>Horas trabajadas${currentWeek ? ' hasta hoy' : ''} <strong>${hours(w.workedMinutes)}</strong>${w.contractMinutes ? ` de ${hours(w.contractMinutes)} de contrato (${w.diffMinutes >= 0 ? '+' : '−'}${hours(Math.abs(w.diffMinutes))})` : ''}${w.plannedMinutes ? ` · previstas ${hours(w.plannedMinutes)}` : ''}</span>
          <span>Bote <strong>${M.fmtEUR(w.boteCents)}</strong>${w.botePending ? ` · ${w.botePending} pendiente${w.botePending === 1 ? '' : 's'}` : ''}</span>`}
        </div>
      </section>
      <button class="btn secondary small-btn" data-action="copy-week" data-base="${w.weekStart}">Copiar esta semana a la siguiente</button>`;
  }
  // v293: resumen anual perezoso. Antes se generaban gráfica,
  // resumen mensual y tres listas plegadas en cada apertura de
  // Calendario aunque el plegable estuviera cerrado.
  function renderYearSummary() {
    const [y] = getCalMonth().split('-').map(Number);
    const isCurrent = getCalMonth() === today().slice(0, 7);
    const year = M.yearStats(getState(), y, today());
    const sel = getChartSel() && getChartSel().startsWith(String(y)) ? getChartSel() : (isCurrent ? getCalMonth() : null);
    const selMonth = year.months.find(x => x.period === sel);
    const weeks = isCurrent ? weekBars() : null;
    const wdNames = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
    const cmp = M.sameSpanComparison(getState(), today());
    const chartMax = Math.max(1, ...year.months.map(x => x.totalCents));
    const monthShifts = getState().shifts.filter(sh => sh.date.startsWith(getCalMonth())).sort((a, b) => a.date.localeCompare(b.date));
    const monthBotes = getState().bote.filter(b => b.date.startsWith(getCalMonth())).sort((a, b) => a.date.localeCompare(b.date));
    const horaAll = [...getState().hora].sort((a, b) => b.date.localeCompare(a.date));
    const horaRows = horaAll.slice(0, getHoraShow());
    const fold = (title, count, rowsHtml, emptyText) => `<details class="fold">
      <summary>${title}<span class="fold-count">${count}</span><span class="chev" aria-hidden="true">›</span></summary>
      <div class="fold-body">${rowsHtml || `<div class="fold-empty">${emptyText}</div>`}</div></details>`;
    const workedByMonth = year.months.map(mo => {
      const dates = new Set();
      for (const sh of getState().shifts)
        if (sh.type === 'trabajado' && sh.date.startsWith(mo.period) && sh.date <= today()) dates.add(sh.date);
      for (const b of mo.rows) if (b.date <= today()) dates.add(b.date);
      return dates.size;
    });
    const monthNames = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
    const monthlyRows = year.months.map((mo, i) => {
      const future = mo.period > today().slice(0, 7);
      const current = mo.period === today().slice(0, 7);
      const best = mo.rows.reduce((a, b) => (!a || b.amountCents > a.amountCents ? b : a), null);
      const detail = future ? 'Aún no ha llegado'
        : !mo.days ? 'Sin bote apuntado'
        : `${dias(mo.days)} con bote · ${workedByMonth[i]} trabajados · media ${M.fmtEUR(Math.round(mo.totalCents / mo.days))} · mejor día ${fmtDate(best.date, { day: 'numeric', month: 'short' }).replace('.', '')} · ${M.fmtEUR(best.amountCents)}${current ? ' · Mes en curso, hasta hoy' : ''}`;
      return `<div class="year-month-row${current ? ' current' : ''}">
        <span class="year-month-name">${monthNames[i]}${current ? ' · en curso' : ''}</span>
        <span class="year-month-amount">${future || !mo.days ? '—' : M.fmtEUR(mo.totalCents)}</span>
        <span class="year-month-detail">${detail}</span></div>`;
    }).join('');
    const monthlySummary = `<section class="card year-months" aria-label="Resumen mensual de ${y}">
      <div class="chart-head"><h2>Resumen mensual</h2><span class="chart-total">${y} · solo bote cobrado</span></div>
      ${monthlyRows}</section>`;
    return `
    <p class="history-line">En ${y} llevas <strong>${M.fmtEUR(year.totalCents)}</strong> de bote en ${dias(year.days)}${year.days ? `, a <strong>${M.fmtEUR(Math.round(year.avgCents))}</strong> de media por día con bote` : ''}.</p>
    <section class="card card-bars">
      <div class="chart-head"><h2>El bote por meses</h2><span class="chart-total">${y}</span></div>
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
    ${monthlySummary}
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
        <div class="stat"><div class="label">Media por día con bote</div><div class="value xl">${M.fmtEUR(Math.round(year.avgCents))}</div>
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
  }
  function renderCalendario() {
    prepareDayCells?.();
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
        + Array.from({ length: dim }, (_, i) => dayCell(`${period}-${String(i + 1).padStart(2, '0')}`, false, true)).join('')
        + blanks((7 - (off + dim) % 7) % 7);
      if (side) cells = cells.replaceAll('data-action="day"', 'tabindex="-1" aria-hidden="true" data-side-day');
      return `<div class="cal-panel${side ? ` side ${side}` : ' current'}"${side ? ' aria-hidden="true" inert' : ''}>
        <div class="weekdays" aria-hidden="true">${['L', 'M', 'X', 'J', 'V', 'S', 'D'].map(d => `<span>${d}</span>`).join('')}</div>
        <div class="cal"${side ? '' : ' id="cal-grid"'}>${cells}</div></div>`;
    };
    const isCurrent = getCalMonth() === today().slice(0, 7);
    const bank = M.hoursBankMinutes(getState(), today());
    // Vacaciones del año mostrado (v193/v260: bolsa en la tarjeta de
    // bolsas, workYearSummary): aviso si solo hay en el año siguiente.
    const vacSoloSiguiente = !getState().shifts.some(s => s.type === 'vacaciones' && s.date.startsWith(String(y)))
      && getState().shifts.some(s => s.type === 'vacaciones' && s.date.startsWith(String(y + 1)));
    const festivos = holidaysForYear(y).filter(([d]) => d.startsWith(getCalMonth()));
    const yearLoaded = M.isHolidayYearOfficial(y, getState().settings);
    const monthEnd = `${getCalMonth()}-${String(M.daysInMonth(y, m)).padStart(2, '0')}`;
    const monthBote = M.boteInRange(getState(), first, monthEnd < today() ? monthEnd : today()); // v318: futuro no cuenta
    const workedDays = new Set([...getState().shifts.filter(s => s.type === 'trabajado' && s.date.startsWith(getCalMonth()) && s.date <= today()).map(s => s.date), ...getState().bote.filter(b => b.date.startsWith(getCalMonth()) && b.date <= today() && b.status !== 'pendiente' && b.amountCents > 0).map(b => b.date)]).size;
    const year = M.yearStats(getState(), y, today());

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
    // v260: mes/semana en grande y selector Mes|Semana pegado debajo,
    // justo antes del calendario o la lista semanal.
    const main = calView === 'semana' ? weekHtml(viewSwitch) : `${monthNav('', getCalMonth())}${viewSwitch}
      <section class="card cal-card">
        <div class="cal-viewport"><div class="cal-track" id="cal-track">${monthPanel(shiftPeriod(getCalMonth(), -1), 'prev')}${monthPanel(getCalMonth())}${monthPanel(shiftPeriod(getCalMonth(), 1), 'next')}</div></div>
      </section>
      <div class="legend legend-${legendOrder.length + (librePrev ? 1 : 0) + (vencidoMes ? 1 : 0)}" aria-label="Leyenda del calendario">
        ${legendOrder.map(key => { const label = LEGEND.find(([k]) => k === key)[1];
          return `<span><i class="dot dot-${key === 'trabajado' ? 'trab' : key === 'previsto' ? 'prev' : key === 'libre' ? 'libre' : key === 'vacaciones' ? 'vac' : key} mark-legend-${key}"></i>${label}</span>`; }).join('')}
        ${librePrev ? '<span><i class="dot dot-libre-prev mark-legend-libre-prev"></i>Libre prev.</span>' : ''}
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
    const festivosAviso = !yearLoaded ? `<p class="history-line">Festivos de ${y} calculados por reglas (${M.holidayRegion(getState().settings) === 'nacionales' ? 'solo nacionales' : 'nacionales y valencianos'}), sin calendario oficial cargado; los locales se editan en Ajustes.</p>`
      : y >= 2028 ? `<p class="history-line">Festivos de ${y} estimados por reglas, pendientes del DOGV oficial; los locales se editan en Ajustes.</p>` : '';
    // v260: el resumen del año vive plegable al final de la página
    // (antes push). Los mini-stats de trabajados/bote del mes pasan a
    // los tiles «El mes en cifras» de la página principal.
    // v284 (Adri): resumen mensual entre la gráfica y el resumen
    // anual. Solo bote cobrado, como el resto del resumen del año
    // (sin nóminas ni pendiente); trabajados = turnos trabajado
    // hasta hoy + días con bote, una vez por fecha.
    // v260 (Adri, rediseño aprobado): cabecera con Hoy y buscador,
    // mes protagonista, tres bolsas, mes en cifras y resumen del año
    // plegable al final de la misma página. La ruta vieja
    // subView='resumen-ano' ya no es pantalla aparte: abre el
    // plegable en esta página (acceso equivalente, sin perder ruta).
    const work = M.workYearSummary(getState(), y, today());
    const dayWord = n => n === 1 ? 'día' : 'días';
    const bagDetail = bag => `${bag.enjoyed} ${bag.enjoyed === 1 ? 'disfrutado' : 'disfrutados'} · ${bag.planned} ${bag.planned === 1 ? 'previsto' : 'previstos'} · ${bag.excess ? `${bag.excess} ${dayWord(bag.excess)} de exceso` : `quedan ${bag.remaining}`}`;
    const bagRow = (label, bag, extra = '') => `
      <div class="fin-bag cal-bag">
        <div class="fin-flow"><span class="flabel">${label}</span><span class="fvalue">${bag.target === null ? `${bag.total} ${dayWord(bag.total)} marcados` : `${bag.total} de ${bag.target} ${dayWord(bag.target)}`}</span></div>
        ${bag.target === null ? '<p class="muted small mt-8">Sin cupo fijado en Ajustes.</p>' : `
        <div class="fin-progress" role="progressbar" aria-label="${label}: ${bag.total} de ${bag.target} días" aria-valuemin="0" aria-valuenow="${Math.min(bag.total, bag.target)}" aria-valuemax="${bag.target}" aria-valuetext="${bag.total} de ${bag.target} días, ${bag.pct} %"><i data-w="${bag.pct}"></i></div>
        <p class="muted small mt-8">${bagDetail(bag)} · ${bag.pct} %${extra}</p>`}
      </div>`;
    const contract = M.weeklyContractSummary(getState(), today());
    const bolsas = `<section class="card bolsa-card cal-bolsas" aria-label="Tus bolsas de ${y}">
      <h2 class="cal-bolsas-title">Tus bolsas · ${y}</h2>
      ${bagRow('Días libres', work.free, `<br>Los ${work.free.target} días libres van aparte de vacaciones: las vacaciones no suman aquí.`)}
      ${bagRow('Vacaciones', work.vacation, vacSoloSiguiente ? `<br>En ${y} no hay vacaciones marcadas: solo tienes vacaciones marcadas en ${y + 1}.` : '')}
      <div class="fin-bag cal-bag">
        <div class="fin-flow"><span class="flabel">Bolsa de horas</span><span class="fvalue${bank < 0 ? ' neg' : ''}">${M.fmtHours(bank)}</span></div>
        <p class="muted small mt-8">${bank < 0 ? 'Debes tiempo a la empresa.' : bank > 0 ? 'Tiempo a tu favor.' : 'Estás a cero.'}
        Saldo a ${fmtDate(today())} · jornada de referencia ${(getState().settings.workdayMinutes / 60).toString().replace('.', ',')} h/día.${contract.contractMinutes ? `<br>Contrato semanal${getCalMonth() !== today().slice(0, 7) ? ' (esta semana, no la del mes mostrado)' : ''}: ${M.fmtHours(contract.workedMinutes).replace('+', '')} trabajadas esta semana de ${M.fmtHours(contract.contractMinutes).replace('+', '')} (${contract.diffMinutes >= 0 ? '+' : '−'}${M.fmtHours(Math.abs(contract.diffMinutes)).replace('+', '')}).` : ''}</p>
      </div>
      <div class="btn-row mt-14">
        <button class="btn secondary small-btn" data-action="hora-adjust">Ajustar bolsa</button>
        <button class="btn secondary small-btn" data-action="vac-range">Vacaciones por rango</button>
      </div>
    </section>`;
    const monthLibres = new Set(monthShifts.filter(s => s.type === 'libre').map(s => s.date)).size;
    const monthLibresFuture = new Set(monthShifts
      .filter(s => s.type === 'libre' && s.date > today()).map(s => s.date)).size;
    const monthAvg = monthBote.days ? Math.round(monthBote.totalCents / monthBote.days) : null;
    // Futuro sin etiquetar: trabajados/bote cuentan solo hasta hoy
    // (0 en un mes futuro) y los libres incluyen los previstos; sin
    // decirlo, un mes que aún no ha llegado parecía un mes a cero.
    const futureMonth = getCalMonth() > today().slice(0, 7);
    const cifras = `<h2 class="section-title">El mes en cifras${futureMonth ? ' · mes futuro' : isCurrent ? ' · hasta hoy' : ''}</h2>
    <section class="card fin-summary cal-month-stats" aria-label="El mes en cifras${futureMonth ? ', mes futuro' : isCurrent ? ', hasta hoy' : ''}">
      <div class="fin-tiles">
        <div class="fin-tile"><span class="fin-tile-label">Trabajados</span><span class="fin-tile-value">${workedDays}</span><span class="fin-tile-detail">${futureMonth ? 'mes futuro, aún no ha llegado' : isCurrent ? `${dayWord(workedDays)} hasta hoy` : `${dayWord(workedDays)} en el mes`}</span></div>
        <div class="fin-tile"><span class="fin-tile-label">Libres</span><span class="fin-tile-value">${monthLibres}</span><span class="fin-tile-detail">${futureMonth ? 'previstos en el mes' : monthLibresFuture ? `${monthLibres - monthLibresFuture} disfrutados · ${monthLibresFuture} previstos` : `${dayWord(monthLibres)} en el mes`}</span></div>
        <div class="fin-tile"><span class="fin-tile-label">Bote del mes</span><span class="fin-tile-value pos">${M.fmtEUR(monthBote.totalCents)}</span><span class="fin-tile-detail">${futureMonth ? 'mes futuro, aún no ha llegado' : monthBote.days ? `en ${dias(monthBote.days)}${isCurrent ? ' · hasta hoy' : ''}` : `sin bote apuntado${isCurrent ? ' hasta hoy' : ''}`}</span></div>
        <div class="fin-tile"><span class="fin-tile-label">Media por día con bote</span><span class="fin-tile-value">${monthAvg === null ? '—' : M.fmtEUR(monthAvg)}</span><span class="fin-tile-detail">${futureMonth ? 'aún no ha llegado' : monthAvg === null ? 'sin días con bote' : `${dias(monthBote.days)} con bote${isCurrent ? ' · hasta hoy' : ''}`}</span></div>
      </div>
    </section>`;
    const mondayOf = d => M.addDays(d, -((new Date(d + 'T12:00:00').getDay() + 6) % 7));
    const weekBase = getCalWeek && M.isDateStr(getCalWeek()) ? getCalWeek()
      : mondayOf(isCurrent ? today() : first);
    const hoyBtn = calView === 'semana'
      ? `<button class="today-btn ${weekBase === mondayOf(today()) ? '' : 'away'}" data-action="cal-week-today">Hoy</button>`
      : `<button class="today-btn ${isCurrent ? '' : 'away'}" data-action="today">Hoy</button>`;
    const yearOpen = (getSubView && getSubView() === 'resumen-ano') || !!prefs?.calYearOpen;
    return `<div class="cal-index">
    <header class="top cal-top"><h1>Calendario</h1>
      <div class="cal-top-actions">${hoyBtn}
      <button class="icon-btn" data-action="search" aria-label="Buscar">${icon('search')}</button></div></header>
    ${main}
    ${monthShifts.length === 0 && monthBotes.length === 0 && isCurrent ? `<section class="card empty-card">
      <p class="empty-title">Este mes aún está en blanco</p>
      <p class="muted small">Toca un día para marcar turno, libre o vacaciones, o apunta el bote de hoy.</p>
      <div class="btn-row"><button class="btn secondary" data-action="add-shift-today">Apuntar turno</button>
      <button class="btn" data-action="bote-hoy">Apuntar bote</button></div></section>` : ''}
    ${bolsas}
    ${cifras}
    ${festivosAviso}${festivosFold}
    <details class="fold cal-year-fold" id="cal-year-details"${yearOpen ? ' open' : ' data-lazy-year'}>
      <summary>Resumen del año<span class="fold-count">${y} · ${M.fmtEUR(year.totalCents)}</span><span class="chev" aria-hidden="true">›</span></summary>
      <div class="fold-body" data-lazy-body${yearOpen ? ' data-filled="1"' : ''}>${yearOpen ? renderYearSummary() : ''}</div></details></div>`;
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
      weeks.push({ label: `${start}–${end}`, current: t >= from && t <= to, ...M.boteInRange(getState(), from, to < t ? to : t) }); // v318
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
  return { monthNav, renderCalendario, renderYearSummary, miniLine, weekBars, openMonthJump };
}
