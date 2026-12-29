// Áine — modelo: turnos, bolsa de horas, vacaciones y resumen laboral
// (Fase 4c, v316). Fachada en model.js; el núcleo vive en
// model-dinero.js y los pagos en model-pagos.js.
import { LIMITS, addDays, boteInRange, effectiveToday, isDateStr, isTimeStr, todayStr,
  uid } from './model-dinero.js';
import { paymentsUntil } from './model-pagos.js';

// --- Turnos y bolsa ---
const segmentIntervals = (start, end) => {
  if (!isTimeStr(start) || !isTimeStr(end) || start === end) return [];
  const [h1, m1] = start.split(':').map(Number), [h2, m2] = end.split(':').map(Number);
  const a = h1 * 60 + m1, b = h2 * 60 + m2;
  return b > a ? [[a, b]] : [[a, 1440], [0, b]]; // cruza medianoche
};
export function shiftMinutes(sh) {
  if (!sh) return 0;
  // El segundo tramo solo cuenta en partido (o si el turno antiguo no trae
  // modo); un seguido con start2 residual no suma horas fantasma. Los tramos
  // solapados se unen: 9-13 y 12-17 son 8 h, no 9.
  const partido = sh.shiftMode === 'partido' || (sh.shiftMode == null && (sh.start2 || sh.end2));
  const intervals = [...segmentIntervals(sh.start, sh.end),
    ...(partido ? segmentIntervals(sh.start2, sh.end2) : [])].sort((x, y) => x[0] - y[0]);
  let mins = 0, curEnd = -1;
  for (const [a, b] of intervals) {
    const from = Math.max(a, curEnd);
    if (b > from) mins += b - from;
    curEnd = Math.max(curEnd, b);
  }
  const brk = Number.isFinite(sh.breakMinutes) ? Math.min(LIMITS.MAX_BREAK_MINUTES, Math.max(0, Math.round(sh.breakMinutes))) : 0;
  return Math.max(0, mins - brk);
}
export function repeatShiftWeeksImpl(st, shift, weeks = 1) {
  const created = [];
  const n = Math.min(LIMITS.MAX_REPEAT_WEEKS, Math.max(0, Math.round(weeks) || 0));
  for (let i = 1; i <= n; i++) {
    const date = addDays(shift.date, i * 7);
    if (!isDateStr(date)) continue;
    if (st.shifts.some(s => s.date === date)) continue;
    if (st.bote.some(b => b.date === date)) continue;
    // Como copyWeek: lo trabajado pasa a previsto; repetir nunca
    // confirma trabajo futuro ni mueve la bolsa de horas (v174).
    const copy = { ...shift, id: uid(), date, auto: false,
      type: shift.type === 'trabajado' ? 'previsto' : shift.type,
      convertedFromPrevisto: false,
      confirmedFromPrevisto: false, previousType: null };
    st.shifts.push(copy); created.push(copy);
  }
  return created;
}
export function shiftImpact(st, sh) {
  if (!sh || sh.type !== 'trabajado') return 0;
  const hasTime = segmentIntervals(sh.start, sh.end).length ||
    ((sh.shiftMode === 'partido' || sh.shiftMode == null) && segmentIntervals(sh.start2, sh.end2).length);
  if (!hasTime) return 0;
  return shiftMinutes(sh) - (st.settings.workdayMinutes || 480);
}
export function confirmShiftImpl(st, date) {
  const sh = st.shifts.find(s => s.date === date);
  if (!sh) return null;
  if (sh.type === 'previsto') { sh.type = 'trabajado'; sh.confirmedFromPrevisto = true; sh.previousType = null; sh.convertedFromPrevisto = false; }
  return sh;
}
// Contrato semanal (v12 Fase 2): minutos trabajados en la semana
// (lunes a domingo) frente al contrato, si está puesto. La bolsa
// total sigue siendo la de siempre; esto es la foto de la semana.
export function weeklyContractSummary(st, anyDate = null, today = null) {
  anyDate = isDateStr(anyDate) ? anyDate : effectiveToday(new Date(), st.settings?.dayCutoffHour || 0);
  today = isDateStr(today) ? today : anyDate;
  const dow = (new Date(anyDate + 'T12:00:00').getDay() + 6) % 7;
  const weekStart = addDays(anyDate, -dow);
  const weekEnd = addDays(weekStart, 6);
  let workedMinutes = 0;
  for (const sh of st.shifts || [])
    if (sh.type === 'trabajado' && sh.date >= weekStart && sh.date <= weekEnd && sh.date <= today)
      workedMinutes += shiftMinutes(sh);
  const raw = Number(st.settings?.weeklyContractMinutes);
  const contractMinutes = Number.isFinite(raw) && raw > 0 ? Math.round(raw) : null;
  return { weekStart, weekEnd, workedMinutes, contractMinutes,
    diffMinutes: contractMinutes === null ? null : workedMinutes - contractMinutes };
}
// Vista Semana del Calendario (v217, S4): agrupa lunes-domingo con lo
// que ya calcula el modelo (turnos, bote, pagos por vencer y contrato
// semanal). Pura: no muta ni inventa cifras; el festivo llega por
// opts.holidayName para no acoplar model.js a holidays.js.
export function calendarWeek(st, anyDate = todayStr(), opts = {}) {
  const base = isDateStr(anyDate) ? anyDate : todayStr();
  const today = isDateStr(opts.today) ? opts.today : todayStr();
  const dow = (new Date(base + 'T12:00:00').getDay() + 6) % 7;
  const weekStart = addDays(base, -dow);
  const weekEnd = addDays(weekStart, 6);
  const due = paymentsUntil(st, today, weekEnd);
  const days = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i);
    const shift = (st.shifts || []).find(x => x.date === date) || null;
    const bote = (st.bote || []).find(x => x.date === date) || null;
    const holiday = opts.holidayName ? opts.holidayName(date) : null;
    const payments = due.filter(x => x.date === date);
    return { date, shift, bote, holiday,
      type: shift?.type || (holiday ? 'festivo' : null),
      minutes: shift ? shiftMinutes(shift) : 0,
      payments, overdue: payments.some(x => x.status === 'vencido') };
  });
  const contract = weeklyContractSummary(st, weekStart, today);
  const bote = boteInRange(st, weekStart, weekEnd < today ? weekEnd : today); // v325: solo ocurrido
  return { weekStart, weekEnd, days,
    workedMinutes: contract.workedMinutes,
    plannedMinutes: days.filter(d => d.type === 'previsto')
      .reduce((sum, d) => sum + d.minutes, 0),
    contractMinutes: contract.contractMinutes,
    diffMinutes: contract.diffMinutes,
    boteCents: bote.totalCents, boteDays: bote.days,
    botePending: days.filter(d => d.date <= today && d.bote?.status === 'pendiente').length };
}
// Bolsa (v273): «trabajado» futuro no mueve la bolsa hasta su fecha.
export function hoursBankMinutes(st, today = null) {
  const ref = isDateStr(today) ? today : effectiveToday(new Date(), st.settings?.dayCutoffHour || 0);
  let total = st.hora.reduce((s, h) => s +
    ((!isDateStr(h.date) || h.date <= ref) && Number.isFinite(h.minutes) ? h.minutes : 0), 0);
  for (const sh of st.shifts) if (!isDateStr(sh.date) || sh.date <= ref) total += shiftImpact(st, sh);
  return total;
}
export const fmtHours = mins => {
  const abs = Number.isFinite(mins) ? Math.round(Math.abs(mins)) : 0;
  const sign = abs === 0 ? '' : mins < 0 ? '−' : '+'; // nunca «−0 h»
  const h = Math.floor(abs / 60), m = abs % 60;
  return `${sign}${h}${m ? ':' + String(m).padStart(2, '0') : ''} h`;
};

