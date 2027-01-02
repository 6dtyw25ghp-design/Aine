// Modelo puro de la pantalla Hoy (v13, Bloque A): compone funciones
// existentes del modelo y resuelve secciones, estados y orden. Sin
// DOM y sin reglas de cálculo nuevas: forecast/monthSummary/etc.
// siguen siendo la única fuente de las cifras.
import * as M from './model.js';

export const HOME_ELEVATION = Object.freeze({
  noEndHour: 20, // turno sin fin: se eleva desde las 20:00
  recentWorkedDays: 31,
  maxComingRows: 4,
});
const mins = t => M.isTimeStr(t) ? Number(t.slice(0,2))*60 + Number(t.slice(3,5)) : null;
const keyPay = p => `pago:${p.type}:${p.id}:${p.period||''}:${p.date}`;

/** Escalones de «puedes gastar» por pago pendiente hasta el horizonte.
 *  Pura: el último escalón es forecast.puedesGastar y la suma de
 *  deltas es -forecast.horizonPendingCents. Sin pagos: [] (no se pinta).
 *  @param {any} st @param {string} today @param {any} [f] */
export function spendEvolution(st, today, f = M.forecast(st, today)) {
  // v252: los gastos programados también bajan escalones; si no, el
  // último no sería forecast.puedesGastar.
  const pending = [...(f.pending || []), ...(f.programmedPending || [])]
    .sort((a,b)=>a.date.localeCompare(b.date));
  if (!pending.length && !f.goalsCents) return [];
  let cents = f.spendable;
  /** @type {any[]} */ const steps = [{ date: today, cents, deltaCents: 0, label: 'Hoy', today: true }];
  if (f.goalsCents) {
    cents -= f.goalsCents;
    steps.push({ date: today, cents, deltaCents: -f.goalsCents, label: 'Apartado en metas', amountCents: f.goalsCents });
  }
  for (const p of pending) {
    cents -= p.amountCents;
    steps.push({ date: p.date, cents, deltaCents: -p.amountCents,
      label: p.name, amountCents: p.amountCents, overdue: p.date < today });
  }
  if (f.horizonMode === 'payday' && f.nextPayDate)
    steps.push({ date: f.nextPayDate, cents, deltaCents: 0, label: 'Tu próximo cobro', payday: true });
  return steps;
}

/** Totales de ingresos/gastos de los últimos n meses (Bloque D1).
 *  Pura, reutiliza monthSummary; meses vacíos salen a cero.
 *  El mes final del gráfico y la fecha efectiva de corte van
 *  separados: ver un mes pasado no adelanta ni retrasa «hoy», y lo
 *  futuro respecto a hoy sigue sin contar. La llamada antigua con
 *  una fecha completa conserva su significado (ese mes, ese corte).
 *  @param {any} st @param {number} n
 *  @param {string} [endPeriod] periodo YYYY-MM o fecha legacy
 *  @param {string} [today] fecha efectiva YYYY-MM-DD */
export function monthlyTotals(st, n = 6, endPeriod = M.todayStr(), today) {
  const period = endPeriod.slice(0,7);
  const effectiveToday = today || (endPeriod.length > 7 ? endPeriod : M.todayStr());
  const out = [];
  for (let i = Math.max(1,n)-1; i >= 0; i--) {
    const p = M.addPeriods(period, -i), ms = M.monthSummary(st, p, effectiveToday);
    out.push({ period: p, entra: ms.entra, sale: ms.sale, queda: ms.queda,
      boteCents: ms.bote.totalCents });
  }
  return out;
}

/** @param {any} opts */ function criticalAlert(opts) {
  if (opts.corrupt?.decisionPending) return { kind:'corrupt', priority:1,
    text:'Tus datos guardados necesitan tu decisión', action:'export-corrupt', actionLabel:'Exportar original' };
  if (opts.sync?.e2e === 'locked' || opts.sync?.status === 'locked') return { kind:'locked', priority:2,
    text:'Cifrado bloqueado: pon tu frase para sincronizar', action:'goto-ajustes', actionLabel:'Desbloquear' };
  if (opts.sync?.cloudDeleted) return { kind:'cloud-deleted', priority:3,
    text:'Tu nube ya no está', action:'sync-now', actionLabel:'Decidir' };
  if (opts.sync?.status === 'error') return { kind:'sync-error', priority:4,
    text:'La sincronización sigue fallando', action:'goto-ajustes', actionLabel:'Revisar' };
  if (opts.sync?.conflict) return { kind:'sync-conflict', priority:5,
    text:'Hay un conflicto de sincronización', action:'sync-now', actionLabel:'Decidir' };
  return null;
}

