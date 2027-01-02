// Vista Finanzas. Factory: estado fresco con getState(), nunca capturado.
import * as M from './model.js';
import { esc, fmtDate, capFirst, icon, monthName, sepCorto } from './util.js';
import { monthlyTotals } from './home-model.js';

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createViewFinanzas(ctx) {
  const { getState, header, categorySummaryRows, freqLabel, today, fmtSignedEUR, dias, getFinMonth,
    getFinCatKind, monthNav, getFinFilter, swipeRow, getFinShow, getFinFiltersOpen, getChartSel } = ctx;
  // ---------- Finanzas ----------
  function paymentRow(p) {
    const programmed = p.status === 'pagado' && p.date > today();
    // v98: lo que aún no toca (ni vencido, ni de hoy, ni ya apuntado u omitido) es una fila
    // tranquila: estado, importe y «›», que abre el menú del pago (apuntar, omitir, editar). El
    // «Apuntar» y el «otro importe» quedan donde ya toca, igual que en «Lo que viene» de Hoy.
    const calm = !['pagado', 'omitido', 'vencido', 'hoy'].includes(p.status);
    // v195 (fase 3): misma fila que «Lo que viene» de Hoy — icono de
    // tono, título/detalle, importe, «Apuntar» y menú con icono del
    // set (ellipsis/chevR), sin glifos de texto.
    const [tone, ic] = p.status === 'vencido' ? ['red', 'clock']
      : p.status === 'pagado' ? ['green', 'check']
      : p.kind === 'ingreso' ? ['green', 'arrowDownLeft'] : ['blue', 'arrowUpRight'];
    const inner = `<div class="pay-row pay-unified${calm ? ' calm pay-calm' : ''}">
      <span class="tile-ico ${tone}" aria-hidden="true">${icon(ic)}</span>
      <button class="row pay-main" data-action="edit-payment" data-type="${esc(p.type)}" data-id="${esc(p.id)}" data-period="${esc(p.period || '')}"
        aria-label="Editar ${esc(p.name)}, ${esc(fmtDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' }))}, ${esc(p.status)}, ${M.fmtEUR(p.amountCents)}"><span class="grow">
        <span class="title lg">${esc(p.name)}</span>
        <span class="detail lg${p.status === 'vencido' ? ' detail-overdue' : ''}">${capFirst(fmtDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' }))} · ${programmed ? 'Programado' : p.status === 'pagado' ? 'Apuntado' : p.status === 'omitido' ? 'Omitido' : p.status === 'vencido' ? 'Vencido' : p.status === 'hoy' ? 'Vence hoy' : p.status === 'anterior-alta' ? 'Anterior al alta, no cuenta' : 'Pendiente'}</span></span></button>
      <span class="amount">${p.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(p.amountCents)}</span>
      ${p.status === 'pagado'
        ? `<button class="pay-btn secondary" data-action="unpay" data-type="${esc(p.type)}" data-id="${esc(p.id)}" data-period="${esc(p.period || '')}" aria-label="Desapuntar ${esc(p.name)}">Desapuntar</button>`
        : p.status === 'omitido'
        ? `<button class="pay-btn secondary" data-action="skip-payment" data-v="unskip" data-type="${esc(p.type)}" data-id="${esc(p.id)}" data-period="${esc(p.period || '')}" aria-label="Volver a contar ${esc(p.name)} este mes">Volver a contar</button>`
        : calm ? ''
        : `<button class="pay-btn" data-action="pay" data-type="${esc(p.type)}" data-id="${esc(p.id)}" data-period="${esc(p.period || '')}" aria-label="Apuntar ${esc(p.name)}">Apuntar</button>`}
      <button class="more-btn" data-action="payment-menu" data-type="${esc(p.type)}" data-id="${esc(p.id)}" data-period="${esc(p.period || '')}" aria-label="Más acciones de ${esc(p.name)}">${icon(calm ? 'chevR' : 'ellipsis')}</button>
    </div>`;
    // Swipe solo secundario (oculto a tecnología asistiva en swipeRow):
    // la acción principal vive visible una vez y Editar/Borrar también
    // están en el botón ⋯, sin depender del gesto.
    const actions = `
         ${p.status !== 'pagado' && p.status !== 'omitido' && p.type === 'recurring' ? `<button data-action="skip-payment" data-v="skip" data-type="${esc(p.type)}" data-id="${esc(p.id)}" data-period="${esc(p.period || '')}">Omitir este mes</button>` : ''}
         <button data-action="edit-payment" data-type="${esc(p.type)}" data-id="${esc(p.id)}">Editar</button>
         <button class="del" data-action="delete-payment" data-type="${esc(p.type)}" data-id="${esc(p.id)}">Borrar</button>`;
    return swipeRow(inner, actions);
  }
  // La lista del mes sale del modelo: la copia local no miraba el ancla y
  // enseñaba como pendiente un pago fijo en meses anteriores a su primer mes.
  const allPaymentsForMonth = period => M.allPaymentsForMonth(getState(), period, today());
  let lastFoldBodies = {};
  function buildFinanzas() {
    const ms = M.monthSummary(getState(), getFinMonth(), today());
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
    const budgets = M.budgetStatus(getState(), getFinMonth(), today());
    const budgetByCat = new Map(budgets.map(b => [`${b.kind}:${M.normalizeText(b.category)}`, b]));
    const filterCats = [...new Set([...M.categoriesFor(getState(), 'gasto'),
      ...M.categoriesFor(getState(), 'ingreso'), 'Bote'])];
    const payments = allPaymentsForMonth(getFinMonth());
    const upcoming = payments.filter(p => p.status !== 'pagado' && p.status !== 'omitido');
    const done = payments.filter(p => p.status === 'pagado');
    const skipped = payments.filter(p => p.status === 'omitido');
    const cuotas = getState().scheduled.filter(p => !p.paidMovementId && p.kind !== 'ingreso');
    const cuotasTotal = cuotas.reduce((sum, p) => sum + p.amountCents, 0);
    const isCurrent = getFinMonth() === today().slice(0, 7);
    const monthLabel = new Intl.DateTimeFormat('es-ES', { month: 'long' })
      .format(new Date(getFinMonth() + '-15T12:00:00'));
    // Detalle de Entra y previsión de bote: reglas del modelo
    // (v11 Fase 5.1), la vista solo pinta el resultado.
    const entraDetail = M.monthEntraDetail(getState(), getFinMonth(), today()).text;
    const forecastBote = M.forecastBote(getState(), getFinMonth(), today());
    // Rendimiento (Fase 5): pintar miles de filas swipe en rango «Todo»
    // ahoga el iPhone; el modelo filtra en ms, el DOM no. Se pintan las
    // primeras y un botón «Mostrar más» amplía de 60 en 60 (v293: abrir con 120 filas eran ~1.800 nodos en el tap). Sin
    // virtualización: rompería swipe/long-press/foco por poco beneficio.
    const finShow = getFinShow ? getFinShow() : 30;
    const visibleMovements = movements.slice(0, finShow);
    const visiblePending = filtered.pending.slice(0, finShow);
    const movementGroups = [];
    for (const m of visibleMovements) {
      const last = movementGroups[movementGroups.length - 1];
      if (last && last.date === m.date) last.rows.push(m); else movementGroups.push({ date: m.date, rows: [m] });
    }
    const movementRow = m => { const esBote = M.isBoteMovement(m);
      const titulo = m.note || m.category;
      const mismaCategoria = M.normalizeText(titulo) === M.normalizeText(m.category || '');
      const detalle = [m.date > today() ? 'Programado' : '',
        esBote && !mismaCategoria ? 'Bote cobrado' : '',
        !mismaCategoria && !esBote ? m.category : '',
        getState().accounts.find(a => a.id === m.accountId)?.name || '']
        .filter(Boolean).map(esc).join(' · ');
      return swipeRow(
        `<div class="pay-row"><button class="row movement-row movement-main ${esc(m.kind)}${esBote ? ' es-bote' : ''}" data-action="movement" data-id="${esc(m.id)}"><span class="move-ico ${esBote ? 'bote' : esc(m.kind)}">${icon(esBote ? 'coins' : m.kind === 'ingreso' ? 'arrowDownLeft' : 'arrowUpRight')}</span><span class="grow">
           <span class="title lg selectable">${esc(titulo)}</span>
           <span class="detail lg">${detalle}</span></span>
         <span class="amount selectable ${m.kind === 'gasto' ? 'neg' : 'pos'}">${m.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(m.amountCents)}</span></button>
         <button class="more-btn" data-action="movement-menu" data-id="${esc(m.id)}" aria-label="Más acciones de ${esc(m.note || m.category)}">${icon('ellipsis')}</button></div>`,
        `<button data-action="movement" data-id="${esc(m.id)}">Editar</button>
         <button class="del" data-action="delete-movement" data-id="${esc(m.id)}">Borrar</button>`); };
    // v11 Fase 4: una sola página, sin selector de sub-vista.
    const filtersOpen = getFinFiltersOpen ? getFinFiltersOpen() : false;
    const activeFilters = [filter.accountId, filter.category,
      filter.range !== 'mes' ? filter.range : ''].filter(Boolean).length;
    // «Todo» ensancha, no filtra: su vacío no es «con esos filtros».
    const narrowFilters = [filter.accountId, filter.category,
      ['30d', '3m'].includes(filter.range) ? filter.range : ''].filter(Boolean).length;
    // Una sola lista por categoría con el sobre integrado en la fila:
    // también las categorías con sobre y sin gasto este mes.
    const catRows = (() => {
      const rows = categorySummaryRows(getFinMonth(), getFinCatKind())
        .map(r => ({ ...r }));
      for (const b of budgets.filter(x => x.kind === getFinCatKind()))
        if (!rows.some(r => M.normalizeText(r.category) === M.normalizeText(b.category)))
          rows.push({ category: b.category, totalCents: 0, count: 0 });
      return rows;
    })();
    const catMax = Math.max(1, ...catRows.filter(r => !budgetByCat.has(`${getFinCatKind()}:${M.normalizeText(r.category)}`)).map(r => r.totalCents));
    const catTotal = catRows.reduce((sum, r) => sum + r.totalCents, 0);
    // v258 (Adri): hero del mes. Balance manda; Entra/Sale/Bote en
    // tiles de 2 columnas con importes acotados por ancho (CSS).
    const mes = `
    <section class="card fin-hero compact" aria-label="Resumen del mes">
      <p class="fin-hero-kicker">Balance de ${monthLabel}</p>
      <div class="fin-hero-amount selectable ${ms.queda < 0 ? 'neg' : ''}">${M.fmtEUR(ms.queda)}</div>
      <div class="fin-tiles">
        <div class="fin-tile"><span class="fin-tile-label"><i class="flow-dot in"></i>Entra</span><span class="fin-tile-value pos">${fmtSignedEUR(ms.entra, '+')}</span></div>
        <div class="fin-tile"><span class="fin-tile-label"><i class="flow-dot out"></i>Sale</span><span class="fin-tile-value neg">${fmtSignedEUR(ms.sale, '−')}</span></div>
        <div class="fin-tile fin-tile-wide"><span class="fin-tile-label">Bote cobrado</span><span class="fin-tile-value">${M.fmtEUR(ms.bote.totalCents)}${ms.bote.days ? ` <span class="fin-tile-detail">· ${dias(ms.bote.days)}</span>` : ''}</span></div>
      </div>
      <p class="muted small mt-8">${esc(entraDetail)}</p>
      ${forecastBote !== null ? `<p class="muted small mt-8">Previsión: a tu media por día con bote, y si se cumplen los turnos previstos que quedan, ${monthLabel} cerraría con unos <strong class="forecast-amount">${M.fmtEUR(forecastBote)}</strong> de bote.</p>` : ''}
    </section>
`;

    // v256/v257 (Adri): resumen financiero, mes visto y año completo.
    // Ingresos = «Entra» de siempre clasificado; gastos/neto son los
    // registrados (Sale de monthSummary), sin transferencias.
    const incMes = M.incomeBreakdown(getState(), getFinMonth(), today());
    const finYear = M.financialYearSummary(getState(), Number(getFinMonth().slice(0, 4)), today());
    const incYear = finYear.income;
    // v261 (Adri): «Trabajo y descanso» fuera de Finanzas —las tres
    // bolsas viven en Calendario desde v260—; Finanzas queda dinero.
    const incRow = (label, cents, detail) => `<div class="fin-flow entra"><span class="flabel">${label}${detail ? ` <span class="muted small">· ${esc(detail)}</span>` : ''}</span><span class="fvalue pos">${fmtSignedEUR(cents, '+')}</span></div>`;
    const moneyRow = (label, cents, cls = '') => `<div class="fin-flow ${cls}"><span class="flabel">${label}</span><span class="fvalue ${cls === 'sale' ? 'neg' : cents < 0 ? 'neg' : cents > 0 ? 'pos' : ''}">${cls === 'sale' ? fmtSignedEUR(cents, '−') : M.fmtEUR(cents)}</span></div>`;
    const incBlock = (d, totalLabel = '') => `
      ${incRow('Nóminas', d.nominaCents, d.nominaCount ? `${d.nominaCount} ${d.nominaCount === 1 ? 'nómina' : 'nóminas'}` : '')}
      ${incRow('Bote cobrado', d.boteCents, d.boteDays ? dias(d.boteDays) : '')}
      ${incRow('Otros ingresos', d.otrosCents, d.otrosCount ? `${d.otrosCount} ${d.otrosCount === 1 ? 'movimiento' : 'movimientos'}` : '')}
      ${totalLabel ? `<div class="queda-row"><span class="flabel">${totalLabel}</span><span class="fvalue">${M.fmtEUR(d.totalCents)}</span></div>` : ''}
      ${d.botePendienteCents ? `<p class="muted small mt-8">Bote pendiente de cobrar: ${M.fmtEUR(d.botePendienteCents)} (no suma hasta cobrarlo).</p>` : ''}`;
    const pctText = finYear.savedPct === null ? null
      : `${String(finYear.savedPct).replace('.', ',')} %`;
    const ingresos = `
    <h2 class="section-title">Resumen financiero · ${finYear.year}</h2>
    <section class="card fin-summary" aria-label="Resumen financiero">
      <div class="fin-tiles fin-tiles-year">
        <div class="fin-tile"><span class="fin-tile-label"><i class="flow-dot in"></i>Ingresos</span><span class="fin-tile-value pos">${fmtSignedEUR(finYear.incomeCents, '+')}</span></div>
        <div class="fin-tile"><span class="fin-tile-label"><i class="flow-dot out"></i>Gastos registrados</span><span class="fin-tile-value neg">${fmtSignedEUR(finYear.expenseCents, '−')}</span></div>
        <div class="fin-tile"><span class="fin-tile-label">Neto registrado</span><span class="fin-tile-value ${finYear.netCents < 0 ? 'neg' : finYear.netCents > 0 ? 'pos' : ''}">${M.fmtEUR(finYear.netCents)}</span></div>
        <div class="fin-tile"><span class="fin-tile-label">% neto registrado</span><span class="fin-tile-value ${finYear.savedPct !== null && finYear.savedPct < 0 ? 'neg' : 'pos'}">${pctText === null ? '—' : pctText}</span></div>
      </div>
      ${pctText === null ? '<p class="muted small mt-8">% neto registrado: aún no calculable sin ingresos y gastos registrados (neto ÷ ingresos registrados).</p>' : '<p class="muted small mt-8">% neto registrado = neto ÷ ingresos registrados; no es el ahorro en cuentas.</p>'}
      ${finYear.avgMonths ? `
      <p class="muted small mt-8">Media mensual (${finYear.avgMonths} ${finYear.avgMonths === 1 ? 'mes' : 'meses'} desde ${capFirst(monthName(finYear.firstDataPeriod))}): ingresos ${M.fmtEUR(finYear.avgIncomeCents)} · gastos ${M.fmtEUR(finYear.avgExpenseCents)} · neto ${M.fmtEUR(finYear.avgNetCents)}.</p>` : '<p class="muted small mt-8">Media mensual: aún sin datos este año.</p>'}
    </section>
`;
    const chartRows = monthlyTotals(getState(), 6, getFinMonth(), today());
    const chartMax = Math.max(1, ...chartRows.flatMap(r=>[r.entra,r.sale]));
    // v195 (fase 3): un mes atípico aplastaba el resto. Si el máximo
    // supera el doble de la mediana de los valores no nulos, la escala
    // se recorta ahí, la barra se marca «capped» con su importe real
    // encima y una nota lo explica; las cifras no cambian.
    const nonzero = chartRows.flatMap(r=>[r.entra,r.sale]).filter(v=>v>0).sort((a,b)=>a-b);
    const median = nonzero.length ? nonzero[Math.floor(nonzero.length/2)] : 0;
    const chartCap = nonzero.length>=4 && chartMax>median*2 ? median*2 : chartMax;
    const chartScale = Math.max(1, chartCap);
    const chartSel = chartRows.find(r=>r.period===(getChartSel?getChartSel():null)) || chartRows.at(-1);
    const chartLabel = r => capFirst(sepCorto(new Intl.DateTimeFormat('es-ES',{month:'short'}).format(new Date(r.period+'-15T12:00:00')).replace('.','')));
    const barH = v => Math.max(2, Math.round(Math.min(v,chartScale)/chartScale*100));
    const bar = (v, cls) => `<span class="fin-chart-bar ${cls}${v>chartScale?' capped':''}" data-h="${barH(v)}">${v>chartScale?`<span class="fin-chart-cap">${M.fmtEURCell(v)}</span>`:''}</span>`;
    const chartBody = `
      ${chartRows.every(r=>!r.entra&&!r.sale) ? '<p class="muted small mt-8">Aún no hay ingresos ni gastos en estos 6 meses. Apunta el primero y aparecerá aquí.</p>' : ''}
      <div class="fin-chart-plot"${chartRows.every(r=>!r.entra&&!r.sale) ? ' hidden' : ''}>
      <div class="fin-chart-grid" aria-hidden="true"><span>${M.fmtEURCell(chartScale)}</span><span>${M.fmtEURCell(Math.round(chartScale/2))}</span><span>0</span></div>
      <div class="fin-chart-bars">${chartRows.map(r=>`<div class="fin-chart-col">
        <div class="fin-chart-pair" aria-hidden="true">
          ${bar(r.entra,'in')}
          ${bar(r.sale,'out')}</div>
        <button data-action="fin-chart-month" data-period="${esc(r.period)}" class="${r.period===chartSel.period ? 'active' : ''}" aria-pressed="${r.period===chartSel.period}"
          aria-label="${chartLabel(r)}: ingresos ${M.fmtEUR(r.entra)}, gastos ${M.fmtEUR(r.sale)}">${chartLabel(r)}</button></div>`).join('')}</div></div>
      <div class="fin-chart-legend"><span>Ingresos</span><span>Gastos</span></div>
      ${chartCap<chartMax ? '<p class="muted small mt-8">Escala recortada: el mes más alto lleva su importe encima de la barra para que el resto se siga leyendo.</p>' : ''}
      <p class="fin-chart-value selectable">${chartLabel(chartSel)}: ingresos ${M.fmtEUR(chartSel.entra)} · gastos ${M.fmtEUR(chartSel.sale)} · balance ${M.fmtEUR(chartSel.queda)}</p>
      <table class="visually-hidden"><caption>Ingresos y gastos por mes</caption>
      ${chartRows.map(r=>`<tr><th>${chartLabel(r)}</th><td>Ingresos ${M.fmtEUR(r.entra)}</td><td>Gastos ${M.fmtEUR(r.sale)}</td></tr>`).join('')}</table>`;
    const chart = `<h2 class="section-title">Ingresos y gastos · 6 meses</h2>
    <section class="card fin-chart-card" aria-label="Ingresos y gastos de los últimos 6 meses">${chartBody}</section>`;
    // v213 (Adri): banner «Puedes gastar» en lugar de «Entre todas tus
    // cuentas»; las filas de cuentas quedan debajo para ajustarlas.
    // v219 B: el banner sube arriba, tras las acciones rápidas y
    // antes del resumen del mes y de Pagos (antes quedaba enterrado).
    const fc = M.forecast(getState(), today());
    // v249 (P1-9): «Puedes gastar» y los saldos son cifras de hoy; bajo la
    // cabecera de otro mes se ocultan (queda el ancla para el scroll).
    const cuentas = !isCurrent ? '<span class="section-anchor" id="fin-cuentas"></span>' : `
    <section class="card section-anchor spend-banner compact" id="fin-cuentas" aria-label="Puedes gastar ${M.fmtEUR(fc.puedesGastar)}">
      <button type="button" class="spend-breakdown-btn" data-action="spend-breakdown" aria-label="Puedes gastar ${M.fmtEUR(fc.puedesGastar).replace('€','euros')}. Ver desglose">
      <span class="spend-kicker">Puedes gastar</span>
      <span class="big fin selectable">${M.fmtEUR(fc.puedesGastar)}</span></button>
      <p class="spend-sub">≈ ${M.fmtEUR(fc.perDay)}/día hasta el ${fmtDate(fc.horizonDate,{day:'numeric',month:'short'})}</p>
      <div class="mt-16">${getState().accounts.map(a => { const prog = M.accountProgrammedCents(getState(), a, today());
        return `<button class="account-row" data-action="adjust" data-id="${esc(a.id)}"${a.confirmed ? '' : ` aria-label="${esc(a.name)}: saldo sin fijar, toca para fijarlo. ${M.fmtEUR(M.accountBalance(getState(), a, today()))}"`}>
        <span class="aname"><span class="aname-main">${esc(a.name)}${M.normalizeText(String(a.name).trim()) !== M.normalizeText(M.ACCOUNT_TYPES[a.type] || 'Otra') ? ` <span class="muted small">· ${M.ACCOUNT_TYPES[a.type] || 'Otra'}</span>` : ''}</span>${a.confirmed ? '' : '<span class="unfixed-pill">sin fijar</span>'}${a.excludeFromSpendable ? '<span class="excluded-tag">fuera de «puedes gastar»</span>' : ''}${prog ? `<span class="excluded-tag">Programado ${fmtSignedEUR(prog, prog > 0 ? '+' : '−')}</span>` : ''}</span>
        <span class="abal">${M.fmtEUR(M.accountBalance(getState(), a, today()))}</span><span class="chev" aria-hidden="true">›</span></button>`; }).join('')}
      <button class="add-account" data-action="add-account">+ Otra cuenta</button></div>
    </section>
`;
    const metas = !isCurrent ? '' : `<section class="card" aria-label="Metas de ahorro"><h2>Metas de ahorro</h2>${fc.goals.map(g => { const p = Math.floor(g.saved * 100 / g.targetCents); return `
      <button type="button" class="account-row" data-action="goal" data-id="${esc(g.id)}"><span class="grow">${esc(g.name)}<br><small class="muted">${M.fmtEUR(g.saved)} de ${M.fmtEUR(g.targetCents)}${g.pct ? ` · ${g.pct} % del bote` : ''}${!g.due ? '' : g.saved >= g.targetCents ? ' · conseguida' : g.perMonth ? ` · ${M.fmtEUR(g.perMonth)}/mes hasta el ${g.due.split('-').reverse().join('/')}` : ' · plazo vencido'}</small><span class="envelope-track" aria-hidden="true"><i data-w="${p}"></i></span></span><span>${p} %</span></button>`; }).join('')}
      <button type="button" class="add-account" data-action="goal">+ Nueva meta</button></section>`;
    const acciones = `
    <div class="quick-actions">
      <button data-action="quick-gasto">${icon('arrowUpRight')}Gasto</button>
      <button data-action="quick-ingreso">${icon('arrowDownLeft')}Ingreso</button>
      <button data-action="transfer">${icon('arrowLeftRight')}Transferencia</button>
    </div>
`;
    const gestionarCategorias = `<details class="fold cat-manage" id="fin-gestionar-categorias">
      <summary>Gestionar categorías<span class="chev" aria-hidden="true">›</span></summary>
      <div class="fold-body">
      <div class="chips">${M.normalizeCategories(getState().categories)[getFinCatKind()].map(c =>
        `<span class="chip"><button data-action="category-menu" data-c="${esc(c)}" data-kind="${getFinCatKind()}" aria-label="Renombrar o borrar ${esc(c)}" class="min44">${esc(c)}</button><button class="chip-del" data-action="del-category" data-c="${esc(c)}" data-kind="${getFinCatKind()}" aria-label="Borrar ${esc(c)} reasignando sus movimientos">${icon('trash')}</button></span>`).join('')}</div>
      <p class="muted small">Toca una categoría para renombrarla; la papelera la borra reasignando sus movimientos.</p>
      <div class="btn-row mt-14">
        <input id="new-category" class="text-input" aria-label="Nueva categoría de ${getFinCatKind()}" placeholder="Nueva categoría">
        <button class="btn secondary cat-add-btn" data-action="add-category" data-kind="${getFinCatKind()}">Añadir</button>
      </div></div></details>`;
    const categoriasBody = `
    <div class="segmented mb-12" role="group" aria-label="Tipo de categoría">
      <button data-action="fin-cat-kind" data-v="gasto" class="${getFinCatKind() === 'gasto' ? 'active' : ''}" aria-pressed="${getFinCatKind() === 'gasto'}">Gasto</button>
      <button data-action="fin-cat-kind" data-v="ingreso" class="${getFinCatKind() === 'ingreso' ? 'active' : ''}" aria-pressed="${getFinCatKind() === 'ingreso'}">Ingreso</button>
    </div>
    ${catRows.length ? `<p class="muted small mb-8">Barra sin sobre: comparada con la categoría mayor; el % es su parte del ${getFinCatKind() === 'gasto' ? 'gasto' : 'ingreso'} del mes. Con sobre: comparada con su techo.</p>` : ''}
    <section class="card list-card">${catRows.length ? catRows.map(r => {
      const b = budgetByCat.get(`${getFinCatKind()}:${M.normalizeText(r.category)}`);
      const scale = b ? Math.max(1, b.limitCents, b.spentCents) : 1;
      return `<button class="row cat-row" data-action="category-menu" data-c="${esc(r.category)}" data-kind="${getFinCatKind()}"
        ${b ? `aria-label="Sobre de ${esc(r.category)}: ${M.fmtEUR(b.spentCents)} de ${M.fmtEUR(b.limitCents)}, ${b.pct} % del techo. Toca para editarlo"` : ''}>
        <span class="grow"><span class="title lg">${esc(r.category)}</span>${r.count ? `<br><span class="detail lg">${r.count} ${r.count === 1 ? 'movimiento' : 'movimientos'}${catTotal ? ` · ${Math.round(r.totalCents / catTotal * 100)} % del ${getFinCatKind() === 'gasto' ? 'gasto' : 'ingreso'}` : ''}</span>` : ''}
        ${b ? '' : `<span class="cat-bar" aria-hidden="true"><i data-w="${Math.round(r.totalCents / catMax * 100)}"></i></span>`}${b ? `<span class="envelope-track ${esc(b.level)}" aria-hidden="true"><i data-w="${Math.round(b.spentCents / scale * 1000) / 10}"></i><b class="envelope-limit" data-left="${Math.round(b.limitCents / scale * 1000) / 10}"></b></span><span class="budget-line ${esc(b.level)}">${b.level === 'over' ? `Te has pasado del sobre: ${M.fmtEUR(-b.remainingCents)} de más` : b.level === 'near' ? `Cerca del techo: te quedan ${M.fmtEUR(b.remainingCents)} de ${M.fmtEUR(b.limitCents)}` : `Sobre: te quedan ${M.fmtEUR(b.remainingCents)} de ${M.fmtEUR(b.limitCents)}`} (${b.pct} %)</span>` : ''}</span>
        <span class="amount">${fmtSignedEUR(r.totalCents, getFinCatKind() === 'ingreso' ? '+' : '−')}</span></button>`; }).join('')
      : `<div class="fold-empty fold-empty center">Nada por aquí todavía: cuando apuntes ${getFinCatKind() === 'gasto' ? 'un gasto' : 'un ingreso'}, verás en qué se va. Pon un techo mensual a una categoría desde su menú y su sobre vivirá en esta misma lista.</div>`}
    </section>
    ${gestionarCategorias}`;
    const categorias = `
    <details class="fold fin-cat-fold" id="fin-categorias" data-lazy-fin="categorias" aria-label="Por categoría">
    <summary>Por categoría · ${capFirst(monthLabel)}<span class="chev" aria-hidden="true">›</span></summary>
    <div class="fold-body" data-lazy-body></div></details>`;
    const movimientos = `
    <h2 class="section-title section-anchor" id="fin-movimientos">Movimientos</h2>
    <div class="fin-toolbar">
      <button class="fin-chip" data-action="fin-filters" aria-expanded="${filtersOpen}" aria-controls="fin-filtros">Filtrar${activeFilters ? ` · ${activeFilters}` : ''} <span class="chev" aria-hidden="true">›</span></button>
      <button class="fin-chip ${filter.pendingOnly ? 'active' : ''}" data-action="fin-pending" aria-pressed="${!!filter.pendingOnly}">Solo pendientes${filter.pendingOnly ? ' ✓' : ''}</button>
    </div>
    ${filtersOpen ? `<section class="card fin-filters" id="fin-filtros" aria-label="Filtros de movimientos">
      <div class="grid2">
        <div class="field"><label for="fin-f-account">Cuenta</label>
          <select id="fin-f-account"><option value="">Todas</option>${getState().accounts.map(a =>
            `<option value="${esc(a.id)}" ${String(filter.accountId) === String(a.id) ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>
        <div class="field"><label for="fin-f-category">Categoría</label>
          <select id="fin-f-category"><option value="">Todas</option>${filterCats.map(c =>
            `<option ${filter.category === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      </div>
      <div class="field"><label for="fin-f-range">Rango</label>
        <select id="fin-f-range">${[['mes', isCurrent ? 'Este mes' : capFirst(monthLabel)], ['30d', 'Últimos 30 días'], ['3m', 'Últimos 3 meses'], ['todo', 'Todo']].map(([v, l]) =>
          `<option value="${v}" ${filter.range === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
      ${(filter.accountId || filter.category || filter.range !== 'mes' || filter.pendingOnly)
        ? '<button class="btn secondary small-btn" data-action="fin-clear-filters">Quitar filtros</button>' : ''}
    </section>` : ''}
    <section class="card list-card">
      ${filter.pendingOnly ? (filtered.pending.length ? visiblePending.map(p => p.type === 'bote'
        ? `<button class="row" data-action="day" data-date="${esc(p.date)}"><span class="grow"><span class="title lg">${esc(p.name)}</span><span class="detail lg">${capFirst(fmtDate(p.date, { weekday: 'short', day: 'numeric', month: 'short' }))}</span></span><span class="pill warn">Pendiente</span><span class="amount">+${M.fmtEUR(p.amountCents)}</span></button>`
        : paymentRow(p)).join('')
        : `<div class="empty"><p class="empty-title">${narrowFilters ? 'Nada pendiente con esos filtros' : `Nada pendiente en ${monthLabel}`}</p><p>Todo apuntado o cobrado${narrowFilters ? ' con esos filtros' : ''}.</p>${narrowFilters
          ? '<button class="btn" data-action="fin-clear-filters">Quitar filtros</button>'
          : '<button class="btn" data-action="fin-pending">Ver movimientos</button>'}</div>`)
      : movements.length ? movementGroups.map(g =>
        `<div class="day-group-title">${capFirst(fmtDate(g.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</div>${g.rows.map(movementRow).join('')}`).join('')
      : `<div class="empty"><div class="glyph"><span class="glyph-circle">${icon('wallet')}</span></div>
         <p class="empty-title">${narrowFilters ? 'Sin movimientos con esos filtros' : filter.range === 'todo' ? 'Sin movimientos todavía' : isCurrent ? 'Sin movimientos este mes' : `Sin movimientos en ${monthLabel}`}</p>
         <p>${narrowFilters ? 'Ningún movimiento pasa esos filtros.' : filter.range === 'todo' ? 'Apunta el primer gasto o ingreso y Áine empieza a contar.' : ms.bote.days ? `Aunque sí hay bote: ${M.fmtEUR(ms.bote.totalCents)} en ${dias(ms.bote.days)}. Apunta un gasto o ingreso y aparecerá aquí.` : `${capFirst(monthLabel)} está en blanco. Apunta el primer gasto o ingreso y Áine empieza a contar.`}</p>
         ${narrowFilters ? '<button class="btn" data-action="fin-clear-filters">Quitar filtros</button>' : '<button class="btn" data-action="add-movement">Apuntar movimiento</button>'}</div>`}
      ${(filter.pendingOnly ? filtered.pending.length : movements.length) > finShow
        ? `<button class="btn secondary mx-card" data-action="fin-more">Mostrar más · quedan ${(filter.pendingOnly ? filtered.pending.length : movements.length) - finShow}</button>` : ''}
    </section>`;
    // Vencidos de cualquier mes primero (sin repetirlos en Pendientes);
    // después los pendientes del mes mostrado, ya apuntados y fecha fija.
    const vencidos = M.pendingPayments(getState(), today()).filter(p => p.status === 'vencido');
    const vencidoKeys = new Set(vencidos.map(p => `${p.type}:${p.id}:${p.period || ''}`));
    // v249 (P1-9): fuera del mes en curso no se enseña el bloque de
    // vencidos de hoy; los pendientes del mes visto van en Pendientes.
    const pendientesMes = isCurrent
      ? upcoming.filter(p => !vencidoKeys.has(`${p.type}:${p.id}:${p.period || ''}`))
      : upcoming;
    // v249 (P1-10): el recuento cuenta lo mismo que la suma (gastos).
    const vencidosGasto = vencidos.filter(p => p.kind === 'gasto');
    const vencidosTotal = vencidosGasto.reduce((sum, p) => sum + p.amountCents, 0);
    const vencidosLabel = vencidosGasto.length
      ? `${vencidosGasto.length} ${vencidosGasto.length === 1 ? 'vencido' : 'vencidos'} · ${M.fmtEUR(vencidosTotal)}`
      : `${vencidos.length} por cobrar`;
    const represented = new Set(payments.filter(p => p.type === 'recurring').map(p => p.id));
    const otrosFijos = getState().recurring.filter(r => !represented.has(r.id));
    const pagos = `
    <span class="section-anchor" id="fin-pagos"></span>
    <section class="card list-card">
      <h2 class="fin-card-title pay-card-title">Pagos</h2>
      ${payments.length || (isCurrent && (vencidos.length || getState().recurring.length || cuotas.length)) ? `
      ${isCurrent && vencidos.length ? `<details class="fold overdue-fold"><summary>Vencidos<span class="fold-count">${vencidosLabel}</span><span class="chev" aria-hidden="true">›</span></summary><div class="fold-body">${vencidos.map(paymentRow).join('')}</div></details>` : ''}
      <div class="pay-group-title">Pendientes</div>
      ${pendientesMes.length ? pendientesMes.map(paymentRow).join('')
        : `<div class="fold-empty fold-empty center">${isCurrent ? 'Todo apuntado este mes.' : 'Todo apuntado en ' + monthLabel + '.'} Nada pendiente, buena señal.</div>`}
      ${done.length ? `<div class="pay-group-title">Ya apuntados</div>${done.map(paymentRow).join('')}` : ''}
      ${skipped.length ? `<div class="pay-group-title">Omitidos este mes</div>${skipped.map(paymentRow).join('')}` : ''}
      ${isCurrent && otrosFijos.length ? `<div class="pay-group-title">Otros pagos fijos</div>
        ${[...otrosFijos].sort((a, b) => a.day - b.day).map(r =>
        `<button class="row" data-action="edit-payment" data-type="recurring" data-id="${esc(r.id)}">
          <span class="grow"><span class="title lg">${esc(r.name)}</span>
          <span class="detail lg">${esc(freqLabel(r))}${r.kind === 'ingreso' ? ' · ingreso' : ''}${r.endDate ? ` · hasta el ${fmtDate(r.endDate)}` : ''}</span></span>
          <span class="amount">${r.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(r.amountCents)}</span>
          <span class="chev" aria-hidden="true">›</span></button>`).join('')}` : ''}
      ${isCurrent && cuotas.length ? `<div class="totals-line"><span>Pagos con fecha exacta sin apuntar, incl. vencidos y futuros (${cuotas.length})</span>
        <strong>${M.fmtEUR(cuotasTotal)}</strong></div>` : ''}`
      : `<div class="empty"><div class="glyph"><span class="glyph-circle">${icon('clock')}</span></div>
         <p class="empty-title">Sin pagos ${isCurrent ? 'este mes' : 'en ' + monthLabel}</p><p>Añade tu coche, tu préstamo o lo que sea fijo y Áine te lo recordará aquí antes de que venza.</p>
         <button class="btn" data-action="add-recurring">Añadir pago fijo</button></div>`}
      <div class="btn-row mx-card">
        <button class="btn secondary small-btn" data-action="add-recurring">+ Pago fijo</button>
        <button class="btn secondary small-btn" data-action="add-scheduled">+ Fecha exacta</button>
      </div>
    </section>`;

    const ingresosDetalle = `
    <h2 class="section-title">Ingresos por tipo · ${finYear.year}</h2>
    <section class="card fin-summary" aria-label="Ingresos por tipo">
      ${incBlock(incYear)}
      <details class="fold" data-lazy-fin="ingresos-mes"><summary>De dónde entra en ${monthLabel}<span class="chev" aria-hidden="true">›</span></summary>
      <div class="fold-body" data-lazy-body></div></details>
      <details class="fold" data-lazy-fin="mes-a-mes"><summary>Mes a mes<span class="chev" aria-hidden="true">›</span></summary>
      <div class="fold-body" data-lazy-body></div></details>
    </section>`;
    const yearCatRows = ['gasto','ingreso'].flatMap(kind => {
      const byCat = new Map();
      for (let m = 1; m <= 12; m++) {
        const period = `${finYear.year}-${String(m).padStart(2,'0')}`;
        for (const r of categorySummaryRows(period, kind)) {
          const key = M.normalizeText(r.category);
          const row = byCat.get(key) || { category:r.category, kind, totalCents:0, count:0 };
          row.totalCents += r.totalCents; row.count += r.count || 0; byCat.set(key,row);
        }
      }
      return [...byCat.values()].sort((a,b)=>b.totalCents-a.totalCents);
    });
    const yearCatSection = kind => {
      const rows = yearCatRows.filter(r=>r.kind===kind);
      const total = rows.reduce((sum,r)=>sum+r.totalCents,0);
      const max = Math.max(1,...rows.map(r=>r.totalCents));
      return `<div class="pay-group-title">${kind==='gasto'?'Gasto':'Ingreso'}</div>${rows.length ? rows.map(r=>`
        <div class="row cat-row"><span class="grow"><span class="title lg">${esc(r.category)}</span>
        <span class="detail lg">${r.count} ${r.count===1?'movimiento':'movimientos'}${total?` · ${Math.round(r.totalCents/total*100)} %`:''}</span>
        <span class="cat-bar" aria-hidden="true"><i data-w="${Math.round(r.totalCents/max*100)}"></i></span></span>
        <span class="amount">${fmtSignedEUR(r.totalCents, kind==='ingreso'?'+':'−')}</span></div>`).join('')
        : '<div class="fold-empty center">Sin movimientos este año.</div>'}`;
    };
    const categoriasAno = `
    <h2 class="section-title">Categorías del año · ${finYear.year}</h2>
    <section class="card list-card" aria-label="Categorías del año">${yearCatSection('gasto')}${yearCatSection('ingreso')}</section>`;
    const informesLink = `
    <button class="card informes-link" data-action="push-view" data-v="informes" aria-label="Abrir Informes">
      <span class="grow"><span class="title lg">Informes</span><span class="detail lg">Resumen anual, gráfico e ingresos por tipo</span></span>
      <span class="chev" aria-hidden="true">›</span></button>`;
    lastFoldBodies = {
      'ingresos-mes': incBlock(incMes),
      'mes-a-mes': finYear.months.map(m => `<div class="fin-month-row"><div class="fin-flow"><span class="flabel">${capFirst(new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(new Date(m.period + '-15T12:00:00')))}</span><span class="fvalue ${m.netCents < 0 ? 'neg' : m.netCents > 0 ? 'pos' : ''}">${M.fmtEUR(m.netCents)}</span></div><p class="muted small">Ingresos ${fmtSignedEUR(m.incomeCents, '+')} · Gastos ${fmtSignedEUR(m.expenseCents, '−')}</p></div>`).join(''),
      chart: chartBody, categorias: categoriasBody,
    };
    return { metas, mes, acciones, cuentas, ingresos, ingresosDetalle, chart, categoriasAno,
      categorias, movimientos, pagos, informesLink, isCurrent };
  }
  function renderFinanzas() {
    const p = buildFinanzas();
    return `
    ${header('Finanzas')}
    ${monthNav('fin-', getFinMonth(), p.isCurrent)}
    ${p.mes}${p.cuentas}${p.acciones}${p.movimientos}${p.pagos}${p.metas}${p.categorias}${p.informesLink}`;
  }
  function renderInformes() {
    const p = buildFinanzas();
    return `
    <header class="top sub-top"><button class="back-btn" data-action="pop-view" aria-label="Volver a Finanzas">${icon('chevL')}Finanzas</button><h1>Informes</h1></header>
    ${monthNav('fin-', getFinMonth(), p.isCurrent)}
    ${p.ingresos}${p.chart}${p.ingresosDetalle}${p.categoriasAno}`;
  }
  function renderFinanzasFold(kind) { return lastFoldBodies[kind] || ''; }
  return { paymentRow, allPaymentsForMonth, renderFinanzas, renderInformes, renderFinanzasFold };
}