// Copiar la semana que empieza en `base` a la siguiente (v11 Fase 5.1,
// antes en app.js): lo trabajado pasa a previsto y un día con bote o
// ya marcado no se pisa. Devuelve cuántos días se copiaron.
export function copyWeekImpl(st, base) {
  if (!isDateStr(base)) return 0;
  let copied = 0;
  for (let i = 0; i < 7; i++) {
    const from = addDays(base, i), to = addDays(base, i + 7);
    const sh = (st.shifts || []).find(x => x.date === from);
    if (!sh || st.shifts.some(x => x.date === to)) continue;
    if ((st.bote || []).some(b => b.date === to)) continue;
    st.shifts.push({ id: uid(), date: to,
      type: sh.type === 'trabajado' ? 'previsto' : sh.type,
      start: sh.start ?? null, end: sh.end ?? null,
      shiftMode: sh.shiftMode || 'seguido',
      start2: sh.start2 || null, end2: sh.end2 || null,
      breakMinutes: sh.breakMinutes || 0, note: sh.note || '', auto: false });
    copied++;
  }
  return copied;
}
// Plan de vacaciones por rango (v11 Fase 5.1): recuento antes de marcar
// (nuevos, ya vacaciones, con bote que quedan trabajados y días que
// gastan según el modo) y marcado efectivo. holidayName se inyecta
// para contar laborables con festivos locales incluidos.
/** @param {import('./types.js').AineState} st @param {string} from @param {string} to
 * @param {{mode?: string, holidayName?: (date: string) => string|null}} [opts] */
