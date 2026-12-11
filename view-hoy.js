// Vista Hoy (dashboard, onboarding y celda de día), extraída de app.js
// (Fase 1, Pasos 8 y 9) sin cambio de comportamiento. Factory con
// contexto inyectado: el estado se pide siempre fresco con
// getState() y la navegación con getters/setters, nunca se captura
// el objeto (deshacer, importar y la descarga de sync reasignan el
// estado entero en app.js). Las mutaciones con deshacer pasan por
// dispatch({ msg, mutate }) (Paso 10).
import * as M from './model.js';
import { $, esc, fmtDate, monthName, capFirst, icon } from './util.js';

/** @param <class 'object'> ctx contexto inyectado desde app.js */
export function createViewHoy(ctx) {
  const { getState, save, render, toast, openSheet, closeSheet, field, header, holidayName,
    vacUsedCount, today, fmtSignedEUR, dias, prefs, corrupt, safeGet, syncPill, setTab,
    setFinMonth, openBoteSheet, openDaySheet, syncClient } = ctx;
  // Vencidos por fecha para el punto del calendario: se calcula una vez
  // y se reutiliza en las ~126 celdas de los tres paneles del mes. La
  // firma cubre todo lo que puede cambiar el resultado (hoy, fijos con
  // sus periodos pagados y cuotas), así que apuntar un pago lo quita
  // del calendario en el siguiente pintado sin capturar el estado.
  let overdueCache = { sig: '', map: new Map() };
  function overdueOn(date) {
    const st = getState();
    let sig = '';
    try { sig = JSON.stringify([today(), st.recurring, st.scheduled]); } catch { sig = ''; }
    if (sig !== overdueCache.sig)
      overdueCache = { sig, map: M.overduePaymentsByDate(st, today()) };
    return overdueCache.map.get(date) || [];
  }
  // ---------- Hoy ----------
  function pendingItems(pays = null) {
    const items = [];
    const t = today();
    // Solo lo reciente: un histórico con días trabajados sin bote no puede
    // tapar para siempre los pendientes de verdad en la tarjeta de Hoy.
    const recentFrom = M.addDays(t, -31);
    for (const sh of getState().shifts) {
      if (sh.date < recentFrom) continue;
      if (sh.type === 'trabajado' && sh.date < t && !getState().bote.some(b => b.date === sh.date)) {
        items.push({ kind: 'bote-falta', date: sh.date, text: `Te falta el bote del ${fmtDate(sh.date)}`, action: () => openBoteSheet(sh.date) });
      }
      if (sh.type === 'previsto' && sh.date < t) {
        items.push({ kind: 'previsto', date: sh.date, text: `Turno previsto sin confirmar: ${fmtDate(sh.date)}`, action: () => openDaySheet(sh.date) });
      }
    }
    for (const b of getState().bote) {
      if (b.status === 'pendiente') items.push({ kind: 'bote-pendiente', date: b.date, text: `Bote pendiente de cobrar: ${fmtDate(b.date)}`, action: () => openBoteSheet(b.date) });
    }
    for (const p of pays || M.pendingPayments(getState())) {
      if (p.status === 'vencido') items.push({ kind: 'vencido', date: p.date, text: `${p.name} vencido: ${M.fmtEUR(p.amountCents)}`, action: () => { setFinMonth(p.date.slice(0, 7)); setTab('finanzas'); render(); } });
    }
    return items.sort((a, b) => a.date.localeCompare(b.date));
  }
  function dayType(date) {
    const sh = getState().shifts.find(s => s.date === date);
    if (sh) return sh.type;
    if (holidayName(date)) return 'festivo';
    return null;
  }
  const TYPE_LABEL = { trabajado: 'Trabajado', libre: 'Libre', vacaciones: 'Vacaciones', baja: 'Baja', festivo: 'Festivo', previsto: 'Previsto' };

  function renderHoy() {
    const t = today();
    const pays = M.pendingPayments(getState());
    const f = M.forecast(getState(), t, pays);
    const ms = M.monthSummary(getState(), t.slice(0, 7));
    const cmp = M.sameSpanComparison(getState());
    const pend = pendingItems(pays);
    const nextPay = pays.find(p => p.date >= t) || pays[0];
    const nextShift = getState().shifts.filter(s => s.date >= t && (s.type === 'previsto' || s.type === 'trabajado'))
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    const monday = M.addDays(t, -((new Date(t + 'T12:00:00').getDay() + 6) % 7));
    const week = Array.from({ length: 7 }, (_, i) => M.addDays(monday, i));
    const year = M.yearStats(getState(), Number(t.slice(0, 4)));
    const todayShift = getState().shifts.find(s => s.date === t);
    const isFree = todayShift && todayShift.type !== 'trabajado' && todayShift.type !== 'previsto';
    const dateLine = capFirst(fmtDate(t, { weekday: 'long', day: 'numeric', month: 'long' }));
    const yy0 = Number(t.slice(0, 4));
    const bank = M.hoursBankMinutes(getState());
    const dayClosed = getState().bote.some(b => b.date === t) || todayShift?.type === 'trabajado';
    const todayBote = getState().bote.find(b => b.date === t);
    const todayType = dayType(t);
    const todayLabel = todayShift?.type === 'previsto' ? 'Hoy trabajas (previsto)'
      : todayType === 'trabajado' ? 'Hoy has trabajado'
      : todayType === 'libre' ? 'Hoy libras'
      : todayType === 'vacaciones' ? 'Hoy estás de vacaciones'
      : todayType === 'baja' ? 'Hoy estás de baja'
      : todayType === 'festivo' ? `Hoy es festivo${holidayName(t) ? ': ' + holidayName(t) : ''}`
      : 'Hoy aún sin apuntar';
    const todayDetail = todayShift?.start ? `Turno ${todayShift.start}${todayShift.end ? '–' + todayShift.end : ''}`
      : todayType ? 'Toca el día para verlo o cambiarlo.' : 'Marca tu turno o cierra el día en un paso.';
    const vacYearHoy = getState().shifts.some(x => x.type === 'vacaciones' && x.date.startsWith(String(yy0 + 1))) && !getState().shifts.some(x => x.type === 'vacaciones' && x.date.startsWith(String(yy0))) ? yy0 + 1 : yy0;
    const vacLeft = Math.max(0, getState().settings.vacationDays - vacUsedCount(vacYearHoy));
    const pendBote = pend.filter(p => p.kind === 'bote-pendiente');
    const pendBoteCents = getState().bote.filter(b => b.status === 'pendiente')
      .reduce((sum, b) => sum + (b.amountCents || 0), 0);
    const dashboard = `<section class="card today-dashboard" aria-label="Resumen de hoy">
      <div class="today-head"><div><p class="today-kicker">Tu día</p><h2>${esc(todayLabel)}</h2>
        <p class="muted small">${esc(todayDetail)}</p></div>
        <span class="day-chip ${todayType || 'sin-apuntar'}">${todayType ? TYPE_LABEL[todayType] : 'Sin apuntar'}</span></div>
      <div class="today-metrics">
        <div${todayBote?.status === 'pendiente' ? ' class="metric-pending"' : ''}><span>Bote de hoy</span><strong>${todayBote ? (todayBote.status === 'pendiente' ? 'Por cobrar' : M.fmtEUR(todayBote.amountCents)) : '—'}</strong>${todayBote?.status === 'pendiente' && todayBote.amountCents ? `<small>${M.fmtEUR(todayBote.amountCents)} pendientes</small>` : ''}</div>
        <div><span>Bote del mes</span><strong>${M.fmtEUR(ms.bote.totalCents)}</strong><small>${ms.bote.days ? `${dias(ms.bote.days)} · media ${M.fmtEUR(Math.round(ms.bote.totalCents / ms.bote.days))}/día` : 'sin bote este mes'}</small></div>
        <div><span>Bolsa de horas</span><strong>${M.fmtHours(bank)}</strong><small>${bank < 0 ? 'Debes tiempo' : bank > 0 ? 'A tu favor' : 'A cero'}</small></div>
        <div><span>Vacaciones ${vacYearHoy}</span><strong>${vacLeft} días</strong><small>te quedan de ${getState().settings.vacationDays}</small></div>
      </div>
      ${pendBote.length ? `<button class="today-pending-bote" data-action="pending" data-i="${pend.indexOf(pendBote[0])}"
        aria-label="Bote pendiente de cobrar, ${pendBote.length === 1 ? 'un día' : pendBote.length + ' días'}${pendBoteCents ? ', ' + M.fmtEUR(pendBoteCents) : ''}. Toca para resolver el más antiguo">
        <span><strong>Bote por cobrar</strong><small>${pendBote.length === 1 ? 'Un día esperando' : pendBote.length + ' días esperando'} · desde el ${fmtDate(pendBote[0].date)}</small></span>
        <span>${pendBoteCents ? M.fmtEUR(pendBoteCents) : 'Resolver'} ›</span></button>` : ''}
      <button class="today-nextpay" data-action="goto" data-tab="finanzas">
        <span>${nextPay ? `Próximo pago · <strong>${esc(nextPay.name)}</strong>` : 'Sin pagos a la vista'}</span>
        <span>${nextPay ? `${fmtDate(nextPay.date)} · ${nextPay.kind === 'ingreso' ? '+' : '−'}${M.fmtEUR(nextPay.amountCents)}` : 'Todo tranquilo'} ›</span></button>
      ${syncPill()}
      <div class="today-actions" aria-label="Acciones rápidas">
        <button class="primary" data-action="${dayClosed ? 'open-day' : 'close-day'}">${icon('bolt')}${dayClosed ? 'Abrir el día' : 'Cerrar el día'}</button>
        <button data-action="bote-hoy">${icon('coins')}Apuntar bote</button>
        <button data-action="add-shift-today">${icon('calendarClock')}Apuntar turno</button>
        <button data-action="quick-gasto">${icon('arrowUpRight')}Gasto</button>
      </div>
      ${!todayType && !todayBote && !nextPay ? '<p class="today-empty">Día en blanco, sin problema. Apunta tu turno o tu bote y Áine hace el resto: bolsa, mes y previsión se mueven solos.</p>' : ''}
    </section>`;
    const balances = getState().accounts.map(a => ({ a, bal: M.accountBalance(getState(), a) }));
    const posTotal = balances.reduce((sum, x) => sum + Math.max(0, x.bal), 0);
    const splitColors = ['var(--chart1)', 'var(--chart2)', 'var(--chart3)', 'var(--chart4)'];
    const [yy, mm, dd] = t.split('-').map(Number);
    const dim = M.daysInMonth(yy, mm);
    const monthPct = Math.round(dd / dim * 100);
    const onlyBote = ms.entra > 0 && ms.entra === ms.bote.totalCents;
    const flowMax = Math.max(1, ms.entra, ms.sale);
    const cmpText = cmp.pct !== null
      ? `${cmp.pct >= 0 ? '+' : '−'}${Math.abs(cmp.pct)} % frente al mes anterior a día ${cmp.day} (${M.fmtEUR(cmp.prevSpan.totalCents)})`
      : 'Sin comparación con el mes anterior todavía';

    const lastExport = Number(safeGet('aine-last-export') || safeGet('argent-last-export') || 0);
    const backupStale = getState().onboarded && !syncClient.session && (!lastExport || Date.now() - lastExport > 30 * 864e5);
    const alerts = `${corrupt.decisionPending ? `<section class="card alert-card"><h2>Datos guardados dañados</h2>
        <p class="muted">Áine no ha sobrescrito nada: el texto original quedó guardado aparte${corrupt.backupKey ? '' : ' (sin sitio para el respaldo, expórtalo ahora)'}
        y lo que ves es lo que se pudo recuperar. Exporta el texto original o importa una copia antes de seguir; si lo recuperado te vale, confírmalo.</p>
        <div class="btn-row"><button class="btn" data-action="export-corrupt">Exportar texto original</button>
        <button class="btn secondary" data-action="import">Importar copia</button></div>
        <button class="btn secondary" style="margin-top:10px" data-action="corrupt-accept">Seguir con lo recuperado</button></section>` : ''}
      ${backupStale ? `<section class="card alert-card"><h2>Copia de seguridad antigua</h2>
        <p class="muted">${lastExport ? `Tu última copia es del ${fmtDate(M.todayStr(new Date(lastExport)))}.` : 'Aún no has exportado ninguna copia en este aparato.'}
        Tus datos viven solo aquí: exporta una y guárdala donde quieras.</p>
        <button class="btn" data-action="export">Exportar copia ahora</button></section>` : ''}`;
    if (!getState().onboarded) {
      return `${header('Áine', { dateLine, hoy: true })}${alerts}${onboardingCard()}`;
    }
    const flowBlock = `
      <div class="flow-row"><span class="flabel">Entra</span><span class="fvalue">${fmtSignedEUR(ms.entra, '+')}</span></div>
      <div class="flow-bar"><i style="width:${Math.round(ms.entra / flowMax * 100)}%;background:var(--chart1)"></i></div>
      <div class="flow-row"><span class="flabel">Sale</span><span class="fvalue">${fmtSignedEUR(ms.sale, '−')}</span></div>
      <div class="flow-bar"><i style="width:${Math.round(ms.sale / flowMax * 100)}%;background:var(--chart3)"></i></div>
      <div class="flow-row"><span class="flabel">Queda</span><span class="fvalue" style="font-size:18px;font-weight:800">${M.fmtEUR(ms.queda)}</span></div>
      <div class="month-progress"><i style="width:${monthPct}%"></i></div>
      <div class="muted small" style="margin-top:6px">Día ${dd}/${dim} · ${monthPct} % del mes</div>`;
    const boteBlock = `
      <div class="muted small">Bote de ${new Intl.DateTimeFormat('es-ES', { month: 'long' }).format(new Date(t + 'T12:00:00'))}</div>
      <div class="bote-big">${M.fmtEUR(ms.bote.totalCents)}</div>
      <div class="muted small" style="margin-top:4px">${dias(ms.bote.days)}${ms.bote.days ? ` · media ${M.fmtEUR(Math.round(ms.bote.totalCents / ms.bote.days))} por día con bote` : ''} · ${yy}: ${M.fmtEUR(year.totalCents)}</div>
      <div class="muted small" style="margin-top:2px">${cmpText}</div>
      ${isFree ? '' : `<button class="btn secondary silver-text small-btn" style="margin-top:14px" data-action="bote-hoy">+ Bote de hoy</button>`}`;
    return `
    ${header('Tu dinero', { dateLine, hoy: true })}
    ${alerts}
    ${dashboard}
    <section class="card compact">
      <div class="wealth-head"><span class="label">Tienes en total</span>
        <button class="go" data-action="goto" data-tab="finanzas">Finanzas ›</button></div>
      <div class="big">${M.fmtEUR(f.total)}</div>
      ${posTotal > 0 && balances.length > 1 ? `<div class="split-bar" aria-hidden="true">${balances.map((x, i) =>
        `<i style="width:${Math.max(0, x.bal) / posTotal * 100}%;background:${splitColors[i % splitColors.length]}"></i>`).join('')}</div>` : ''}
      ${balances.map((x, i) => `<button class="balance-row" data-action="adjust" data-id="${esc(x.a.id)}">
        <span class="dot8" style="background:${splitColors[i % splitColors.length]}"></span>
        <span class="bname">${esc(x.a.name)}</span>
        ${x.a.confirmed ? '' : '<span class="unfixed">sin fijar</span>'}
        <span class="bamount">${M.fmtEUR(x.bal)}</span><span class="chev" aria-hidden="true">›</span></button>`).join('')}
      <div class="spend-block" aria-label="Previsión de fin de mes, estimación">
        <div class="spend-line">Puedes gastar <strong>${M.fmtEUR(f.puedesGastar)}</strong> hasta fin de mes · ${M.fmtEUR(f.perDay)}/día contando hoy</div>
        <div class="close-line">Cierre previsto <span class="estimate-tag">estimación</span>: ~${M.fmtEUR(f.cierre)}</div>
        <div class="muted small">Estimación: media de bote de este mes × turnos previstos que quedan; no es un dato contable.</div>
        <details class="calc" ${prefs.calcOpen ? 'open' : ''} id="calc-details">
          <summary>Cómo se calcula <span class="chev" aria-hidden="true">›</span></summary>
          <p class="muted small" style="margin:4px 0 0;line-height:1.55">Tu total (${M.fmtEUR(f.total)}) menos los pagos
          pendientes de este mes (${M.fmtEUR(f.pendingCents)}, incluidos los vencidos y los de hoy) da lo que puedes gastar.
          El cierre suma los ingresos ya apuntados con fecha (${M.fmtEUR(f.pendingIncomeCents || 0)}),
          el bote pendiente de cobrar (${M.fmtEUR(f.pendingBoteCents || 0)})
          y el bote estimado de tus turnos previstos (${M.fmtEUR(f.projectedBote)}).
          Sin contar la nómina: cada mes cobras una cantidad distinta.</p>
        </details>
      </div>
    </section>
    ${pend.length ? `<section class="card" style="padding:16px 10px">
      <div class="pending-head" style="padding:0 10px"><h2>Pendientes</h2>
        <span class="count">${pend.length} sin resolver</span></div>
      ${pend.slice(0, 5).map((p, i) =>
      `<button class="row" data-action="pending" data-i="${i}"><span class="dot8" style="background:var(--amber)"></span>
       <span class="grow"><span class="title lg">${esc(p.text)}</span>
       <span class="detail">${capFirst(fmtDate(p.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></span>
       <span class="chev" aria-hidden="true">›</span></button>`).join('')}
      ${pend.length > 5 ? `<p class="muted small" style="padding:8px 10px 2px">Y ${pend.length - 5} más: revísalos en Calendario y Finanzas.</p>` : ''}</section>` : ''}
    <section class="card compact"><div class="pending-head"><h2>Tu semana</h2>
        <span class="count">${fmtDate(monday, { day: 'numeric', month: 'short' })} – ${fmtDate(M.addDays(monday, 6), { day: 'numeric', month: 'short' })}</span></div>
      <div class="week-strip">${week.map(d => dayCell(d, true)).join('')}</div>
      <div class="week-foot">
        <span class="bolsa">Bolsa <strong>${M.fmtHours(bank)}</strong>${bank < 0 ? ' · debes tiempo' : bank > 0 ? ' · te deben tiempo' : ' · estás a cero'}</span>
        ${dayClosed
          ? `<button class="btn secondary" data-action="open-day">Abrir el día</button>`
          : `<button class="btn" data-action="close-day">Cerrar el día</button>`}
      </div>
    </section>
    <section class="card">
      <button class="next-row" data-action="goto" data-tab="finanzas">
        <span class="nicon">${icon('calendarClock')}</span>
        <span class="grow" style="flex:1;min-width:0"><span class="title" style="font-size:14px;font-weight:600">${nextPay ? esc(nextPay.name) : 'Sin pagos pendientes'}</span>
        <span class="detail" style="color:var(--dim);font-size:12px">${nextPay ? `Pago · ${capFirst(fmtDate(nextPay.date, { weekday: 'long', day: 'numeric', month: 'long' }))}` : 'Nada a la vista'}</span></span>
        <span class="amount" style="font-size:16px">${nextPay ? (nextPay.kind === 'ingreso' ? '+' : '−') + M.fmtEUR(nextPay.amountCents) : ''}</span></button>
      <button class="next-row" data-action="goto" data-tab="calendario">
        <span class="nicon">${icon('clock')}</span>
        <span class="grow" style="flex:1;min-width:0"><span class="title" style="font-size:14px;font-weight:600">${nextShift ? (nextShift.type === 'previsto' ? 'Turno previsto' : 'Turno') : 'Sin turnos apuntados'}</span>
        <span class="detail" style="color:var(--dim);font-size:12px">${nextShift ? `${capFirst(fmtDate(nextShift.date, { weekday: 'long', day: 'numeric', month: 'long' }))}${nextShift.start ? ` · ${nextShift.start}–${nextShift.end}` : ''}` : 'Apunta el próximo desde Añadir'}</span></span>
        <span class="chev" aria-hidden="true">›</span></button>
    </section>
    ${onlyBote
      ? `<section class="card"><h2>El mes · ${capFirst(monthName(t.slice(0, 7)))}</h2>${flowBlock}
          <div style="border-top:1px solid var(--hairline);margin-top:16px;padding-top:14px">${boteBlock}</div></section>`
      : `<div class="grid2-cards">
          <section class="card"><h2 style="font-size:16px">El mes</h2>${flowBlock}</section>
          <section class="card"><h2 style="font-size:16px">Bote</h2>${boteBlock}</section>
        </div>`}`;
  }
  function onboardingCard() {
    return `<section class="card welcome">
      <div class="welcome-mark" aria-hidden="true">${icon('trisquel')}</div>
      <p class="welcome-kicker">Finanzas y calendario laboral</p>
      <h2>Bienvenido a Áine</h2>
      <p class="muted">Tu dinero, tu bote, tus turnos y tu bolsa de horas. Empieza fijando
      tu dinero real, importa tu copia si vienes de Argent en Muse, o entra con tu
      cuenta para recuperar tus datos de la nube.</p>
      <div class="btn-row"><button class="btn" data-action="setup">Fijar mi dinero</button>
      <button class="btn secondary" data-action="import">Importar copia</button></div>
      ${syncClient.session ? '' : '<button class="btn secondary" data-action="sync-login" style="margin-top:10px">Entrar con mi cuenta</button>'}
      <p class="muted small welcome-note">Privacidad en claro: sin cuenta, tus datos viven solo en este dispositivo y no se mandan a ningún sitio. Con cuenta, se sincronizan en tu nube y solo tú los ves. Sin publicidad ni rastreadores.</p>
    </section>`;
  }
  function openSetup() {
    const bank = M.bankAccount(getState()), cash = M.cashAccount(getState());
    const sameAccount = bank.id === cash.id;
    const draft = { bank: '', cash: '', work: (getState().settings.workdayMinutes / 60).toString().replace('.', ','),
      vac: String(getState().settings.vacationDays) };
    let step = 0;
    const moneyField = (label, id, help) => `<div class="field"><label for="${id}">${label}</label>
      <span class="suffix-wrap" style="display:block"><input id="${id}" inputmode="decimal" placeholder="0,00" autocomplete="off">
      <span class="suffix">€</span></span><div class="help">${help}</div></div>`;
    const steps = [
      () => `<p class="setup-step">Paso 1 de 3 · Tu dinero</p>
        <p class="muted setup-intro">Fija lo que tienes de verdad ahora. Áine parte de ahí y no inventa saldos.</p>
        ${sameAccount ? '' : moneyField('En el banco tienes', 'su-bank', 'El saldo que ves hoy en tu banco. Puedes dejarlo vacío si prefieres fijarlo luego.')}
        ${moneyField('En efectivo tienes', 'su-cash', 'El dinero en mano. El bote cobrado entrará aquí.')}`,
      () => `<p class="setup-step">Paso 2 de 3 · Tu jornada</p>
        <p class="muted setup-intro">Con esto Áine calcula tu bolsa de horas: lo que trabajas de más o de menos.</p>
        <div class="field"><label for="su-work">Jornada de referencia (horas)</label>
        <input id="su-work" inputmode="decimal" value="${esc(draft.work)}">
        <div class="help">Tu turno normal. Si un día trabajas más, la diferencia suma a tu bolsa.</div></div>`,
      () => `<p class="setup-step">Paso 3 de 3 · Tus vacaciones</p>
        <p class="muted setup-intro">Para llevar la cuenta de los días que te quedan al año.</p>
        <div class="field"><label for="su-vac">Días de vacaciones al año</label>
        <input id="su-vac" inputmode="numeric" value="${esc(draft.vac)}">
        <div class="help">Podrás cambiarlo en Ajustes cuando quieras.</div></div>`,
    ];
    const paint = sheet => {
      const body = $('.setup-body', sheet);
      body.innerHTML = steps[step]();
      if (step === 0) {
        if (!sameAccount) $('#su-bank', sheet).value = draft.bank;
        $('#su-cash', sheet).value = draft.cash;
      }
      $('.setup-dots', sheet).innerHTML = [0, 1, 2].map(i =>
        `<i class="${i === step ? 'active' : ''}"></i>`).join('');
      $('#su-back', sheet).style.visibility = step ? 'visible' : 'hidden';
      $('#su-next', sheet).textContent = step === 2 ? 'Guardar y empezar' : 'Continuar';
    };
    const collect = sheet => {
      if (step === 0) {
        if (!sameAccount) draft.bank = $('#su-bank', sheet).value;
        draft.cash = $('#su-cash', sheet).value;
      } else if (step === 1) draft.work = $('#su-work', sheet).value;
      else draft.vac = $('#su-vac', sheet).value;
    };
    openSheet(`<h2>Vamos a dejar Áine lista</h2>
      <div class="setup-dots" aria-hidden="true"></div>
      <div class="setup-body"></div>
      <div class="btn-row setup-nav">
        <button class="btn secondary" id="su-back">Atrás</button>
        <button class="btn" id="su-next">Continuar</button>
      </div>`, sheet => {
      paint(sheet);
      $('#su-back', sheet).onclick = () => { collect(sheet); step = Math.max(0, step - 1); paint(sheet); };
      $('#su-next', sheet).onclick = () => {
        collect(sheet);
        if (step === 0) {
          const b = sameAccount ? null : M.parseEUR(draft.bank), c = M.parseEUR(draft.cash);
          if (b === null && c === null) { toast('Fija al menos tu banco o tu efectivo.'); return; }
        }
        if (step < 2) { step++; paint(sheet); return; }
        const b = sameAccount ? null : M.parseEUR(draft.bank), c = M.parseEUR(draft.cash);
        if (b !== null) M.adjustAccount(getState(), bank.id, b);
        if (c !== null) M.adjustAccount(getState(), cash.id, c);
        const w = parseFloat(String(draft.work).replace(',', '.'));
        if (w > 0) getState().settings.workdayMinutes = Math.min(1440, Math.max(1, Math.round(w * 60)));
        const v = parseInt(draft.vac, 10);
        if (v >= 0) getState().settings.vacationDays = Math.min(366, v);
        getState().onboarded = true;
        if (!save()) return;
        closeSheet(); render();
        toast('Áine está lista. Bienvenido, Adri.');
      };
    });
  }
  function dayCell(date, strip = false) {
    const type = dayType(date);
    const sh = getState().shifts.find(s => s.date === date);
    const bote = getState().bote.find(b => b.date === date);
    const isToday = date === today();
    let mark = '';
    if (sh?.start) mark = `${(Math.round(M.shiftMinutes(sh) / 60 * 10) / 10).toString().replace('.', ',')} h`;
    // Importe como en Argent: 58,9 € / 25 € (sin cero final, exacto si hay céntimos).
    const amount = bote
      ? (bote.status === 'pendiente' ? 'pend.' : M.fmtEUR(bote.amountCents).replace(/,([0-9])0 €$/, ',$1 €').replace(/,00 €$/, ' €'))
      : '';
    const overdue = overdueOn(date);
    const weekdayLetter = ['D', 'L', 'M', 'X', 'J', 'V', 'S'][new Date(date + 'T12:00:00').getDay()];
    const aria = [fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' }),
      type ? TYPE_LABEL[type] : 'Sin apuntar', isToday ? 'hoy' : '',
      holidayName(date) ? `festivo: ${holidayName(date)}` : '',
      sh?.start ? `turno ${sh.start}${sh.end ? ' a ' + sh.end : ''}` : '',
      bote ? (bote.status === 'pendiente' ? 'bote pendiente de cobrar' : `bote ${M.fmtEUR(bote.amountCents)}`) : '',
      overdue.length ? `pago vencido: ${overdue.map(p => `${p.name} ${M.fmtEUR(p.amountCents)}`).join(', ')}` : '',
    ].filter(Boolean).join(', ');
    // Sin espacio ante el € en importes largos: el importe exacto cabe entero.
    const amountText = amount.length > 6 ? amount.replace(' €', '€') : amount;
    const amtCls = amountText.length > 7 ? ' amt-xxl' : amountText.length > 6 ? ' amt-xl'
      : amount.length > 6 ? ' amt-long' : '';
    return `<button class="day ${type || ''} ${isToday ? 'today' : ''}${mark && amount ? ' both' : ''}${overdue.length ? ' has-overdue' : ''}" data-action="day" data-date="${date}"
      aria-label="${esc(aria)}">
      ${overdue.length ? '<span class="overdue-dot" aria-hidden="true"></span>' : ''}
      ${strip ? `<span class="weekday-letter" aria-hidden="true">${weekdayLetter}</span>` : ''}
      <span class="num">${Number(date.split('-').pop())}</span>
      ${mark ? `<span class="meta">${esc(mark)}</span>` : ''}
      ${amount ? `<span class="meta amt${amtCls}">${esc(amountText)}</span>` : ''}
      ${!mark && !amount && type ? `<span class="meta word">${{ libre: 'Libre', vacaciones: 'Vacac.', baja: 'Baja', festivo: 'Festivo', previsto: 'Previsto', trabajado: 'Trab.' }[type] || TYPE_LABEL[type]}</span>` : ''}
      ${type ? `<span class="state-bar ${type}" aria-hidden="true"></span>` : ''}
    </button>`;
  }
  return { pendingItems, dayType, TYPE_LABEL, renderHoy, onboardingCard, openSetup, dayCell, overdueOn };
}
