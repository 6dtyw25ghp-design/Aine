// Vista Finanzas (resumen, cuentas, movimientos y pagos), extraída de app.js
// (Fase 1, Pasos 8 y 9) sin cambio de comportamiento. Factory con
// contexto inyectado: el estado se pide siempre fresco con
// getState() y la navegación con getters/setters, nunca se captura
// el objeto (deshacer, importar y la descarga de sync reasignan el
// estado entero en app.js). Las mutaciones con deshacer pasan por
// dispatch({ msg, mutate }) (Paso 10).
import * as M from './model.js';
import { esc, fmtDate, capFirst, icon } from './util.js';

/** @param <class 'object'> ctx contexto inyectado desde app.js */
export function createViewFinanzas(ctx) {
  const { getState, header, categorySummaryRows, freqLabel, today, fmtSignedEUR, dias, getFinMonth,
    getFinCatKind, monthNav, getFinFilter, swipeRow, getFinShow } = ctx;
  // ---------- Finanzas ----------
  function paymentRow(p) {
    const statusPill = p.status === 'pagado' ? '<span class="pill ok">Apuntado ✓</span>'
      : p.status === 'vencido' ? '<span class="pill bad">Vencido</span>'
      : p.status === 'hoy' ? '<span class="pill warn">Vence hoy</span>' : '<span class="pill">Pendiente</span>';
    const freq = p.type === 'recurring' ? freqLabel(getState().recurring.find(r => r.id === p.id) || p) : 'Fecha exacta';
    const inner = `<div class="pay-row">
      <button class="row pay-main" data-action="edit-payment" data-type="${p.type}" data-id="${esc(p.id)}" data-period="${p.period || ''}"
        aria-label="Editar ${esc(p.name)}, ${esc(fmtDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' }))}, ${p.status}, ${M.fmtEUR(p.amountCents)}"><span class="grow">
        <span class="title lg">${esc(p.name)}</span>
        <span class="detail lg">${capFirst(fmtDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' }))} · ${esc(freq)}</span></span>
      ${statusPill}<span class="amount">${p.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(p.amountCents)}</span></button>
      ${p.status === 'pagado'
        ? `<button class="pay-btn secondary" data-action="unpay" data-type="${p.type}" data-id="${esc(p.id)}" data-period="${p.period || ''}" aria-label="Desapuntar ${esc(p.name)}">Desapuntar</button>`
        : `<button class="pay-btn" data-action="pay" data-type="${p.type}" data-id="${esc(p.id)}" data-period="${p.period || ''}" aria-label="Apuntar ${esc(p.name)}">Apuntar</button>`}
    </div>`;
    const actions = p.status === 'pagado'
      ? `<button data-action="unpay" data-type="${p.type}" data-id="${esc(p.id)}" data-period="${p.period || ''}">Deshacer</button>`
      : `<button class="pay" data-action="pay" data-type="${p.type}" data-id="${esc(p.id)}" data-period="${p.period || ''}" aria-label="Apuntar ${esc(p.name)}">Apuntar</button>
         <button data-action="edit-payment" data-type="${p.type}" data-id="${esc(p.id)}">Editar</button>
         <button class="del" data-action="delete-payment" data-type="${p.type}" data-id="${esc(p.id)}">Borrar</button>`;
    return swipeRow(inner, actions);
  }
  // La lista del mes sale del modelo: la copia local no miraba el ancla y
  // enseñaba como pendiente un pago fijo en meses anteriores a su primer mes.
  const allPaymentsForMonth = period => M.allPaymentsForMonth(getState(), period, today());
  function renderFinanzas() {
    const ms = M.monthSummary(getState(), getFinMonth());
    const rawFilter = getFinFilter ? getFinFilter() : { accountId: '', category: '', range: 'mes', pendingOnly: false };
    // Filtro huérfano (cuenta/categoría borrada): se ignora al pintar, no
    // deja la lista vacía con el select diciendo «Todas».
    const filter = { ...rawFilter,
      accountId: getState().accounts.some(a => String(a.id) === String(rawFilter.accountId)) ? rawFilter.accountId : '',
      category: [...M.categoriesFor(getState(), 'gasto'), ...M.categoriesFor(getState(), 'ingreso'), 'Bote']
        .some(c => M.normalizeText(c) === M.normalizeText(rawFilter.category || '')) ? rawFilter.category : '' };
    const rangeOf = () => {
      if (filter.range === '30d') return { from: M.addDays(today(), -29), to: today() };
      if (filter.range === '3m') return { from: `${M.addPeriods(today().slice(0, 7), -2)}-01`, to: today() };
      if (filter.range === 'todo') return { from: null, to: null };
      return { period: getFinMonth() };
    };
    const filtered = M.filterMovements(getState(), { ...rangeOf(),
      accountId: filter.accountId || null, category: filter.category || null,
      pendingOnly: !!filter.pendingOnly, today: today() });
    const movements = filtered.movements;
    const budgets = M.budgetStatus(getState(), getFinMonth());
    const budgetByCat = new Map(budgets.map(b => [`${b.kind}:${M.normalizeText(b.category)}`, b]));
    const vencimientos = M.paymentCalendar(getState(), today(), M.addDays(today(), 30), today())
      .filter(p => p.status !== 'pagado').slice(0, 8);
    const filterCats = [...new Set([...M.categoriesFor(getState(), 'gasto'),
      ...M.categoriesFor(getState(), 'ingreso'), 'Bote'])];
    const payments = allPaymentsForMonth(getFinMonth());
    const upcoming = payments.filter(p => p.status !== 'pagado');
    const done = payments.filter(p => p.status === 'pagado');
    const cuotas = getState().scheduled.filter(p => !p.paidMovementId && p.kind !== 'ingreso');
    const cuotasTotal = cuotas.reduce((sum, p) => sum + p.amountCents, 0);
    const isCurrent = getFinMonth() === today().slice(0, 7);
    const monthLabel = new Intl.DateTimeFormat('es-ES', { month: 'long' })
      .format(new Date(getFinMonth() + '-15T12:00:00'));
    // Detalle de Entra: ingresos apuntados frente a bote cobrado, sin mezclar
    // la nomina. El bote que suma en Entra es el cobrado no incomeOff (con
    // patas o historico) y solo si el ajuste esta encendido.
    const boteRows = getState().bote.filter(b => b.date.startsWith(getFinMonth()) && b.status !== 'pendiente' && b.amountCents > 0);
    const boteCobrado = boteRows.reduce((s, b) => s + b.amountCents, 0);
    const boteEnEntra = getState().settings.boteIncome
      ? boteRows.filter(b => !b.incomeOff).reduce((s, b) => s + b.amountCents, 0) : 0;
    const ingresosApuntados = ms.entra - boteEnEntra;
    const botePendiente = getState().bote.filter(b => b.date.startsWith(getFinMonth()) && b.status === 'pendiente' && b.amountCents > 0)
      .reduce((s, b) => s + b.amountCents, 0);
    const entraDetail = !boteCobrado
      ? `Ingresos apuntados ${M.fmtEUR(ingresosApuntados)} · sin bote cobrado este mes${botePendiente ? ` · bote pendiente de cobrar ${M.fmtEUR(botePendiente)}` : ''}`
      : !getState().settings.boteIncome
        ? `Ingresos apuntados ${M.fmtEUR(ingresosApuntados)} · bote cobrado ${M.fmtEUR(boteCobrado)} (no suma: el bote no cuenta como ingreso)`
        : boteEnEntra < boteCobrado
          ? `Ingresos apuntados ${M.fmtEUR(ingresosApuntados)} · bote cobrado ${M.fmtEUR(boteCobrado)} (parte cobrada con el ajuste apagado, no suma)`
          : `Ingresos apuntados ${M.fmtEUR(ingresosApuntados)} · bote cobrado ${M.fmtEUR(boteCobrado)} (aparte de tu nómina)`;
    // Prevision de bote: solo mes actual, con media real del mes (bote cobrado
    // por dia con bote) y turnos previstos que quedan. Sin datos, no se pinta.
    const t = today();
    const previstosRestantes = isCurrent ? getState().shifts.filter(s => s.type === 'previsto' && s.date >= t && s.date.startsWith(getFinMonth()) &&
      !(s.date === t && getState().bote.some(b => b.date === t && b.status !== 'pendiente' && b.amountCents > 0))).length : 0;
    // Rendimiento (Fase 5): pintar miles de filas swipe en rango «Todo»
    // ahoga el iPhone; el modelo filtra en ms, el DOM no. Se pintan las
    // primeras y un botón «Mostrar más» amplía de 120 en 120. Sin
    // virtualización: rompería swipe/long-press/foco por poco beneficio.
    const finShow = getFinShow ? getFinShow() : 120;
    const visibleMovements = movements.slice(0, finShow);
    const visiblePending = filtered.pending.slice(0, finShow);
    const movementGroups = [];
    for (const m of visibleMovements) {
      const last = movementGroups[movementGroups.length - 1];
      if (last && last.date === m.date) last.rows.push(m); else movementGroups.push({ date: m.date, rows: [m] });
    }
    const movementRow = m => { const esBote = !!(m.boteId || m.boteEntryId || m.link?.type === 'bote');
      return swipeRow(
        `<button class="row movement-row ${m.kind}${esBote ? ' es-bote' : ''}" data-action="movement" data-id="${esc(m.id)}"><span class="move-ico ${esBote ? 'bote' : m.kind}">${icon(esBote ? 'coins' : m.kind === 'ingreso' ? 'arrowDownLeft' : 'arrowUpRight')}</span><span class="grow">
           <span class="title lg">${esc(m.note || m.category)}</span>
           <span class="detail lg">${esBote ? 'Bote cobrado · ' : ''}${esc(m.category)} · ${esc(getState().accounts.find(a => a.id === m.accountId)?.name || '')}</span></span>
         <span class="amount ${m.kind === 'gasto' ? 'neg' : 'pos'}">${m.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(m.amountCents)}</span></button>`,
        `<button data-action="movement" data-id="${esc(m.id)}">Editar</button>
         <button class="del" data-action="delete-movement" data-id="${esc(m.id)}">Borrar</button>`); };
    const forecastBote = isCurrent && ms.bote.days > 0 && previstosRestantes > 0
      ? ms.bote.totalCents + Math.round(ms.bote.totalCents / ms.bote.days * previstosRestantes) : null;
    return `
    ${header('Finanzas')}
    <h2 class="section-title" style="margin-top:0">Dinero</h2>
    ${monthNav('fin-', getFinMonth(), isCurrent)}
    <section class="card fin-summary" aria-label="Resumen del mes">
      <h3>El mes de ${monthLabel}, en claro</h3>
      <div class="fin-flow entra"><span class="flabel"><i class="flow-dot in"></i>Entra</span><span class="fvalue">${fmtSignedEUR(ms.entra, '+')}</span></div>
      <p class="fin-detail">${entraDetail}</p>
      <div class="fin-flow sale"><span class="flabel"><i class="flow-dot out"></i>Sale</span><span class="fvalue dim">${fmtSignedEUR(ms.sale, '−')}</span></div>
      <div class="queda-row"><span class="flabel">Queda</span><span class="fvalue">${M.fmtEUR(ms.queda)}</span></div>
      ${forecastBote !== null ? `<p class="fin-forecast">Previsión: a tu media por día trabajado, y si se cumplen los turnos previstos que quedan, ${monthLabel} cerraría con unos ${M.fmtEUR(forecastBote)} de bote.</p>` : ''}
    </section>
    <section class="card">
      <h3>Entre todas tus cuentas</h3>
      <div class="big fin">${M.fmtEUR(M.totalBalance(getState()))}</div>
      <div style="margin-top:16px">${getState().accounts.map(a => `<button class="account-row" data-action="adjust" data-id="${esc(a.id)}">
        <span class="aname">${esc(a.name)} <span class="muted small">· ${M.ACCOUNT_TYPES[a.type] || 'Otra'}</span>${a.confirmed ? '' : ' <span class="unfixed-pill">sin fijar · toca para fijarlo</span>'}</span>
        <span class="abal">${M.fmtEUR(M.accountBalance(getState(), a))}</span><span class="chev" aria-hidden="true">›</span></button>`).join('')}
      <button class="add-account" data-action="add-account">+ Otra cuenta</button></div>
    </section>
    <div class="quick-actions">
      <button data-action="quick-gasto">${icon('arrowUpRight')}Gasto</button>
      <button data-action="quick-ingreso">${icon('arrowDownLeft')}Ingreso</button>
      <button data-action="transfer">${icon('arrowLeftRight')}Mover</button>
    </div>
    <h2 class="section-title" style="font-size:18px">Por categoría · ${capFirst(monthLabel)}</h2>
    <div class="segmented" style="margin-bottom:12px">
      <button data-action="fin-cat-kind" data-v="gasto" class="${getFinCatKind() === 'gasto' ? 'active' : ''}">Gasto</button>
      <button data-action="fin-cat-kind" data-v="ingreso" class="${getFinCatKind() === 'ingreso' ? 'active' : ''}">Ingreso</button>
    </div>
    <section class="card list-card">${(() => {
      const rows = categorySummaryRows(getFinMonth(), getFinCatKind());
      const max = Math.max(1, ...rows.map(r => r.totalCents));
      return rows.length ? rows.map(r => `<button class="row cat-row" data-action="category-menu" data-c="${esc(r.category)}" data-kind="${getFinCatKind()}">
        <span class="grow"><span class="title lg">${esc(r.category)}</span>${r.count ? `<br><span class="detail lg">${r.count} ${r.count === 1 ? 'movimiento' : 'movimientos'}</span>` : ''}
        <span class="cat-bar"><i style="width:${Math.round(r.totalCents / max * 100)}%"></i></span>${(() => { const b = budgetByCat.get(`${getFinCatKind()}:${M.normalizeText(r.category)}`); return b ? `<span class="budget-line ${b.level}">${b.level === 'over' ? `Te has pasado del sobre: ${M.fmtEUR(-b.remainingCents)} de más` : b.level === 'near' ? `Cerca del techo: te quedan ${M.fmtEUR(b.remainingCents)} de ${M.fmtEUR(b.limitCents)}` : `Sobre: te quedan ${M.fmtEUR(b.remainingCents)} de ${M.fmtEUR(b.limitCents)}`} (${b.pct} %)</span>` : ''; })()}</span>
        <span class="amount">${getFinCatKind() === 'ingreso' ? '+' : '−'}${M.fmtEUR(r.totalCents)}</span></button>`).join('')
        : `<div class="fold-empty" style="color:var(--dim);font-size:14px;padding:14px;text-align:center">Nada por aquí todavía: cuando apuntes ${getFinCatKind() === 'gasto' ? 'un gasto' : 'un ingreso'}, verás en qué se va.</div>`;
    })()}</section>
    <h2 class="section-title" style="font-size:18px">Sobres del mes</h2>
    ${budgets.length ? `<p class="section-hint">Cada barra llega hasta lo gastado y la marca vertical es el techo: si la barra la pasa, te has pasado del sobre.</p>
    <section class="card list-card envelope-card" aria-label="Gráfico de sobres por categoría frente a su techo">${budgets.map(b => {
      // Escala honesta: el carril representa el mayor de techo/gastado,
      // así pasarse se ve como barra más allá de la marca, sin recortar
      // el exceso ni fingir que el techo está al final.
      const scale = Math.max(1, b.limitCents, b.spentCents);
      const fillPct = Math.round(b.spentCents / scale * 1000) / 10;
      const limitPct = Math.round(b.limitCents / scale * 1000) / 10;
      const resto = b.level === 'over' ? `pasado por ${M.fmtEUR(-b.remainingCents)}` : `quedan ${M.fmtEUR(b.remainingCents)}`;
      return `<button class="row cat-row envelope-row" data-action="category-menu" data-c="${esc(b.category)}" data-kind="${b.kind}"
        aria-label="Sobre de ${esc(b.category)} (${b.kind}): ${M.fmtEUR(b.spentCents)} de ${M.fmtEUR(b.limitCents)}, ${b.pct} % del techo, ${resto}. Toca para editarlo">
      <span class="grow"><span class="title lg">${esc(b.category)}</span>
      <span class="detail lg">${b.kind === 'ingreso' ? 'Ingreso' : 'Gasto'} · ${M.fmtEUR(b.spentCents)} de ${M.fmtEUR(b.limitCents)} · ${resto}</span>
      <span class="envelope-track ${b.level}" aria-hidden="true"><i style="width:${fillPct}%"></i><b class="envelope-limit" style="left:${limitPct}%"></b></span></span>
      <span class="pill ${b.level === 'over' ? 'bad' : b.level === 'near' ? 'warn' : 'ok'}">${b.pct} %</span></button>`; }).join('')}</section>`
    : `<section class="card"><div class="empty" style="padding:18px">
        <p class="empty-title">Sin sobres todavía</p>
        <p>Pon un techo mensual a una categoría desde su menú, arriba en «Por categoría», y aquí verás de un vistazo cuánto te queda de cada sobre.</p>
      </div></section>`}
    <h2 class="section-title" style="font-size:18px">Movimientos</h2>
    <section class="card fin-filters" aria-label="Filtros de movimientos">
      <div class="grid2">
        <div class="field"><label for="fin-f-account">Cuenta</label>
          <select id="fin-f-account"><option value="">Todas</option>${getState().accounts.map(a =>
            `<option value="${esc(a.id)}" ${String(filter.accountId) === String(a.id) ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>
        <div class="field"><label for="fin-f-category">Categoría</label>
          <select id="fin-f-category"><option value="">Todas</option>${filterCats.map(c =>
            `<option ${filter.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      </div>
      <div class="grid2">
        <div class="field"><label for="fin-f-range">Rango</label>
          <select id="fin-f-range">${[['mes', isCurrent ? 'Este mes' : capFirst(monthLabel)], ['30d', 'Últimos 30 días'], ['3m', 'Últimos 3 meses'], ['todo', 'Todo']].map(([v, l]) =>
            `<option value="${v}" ${filter.range === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <div class="field"><label>Solo pendientes</label>
          <button class="btn secondary fin-pending-btn ${filter.pendingOnly ? 'active' : ''}" data-action="fin-pending" aria-pressed="${!!filter.pendingOnly}">${filter.pendingOnly ? 'Viendo pendientes ✓' : 'Ver pendientes'}</button></div>
      </div>
      ${(filter.accountId || filter.category || filter.range !== 'mes' || filter.pendingOnly)
        ? '<button class="btn secondary small-btn" data-action="fin-clear-filters">Quitar filtros</button>' : ''}
    </section>
    <p class="section-hint">Desliza una fila para editar o borrar. Verde entra, rojo sale y las monedas son bote.</p>
    <section class="card list-card">
      ${filter.pendingOnly ? (filtered.pending.length ? visiblePending.map(p => p.type === 'bote'
        ? `<button class="row" data-action="day" data-date="${p.date}"><span class="grow"><span class="title lg">${esc(p.name)}</span><span class="detail lg">${capFirst(fmtDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</span></span><span class="pill warn">Pendiente</span><span class="amount">+${M.fmtEUR(p.amountCents)}</span></button>`
        : paymentRow(p)).join('')
        : '<div class="empty"><p class="empty-title">Nada pendiente con esos filtros</p><p>Todo apuntado o cobrado. Prueba a quitar algún filtro.</p></div>')
      : movements.length ? movementGroups.map(g =>
        `<div class="day-group-title">${capFirst(fmtDate(g.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</div>${g.rows.map(movementRow).join('')}`).join('')
      : `<div class="empty"><div class="glyph"><span class="glyph-circle">${icon('wallet')}</span></div>
         <p class="empty-title">${filter.accountId || filter.category ? 'Sin movimientos con esos filtros' : filter.range === '30d' ? 'Sin movimientos en 30 días' : filter.range === '3m' ? 'Sin movimientos en 3 meses' : filter.range === 'todo' ? 'Sin movimientos todavía' : 'Sin movimientos este mes'}</p>
         <p>${ms.bote.days ? `Aunque sí hay bote: ${M.fmtEUR(ms.bote.totalCents)} en ${dias(ms.bote.days)}. Apunta un gasto o ingreso y aparecerá aquí.` : 'Este mes está en blanco. Apunta el primer gasto o ingreso y Áine empieza a contar.'}</p>
         <button class="btn" data-action="add-movement">Apuntar movimiento</button></div>`}
      ${(filter.pendingOnly ? filtered.pending.length : movements.length) > finShow
        ? `<button class="btn secondary" style="margin:12px 8px 8px" data-action="fin-more">Mostrar más · quedan ${(filter.pendingOnly ? filtered.pending.length : movements.length) - finShow}</button>` : ''}
    </section>
    <h2 class="section-title">Pagos</h2>
    <p class="section-hint">Toca un pago para editarlo; «Apuntar» lo deja registrado con el importe real. También puedes deslizar la fila.</p>
    <section class="card list-card">
      ${payments.length || getState().recurring.length || cuotas.length ? `
      ${vencimientos.length ? `<div class="pay-group-title">Vencimientos próximos 30 días</div>
      ${vencimientos.map(p => `<button class="row" data-action="edit-payment" data-type="${p.type}" data-id="${esc(p.id)}" data-period="${p.period || ''}">
        <span class="grow"><span class="title lg">${esc(p.name)}</span>
        <span class="detail lg">${capFirst(fmtDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' }))} · ${p.status === 'hoy' ? 'vence hoy' : p.status === 'vencido' ? 'vencido' : 'pendiente'}</span></span>
        <span class="pill ${p.status === 'vencido' ? 'bad' : p.status === 'hoy' ? 'warn' : ''}">${p.status === 'hoy' ? 'Hoy' : p.status === 'vencido' ? 'Vencido' : 'Pendiente'}</span>
        <span class="amount">${p.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(p.amountCents)}</span></button>`).join('')}` : ''}
      <div class="pay-group-title">${isCurrent ? 'Este mes' : capFirst(monthLabel)}</div>
      ${upcoming.length ? upcoming.map(paymentRow).join('')
        : `<div class="fold-empty" style="color:var(--dim);font-size:14px;padding:12px;text-align:center">${isCurrent ? 'Todo apuntado este mes.' : 'Todo apuntado en ' + monthLabel + '.'} Nada pendiente, buena señal.</div>`}
      ${done.length ? `<div class="pay-group-title">Ya apuntados</div>${done.map(paymentRow).join('')}` : ''}
      ${getState().recurring.length ? `<div class="pay-group-title">Con fecha fija</div>
        ${[...getState().recurring].sort((a, b) => a.day - b.day).map(r =>
        `<button class="row" data-action="edit-payment" data-type="recurring" data-id="${esc(r.id)}">
          <span class="grow"><span class="title lg">${esc(r.name)}</span>
          <span class="detail lg">${esc(freqLabel(r))}${r.kind === 'ingreso' ? ' · ingreso' : ''}${r.endDate ? ` · hasta el ${fmtDate(r.endDate)}` : ''}</span></span>
          <span class="amount">${r.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(r.amountCents)}</span>
          <span class="chev" aria-hidden="true">›</span></button>`).join('')}` : ''}
      ${cuotas.length ? `<div class="totals-line"><span>Cuotas con fecha exacta pendientes (${cuotas.length})</span>
        <strong>${M.fmtEUR(cuotasTotal)}</strong></div>` : ''}`
      : `<div class="empty"><div class="glyph"><span class="glyph-circle">${icon('clock')}</span></div>
         <p class="empty-title">Sin pagos ${isCurrent ? 'este mes' : 'en ' + monthLabel}</p><p>Añade tu coche, tu préstamo o lo que sea fijo y Áine te lo recordará aquí antes de que venza.</p>
         <button class="btn" data-action="add-recurring">Añadir pago fijo</button></div>`}
      <div class="btn-row" style="margin:12px 8px 8px">
        <button class="btn secondary small-btn" data-action="add-recurring">+ Pago fijo</button>
        <button class="btn secondary small-btn" data-action="add-scheduled">+ Fecha exacta</button>
      </div>
    </section>`;
  }
  return { paymentRow, allPaymentsForMonth, renderFinanzas };
}