export function vacationRangePlan(st, from, to, { mode = 'naturales', holidayName: isHoliday = () => null } = {}) {
  const span = Math.round((new Date(to + 'T12:00:00').getTime() - new Date(from + 'T12:00:00').getTime()) / 86400000) + 1;
  let marked = 0, skippedBote = 0, already = 0, countable = 0, weekendHoliday = 0;
  const countableByYear = {};
  // Tope de un año también en el modelo (v199): la UI ya lo impide,
  // pero la API no debe recorrer millones de días si se la llama con
  // un rango absurdo. El plan cuenta como mucho 366 días.
  for (let i = 0; i < Math.min(span, 366); i++) {
    const d = addDays(from, i);
    const dow = new Date(d + 'T12:00:00').getDay();
    const isCountable = true; // v259: naturales, finde y festivos gastan
    if ((st.bote || []).some(b => b.date === d)) { skippedBote++; continue; }
    const isAlready = (st.shifts || []).some(x => x.date === d && x.type === 'vacaciones');
    if (isAlready) already++; else marked++;
    if (isCountable && !isAlready) {
      countable++; const y = d.slice(0, 4);
      countableByYear[y] = (countableByYear[y] || 0) + 1;
    } else if (!isCountable) weekendHoliday++;
  }
  return { span, marked, skippedBote, already, countable, weekendHoliday, countableByYear };
}
export function markVacationRangeImpl(st, from, to) {
  const plan = vacationRangePlan(st, from, to);
  if (plan.span > 366) throw new Error('El rango no puede superar un año.');
  for (let i = 0; i < plan.span; i++) {
    const d = addDays(from, i);
    if (!isDateStr(d) || (st.bote || []).some(b => b.date === d)) continue;
    const prev = st.shifts.find(x => x.date === d);
    st.shifts = st.shifts.filter(x => x.date !== d);
    st.shifts.push({ ...(prev || {}), id: prev?.id || uid(), date: d, type: 'vacaciones',
      start: null, end: null, start2: null, end2: null, breakMinutes: 0,
      note: prev?.note || '', auto: prev?.auto ?? false });
  }
  return plan;
}
// Horizonte de «puedes gastar» (v11 Fase 2.1). Por defecto: hasta fin de
// mes, pero descontando también los pagos que vencen en los 7 días
// siguientes (el alquiler del 1 ene ya pesa el 31 dic). Opcional en
// Ajustes: hasta tu próximo cobro (settings.spendHorizon='payday' y
// settings.nextPayDate; si la fecha pasó, rueda mes a mes). Campos
// opcionales: ausentes = comportamiento por defecto.

