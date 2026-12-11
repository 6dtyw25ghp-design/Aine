// Vista Hoy (dashboard, onboarding y celda de día), extraída de app.js
// (Fase 1, Pasos 8 y 9) sin cambio de comportamiento. Factory con
// contexto inyectado: el estado se pide siempre fresco con
// getState() y la navegación con getters/setters, nunca se captura
// el objeto (deshacer, importar y la descarga de sync reasignan el
// estado entero en app.js). Las mutaciones con deshacer pasan por
// dispatch({ msg, mutate }) (Paso 10).
import * as M from './model.js';
import { $, esc, fmtDate, monthName, capFirst, icon } from './util.js';
import { TYPE_LABEL, TYPE_SHORT } from './constants.js';

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createViewHoy(ctx) {
  const { getState, save, render, toast, openSheet, closeSheet, field, header, holidayName,
    vacUsedCount, today, fmtSignedEUR, dias, prefs, corrupt, safeGet, syncPill, setTab,
    setFinMonth, openBoteSheet, openDaySheet, syncClient } = ctx;
  // Vencidos por fecha para el punto del calendario: se calcula una vez
  // y se reutiliza en las ~126 celdas de los tres paneles del mes. La
  // firma cubre todo lo que puede cambiar el resultado (hoy, fijos con
  // sus periodos pagados y cuotas), así que apuntar un pago lo quita
  // del calendario en el siguiente pintado sin capturar el estado.
  // Firma una vez por pintado (v11 Fase 5.6): la caché se invalida por
  // identidad de las colecciones y el día, sin serializar recurring y
  // scheduled en cada celda. Mutar una fila en sitio no cambia la
  // identidad, así que la firma incluye longitudes y una marca barata
  // de periodos pagados/omitidos por pago.
  let overdueCache = { key: null, map: new Map() };
  function overdueOn(date) {
    const st = getState();
    const t = today();
    const c = overdueCache.key;
    const fresh = c && c.t === t && c.rec === st.recurring && c.sch === st.scheduled
      && c.sig === overdueSig(st);
    if (!fresh)
      overdueCache = { key: { t, rec: st.recurring, sch: st.scheduled, sig: overdueSig(st) },
        map: M.overduePaymentsByDate(st, t) };
    return overdueCache.map.get(date) || [];
  }
  const overdueSig = st => (st.recurring || []).map(r =>
      `${r.id}:${Object.keys(r.paidPeriods || {}).length}:${(r.skippedPeriods || []).length}:${r.amountCents}`)
    .join('|') + '#' + (st.scheduled || []).map(p =>
      `${p.id}:${p.paidMovementId || ''}:${p.amountCents}`).join('|');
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
        items.push({ kind: 'bote-falta', key: `bote-falta:${sh.date}:${sh.id || sh.date}`, date: sh.date, text: `Te falta el bote del ${fmtDate(sh.date)}`, action: () => openBoteSheet(sh.date) });
      }
      if (sh.type === 'previsto' && sh.date < t) {
        items.push({ kind: 'previsto', key: `previsto:${sh.date}:${sh.id || sh.date}`, date: sh.date, text: `Turno previsto sin confirmar: ${fmtDate(sh.date)}`, action: () => openDaySheet(sh.date) });
      }
    }
    for (const b of getState().bote) {
      if (b.status === 'pendiente') items.push({ kind: 'bote-pendiente', key: `bote-pendiente:${b.date}:${b.id || b.date}`, date: b.date, text: `Bote pendiente de cobrar: ${fmtDate(b.date)}`, action: () => openBoteSheet(b.date) });
    }
    for (const p of pays || M.pendingPayments(getState())) {
      if (p.status === 'vencido') items.push({ kind: 'vencido', key: `vencido:${p.date}:${p.type}:${p.id}:${p.period || ''}`, date: p.date, text: `${p.name} vencido: ${M.fmtEUR(p.amountCents)}`, action: () => { setFinMonth(p.date.slice(0, 7)); setTab('finanzas', 'fin-pagos'); render(); } });
    }
    return items.sort((a, b) => a.date.localeCompare(b.date));
  }
  function dayType(date) {
    const sh = getState().shifts.find(s => s.date === date);
    if (sh) return sh.type;
    if (holidayName(date)) return 'festivo';
    return null;
  }

  function renderHoy() {
    const t = today();
    const pays = M.pendingPayments(getState());
    const f = M.forecast(getState(), t, pays);
    const ms = M.monthSummary(getState(), t.slice(0, 7));
    const pend = pendingItems(pays);
    const nextPay = pays.find(p => p.date >= t) || pays[0];
    const nextShift = getState().shifts.filter(s => s.date >= t && (s.type === 'previsto' || s.type === 'trabajado'))
      .sort((a, b) => a.date.localeCompare(b.date))[0];
    const monday = M.addDays(t, -((new Date(t + 'T12:00:00').getDay() + 6) % 7));
    const week = Array.from({ length: 7 }, (_, i) => M.addDays(monday, i));
    const todayShift = getState().shifts.find(s => s.date === t);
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
    // Fase 2: Tu día manda y cabe sin scroll (375×667): estado, tres
    // métricas y las dos acciones primarias. Turno y gasto viven solo
    // en el + de la barra, sin duplicar botones aquí.
    const dashboard = `<section class="card today-dashboard" aria-label="Resumen de hoy">
      <div class="today-head"><div><p class="today-kicker">Tu día</p><h2>${esc(todayLabel)}</h2>
        <p class="muted small">${esc(todayDetail)}</p></div>
        ${todayBote?.status === 'pendiente'
          ? '<span class="day-chip pendiente">Bote pendiente</span>'
          : todayType ? `<span class="day-chip ${todayType}">${TYPE_LABEL[todayType]}</span>` : ''}</div>
      <div class="today-metrics">
        <div${todayBote?.status === 'pendiente' ? ' class="metric-pending"' : ''}><span>Bote de hoy</span><strong>${todayBote ? (todayBote.status === 'pendiente' ? 'Por cobrar' : M.fmtEUR(todayBote.amountCents)) : '—'}</strong>${todayBote?.status === 'pendiente' && todayBote.amountCents ? `<small>${M.fmtEUR(todayBote.amountCents)} pendientes</small>` : ''}</div>
        <div><span>Bolsa de horas</span><strong>${M.fmtHours(bank)}</strong><small>${bank < 0 ? 'Debes tiempo' : bank > 0 ? 'A tu favor' : 'A cero'}</small></div>
        <div><span>Vacaciones</span><strong>${vacLeft} días</strong><small>de ${getState().settings.vacationDays} · ${vacYearHoy}</small></div>
      </div>
      <div class="today-actions" aria-label="Acciones principales">
        <button class="primary" data-action="${dayClosed ? 'open-day' : 'close-day'}">${icon('bolt')}${dayClosed ? 'Abrir el día' : 'Cerrar el día'}</button>
        <button data-action="bote-hoy">${icon('coins')}Apuntar bote</button>
      </div>
      ${syncPill()}
      ${!todayType && !todayBote && !nextPay ? '<p class="today-empty">Día en blanco, sin problema. Apunta tu turno o tu bote y Áine hace el resto: bolsa, mes y previsión se mueven solos.</p>' : ''}
    </section>`;
    const lastExport = Number(safeGet('aine-last-export') || safeGet('argent-last-export') || 0);
    // Recordatorio aplazado 7 días: pref local (aine-prefs-v1), no dato.
    const remindAt = Number(prefs?.backupRemindAt || 0);
    const backupStale = getState().onboarded && !syncClient.session
      && (!lastExport || Date.now() - lastExport > 30 * 864e5)
      && Date.now() >= remindAt;
    const droppedRows = M.droppedTotal(corrupt.report);
    const alerts = `${corrupt.decisionPending ? `<section class="card alert-card"><h2>${droppedRows > 0 ? 'Faltan filas en tus datos guardados' : 'Datos guardados dañados'}</h2>
        <p class="muted">Áine no ha sobrescrito nada: el texto original quedó guardado aparte${corrupt.backupKey ? '' : ' (sin sitio para el respaldo, expórtalo ahora)'}
        y lo que ves es lo que se pudo recuperar.${droppedRows > 0 ? ` No se pudieron leer ${droppedRows} filas y no se guardará nada hasta que decidas.` : ''} Exporta el original o importa una copia antes de seguir; si lo recuperado te vale, confírmalo.</p>
        <div class="btn-row"><button class="btn" data-action="export-corrupt">Exportar original</button>
        <button class="btn secondary" data-action="import">Importar copia</button></div>
        <button class="btn secondary mt-10" data-action="corrupt-accept">Seguir con lo recuperado</button></section>` : ''}
      ${backupStale ? `<section class="backup-row" aria-label="Aviso de copia de seguridad">
        <span class="backup-text"><strong>${lastExport ? 'Copia antigua' : 'Sin copia'}</strong>
        <small>${lastExport ? `hace ${Math.floor((Date.now() - lastExport) / 864e5)} días` : 'nunca exportada'}</small></span>
        <button class="backup-export" data-action="export">Exportar</button>
        <button class="backup-remind" data-action="backup-remind" aria-label="Recordármelo en 7 días">En 7 días</button></section>` : ''}`;
    if (!getState().onboarded) {
      return `${header('Hoy', { dateLine, hoy: true })}${alerts}${onboardingCard()}`;
    }
    const spendHtml = `<section class="card spend-hero" aria-label="Puedes gastar">
      <p class="spend-kicker">Puedes gastar</p>
        <div class="spend-amount">${M.fmtEUR(f.puedesGastar)}</div><p class="spend-sub">${f.horizonMode === 'payday'
          ? `hasta tu próximo cobro (${fmtDate(f.nextPayDate, { day: 'numeric', month: 'short' })})`
          : 'hasta fin de mes'} · ${M.fmtEUR(f.perDay)}/día contando hoy${f.horizonExtra?.length
          ? ` · incluye ${M.fmtEUR(f.horizonExtra.reduce((sum, p) => sum + p.amountCents, 0))} ${f.horizonExtra.length === 1
            ? `del ${fmtDate(f.horizonExtra[0].date, { day: 'numeric', month: 'short' })}`
            : `en pagos hasta el ${fmtDate(f.horizonDate, { day: 'numeric', month: 'short' })}`}` : ''}</p>
        <div class="close-line">Cierre previsto <span class="estimate-tag">estimación</span>: ~${M.fmtEUR(f.cierre)}</div>
        <details class="calc" ${prefs.calcOpen ? 'open' : ''} id="calc-details">
          <summary>Cómo se calcula <span class="chev" aria-hidden="true">›</span></summary>
          <p class="muted small calc-text">${M.excludedFromSpendable(getState()).length
            ? `Fuera de «puedes gastar»: ${M.excludedFromSpendable(getState()).map(a => esc(a.name)).join(', ')} (${M.fmtEUR(f.excludedCents)}), que sí suma en tu total. Lo que cuenta (${M.fmtEUR(f.spendable)}) menos los pagos`
            : `Tu total (${M.fmtEUR(f.total)}) menos los pagos`}
          pendientes de este mes (${M.fmtEUR(f.pendingCents)}, incluidos los vencidos y los de hoy)${f.horizonMode === 'payday'
            ? ` y solo los que vencen antes de tu próximo cobro (${fmtDate(f.nextPayDate, { day: 'numeric', month: 'long' })})`
            : ` y los que vencen en los 7 días siguientes a fin de mes (${M.fmtEUR(f.horizonExtra.reduce((sum, p) => sum + p.amountCents, 0))})`} da lo que puedes gastar.
          El cierre suma los ingresos ya apuntados con fecha (${M.fmtEUR(f.pendingIncomeCents || 0)}),
          el bote pendiente de cobrar (${M.fmtEUR(f.pendingBoteCents || 0)})
          y el bote estimado de tus turnos previstos (${M.fmtEUR(f.projectedBote)}).
          Sin contar la nómina: cada mes cobras una cantidad distinta.</p>
        </details>
      <button class="total-line" data-action="goto" data-tab="finanzas" data-scroll="fin-cuentas">
        <span>Tienes en total</span><strong>${M.fmtEUR(f.total)}</strong><span class="chev" aria-hidden="true">›</span></button>
    </section>`;
    const pendHtml = pend.length ? `<section class="card pending-card-x">
      <div class="pending-head pad-x"><h2>Pendientes</h2>
        <span class="count">${pend.length} sin resolver</span></div>
      ${pend.slice(0, 5).map(p =>
      `<button class="row pending-row" data-action="pending" data-key="${esc(p.key)}"><span class="dot8 dot-amber"></span>
       <span class="grow"><span class="title lg">${esc(p.text)}</span>
       <span class="detail">${capFirst(fmtDate(p.date, { weekday: 'long', day: 'numeric', month: 'long' }))}</span></span>
       <span class="chev" aria-hidden="true">›</span></button>`).join('')}
      ${pend.length > 5 ? `<p class="muted small pending-more">Y ${pend.length - 5} más: revísalos en Calendario y Finanzas.</p>` : ''}</section>` : '';
    // v11 Fase 4: Tu día, Puedes gastar, Pendientes, Tu semana,
    // Siguiente y Este mes. Cada dato una sola vez en Hoy.
    return `
    ${header('Hoy', { dateLine, hoy: true })}
    ${alerts}
    ${dashboard}
    ${spendHtml}
    ${pendHtml}
    <section class="card compact"><div class="pending-head"><h2>Tu semana</h2>
        <span class="count">${fmtDate(monday, { day: 'numeric', month: 'short' })} – ${fmtDate(M.addDays(monday, 6), { day: 'numeric', month: 'short' })}</span></div>
      <div class="week-strip">${week.map(d => dayCell(d, true)).join('')}</div>
    </section>
    <section class="card next-card" aria-label="Siguiente pago y turno">
      <h2 class="next-title">Siguiente pago y turno</h2>
      <button class="next-row today-nextpay" data-action="goto" data-tab="finanzas" data-scroll="fin-pagos">
        <span class="nicon">${icon('calendarClock')}</span>
        <span class="grow next-main"><span class="title next-title-text">${nextPay ? esc(nextPay.name) : 'Sin pagos pendientes'}</span>
        <span class="detail next-detail">${nextPay ? `Pago · ${capFirst(fmtDate(nextPay.date, { weekday: 'long', day: 'numeric', month: 'long' }))}` : 'Nada a la vista'}</span></span>
        <span class="amount amount-lg">${nextPay ? (nextPay.kind === 'ingreso' ? '+' : '−') + M.fmtEUR(nextPay.amountCents) : ''}</span></button>
      <button class="next-row" data-action="goto" data-tab="calendario">
        <span class="nicon">${icon('clock')}</span>
        <span class="grow next-main"><span class="title next-title-text">${nextShift ? (nextShift.type === 'previsto' ? 'Turno previsto' : 'Turno') : 'Sin turnos apuntados'}</span>
        <span class="detail next-detail">${nextShift ? `${capFirst(fmtDate(nextShift.date, { weekday: 'long', day: 'numeric', month: 'long' }))}${nextShift.start ? ` · ${nextShift.start}–${nextShift.end}` : ''}` : 'Apunta el próximo desde Añadir'}</span></span>
        <span class="chev" aria-hidden="true">›</span></button>
    </section>
    <button class="card este-mes-row" data-action="goto" data-tab="finanzas"
      aria-label="Este mes en Finanzas: entra ${M.fmtEUR(ms.entra)}, sale ${M.fmtEUR(ms.sale)}, balance del mes ${M.fmtEUR(ms.queda)}">
      <span class="grow"><span class="title lg">Este mes</span>
      <span class="este-mes-month">${capFirst(monthName(t.slice(0, 7)).split(' de ')[0])}</span>
      <span class="este-mes-stats"><span>Entra <strong>${fmtSignedEUR(ms.entra, '+')}</strong></span><span>Sale <strong>${fmtSignedEUR(ms.sale, '−')}</strong></span><span>Bote <strong>${M.fmtEUR(ms.bote.totalCents)}</strong>${ms.bote.days ? ` · media ${M.fmtEUR(Math.round(ms.bote.totalCents / ms.bote.days))}/día` : ''}</span></span></span>
      <span class="este-mes-balance"><small>Balance del mes</small><strong>${M.fmtEUR(ms.queda)}</strong></span>
      <span class="chev" aria-hidden="true">›</span></button>`;
  }
  function onboardingCard() {
    return `<section class="card welcome">
      <div class="welcome-mark" aria-hidden="true">${icon('trisquel')}</div>
      <p class="welcome-kicker">Finanzas y calendario laboral</p>
      <h2>Bienvenido a Áine</h2>
      <p class="muted">Tu dinero, tu bote, tus turnos y tu bolsa de horas. Empieza fijando
      tu dinero real, importa una copia que ya tengas, o entra con tu
      cuenta para recuperar tus datos de la nube.</p>
      <div class="btn-row"><button class="btn" data-action="setup">Fijar mi dinero</button>
      <button class="btn secondary" data-action="import">Importar copia</button></div>
      ${syncClient.session ? '' : '<button class="btn secondary mt-10" data-action="sync-login">Entrar con mi cuenta</button>'}
      <p class="muted small welcome-note">Privacidad en claro: sin cuenta, tus datos no salen de este aparato. Con cuenta se sincronizan en Supabase sin cifrado de extremo a extremo: quien administra el proyecto puede leerlos. Sin publicidad ni rastreadores.</p>
    </section>`;
  }
  function openSetup() {
    const bank = M.bankAccount(getState()), cash = M.cashAccount(getState());
    const sameAccount = bank.id === cash.id;
    const draft = { bank: '', cash: '', work: (getState().settings.workdayMinutes / 60).toString().replace('.', ','),
      vac: getState().settings.vacationDays ? String(getState().settings.vacationDays) : '' };
    let step = 0;
    const moneyField = (label, id, help) => `<div class="field"><label for="${id}">${label}</label>
      <span class="suffix-wrap block"><input id="${id}" inputmode="decimal" placeholder="0,00" autocomplete="off">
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
        <input id="su-vac" inputmode="numeric" placeholder="Por ejemplo, 30" value="${esc(draft.vac)}">
        <div class="help">Pon tus días de vacaciones: Áine no precarga ninguno. Podrás cambiarlo en Ajustes cuando quieras.</div></div>`,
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
          if (b === null && c === null) { toast('Fija al menos tu banco o tu efectivo.', null, { kind: 'error' }); return; }
        }
        if (step < 2) { step++; paint(sheet); return; }
        const b = sameAccount ? null : M.parseEUR(draft.bank), c = M.parseEUR(draft.cash);
        if (b !== null) M.adjustAccount(getState(), bank.id, b);
        if (c !== null) M.adjustAccount(getState(), cash.id, c);
        const w = parseFloat(String(draft.work).replace(',', '.'));
        if (w > 0) getState().settings.workdayMinutes = Math.min(1440, Math.max(1, Math.round(w * 60)));
        const v = parseInt(draft.vac, 10);
        if (!(v >= 0) || !String(draft.vac).trim()) { toast('Pon tus días de vacaciones para terminar.', null, { kind: 'error' }); return; }
        getState().settings.vacationDays = Math.min(366, v);
        getState().onboarded = true;
        if (!save()) return;
        closeSheet(); render();
        toast('Áine está lista. Bienvenido, Adri.', null, { kind: 'ok' });
      };
    });
  }
  function dayCell(date, strip = false) {
    const type = dayType(date);
    const sh = getState().shifts.find(s => s.date === date);
    const bote = getState().bote.find(b => b.date === date);
    const isToday = date === today();
    const hours = sh?.start
      ? `${(Math.round(M.shiftMinutes(sh) / 60 * 10) / 10).toString().replace('.', ',')} h` : '';
    // Un solo dato por celda: bote si lo hay, si no las horas y, en
    // libre/vacaciones/festivo/baja, la etiqueta corta visible (v10:
    // el tipo no se distingue solo por color).
    const amount = bote
      ? (bote.status === 'pendiente' ? 'pend.' : M.fmtEURCell(bote.amountCents)) : '';
    const meta = amount ? `<span class="meta amt">${esc(amount)}</span>`
      : hours ? `<span class="meta">${esc(hours)}</span>`
      : type ? `<span class="meta word">${TYPE_SHORT[type] || TYPE_LABEL[type]}</span>` : '';
    const overdue = overdueOn(date);
    const weekdayLetter = ['D', 'L', 'M', 'X', 'J', 'V', 'S'][new Date(date + 'T12:00:00').getDay()];
    const aria = [fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' }),
      type ? TYPE_LABEL[type] : 'Sin apuntar', isToday ? 'hoy' : '',
      holidayName(date) ? `festivo: ${holidayName(date)}` : '',
      sh?.start ? `turno ${sh.start}${sh.end ? ' a ' + sh.end : ''}` : '',
      bote ? (bote.status === 'pendiente' ? 'bote pendiente de cobrar' : `bote ${M.fmtEUR(bote.amountCents)}`) : '',
      overdue.length ? `pago vencido: ${overdue.map(p => `${p.name} ${M.fmtEUR(p.amountCents)}`).join(', ')}` : '',
    ].filter(Boolean).join(', ');
    return `<button class="day ${type || ''} ${isToday ? 'today' : ''}${overdue.length ? ' has-overdue' : ''}" data-action="day" data-date="${date}"
      aria-label="${esc(aria)}">
      ${overdue.length ? '<span class="overdue-dot" aria-hidden="true"></span>' : ''}
      ${strip ? `<span class="weekday-letter" aria-hidden="true">${weekdayLetter}</span>` : ''}
      <span class="num">${Number(date.split('-').pop())}</span>
      ${meta}
    </button>`;
  }
  return { pendingItems, dayType, renderHoy, onboardingCard, openSetup, dayCell, overdueOn };
}