/** Elevación de cierre sin construir homeModel entero (v296). */
export function workElevation(st, now = new Date()) {
  const cutoff = Math.min(12, Math.max(0, Math.round(Number(st.settings?.dayCutoffHour)||0)));
  const today = M.effectiveToday(now, cutoff), calendarToday = M.todayStr(now);
  const madrugada = cutoff>0 && now.getHours() < cutoff;
  let date = today, shift = (st.shifts||[]).find(s=>s.date===today) || null;
  const yesterday = M.addDays(calendarToday,-1);
  const yShift = (st.shifts||[]).find(s=>s.date===yesterday) || null;
  const closedFor = d => (st.bote||[]).some(b=>b.date===d);
  const shiftEnd = sh => { if(!sh) return null; const partido=sh.shiftMode==='partido';
    const end=mins(partido?sh.end2:sh.end), start=mins(partido?sh.start2:sh.start);
    return end!==null && start!==null && end<=start ? end : null; };
  const nightEnd = now.getHours()<12 && yShift && ['previsto','trabajado'].includes(yShift.type) && !closedFor(yesterday) ? shiftEnd(yShift) : null;
  if ((madrugada || nightEnd!==null) && yShift && ['previsto','trabajado'].includes(yShift.type) && !closedFor(yesterday)) { date=yesterday; shift=yShift; }
  const closed = closedFor(date), nowMins = now.getHours()*60+now.getMinutes();
  let elevated = false;
  if (shift && ['previsto','trabajado'].includes(shift.type) && !closed) {
    if (date < calendarToday) elevated = nightEnd!==null ? nowMins>=nightEnd : madrugada;
    else { const partido=shift.shiftMode==='partido';
      const end=mins(partido?shift.end2:shift.end), start=mins(partido?shift.start2:shift.start);
      elevated = end===null ? now.getHours()>=HOME_ELEVATION.noEndHour
        : start!==null && end<=start ? false : nowMins>=end; }
  }
  return { date, today, shift, closed, elevated };
}

/**
 * @param {any} st estado completo
 * @param {Date} [now]
 * @param {any} [opts]
 */