// Días de vacaciones usados en un año (v259, Adri): días NATURALES.
// Cada fecha marcada vacaciones cuenta una vez, incluidos fines de
// semana y festivos. El ajuste guardado vacationCountMode='laborables'
// hacía que sus 49 días de 2027 salieran 33/49; el campo se conserva en
// los datos por compatibilidad pero ya no manda en ningún contador.
export function vacUsedCount(st, year) {
  const y = String(year);
  // v271: como la bolsa, un día con bote es trabajado, no vacaciones.
  const boteDates = new Set((st.bote || []).map(b => b.date));
  return new Set((st.shifts || [])
    .filter(sh => sh.type === 'vacaciones' && sh.date?.startsWith(`${y}-`) && !boteDates.has(sh.date))
    .map(sh => sh.date)).size;
}

// Trabajo y descanso del año (v257, Adri): bolsa de días libres con
// objetivo de 95 días tipo «libre» por año natural. Las vacaciones
// van aparte con su cupo de Ajustes y NO suman a los 95. Solo se
// cuentan días marcados, una vez por fecha; un día con bote es
// trabajado aunque también conste libre. Pasado/hoy = disfrutado,
// futuro = previsto. Sin campos nuevos: el objetivo libre admite un
// settings.freeDaysTarget opcional y si falta vale 95.
const FREE_DAYS_TARGET = 95;
export function workYearSummary(st, year, today = todayStr()) {
  const y = Math.round(Number(year));
  const prefix = `${String(y).padStart(4, '0')}-`;
  const ref = isDateStr(today) ? today : todayStr();
  const inYear = date => isDateStr(date) && date.startsWith(prefix);
  const boteDates = new Set((st.bote || []).filter(b => inYear(b.date)).map(b => b.date));
  const workedDates = new Set();
  for (const sh of st.shifts || [])
    if (sh.type === 'trabajado' && inYear(sh.date) && sh.date <= ref) workedDates.add(sh.date);
  for (const date of boteDates) if (date <= ref) workedDates.add(date);
  const boteDays = new Set((st.bote || [])
    .filter(b => inYear(b.date) && b.date <= ref && b.status !== 'pendiente' && b.amountCents > 0)
    .map(b => b.date)).size;
  // v259: vacaciones y días libres cuentan naturales (ver vacUsedCount).
  const datesOf = type => new Set((st.shifts || [])
    .filter(sh => sh.type === type && inYear(sh.date) && !boteDates.has(sh.date))
    .map(sh => sh.date));
  const bag = (dates, target) => {
    const enjoyed = [...dates].filter(date => date <= ref).length;
    const total = dates.size;
    return { target, total, enjoyed, planned: total - enjoyed,
      remaining: target === null ? null : Math.max(0, target - total),
      excess: target === null ? 0 : Math.max(0, total - target),
      pct: target ? Math.min(100, Math.round(total / target * 100)) : null };
  };
  const rawFreeTarget = Math.round(Number(st.settings?.freeDaysTarget));
  const freeTarget = Number.isFinite(rawFreeTarget) && rawFreeTarget > 0
    ? Math.min(366, rawFreeTarget) : FREE_DAYS_TARGET;
  const rawVacTarget = Math.round(Number(st.settings?.vacationDays));
  const vacTarget = Number.isFinite(rawVacTarget) && rawVacTarget > 0
    ? Math.min(LIMITS.MAX_VACATION_DAYS, rawVacTarget) : null;
  return { year: y, workedDays: workedDates.size, boteDays,
    free: bag(datesOf('libre'), freeTarget),
    vacation: bag(datesOf('vacaciones'), vacTarget),
    hoursBankMinutes: hoursBankMinutes(st, ref) };
}
