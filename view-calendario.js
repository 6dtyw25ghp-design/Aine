// Vista Calendario (mes, semana, gráfica y salto de mes), extraída de app.js
// (Fase 1, Pasos 8 y 9) sin cambio de comportamiento. Factory con
// contexto inyectado: el estado se pide siempre fresco con
// getState() y la navegación con getters/setters, nunca se captura
// el objeto (deshacer, importar y la descarga de sync reasignan el
// estado entero en app.js). Las mutaciones con deshacer pasan por
// dispatch({ msg, mutate }) (Paso 10).
import * as M from './model.js';
import { $, esc, fmtDate, monthName, capFirst, announce, icon } from './util.js';

/** @param <class 'object'> ctx contexto inyectado desde app.js */
export function createViewCalendario(ctx) {
  const { getState, render, openSheet, closeSheet, field, header, holidayName, holidaysForYear,
    holidayYearsLoaded, vacMode, vacUsedCount, today, clampPeriod, dias, getCalView, getCalMonth,
    setCalMonth, getCalWeekBase, setCalWeekBase, getHoraShow, getChartSel, setMonthSlide, shiftPeriod, dayType,
    TYPE_LABEL, dayCell, overdueOn } = ctx;
  // ---------- Calendario ----------
  const LEGEND = [
    ['trabajado', 'Trabajado', 'var(--p-trab)'], ['previsto', 'Previsto', 'var(--p-prev)'],
    ['libre', 'Día libre', 'var(--p-libre)'], ['vacaciones', 'Vacaciones', 'var(--p-vac)'],
    ['baja', 'Baja', 'var(--p-baja)'], ['festivo', 'Festivo', 'var(--p-fest)'],
  ];
  function monthNav(actionPrefix, period, isCurrent) {
    const fin = actionPrefix === 'fin-';
    return `<div class="month-nav${fin ? ' standalone' : ''}">
      <button class="nav-btn" data-action="${actionPrefix}month" data-d="-1" aria-label="Mes anterior">${icon('chevL')}</button>
      <button class="title" data-action="${actionPrefix}month-jump" aria-label="Ir a un mes. Mes mostrado: ${capFirst(monthName(period))}">${capFirst(monthName(period))} <span class="chev" aria-hidden="true">›</span></button>
      <button class="nav-btn" data-action="${actionPrefix}month" data-d="1" aria-label="Mes siguiente">${icon('chevR')}</button>
      ${fin ? '' : `<button class="today-btn ${isCurrent ? '' : 'away'}" data-action="${actionPrefix}today">Hoy</button>`}
    </div>`;
  }
  function renderCalendario() {
    const [y, m] = getCalMonth().split('-').map(Number);
    const first = `${getCalMonth()}-01`;
    const startOffset = (new Date(first + 'T12:00:00').getDay() + 6) % 7;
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
    const vacYear = getState().shifts.some(s => s.type === 'vacaciones' && s.date.startsWith(String(y + 1))) && !getState().shifts.some(s => s.type === 'vacaciones' && s.date.startsWith(String(y))) ? y + 1 : y;
    const vacUsed = vacUsedCount(vacYear);
    const festivos = holidaysForYear(y).filter(([d]) => d.startsWith(getCalMonth()));
    const yearLoaded = holidayYearsLoaded().includes(y);
    const monthBote = M.boteInRange(getState(), first, `${getCalMonth()}-${String(M.daysInMonth(y, m)).padStart(2, '0')}`);
    const workedDays = getState().shifts.filter(s => s.type === 'trabajado' && s.date.startsWith(getCalMonth())).length;
    const year = M.yearStats(getState(), y);
    const sel = getChartSel() && getChartSel().startsWith(String(y)) ? getChartSel() : (isCurrent ? getCalMonth() : null);
    const selMonth = year.months.find(x => x.period === sel);
    const weeks = isCurrent ? weekBars() : null;
    const wdNames = ['domingos', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábados'];
    const cmp = M.sameSpanComparison(getState());
    const chartMax = Math.max(1, ...year.months.map(x => x.totalCents));

    let main = '';
    if (getCalView() === 'mes') {
      main = `${monthNav('', getCalMonth(), isCurrent)}
      <section class="card cal-card">
        <div class="cal-viewport"><div class="cal-track" id="cal-track">${monthPanel(shiftPeriod(getCalMonth(), -1), 'prev')}${monthPanel(getCalMonth())}${monthPanel(shiftPeriod(getCalMonth(), 1), 'next')}</div></div>
      </section>
      <div class="legend">
        ${LEGEND.map(([key, label, bg]) => `<span><i class="dot ${key === 'previsto' ? 'previsto' : ''}"${bg ? ` style="background:${bg}"` : ''}></i>${label}</span>`).join('')}
        <span><i class="dot today-dot"></i>Hoy</span>
        <span><i class="dot overdue-legend-dot"></i>Pago vencido</span>
      </div>`;
    } else {
      const monday = M.addDays(today(), -((new Date(today() + 'T12:00:00').getDay() + 6) % 7));
      if (!getCalWeekBase()) setCalWeekBase(isCurrent ? monday : M.addDays(first, -startOffset));
      const base = getCalWeekBase();
      const weekRowsHtml = base => Array.from({ length: 7 }, (_, i) => {
        const d = M.addDays(base, i);
        const type = dayType(d);
        const sh = getState().shifts.find(s => s.date === d);
        const bote = getState().bote.find(b => b.date === d);
        const overdue = overdueOn ? overdueOn(d) : [];
        const impact = sh ? M.shiftImpact(getState(), sh) : 0;
        const mini = sh?.start ? miniLine(sh) : '';
        const ariaDay = [fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }),
          d === today() ? 'hoy' : '', type ? TYPE_LABEL[type] : 'Sin apuntar',
          holidayName(d) ? `festivo: ${holidayName(d)}` : '',
          sh?.start ? `turno ${sh.start}${sh.end ? ' a ' + sh.end : ''}` : '',
          bote ? (bote.status === 'pendiente' ? 'bote pendiente de cobrar' : `bote ${M.fmtEUR(bote.amountCents)}`) : 'sin bote',
          overdue.length ? `pago vencido: ${overdue.map(p => `${p.name} ${M.fmtEUR(p.amountCents)}`).join(', ')}` : '',
        ].filter(Boolean).join(', ');
        return `<div class="week-row ${type || ''} ${d === today() ? 'today' : ''}">
          <button class="wr-open" data-action="day" data-date="${d}" aria-label="${esc(ariaDay)}. Ver el día">
          <span class="wr-main"><span class="wr-title">${capFirst(fmtDate(d, { weekday: 'long', day: 'numeric' }))}</span>${overdue.length ? ' <span class="overdue-dot inline" aria-hidden="true"></span>' : ''}${d === today() ? ' · hoy' : ''}
          <br><span class="wr-detail"><span class="wr-chip ${type || 'sin'}">${type ? TYPE_LABEL[type] : 'Sin apuntar'}</span> ${sh?.start ? `${sh.start}${sh.end ? '–' + sh.end : ''} · ${(Math.round(M.shiftMinutes(sh) / 60 * 10) / 10).toString().replace('.', ',')} h` : ''}${holidayName(d) ? ' · ' + esc(holidayName(d)) : ''}${overdue.length ? ` · <span class="overdue-label">pago vencido: ${overdue.map(p => esc(p.name)).join(', ')}</span>` : ''}</span>${mini}</span>
          <span class="wr-side">${bote ? (bote.status === 'pendiente'
            ? '<span class="amount" style="font-size:14px">Bote pendiente</span><br>'
            : `<span class="amount" style="font-size:16px">${M.fmtEUR(bote.amountCents)}</span><br>`) : ''}
          ${sh?.type === 'trabajado' && sh.start ? `<span class="wr-impact">${M.fmtHours(impact)}</span><br><span class="wr-impact-label">bolsa</span>` : ''}</span></button>
          <button class="wr-quick" data-action="${bote ? 'day' : 'week-bote'}" data-date="${d}" aria-label="${bote ? 'Ver el día' : 'Apuntar bote'} del ${esc(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))}">${bote ? '›' : '+'}</button></div>`;
      }).join('');
      const weekPanel = (panelBase, side = '') => {
        let rows = weekRowsHtml(panelBase);
        if (side) rows = rows.replaceAll('data-action="day"', 'tabindex="-1" aria-hidden="true" data-side-day')
          .replaceAll('data-action="week-bote"', 'tabindex="-1" aria-hidden="true" data-side-bote');
        return side
          ? `<div class="week-panel side ${side}" aria-hidden="true" inert>${rows}</div>`
          : `<div id="week-rows">${rows}</div>`;
      };
      const weekBote = M.boteInRange(getState(), base, M.addDays(base, 6));
      const weekTitle = `${fmtDate(base, { day: 'numeric', month: 'short' })} – ${fmtDate(M.addDays(base, 6), { day: 'numeric', month: 'short', year: 'numeric' })}`;
      main = `<div class="month-nav">
          <button class="nav-btn" data-action="week" data-d="-1" aria-label="Semana anterior">${icon('chevL')}</button>
          <span class="title" role="heading" aria-level="2">${esc(capFirst(weekTitle))}</span>
          <button class="nav-btn" data-action="week" data-d="1" aria-label="Semana siguiente">${icon('chevR')}</button>
          <button class="today-btn ${base === monday ? '' : 'away'}" data-action="week-today">Hoy</button>
        </div>
      <section class="card" style="padding:16px" id="week-card">
        <div class="week-viewport"><div id="week-track">${weekPanel(M.addDays(base, -7), 'prev')}${weekPanel(base)}${weekPanel(M.addDays(base, 7), 'next')}</div></div>
        <div class="week-foot"><span class="bolsa">Semana: <strong>${M.fmtEUR(weekBote.totalCents)}</strong> de bote en ${dias(weekBote.days)}</span></div>
        <button class="btn secondary silver-text" style="min-height:48px;margin-top:12px" data-action="copy-week" data-base="${base}">Copiar semana a la siguiente</button>
      </section>`;
    }

    const monthShifts = getState().shifts.filter(s => s.date.startsWith(getCalMonth())).sort((a, b) => a.date.localeCompare(b.date));
    const monthBotes = getState().bote.filter(b => b.date.startsWith(getCalMonth())).sort((a, b) => a.date.localeCompare(b.date));
    const horaAll = [...getState().hora].sort((a, b) => b.date.localeCompare(a.date));
    const horaRows = horaAll.slice(0, getHoraShow());
    const fold = (title, count, rowsHtml, emptyText) => `<details class="fold">
      <summary>${title}<span class="fold-count">${count}</span><span class="chev" aria-hidden="true">›</span></summary>
      <div class="fold-body">${rowsHtml || `<div class="fold-empty">${emptyText}</div>`}</div></details>`;

    return `
    ${header('Calendario')}
    <div class="segmented cal-seg" role="group" aria-label="Vista del calendario">
      <button data-action="calview" data-v="mes" aria-pressed="${getCalView() === 'mes'}" class="${getCalView() === 'mes' ? 'active' : ''}">Mes</button>
      <button data-action="calview" data-v="semana" aria-pressed="${getCalView() === 'semana'}" class="${getCalView() === 'semana' ? 'active' : ''}">Semana</button>
    </div>
    ${main}
    ${monthShifts.length === 0 && monthBotes.length === 0 && isCurrent ? `<section class="card empty-card">
      <p class="empty-title">Este mes aún está en blanco</p>
      <p class="muted small">Toca un día para marcar turno, libre o vacaciones, o apunta el bote de hoy.</p>
      <div class="btn-row"><button class="btn secondary" data-action="add-shift-today">Apuntar turno</button>
      <button class="btn" data-action="bote-hoy">Apuntar bote</button></div></section>` : ''}
    ${!yearLoaded ? `<p class="history-line">Festivos de ${y} calculados por reglas (nacionales y valencianos), sin calendario oficial cargado; los locales se editan en Ajustes.</p>` : y >= 2028 ? `<p class="history-line">Festivos de ${y} estimados por reglas, pendientes del DOGV oficial; los locales se editan en Ajustes.</p>` : ''}
    ${festivos.length ? `<section class="card list-card">
      <h2 style="padding:12px 12px 0">Festivos nacionales y valencianos</h2>
      ${festivos.map(([d, n]) => `<button class="row" data-action="day" data-date="${d}">
        <span class="dot8" style="background:var(--p-fest-d)"></span>
        <span class="grow"><span class="title lg">${esc(n)}</span>
        <span class="detail lg">${capFirst(fmtDate(d, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></span>
        <span class="chev" aria-hidden="true">›</span></button>`).join('')}
    </section>` : ''}
    <div class="mini-stats">
      <section class="card"><div class="label">Trabajados</div><div class="value">${workedDays}</div>
        <div class="muted small">en ${new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(new Date(first + 'T12:00:00'))}</div></section>
      <section class="card"><div class="label">Bote del mes</div><div class="value">${M.fmtEUR(monthBote.totalCents)}</div>
        <div class="muted small">${dias(monthBote.days)}</div></section>
      <section class="card"><div class="label">Vacaciones ${vacYear}</div><div class="value">${vacUsed}/${getState().settings.vacationDays}</div>
        <div class="muted small">días ${vacMode()} usados</div></section>
    </div>
    <p class="history-line">En ${y} llevas <strong>${M.fmtEUR(year.totalCents)}</strong> de bote en ${dias(year.days)}${year.days ? `, a <strong>${M.fmtEUR(Math.round(year.avgCents))}</strong> de media por día trabajado` : ''}.</p>
    <section class="card">
      <div class="chart-head"><h2>El bote por meses</h2><span class="chart-total">${y} · ${M.fmtEUR(year.totalCents)}</span></div>
      <div class="bars">${year.months.map((mo, bi) => {
        const h = Math.max(2, Math.round(mo.totalCents / chartMax * 100));
        const cls = mo.period === sel ? 'selected' : mo.period === today().slice(0, 7) ? 'current' : '';
        return `<button class="bar-col ${mo.period === sel ? 'selected' : ''}" data-action="chart-month" data-period="${mo.period}" aria-label="${esc(capFirst(monthName(mo.period)))}: ${M.fmtEUR(mo.totalCents)}" aria-pressed="${mo.period === sel}">
          <span class="bar-track"><span class="bar ${cls}" style="height:${h}%;--i:${bi}"></span></span>
          <span class="lab">${capFirst(new Intl.DateTimeFormat('es-ES', { month: 'short' }).format(new Date(mo.period + '-15T12:00:00')).replace('.', ''))}</span></button>`;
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
          <span class="bar-track"><span class="bar ${w.current ? 'current' : ''}" style="height:${Math.max(2, Math.round(w.totalCents / max * 100))}%;--i:${bi}"></span></span>
          <span class="lab">${w.label}</span></div>`;
      }).join('')}</div></section>` : ''}
    <section class="card"><h2>El año en cifras</h2>
      ${year.days ? `<div class="grid2">
        <div class="stat"><div class="label">Total de ${y}</div><div class="value xl">${M.fmtEUR(year.totalCents)}</div></div>
        <div class="stat"><div class="label">Media por día trabajado</div><div class="value xl">${M.fmtEUR(Math.round(year.avgCents))}</div>
          <div class="muted small">${dias(year.days)} con bote</div></div>
        <div class="stat"><div class="label">Mejor día</div><div class="value xl">${M.fmtEUR(year.best.amountCents)}</div>
          <button class="muted small" data-action="day" data-date="${year.best.date}" style="padding:0;min-height:44px;text-align:left">${capFirst(fmtDate(year.best.date, { weekday: 'short', day: 'numeric', month: 'short' }))} · ver el día</button></div>
        <div class="stat"><div class="label">Tu mejor día de la semana</div>
          <div class="value xl">${year.bestWeekday ? capFirst(wdNames[year.bestWeekday.weekday]) : '—'}</div>
          <div class="muted small">${year.bestWeekday ? `media de ${M.fmtEUR(Math.round(year.bestWeekday.avg))} en ${dias(year.bestWeekday.days)}` : ''}</div></div>
      </div>` : `<div class="empty"><div class="glyph"><span class="glyph-circle">${icon('calendar')}</span></div>
        <p class="empty-title">Sin bote en ${y} todavía</p><p>Cuando apuntes tu primer bote, aquí verás cómo va tu año de un vistazo.</p>
        <button class="btn" data-action="bote-hoy">Apuntar bote</button></div>`}
    </section>
    <section class="card bolsa-card">
      <div class="bolsa-head"><h2>Tu bolsa de horas · saldo a ${fmtDate(today())}</h2><div class="bolsa-saldo" style="${bank < 0 ? 'color:var(--danger)' : ''}">${M.fmtHours(bank)}</div></div>
      <div class="bolsa-lines">
        ${bank < 0 ? 'Debes tiempo a la empresa.' : bank > 0 ? 'Tiempo a tu favor.' : 'Estás a cero.'}<br>
        Saldo a ${fmtDate(today())} · jornada de referencia ${(getState().settings.workdayMinutes / 60).toString().replace('.', ',')} h/día.<br>
        Vacaciones en ${vacYear}: ${vacUsed} de ${dias(getState().settings.vacationDays)} ${vacMode()} usados.
      </div>
      <div class="btn-row" style="margin-top:14px">
        <button class="btn secondary small-btn" data-action="hora-adjust">Ajustar bolsa</button>
        <button class="btn secondary small-btn" data-action="vac-range">Vacaciones por rango</button>
      </div>
    </section>
    ${fold(`Turnos de ${monthName(getCalMonth()).split(' de ')[0]}`, `${monthShifts.length} en el mes`, monthShifts.map(sh =>
      `<button class="row" data-action="day" data-date="${sh.date}">
        <span class="dot8" style="background:var(--p-${{ trabajado: 'trab', libre: 'libre', vacaciones: 'vac', baja: 'baja', festivo: 'fest', previsto: 'prev' }[sh.type] || 'prev'}-d)"></span>
        <span class="grow"><span class="title lg">${TYPE_LABEL[sh.type]}</span>
        <span class="detail lg">${capFirst(fmtDate(sh.date, { weekday: 'long', day: 'numeric', month: 'long' }))}${sh.start ? ` · ${sh.start}–${sh.end}` : ''}</span></span>
        <span class="chev" aria-hidden="true">›</span></button>`).join(''), 'Este mes aún no tiene turnos. Toca un día del calendario para marcarlo.')}
    ${fold('Bote del mes', `${monthBotes.length} en el mes`, monthBotes.map(b =>
      `<button class="row" data-action="day" data-date="${b.date}">
        <span class="grow"><span class="title lg">${capFirst(fmtDate(b.date, { weekday: 'long', day: 'numeric' }))}</span>
        <span class="detail lg">${b.status === 'pendiente' ? 'Pendiente de cobrar' : `Cobrado · ${{ efectivo: 'Efectivo', tarjeta: 'Tarjeta', mixto: 'Mixto' }[b.method || 'efectivo']}`}</span></span>
        <span class="amount">${M.fmtEUR(b.amountCents)}</span></button>`).join(''), 'Todavía no hay bote este mes. El primero se apunta en segundos.')}
    ${fold('Ajustes de bolsa', `${horaAll.length} apuntados`, horaRows.map(h =>
      `<button class="row" data-action="hora-edit" data-id="${esc(h.id)}"><span class="grow"><span class="title lg">${esc(h.note || 'Ajuste')}</span>
        <span class="detail lg">${capFirst(fmtDate(h.date, { weekday: 'long', day: 'numeric', month: 'long' }))} · tocar para editar o borrar</span></span>
        <span class="amount">${M.fmtHours(h.minutes)}</span><span class="chev" aria-hidden="true">›</span></button>`).join('')
      + (horaAll.length > horaRows.length ? `<button class="btn secondary small-btn" data-action="hora-more" style="margin:8px">Ver más (${horaAll.length - horaRows.length} restantes)</button>` : ''), 'Sin ajustes: tu bolsa se mueve sola con tus turnos.')}
    `;
  }
  function miniLine(sh) {
    if (!sh?.start || !sh?.end) return '';
    const toPct = t => { const [h, m] = t.split(':').map(Number); return (h * 60 + m) / 1440 * 100; };
    const a = toPct(sh.start), b = toPct(sh.end);
    const segs = b > a ? [[a, b]] : [[a, 100], [0, b]];
    return `<span class="mini-line" style="display:block">${segs.map(([x, y2]) =>
      `<i style="left:${x}%;width:${Math.max(2, y2 - x)}%"></i>`).join('')}</span>`;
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
  function shiftWeek(dir, paged = false) {
    const monday = M.addDays(today(), -((new Date(today() + 'T12:00:00').getDay() + 6) % 7));
    setCalWeekBase(M.addDays(getCalWeekBase() || monday, dir * 7));
    setCalMonth(getCalWeekBase().slice(0, 7));
    // Con swipe ya paginado, la semana nueva ya está en su sitio: sin
    // animación de entrada que la desplace otra vez.
    setMonthSlide(paged ? 0 : dir > 0 ? 1 : -1);
    render();
    announce(`Semana del ${fmtDate(getCalWeekBase(), { day: 'numeric', month: 'long' })}`);
  }
  function openMonthJump() {
    const [y] = getCalMonth().split('-').map(Number);
    openSheet(`<h2>Ir a un mes</h2>
      ${field('Mes', `<input type="month" id="mj-month" value="${getCalMonth()}" placeholder="AAAA-MM" autocomplete="off">`)}
      <button class="btn" id="mj-go">Ir</button>
      <p class="menu-context" id="mj-year-label">${y}</p>
      <div class="month-grid" role="group" aria-labelledby="mj-year-label">${Array.from({ length: 12 }, (_, i) => {
        const period = `${y}-${String(i + 1).padStart(2, '0')}`;
        return `<button class="chip${period === getCalMonth() ? ' active' : ''}" data-period="${period}"
          aria-pressed="${period === getCalMonth()}" aria-label="${esc(capFirst(monthName(period)))}">${capFirst(new Intl.DateTimeFormat('es-ES', { month: 'short' }).format(new Date(period + '-15T12:00:00')).replace('.', ''))}</button>`;
      }).join('')}</div>
      <div class="chips" style="margin-top:14px" role="group" aria-label="Cambiar de año">${[y - 1, y, y + 1].map(yy =>
        `<button class="chip${yy === y ? ' active' : ''}" data-year="${yy}" aria-pressed="${yy === y}">${yy}</button>`).join('')}</div>`, sheet => {
      $('#mj-go', sheet).onclick = () => {
        const v = $('#mj-month', sheet).value;
        if (/^\d{4}-(0[1-9]|1[0-2])$/.test(v) && v >= '0001-01') { setMonthSlide(v > getCalMonth() ? 1 : -1); setCalMonth(clampPeriod(v)); setCalWeekBase(null); closeSheet(); render(); announce(capFirst(monthName(getCalMonth()))); }
      };
      sheet.querySelectorAll('[data-period]').forEach(b => b.onclick = () => {
        setMonthSlide(b.dataset.period > getCalMonth() ? 1 : -1);
        setCalMonth(clampPeriod(b.dataset.period)); setCalWeekBase(null); closeSheet(); render(); announce(capFirst(monthName(getCalMonth())));
      });
      sheet.querySelectorAll('[data-year]').forEach(b => b.onclick = () => {
        setMonthSlide(Number(b.dataset.year) > Number(getCalMonth().slice(0, 4)) ? 1 : -1);
        setCalMonth(clampPeriod(`${b.dataset.year}-${getCalMonth().slice(5, 7)}`)); setCalWeekBase(null); closeSheet(); render(); announce(capFirst(monthName(getCalMonth())));
      });
    });
  }
  return { LEGEND, monthNav, renderCalendario, miniLine, weekBars, shiftWeek, openMonthJump };
}