export function homeModel(st, now = new Date(), opts = {}) {
  const cutoff = Math.min(12, Math.max(0, Math.round(Number(st.settings?.dayCutoffHour)||0)));
  const today = M.effectiveToday(now, cutoff);
  const calendarToday = M.todayStr(now);
  const period = today.slice(0,7);
  const f = M.forecast(st, today);
  const ms = M.monthSummary(st, period, today);
  const alert = criticalAlert(opts);
  const hasFixedBalance = (st.accounts||[]).some(a=>M.isDateStr(a.openingDate)) || (st.movements||[]).length>0;
  const setup = !st.onboarded || !hasFixedBalance;

  // --- Lo que viene: lista única, cada elemento una sola vez ---
  const horizon = f.horizonDate;
  const until = [M.addDays(today,31), horizon].sort().at(-1);
  const pays = M.paymentsUntil(st, today, until);
  const overdue = pays.filter(p=>p.date<today);
  const upcoming = pays.filter(p=>p.date>=today);
  const comingAll = [];
  const seen = new Set();
  const push = item => { if (!seen.has(item.key)) { seen.add(item.key); comingAll.push(item); } };
  for (const p of overdue) push({ ...p, key:keyPay(p), group:'vencido', action:'pay' });
  // v273: programado que resta de «Puedes gastar», en orden de fecha.
  const comingFuture = [
    ...upcoming.map(p => ({ ...p, key:keyPay(p), group:'pago', action:'pay' })),
    ...(f.programmedPending || []).map(p => ({ ...p, key:`programado:${p.id}`,
      group:'programado', action:'movement' })),
  ].sort((a,b)=>a.date.localeCompare(b.date));
  for (const p of comingFuture) push(p);
  for (const b of [...(st.bote||[])].filter(b=>b.status==='pendiente').sort((a,b)=>a.date.localeCompare(b.date)))
    push({ key:`bote-pendiente:${b.date}:${b.id||b.date}`, group:'bote-pendiente', date:b.date,
      name:'Bote por cobrar', amountCents:b.amountCents||0, kind:'ingreso', action:'bote', bote:b });
  const recentFrom = M.addDays(today, -HOME_ELEVATION.recentWorkedDays);
  for (const sh of [...(st.shifts||[])].sort((a,b)=>a.date.localeCompare(b.date))) {
    if (sh.date < recentFrom) continue;
    if (sh.type==='trabajado' && sh.date<today && !(st.bote||[]).some(b=>b.date===sh.date))
      push({ key:`bote-falta:${sh.date}:${sh.id||sh.date}`, group:'bote-falta', date:sh.date,
        name:'Día trabajado sin bote', amountCents:0, kind:'ingreso', action:'bote', shift:sh });
    if (sh.type==='previsto' && sh.date<today)
      push({ key:`previsto:${sh.date}:${sh.id||sh.date}`, group:'previsto', date:sh.date,
        name:'Turno previsto sin confirmar', amountCents:0, kind:'ingreso', action:'day', shift:sh });
  }
  const nextPayment = comingAll.find(x=>x.group==='pago' || x.group==='programado') ||
    M.paymentCalendar(st, today, M.addDays(today,366), today)
      .find(p=>p.status!=='pagado' && p.status!=='omitido') || null;

  // --- Franja de trabajo y elevación contextual (A2) ---
  const madrugada = cutoff>0 && now.getHours() < cutoff;
  let workDate = today;
  let shift = (st.shifts||[]).find(s=>s.date===today) || null;
  const yesterday = M.addDays(calendarToday,-1);
  const yShift = (st.shifts||[]).find(s=>s.date===yesterday) || null;
  const closedFor = date => (st.bote||[]).some(b=>b.date===date);
  // v220 (Adri): un turno que termina de madrugada (p. ej. 19:00–03:00)
  // sigue siendo el día de ayer pasada la medianoche, sin depender de
  // la hora de cambio de día: la franja apunta a ayer y solo se eleva
  // cuando el turno termina (a las 3:00 en ese ejemplo).
  const shiftEnd = sh => {
    if (!sh) return null;
    const partido = sh.shiftMode === 'partido';
    const end = mins(partido ? sh.end2 : sh.end), start = mins(partido ? sh.start2 : sh.start);
    return end !== null && start !== null && end <= start ? end : null;
  };
  const nightEnd = now.getHours() < 12 && yShift && ['previsto','trabajado'].includes(yShift.type) && !closedFor(yesterday)
    ? shiftEnd(yShift) : null;
  if ((madrugada || nightEnd !== null) && yShift && ['previsto','trabajado'].includes(yShift.type) && !closedFor(yesterday)) {
    workDate = yesterday; shift = yShift;
  }
  const closed = closedFor(workDate);
  const nowMins = now.getHours()*60+now.getMinutes();
  let elevated = false;
  if (shift && ['previsto','trabajado'].includes(shift.type) && !closed) {
    if (workDate < calendarToday) elevated = nightEnd !== null ? nowMins >= nightEnd : madrugada;
    else {
      // v206: en partido manda el fin del segundo tramo; sin end2, como sin fin.
      const partido = shift.shiftMode === 'partido';
      const end = mins(partido ? shift.end2 : shift.end), start = mins(partido ? shift.start2 : shift.start);
      if (end===null) elevated = now.getHours() >= HOME_ELEVATION.noEndHour;
      else if (start!==null && end<=start) elevated = false; // acaba de madrugada: manda la fecha efectiva
      else elevated = nowMins >= end;
    }
  }
  const holiday = opts.holidayName ? opts.holidayName(today) : M.holidayName(today, st.settings);
  const type = shift?.date===today ? shift.type : (holiday ? 'festivo' : null);
  const todayBote = (st.bote||[]).find(b=>b.date===today) || null;
  const monday = M.addDays(today, -((new Date(today+'T12:00:00').getDay()+6)%7));
  const work = { date: workDate, today, shift, type, holiday, closed, elevated,
    todayBote, weekOpen: !!opts.weekOpen,
    week: Array.from({length:7},(_,i)=>M.addDays(monday,i)), monday,
    hoursBankMinutes: M.hoursBankMinutes(st, today) };
  // v286: el turno nocturno de ayer ya está en la franja; no duplicarlo
  // en Lo que viene mientras siga siendo el día de trabajo.
  if (workDate < calendarToday)
    for (let i = comingAll.length - 1; i >= 0; i--)
      if (comingAll[i].date === workDate && ['previsto','bote-falta'].includes(comingAll[i].group)) comingAll.splice(i, 1);

  const next7Cents = M.paymentsUntil(st, today, M.addDays(today,7))
    .filter(p=>p.kind==='gasto' && p.date>=today)
    .reduce((s,p)=>s+p.amountCents,0);
  const excluded = M.excludedFromSpendable(st);
  const heroState = setup ? 'setup' : f.puedesGastar<0 ? 'negative' : f.puedesGastar===0 ? 'zero' : 'ok';
  const causes = heroState==='negative'
    ? [...(f.pending||[]), ...(f.programmedPending||[]),
        ...(f.goalsCents ? [{name:'Apartado en metas',date:today,amountCents:f.goalsCents}] : [])].sort((a,b)=>b.amountCents-a.amountCents).slice(0,2)
        .map(p=>({name:p.name,date:p.date,amountCents:p.amountCents}))
    : [];
  if (heroState==='negative' && f.spendable<=0 && causes.length<2)
    causes.push({name:'Saldo disponible bajo',date:today,amountCents:-f.spendable});
  const liberator = heroState==='zero'
    ? (comingAll.find(x=>x.kind==='ingreso' && x.amountCents>0) || null) : null;

  // v220/v261 (Adri): orden fijo Mi dinero → franja del día →
  // Este mes → Tu semana → Lo que viene. La franja va tras el héroe:
  // elevada o no, los vencidos de Lo que viene nunca quedan encima
  // de ella ni ella tapa la píldora de vencidos del héroe.
  const sections = ['header','hero'];
  if (alert) sections.unshift('alert');
  if (!setup) sections.push('workday');
  sections.push('month');
  if (!setup) sections.push('week');
  sections.push('coming');
  if (opts.backup?.stale) sections.push('soft');

  return {
    today, calendarToday, period, cutoff, setup, alert, sections,
    hero: { state:heroState, goals:f.goals, puedesGastar:f.puedesGastar, perDay:f.perDay,
      horizonDate:f.horizonDate, horizonMode:f.horizonMode, nextPayDate:f.nextPayDate,
      horizonExtra:f.horizonExtra, horizonPendingCents:f.horizonPendingCents,
      forecast:f, causes, liberator },
    evolution: setup ? [] : spendEvolution(st, today, f),
    tiles: setup ? null : {
      total:{ cents:f.total, excludedCount:excluded.length, excludedCents:f.excludedCents },
      cierre:{ cents:f.cierre },
      next7:{ cents:next7Cents, from:today, to:M.addDays(today,7) },
    },
    coming: { all:comingAll, visible:comingAll.slice(0,HOME_ELEVATION.maxComingRows),
      // v249 (P1-10): el recuento cuenta lo mismo que la suma (gastos
      // vencidos); un ingreso vencido sigue en la lista, no infla el número.
      total:comingAll.length, overdueCount:overdue.filter(p=>p.kind==='gasto').length,
      overdueCents:overdue.filter(p=>p.kind==='gasto').reduce((s,p)=>s+p.amountCents,0),
      empty:comingAll.length===0, nextPayment },
    month: { summary:ms, period,
      budgets:[...M.budgetStatus(st,period)].sort((a,b)=>b.pct-a.pct).slice(0,2) },
    work,
    soft: opts.backup?.stale ? { kind:'backup', lastExport:opts.backup.lastExport||0 } : null,
  };
}
