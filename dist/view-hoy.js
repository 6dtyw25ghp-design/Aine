// Vista Hoy. Factory: estado fresco con getState(), nunca capturado.
import * as M from './model.js';
import { $, esc, fmtDate, monthName, capFirst, icon, parseHoursText, parseIntStrict } from './util.js';
import { TYPE_LABEL, TYPE_SHORT, isPlannedOff, typeLabelFor } from './constants.js';
import { homeModel } from './home-model.js';

/** @param {import('./types.js').AppCtx} ctx contexto inyectado desde app.js (solo lo que esta factory usa) */
export function createViewHoy(ctx) {
  const { getState, save, dispatch, render, toast, openSheet, closeSheet, header, holidayName,
    today, fmtSignedEUR, prefs, corrupt, safeGet, setTab,
    setFinMonth, openBoteSheet, openDaySheet, syncClient, swipeRow, syncAlertState, syncStatusText } = ctx;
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
  // v206: la firma incluye día/ancla/nombre/tipo y fecha/nombre: editar
  // en sitio ya no deja puntos de vencido viejos.
  const overdueSig = st => JSON.stringify([
    (st.recurring || []).map(r => [r.id, Object.keys(r.paidPeriods || {}).length,
      (r.skippedPeriods || []).length, r.amountCents, r.day, r.everyMonths,
      r.anchorPeriod, r.name, r.kind, r.endDate || '', r.lastDay ? 1 : 0]),
    (st.scheduled || []).map(p => [p.id, p.paidMovementId || '', p.amountCents, p.date, p.name, p.kind])]);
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
  // ---------- Hoy (v13 Bloque A: centrada en el dinero) ----------
  // view-hoy solo pinta homeModel(): cero reglas de negocio aquí.
  let lastElevatedKey = '';
  function model(opts={}) {
    const lastExport = Number(safeGet('aine-last-export') || safeGet('argent-last-export') || 0);
    const remindAt = Number(prefs?.backupRemindAt || 0);
    const backupStale = getState().onboarded && !syncClient.session
      && (!lastExport || Date.now() - lastExport > 30 * 864e5) && Date.now() >= remindAt;
    // La fecha efectiva inyectada manda: si difiere de la real
    // (tests/vista previa), el modelo se calcula en esa fecha y no
    // en el mes natural; en producción coinciden y manda la hora
    // real (elevación de madrugada de «Cerrar el día»).
    const realNow = new Date();
    const injected = today();
    const now = opts.now || (injected === M.effectiveToday(realNow, getState().settings?.dayCutoffHour || 0)
      ? realNow : new Date(injected + 'T12:00:00'));
    return homeModel(getState(), now, {
      corrupt, sync: syncAlertState ? syncAlertState() : {},
      backup: { stale: backupStale, lastExport }, holidayName,
      weekOpen: !!prefs.weekOpen });
  }
  function pendingItems() {
    // Compatibilidad con actions.js: misma clave estable, acción por grupo.
    return model().coming.all.map(x => ({ kind:x.group, key:x.key, date:x.date,
      text: x.group==='vencido' ? `${x.name} vencido: ${M.fmtEUR(x.amountCents)}`
        : x.group==='bote-pendiente' ? `Bote pendiente de cobrar: ${fmtDate(x.date)}`
        : x.group==='bote-falta' ? `Te falta el bote del ${fmtDate(x.date)}`
        : x.name,
      action: () => x.action==='pay'
        ? (setFinMonth(x.date.slice(0,7)), setTab('finanzas','fin-pagos'), render())
        : x.action==='bote' ? openBoteSheet(x.date) : openDaySheet(x.date) }));
  }
  let dayIndex = null;
  function prepareDayCells() {
    const st = getState();
    dayIndex = { at: Date.now(),
      shifts: new Map((st.shifts || []).map(sh => [sh.date, sh])),
      bote: new Map((st.bote || []).map(b => [b.date, b])) };
  }
  const freshDayIndex = () => dayIndex && Date.now() - dayIndex.at < 500 ? dayIndex : null;
  function dayType(date) {
    const sh = freshDayIndex()?.shifts.get(date) || getState().shifts.find(s => s.date === date);
    if (sh) return sh.type;
    if (holidayName(date)) return 'festivo';
    return null;
  }
  const relDate = (date, today) => {
    const diff = Math.round((new Date(date+'T12:00:00').getTime() - new Date(today+'T12:00:00').getTime())/864e5);
    return diff===0 ? 'hoy' : diff===1 ? 'mañana' : diff===-1 ? 'venció ayer'
      : diff<0 ? `venció hace ${-diff} días` : `en ${diff} días`;
  };
  function alertHtml(hm) {
    if (!hm.alert) return '';
    const a = hm.alert;
    const action = a.action==='goto-ajustes'
      ? `<button class="alert-action" data-action="goto" data-tab="ajustes">${a.actionLabel}</button>`
      : `<button class="alert-action" data-action="${a.action}">${a.actionLabel}</button>`;
    const extra = a.kind==='corrupt'
      ? `<button class="alert-action secondary" data-action="corrupt-accept">Seguir con lo recuperado</button>` : '';
    return `<section class="critical-alert" role="alert" aria-label="Aviso importante">
      <span class="critical-icon" aria-hidden="true">${icon('alert')}</span>
      <span class="grow">${esc(a.text)}</span>${extra}${action}</section>`;
  }
  function heroHtml(hm) {
    // v220 (Adri): la tarjeta principal de Hoy se llama «Mi dinero»
    // (antes Patrimonio total) y bajo Banco va cuánto puede gastar.
    // v215 (Adri): rediseño nativo iOS de la tarjeta — cabecera con
    // icono en cuadrado de color de sistema y chevron (como las filas
    // de Ajustes), cifra que manda y desglose por cuentas con
    // separadores finos. Sin barra de color ni acciones duplicadas:
    // el desglose informa; ajustar cuentas sigue en Finanzas.
    const head = (extra='') => `<span class="tile-ico green patrimonio-ico" aria-hidden="true">${icon('euro')}</span>
      <span class="patrimonio-title">Mi dinero</span>${extra}`;
    if (hm.hero.state==='setup') return `<section class="card spend-hero patrimonio-hero" aria-label="Fija el saldo de tus cuentas">
      <div class="patrimonio-head patrimonio-head-static">${head()}</div>
      <h2 class="hero-setup-title">Fija el saldo de tus cuentas</h2>
      <p class="muted">Sin tu saldo real, Áine no inventa cifras.</p>
      <button class="btn" data-action="setup">Fijar mi dinero</button></section>`;
    const f = hm.hero.forecast;
    const total = hm.tiles ? hm.tiles.total.cents : f.total;
    const horizonLabel = fmtDate(hm.hero.horizonDate,{day:'numeric',month:'short'}); // v318: horizonte real
    // El aviso de margen cero/negativo se queda: es una alerta, no el
    // banner; la línea €/día y el extra del horizonte se van con el
    // banner a Finanzas.
    const stateLine = hm.hero.state==='zero'
      ? `<p class="hero-state">Hoy no te queda margen${hm.hero.liberator?`. Lo libera ${esc(hm.hero.liberator.name)} (${relDate(hm.hero.liberator.date,hm.today)})`:''}.</p>`
      : hm.hero.state==='negative'
      ? `<p class="hero-state danger">${icon('alert')} Vas ${M.fmtEUR(-hm.hero.puedesGastar)} por debajo hasta el ${horizonLabel}.${hm.hero.causes.length?` Causas: ${hm.hero.causes.map(c=>`${esc(c.name)} ${M.fmtEUR(c.amountCents)}`).join(' y ')}.` : ''}</p>` : '';
    const aria = `Mi dinero. Puedes gastar ${M.fmtEUR(hm.hero.puedesGastar).replace('€','euros')}. Total ${M.fmtEUR(total).replace('€','euros')}`;
    // v261 (Adri): «Puedes gastar» es la cifra héroe; las cuentas van
    // en tiles (importe por ancho real del tile, cqw de v259) y el
    // total queda en línea secundaria. Misma cifra forecast y mismos
    // saldos por cuenta: solo cambia la jerarquía.
    const accounts = getState().accounts || [];
    const tiles = accounts.length ? `<div class="fin-tiles home-account-tiles">${accounts.map(a => {
      const bal = M.accountBalance(getState(), a, hm.today);
      const prog = M.accountProgrammedCents(getState(), a, hm.today);
      const note = [a.excludeFromSpendable ? 'fuera del margen' : a.confirmed ? '' : 'sin fijar',
        prog ? `Programado ${prog > 0 ? '+' : '−'}${M.fmtEUR(Math.abs(prog))}` : '']
        .filter(Boolean).join(' · ');
      return `<button type="button" class="fin-tile home-account-tile" data-action="adjust" data-id="${esc(a.id)}" aria-label="Ajustar saldo de ${esc(a.name)}: ${M.fmtEUR(bal).replace('€','euros')}${note?`. ${esc(note)}`:''}"><span class="fin-tile-label">${esc(a.name)}${icon('chevR')}</span>
        <span class="fin-tile-value${bal<0?' neg':''}">${M.fmtEUR(bal)}</span>
        ${note?`<span class="fin-tile-detail">${esc(note)}</span>`:''}</button>`;
    }).join('')}</div>` : '';
    // v302 UI6: una sola etiqueta completa (el botón cabecera); el
    // resto visual va aria-hidden para no anunciarlo tres veces.
    return `<section class="card spend-hero patrimonio-hero">
      <button class="patrimonio-head" data-action="goto" data-tab="finanzas" data-scroll="fin-cuentas" aria-label="${esc(aria)}. Ver tus cuentas en Finanzas">${head('<span class="patrimonio-chev" aria-hidden="true">'+icon('chevR')+'</span>')}</button>
      <button type="button" class="home-spend-btn" data-action="spend-breakdown" aria-label="Puedes gastar ${M.fmtEUR(hm.hero.puedesGastar).replace('€','euros')} hasta el ${horizonLabel}. Ver desglose">
      <span class="home-spend-label" aria-hidden="true">Puedes gastar <span class="home-spend-horizon">hasta el ${horizonLabel}</span></span>
      <span class="spend-amount patrimonio-amount home-spend-amount selectable${hm.hero.puedesGastar<0?' neg':''}" aria-hidden="true">${(() => { const t = M.fmtEUR(hm.hero.puedesGastar); const i = t.lastIndexOf(','); return i > 0 ? `${t.slice(0, i)}<span class="hero-cents">${t.slice(i)}</span>` : t; })()}</span></button>
      ${hm.coming.overdueCount?`<button class="overdue-pill" data-action="goto" data-tab="finanzas" data-scroll="fin-pagos" aria-label="${hm.coming.overdueCount} ${hm.coming.overdueCount===1?'vencido':'vencidos'}, ${M.fmtEUR(hm.coming.overdueCents).replace('€','euros')}. Ver vencidos">${icon('clock')}<span>${hm.coming.overdueCount} ${hm.coming.overdueCount===1?'vencido':'vencidos'} · ${M.fmtEUR(hm.coming.overdueCents)}</span>${icon('chevR')}</button>`:''}
      ${tiles}
      <p class="home-total-line" aria-hidden="true"${total===hm.hero.puedesGastar?' hidden':''}><span class="home-total-label">Total</span><span class="home-total-value selectable${total<0?' neg':''}">${M.fmtEUR(total)}</span></p>
      ${stateLine}${(g => !g ? '' : `<button type="button" class="account-row" data-action="goal" data-id="${esc(g.id)}" aria-label="Meta ${esc(g.name)}: ${M.fmtEUR(g.saved)} de ${M.fmtEUR(g.targetCents)}"><span class="grow">${esc(g.name)}<span class="envelope-track" aria-hidden="true"><i data-w="${Math.floor(g.saved * 100 / g.targetCents)}"></i></span></span><span>${M.fmtEUR(g.saved)}</span></button>`)(
        (hm.hero.goals || []).filter(g => g.saved < g.targetCents).sort((a, b) => (a.due || '9').localeCompare(b.due || '9'))[0])}</section>`;
  }
  // Sin redundancia: «Venció hace 7 días» ya dice que está vencido y
  // «Vence hoy» ya dice cuándo; el resto sigue «cuándo · estado».
  function comingDetail(x, hm, state) {
    const rel = capFirst(relDate(x.date, hm.today));
    if (x.group === 'vencido') return rel;
    if (state === 'Vence hoy') return state;
    if (state === 'Pendiente') return rel; // v268: sin redundancia, no envuelve
    return `${rel} · ${state}`;
  }
  function comingRow(x, hm) {
    const state = x.group==='vencido' ? 'Vencido' : x.group==='programado' ? 'Programado'
      : x.group==='bote-pendiente' ? 'Por cobrar'
      : x.group==='bote-falta' ? 'Sin bote' : x.group==='previsto' ? 'Sin confirmar'
      : x.date===hm.today ? 'Vence hoy' : 'Pendiente';
    // v94: «Apuntar» solo donde ya toca (vencido o de hoy). Lo que aún no vence es una fila
    // tranquila: importe y «›», que abre el menú del pago (apuntar, omitir, editar).
    const calm = (x.action==='pay' && x.group!=='vencido' && x.date>hm.today)
      || x.group==='programado'; // v273: ya apuntado, fila tranquila
    const primary = calm ? ''
      : x.action==='pay'
      ? `<button class="pay-btn" data-action="pay" data-type="${esc(x.type)}" data-id="${esc(x.id)}" data-period="${esc(x.period||'')}" aria-label="Apuntar ${esc(x.name)}">Apuntar</button>`
      : `<button class="pay-btn" data-action="week-bote" data-date="${esc(x.date)}" aria-label="Apuntar bote del ${fmtDate(x.date)}">Apuntar bote</button>`;
    const more = x.action==='pay'
      ? `<button class="more-btn" data-action="payment-menu" data-type="${esc(x.type)}" data-id="${esc(x.id)}" data-period="${esc(x.period||'')}" aria-label="Más acciones de ${esc(x.name)}">${icon(calm?'chevR':'ellipsis')}</button>`
      : x.group==='programado'
      ? `<button class="more-btn" data-action="movement" data-id="${esc(x.id)}" aria-label="Editar ${esc(x.name)}">${icon('chevR')}</button>`
      : `<button class="more-btn" data-action="day" data-date="${esc(x.date)}" aria-label="Ver el día ${fmtDate(x.date)}">${icon('ellipsis')}</button>`;
    const [tone, ic] = x.group==='vencido' ? ['red','clock']
      : x.group==='bote-pendiente'||x.group==='bote-falta' ? ['orange','coins']
      : x.group==='previsto' ? ['purple','calendarClock']
      : x.kind==='ingreso' ? ['green','arrowDownLeft'] : ['blue','arrowUpRight'];
    const inner = `<div class="pay-row pay-unified home-coming-row${calm?' calm':''}" data-key="${esc(x.key)}">
      <span class="tile-ico ${tone}" aria-hidden="true">${icon(ic)}</span>
      <span class="grow"><span class="title lg">${esc(x.name)}</span>
      <span class="detail lg${x.group==='vencido'?' detail-overdue':''}">${comingDetail(x, hm, state)}</span></span>
      <span class="amount selectable">${x.amountCents?`${x.kind==='ingreso'?'+':'−'}${M.fmtEUR(x.amountCents)}`:''}</span>
      ${primary}${more}</div>`;
    const swipeActions = x.action==='pay'
      ? `<button data-action="edit-payment" data-type="${esc(x.type)}" data-id="${esc(x.id)}">Editar</button><button class="del" data-action="delete-payment" data-type="${esc(x.type)}" data-id="${esc(x.id)}">Borrar</button>`
      : x.group==='programado'
      ? `<button data-action="movement" data-id="${esc(x.id)}">Editar</button>`
      : `<button data-action="day" data-date="${esc(x.date)}">Ver día</button>`;
    return swipeRow ? swipeRow(inner, swipeActions) : inner;
  }
  function comingHtml(hm) {
    const c = hm.coming;
    return `<section class="card home-coming" aria-label="Lo que viene">
      <div class="pending-head"><h2>Lo que viene</h2>
      <span class="count">${c.total}</span></div>
      ${c.empty ? `<p class="muted">Nada pendiente.${c.nextPayment?` Siguiente pago: ${esc(c.nextPayment.name)}, ${relDate(c.nextPayment.date,hm.today)}.`:' '}</p>`
        : c.visible.map(x=>comingRow(x,hm)).join('')}
      ${c.total>hm.coming.visible.length?`<button class="btn secondary home-more" data-action="goto" data-tab="finanzas" data-scroll="fin-pagos">Ver todo (${c.total})</button>`:''}
    </section>`;
  }
  function monthHtml(hm) {
    const ms = hm.month.summary;
    // v261: Este mes en tiles como Finanzas + barra fina del mes
    // transcurrido. Los sobres se conservan debajo; el detalle vive
    // en Finanzas, aquí solo el resumen.
    const [y, mo] = hm.period.split('-').map(Number);
    const daysInMonth = new Date(y, mo, 0).getDate();
    const day = Math.min(daysInMonth, Number(hm.today.slice(8, 10)) || 1);
    const pct = Math.round(day / daysInMonth * 100);
    const media = ms.bote.days ? Math.round(ms.bote.totalCents / ms.bote.days) : null;
    const tile = (label, value, cls = '', detail = '') => `<div class="fin-tile">
      <span class="fin-tile-label">${label}</span>
      <span class="fin-tile-value selectable ${cls}">${value}</span>
      ${detail ? `<span class="fin-tile-detail">${detail}</span>` : ''}</div>`;
    return `<section class="card home-month" aria-label="Este mes">
      <div class="pending-head"><h2>Este mes</h2><span class="count">${capFirst(monthName(hm.period).split(' de ')[0])}</span></div>
      <div class="fin-tiles home-month-tiles">
        ${tile('<i class="flow-dot in"></i>Entra', fmtSignedEUR(ms.entra, '+'), 'pos')}
        ${tile('<i class="flow-dot out"></i>Sale', fmtSignedEUR(ms.sale, '−'), 'neg')}
        ${tile('Bote', M.fmtEUR(ms.bote.totalCents), '', ms.bote.days ? `${ms.bote.days} ${ms.bote.days === 1 ? 'día' : 'días'}` : '')}
        ${tile('Media por día con bote', media === null ? '—' : M.fmtEUR(media))}
      </div>
      ${!ms.entra && !ms.sale && !ms.bote.totalCents ? '<p class="muted small home-month-empty">Este mes aún está en blanco: cuando apuntes algo con el botón central, aquí verás cómo va.</p>' : ''}
      <p class="home-month-progress-label" aria-hidden="true">Día ${day} de ${daysInMonth}</p>
      <div class="home-month-progress" role="progressbar" aria-label="Mes transcurrido: día ${day} de ${daysInMonth}" aria-valuemin="0" aria-valuenow="${pct}" aria-valuemax="100" aria-valuetext="${pct} % del mes"><i data-w="${pct}"></i></div>
      ${hm.month.budgets.map(b=>`<div class="home-budget" aria-label="Sobre ${esc(b.category)}: ${M.fmtEUR(b.spentCents)} de ${M.fmtEUR(b.limitCents)}, ${b.level==='over'?'sobrepasado':b.level==='near'?'cerca del techo':'dentro del sobre'}">
        <span class="grow">${esc(b.category)} <small>${M.fmtEUR(b.spentCents)} de ${M.fmtEUR(b.limitCents)} · ${b.level==='over'?'sobrepasado':b.level==='near'?'cerca del techo':'dentro'}</small></span>
        <span class="envelope-track ${esc(b.level)}" aria-hidden="true"><i data-w="${Math.min(100,Math.round(b.spentCents/Math.max(1,b.limitCents)*100))}"></i></span></div>`).join('')}
    </section>`;
  }
  function workdayHtml(hm) {
    const w = hm.work, sh = w.shift;
    const label = w.date!==hm.today ? `Ayer quedó sin cerrar${sh?.start?` · ${esc(sh.start)}${sh.end?'–'+esc(sh.end):''}`:''}`
      : sh?.type==='previsto' ? `Hoy trabajas${sh.start?` · ${esc(sh.start)}${sh.end?'–'+esc(sh.end):''}`:''}`
      : sh?.type==='trabajado' ? `Hoy has trabajado${sh.start?` · ${esc(sh.start)}${sh.end?'–'+esc(sh.end):''}`:''}`
      : sh?.type==='libre' ? 'Hoy libras' : sh?.type==='vacaciones' ? 'Hoy estás de vacaciones'
      : sh?.type==='baja' ? 'Hoy estás de baja'
      : w.holiday ? `Hoy es festivo: ${esc(w.holiday)}` : 'Hoy aún sin apuntar';
    const bote = w.todayBote ? (w.todayBote.status==='pendiente'
      ? `Bote por cobrar${w.todayBote.amountCents?`: ${M.fmtEUR(w.todayBote.amountCents)}`:''}`
      : `Bote de hoy: ${M.fmtEUR(w.todayBote.amountCents)}`) : 'Sin bote de hoy';
    const announceKey = w.elevated ? `${w.date}:${sh?.id||''}` : '';
    const live = w.elevated && announceKey!==lastElevatedKey
      ? '<span class="visually-hidden" aria-live="polite">Tu turno ya se puede cerrar.</span>' : '';
    lastElevatedKey = announceKey;
    // v217 (S3): solo presentación. Cuándo se eleva y qué es cerrable
    // sigue decidiéndolo home-model; aquí la tarjeta se lee como tal y
    // el día cerrado deja resumen corto con su marca.
    const endTime = sh?.shiftMode === 'partido' ? (sh.end2 || sh.end) : sh?.end;
    const context = w.elevated && endTime
      ? `<p class="work-elevated-note">Tu turno acabó a las ${esc(endTime)}. Ciérralo con el bote de hoy.</p>`
      : w.closed
      // v283: horas y bote ya van en la línea principal; la nota solo marca.
      ? `<p class="work-closed-note">Día cerrado ✓</p>`
      : '';
    // v219 B: franja compacta — estado y única acción en la misma
    // línea. «Apuntar bote» no se repite aquí: cerrar el día ya pide
    // el bote y la acción sigue en Añadir y en Lo que viene.
    return `<section class="work-strip${w.elevated?' elevated':''}${w.closed?' closed':''}" aria-label="Trabajo de hoy">${live}
      <div class="work-main">
        <div class="work-line"><strong>${label}</strong><span class="muted selectable">${esc(bote)}</span></div>
        <div class="work-actions">
          <button class="primary${sh?.type==='libre'&&!w.closed&&w.date===hm.today?' quiet':''}" data-action="${w.closed?'open-day':'close-day'}" data-date="${esc(w.date)}">${icon('bolt')}${w.closed?'Abrir el día':'Cerrar el día'}</button>
        </div>
      </div>
      ${context}
    </section>`;
  }
  function weekHtml(hm) {
    const w = hm.work;
    // v261: Tu semana como sección propia, abierta por defecto
    // (preferencia local si Adri la cierra). Sin enlace a bolsas:
    // horas y vacaciones viven en Calendario.
    return `<section class="card home-week" aria-label="Tu semana">
      <details class="week-fold" id="week-details" ${w.weekOpen?'open':''}>
        <summary>Tu semana <span class="count">${fmtDate(w.monday,{day:'numeric',month:'short'})} – ${fmtDate(M.addDays(w.monday,6),{day:'numeric',month:'short'})}</span><span class="chev" aria-hidden="true">›</span></summary>
        <div class="week-strip">${w.week.map(d=>dayCell(d,true)).join('')}</div>
      </details>
    </section>`;
  }
  function softHtml(hm) {
    if (!hm.soft) return '';
    const days = hm.soft.lastExport ? Math.floor((Date.now()-hm.soft.lastExport)/864e5) : 0;
    return `<section class="backup-row" aria-label="Aviso de copia de seguridad">
      <span class="backup-text"><strong>${hm.soft.lastExport?'Copia antigua':'Sin copia'}</strong>
      <small>${hm.soft.lastExport?`hace ${days} días`:'nunca exportada'}</small></span>
      <button class="backup-export" data-action="export">Exportar</button>
      <button class="backup-remind" data-action="backup-remind" aria-label="Recordármelo en 7 días">En 7 días</button></section>`;
  }
  function renderHoy() {
    prepareDayCells();
    const hm = model();
    const dateLine = capFirst(fmtDate(hm.today,{weekday:'long',day:'numeric',month:'long'}));
    if (!getState().onboarded) return onboardingCard();
    // v261: píldora de sync discreta solo si hay algo que decir
    // (sincronizando, pendiente, sin conexión o error); sincronizado
    // o sin cuenta no ocupa sitio. Los avisos graves ya van en alert.
    const sync = syncAlertState ? syncAlertState() : {};
    const syncPill = syncClient.session && ['syncing','pending','offline','error'].includes(sync.status)
      ? `<p class="sync-pill${sync.status==='syncing'?' busy':''}" role="status" data-sync-text>${esc(syncStatusText ? syncStatusText() : '')}</p>` : '';
    const parts = { alert:alertHtml(hm),
      header:header('Hoy',{dateLine,hoy:true}) + syncPill,
      hero:heroHtml(hm), coming:comingHtml(hm),
      month:monthHtml(hm), workday:workdayHtml(hm), week:weekHtml(hm),
      soft:softHtml(hm) };
    const tagged = k => parts[k].replace(/^(<\w+)/, `$1 data-home-section="${k}"`);
    return `<div class="home-layout${hm.work.elevated?' work-elevated':''}">${hm.sections.map(tagged).join('')}</div>`;
  }
  function onboardingCard() {
    return `<section class="welcome" aria-label="Bienvenida">
      <img class="welcome-logo" src="icon-512.png" alt="" width="96" height="96">
      <p class="welcome-caption">Finanzas y calendario laboral</p>
      <h1>Bienvenido a Áine</h1>
      <p class="welcome-text">Tu dinero, tu bote (las propinas que cobras), tus turnos y tu bolsa de horas (las horas de más o de menos). Empieza fijando tu dinero real.</p>
      <div class="welcome-actions">
        <button class="btn" data-action="setup">Fijar mi dinero</button>
        <button class="btn secondary tonal" data-action="import">Importar copia</button>
        ${syncClient.session ? '' : '<button class="welcome-link" data-action="sync-login">Entrar con mi cuenta</button>'}
        <p class="welcome-legal">Privacidad en claro: sin cuenta, tus datos no salen de este aparato; si entras con tu cuenta, tus datos se sincronizan con ella. Sin publicidad ni rastreadores.</p>
      </div>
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
      () => `<p class="setup-step" tabindex="-1">Paso 1 de 3 · Tu dinero</p>
        <p class="muted setup-intro">Fija lo que tienes de verdad ahora. Áine parte de ahí y no inventa saldos.</p>
        ${sameAccount ? '' : moneyField('En el banco tienes', 'su-bank', 'El saldo que ves hoy en tu banco. Puedes dejarlo vacío si prefieres fijarlo luego.')}
        ${moneyField('En efectivo tienes', 'su-cash', 'El dinero en mano. El bote cobrado entrará aquí.')}`,
      () => `<p class="setup-step" tabindex="-1">Paso 2 de 3 · Tu jornada</p>
        <p class="muted setup-intro">Con esto Áine calcula tu bolsa de horas: lo que trabajas de más o de menos.</p>
        <div class="field"><label for="su-work">Jornada de referencia (horas)</label>
        <input id="su-work" inputmode="decimal" value="${esc(draft.work)}">
        <div class="help">Tu turno normal. Si un día trabajas más, la diferencia suma a tu bolsa.</div></div>`,
      () => `<p class="setup-step" tabindex="-1">Paso 3 de 3 · Tus vacaciones</p>
        <p class="muted setup-intro">Para llevar la cuenta de los días que te quedan al año.</p>
        <div class="field"><label for="su-vac">Días de vacaciones al año</label>
        <input id="su-vac" inputmode="numeric" placeholder="Por ejemplo, 30" value="${esc(draft.vac)}">
        <div class="help">Pon tus días de vacaciones, o déjalo vacío o a 0 si no tienes o no lo sabes: Áine no precarga ninguno. Podrás cambiarlo en Ajustes cuando quieras.</div></div>`,
    ];
    const paint = (sheet, focusStep = false) => {
      const body = $('.setup-body', sheet);
      body.innerHTML = steps[step]();
      if (step === 0) {
        if (!sameAccount) $('#su-bank', sheet).value = draft.bank;
        $('#su-cash', sheet).value = draft.cash;
      }
      $('.setup-dots', sheet).innerHTML = [0, 1, 2].map(i =>
        `<i class="${i === step ? 'active' : ''}"></i>`).join('');
      $('#su-back', sheet).hidden = step === 0; // v274: sin reservar fila
      $('#su-next', sheet).textContent = step === 2 ? 'Guardar y empezar' : 'Continuar';
      $('#su-live', sheet).textContent = `Paso ${step + 1} de 3`;
      if (focusStep) $('.setup-step', sheet)?.focus?.();
    };
    const collect = sheet => {
      if (step === 0) {
        if (!sameAccount) draft.bank = $('#su-bank', sheet).value;
        draft.cash = $('#su-cash', sheet).value;
      } else if (step === 1) draft.work = $('#su-work', sheet).value;
      else draft.vac = $('#su-vac', sheet).value;
    };
    openSheet(`<h2>Vamos a dejar Áine lista</h2>
      <p class="sr-only" id="su-live" aria-live="polite"></p>
      <div class="setup-dots" aria-hidden="true"></div>
      <div class="setup-body"></div>
      <div class="btn-row setup-nav">
        <button class="btn secondary" id="su-back">Atrás</button>
        <button class="btn" id="su-next">Continuar</button>
      </div>`, sheet => {
      paint(sheet);
      $('#su-back', sheet).onclick = () => { collect(sheet); step = Math.max(0, step - 1); paint(sheet, true); };
      $('#su-next', sheet).onclick = () => {
        collect(sheet);
        // Validar todo antes de mutar (v202): texto no vacío que no
        // parsea avisa y no avanza; antes «abc» en banco se ignoraba
        // si el efectivo era válido, y un save() fallido dejaba el
        // estado mutado fuera de dispatch.
        const err = msg => toast(msg, null, { kind: 'error' });
        if (step === 0) {
          if (!sameAccount && draft.bank.trim() && M.parseEUR(draft.bank) === null) {
            err('Revisa el saldo del banco: un importe o vacío.'); return;
          }
          if (draft.cash.trim() && M.parseEUR(draft.cash) === null) {
            err('Revisa tu efectivo: un importe o vacío.'); return;
          }
          const b = sameAccount ? null : M.parseEUR(draft.bank), c = M.parseEUR(draft.cash);
          if (b === null && c === null) { err('Fija al menos tu banco o tu efectivo.'); return; }
        }
        if (step === 1 && draft.work.trim()) {
          const minutes = parseHoursText(draft.work);
          if (minutes === null || minutes <= 0) {
            err('Revisa tu jornada: horas como 8, 7,5 o 7:30.'); return;
          }
        }
        if (step < 2) { step++; paint(sheet, true); return; }
        // Vacaciones a 0 o vacío también terminan (v193).
        const v = String(draft.vac).trim() ? parseIntStrict(draft.vac) : 0;
        if (v === null) { err('Revisa tus días de vacaciones: un número o vacío.'); return; }
        const b = sameAccount ? null : M.parseEUR(draft.bank), c = M.parseEUR(draft.cash);
        const workMinutes = draft.work.trim() ? parseHoursText(draft.work) : null;
        const mutate = () => {
          if (b !== null) M.adjustAccount(getState(), bank.id, b, today()); // v249: fecha efectiva
          if (c !== null) M.adjustAccount(getState(), cash.id, c, today());
          if (workMinutes !== null && workMinutes > 0)
            getState().settings.workdayMinutes = Math.min(1440, Math.max(1, workMinutes));
          getState().settings.vacationDays = Math.min(366, v);
          getState().onboarded = true;
        };
        if (dispatch) {
          // dispatch restaura la foto previa si guardar falla.
          if (!dispatch({ undo: false, msg: 'Áine está lista.', mutate,
            after: () => closeSheet() })) return;
          return;
        }
        const before = JSON.stringify(getState());
        mutate();
        if (!save()) {
          const st = getState();
          for (const k of Object.keys(st)) delete st[k];
          Object.assign(st, JSON.parse(before));
          return;
        }
        closeSheet(); render();
        toast('Áine está lista.', null, { kind: 'ok' });
      };
    });
  }
  // v260 (Adri, rediseño Calendario): en la rejilla del mes la celda
  // lleva un solo dato y el tipo se marca por forma además de color
  // (libre círculo, vacaciones rombo, baja triángulo, festivo
  // estrella, libre previsto círculo discontinuo), sin etiqueta
  // repetida; la leyenda lo explica una vez. La tira de Hoy conserva
  // su etiqueta corta (calMark solo lo pide Calendario).
  function dayCell(date, strip = false, calMark = false) {
    const type = dayType(date);
    const idx = freshDayIndex();
    const sh = idx?.shifts.get(date) || getState().shifts.find(s => s.date === date);
    const bote = idx?.bote.get(date) || getState().bote.find(b => b.date === date);
    const isToday = date === today();
    const hours = sh?.start
      ? `${(Math.round(M.shiftMinutes(sh) / 60 * 10) / 10).toString().replace('.', ',')} h` : '';
    // Un solo dato por celda: bote si lo hay, si no las horas y, en
    // libre/vacaciones/festivo/baja, la etiqueta corta visible (v10:
    // el tipo no se distingue solo por color).
    // v223 (Adri: bote de 100 € cortado en el calendario): compacto
    // de celda («100 €», «58,9 €»), no fmtEUR completo («100,00€» se
    // cortaba a 12px). Exacto bajo 1.000 €; completo en aria/hoja.
    const amount = bote
      ? (bote.status === 'pendiente' ? 'pend.' : M.fmtEURCell(bote.amountCents)) : '';
    // v230 (Adri: «los días de previsto pon el horario»): la celda del
    // previsto enseña el horario compacto («9–17», «19–3»), no las
    // horas («8 h»). Con minutos o partido no cabe en una línea a
    // texto grande: dos líneas enteras (inicio/fin o tramo/tramo).
    // El horario completo sigue en el aria y en la hoja del día.
    const compactTime = t => {
      const [h, m] = String(t).split(':');
      return m === '00' ? String(Number(h)) : `${Number(h)}:${m}`;
    };
    const scheduleLines = () => {
      if (type !== 'previsto' || !sh?.start) return null;
      const range = (a, b) => b ? `${compactTime(a)}–${compactTime(b)}` : compactTime(a);
      if (sh.shiftMode === 'partido' && sh.start2)
        return [range(sh.start, sh.end), range(sh.start2, sh.end2)];
      const one = range(sh.start, sh.end);
      return one.length <= 5 ? [one] : [compactTime(sh.start), `–${compactTime(sh.end)}`];
    };
    const schedule = scheduleLines();
    // v302 UI5: importe largo partido en líneas (entero / decimales)
    // a >=12px, sin encoger ni cortar; la celda crece en altura.
    const amountLines = (() => {
      if (!amount || amount.length < 7) return null;
      const comma = amount.indexOf(',');
      if (comma > 0) return [amount.slice(0, comma), amount.slice(comma)];
      const euro = amount.indexOf('€');
      return euro > 0 ? [amount.slice(0, euro).trim(), '€'] : [amount];
    })();
    const scheduleDisplay = schedule?.some(l => l.length > 6)
      ? schedule.flatMap(l => {
          const dash = l.indexOf('–');
          return dash > 0 ? [l.slice(0, dash), l.slice(dash)] : [l];
        })
      : schedule;
    const plannedOff = isPlannedOff(type, date, today());
    const mark = calMark && type
      ? `<span class="day-mark mark-${plannedOff ? 'libre-prev' : type}" aria-hidden="true"></span>` : '';
    const meta = amount ? (amountLines
        ? `<span class="meta amt amt-lines">${amountLines.map(l => `<span>${esc(l)}</span>`).join('')}</span>`
        : `<span class="meta amt">${esc(amount)}</span>`)
      : scheduleDisplay ? (scheduleDisplay.length > 1
        ? `<span class="meta schedule schedule-2 meta-lines">${scheduleDisplay.map(l => `<span>${esc(l)}</span>`).join('')}</span>`
        : `<span class="meta schedule">${esc(scheduleDisplay[0])}</span>`)
      : plannedOff ? (calMark ? mark
        : '<span class="meta word word-2"><span>Libre</span><span>prev.</span></span>')
      : hours ? `<span class="meta">${esc(hours)}</span>`
      : type ? (calMark ? mark
        : `<span class="meta word">${TYPE_SHORT[type] || TYPE_LABEL[type]}</span>`) : '';
    const overdue = overdueOn(date);
    const weekdayLetter = ['D', 'L', 'M', 'X', 'J', 'V', 'S'][new Date(date + 'T12:00:00').getDay()];
    const aria = [fmtDate(date, { weekday: 'long', day: 'numeric', month: 'long' }),
      type ? typeLabelFor(type, date, today()) : 'Sin apuntar', isToday ? 'hoy' : '',
      holidayName(date) ? `festivo: ${esc(holidayName(date))}` : '',
      sh?.start ? `turno ${esc(sh.start)}${sh.end ? ' a ' + esc(sh.end) : ''}${sh.shiftMode === 'partido' && sh.start2 ? ` y ${esc(sh.start2)}${sh.end2 ? ' a ' + esc(sh.end2) : ''}` : ''}` : '',
      bote ? (bote.status === 'pendiente' ? 'bote pendiente de cobrar' : `bote ${M.fmtEUR(bote.amountCents)}`) : '',
      overdue.length ? `pago vencido: ${overdue.map(p => `${esc(p.name)} ${M.fmtEUR(p.amountCents)}`).join(', ')}` : '',
    ].filter(Boolean).join(', ');
    const weekend = [0, 6].includes(new Date(date + 'T12:00:00').getDay());
    return `<button class="day ${type || ''}${plannedOff ? ' libre-previsto' : ''} ${isToday ? 'today' : ''}${weekend ? ' weekend' : ''}${overdue.length ? ' has-overdue' : ''}" data-action="day" data-date="${esc(date)}"
      aria-label="${aria}">
      ${overdue.length ? '<span class="overdue-dot" aria-hidden="true"></span>' : ''}
      ${strip ? `<span class="weekday-letter" aria-hidden="true">${weekdayLetter}</span>` : ''}
      <span class="num">${Number(date.split('-').pop())}</span>
      ${meta}
    </button>`;
  }
  return { pendingItems, dayType, renderHoy, onboardingCard, openSetup, dayCell, overdueOn, prepareDayCells };
}
