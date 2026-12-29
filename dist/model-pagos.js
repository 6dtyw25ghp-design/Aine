// Áine — modelo: pagos fijos y con fecha exacta, previsión de pagos y
// filtros de movimientos (Fase 4c, v316). Fachada en model.js; el
// núcleo vive en model-dinero.js. Ciclo dinero↔pagos solo con
// llamadas en runtime: nada de dinero se invoca al cargar este módulo.
import { LIMITS, MAX_CENTS, addDays, daysInMonth, isDateStr, monthKey,
  normalizeText, numericValue, scrubMovementRefsImpl, todayStr, uid }
  from './model-dinero.js';

// --- Pagos ---
// Periodicidad: cada 1, 2, 3, 6 o 12 meses desde un periodo ancla
// (anchorPeriod; si falta, el mes de creación o el primer periodo pagado).
export const EVERY_MONTHS_OPTIONS = Object.freeze([1, 2, 3, 6, 12]);
export const normalizeEveryMonths = v => {
  const n = numericValue(v);
  return n !== null && EVERY_MONTHS_OPTIONS.includes(Math.round(n)) ? Math.round(n) : 1;
};
// Tipo de un pago al apuntarlo: variantes conocidas se normalizan y un
// tipo inventado se rechaza, en vez de crear un movimiento de tipo raro.
const paymentKind = kind => {
  if (kind == null || String(kind).trim() === '') return 'gasto';
  const k = normalizeText(kind).trim();
  if (['ingreso', 'income', 'entrada', 'abono', 'credito'].includes(k)) return 'ingreso';
  if (['gasto', 'expense', 'salida', 'cargo', 'debito'].includes(k)) return 'gasto';
  throw new Error('Tipo de pago no válido');
};
export const isPeriodStr = v => typeof v === 'string' && /^-?\d{4}-(0[1-9]|1[0-2])$/.test(v) && !v.startsWith('0000-');
// [año, mes] de un periodo, también con año negativo (v199):
// split('-') sobre '-0100-02' daba año 0 y mes 100, y de ahí fechas
// imposibles como '-0100-02-31'. prevPeriod/nextPeriod ya lo trataban.
export const periodParts = period => {
  const m = String(period).match(/^(-?)(\d{4})-(\d{2})$/);
  return m ? [(m[1] === '-' ? -Number(m[2]) : Number(m[2])), Number(m[3])] : [0, 1];
};
const periodIndex = period => {
  const m = String(period).match(/^(-?)(\d{4})-(\d{2})$/);
  if (!m) return NaN;
  return (m[1] === '-' ? -Number(m[2]) : Number(m[2])) * 12 + (Number(m[3]) - 1);
};
export function addPeriods(period, n) {
  const idx = periodIndex(period) + Math.round(n);
  return fmtPeriod(Math.floor(idx / 12), (idx % 12 + 12) % 12 + 1);
}
export function anchorPeriodOf(rec) {
  if (isPeriodStr(rec?.anchorPeriod)) return rec.anchorPeriod;
  if (isDateStr(rec?.createdAt)) return rec.createdAt.slice(0, 7);
  const paid = Object.keys(rec?.paidPeriods || {}).filter(isPeriodStr).sort();
  return paid[0] || null;
}
export function isRecurringPeriod(rec, period) {
  if (!isPeriodStr(period)) return false;
  const every = normalizeEveryMonths(rec?.everyMonths);
  if (every === 1) return true;
  const anchor = anchorPeriodOf(rec);
  if (!anchor) return true; // sin ancla aún: el primer apunte la fija
  return (periodIndex(period) - periodIndex(anchor)) % every === 0;
}
// Primer periodo a revisar para vencidos: desde la creación (o el ancla, o
// el primer pagado conocido), acotado a LIMITS.MAX_PENDING_MONTHS y alineado
// al ciclo everyMonths. Sin creación ni pagados no se inventan vencidos
// antiguos: se empieza el mes anterior, como siempre.
export function recurringStartPeriod(rec, today = todayStr()) {
  const current = today.slice(0, 7);
  const floorIdx = periodIndex(current) - (LIMITS.MAX_PENDING_MONTHS - 1);
  let base;
  if (isDateStr(rec?.createdAt)) base = rec.createdAt.slice(0, 7);
  else if (isPeriodStr(rec?.anchorPeriod)) base = rec.anchorPeriod;
  else {
    const paid = Object.keys(rec?.paidPeriods || {}).filter(isPeriodStr).sort();
    base = paid.length && paid[0] < prevPeriod(current) ? paid[0] : prevPeriod(current);
  }
  let idx = Math.max(periodIndex(base), floorIdx, periodIndex('0001-01'));
  const every = normalizeEveryMonths(rec?.everyMonths);
  const anchor = anchorPeriodOf(rec);
  if (every > 1 && anchor) {
    const offset = ((idx - periodIndex(anchor)) % every + every) % every;
    if (offset) idx += every - offset;
  }
  return addPeriods(current, idx - periodIndex(current));
}
// «Mes en que empieza» anterior a la creación: esos meses nunca vencen
// (recurringStartPeriod arranca en la creación). No se cambia ninguna
// cifra sin que Adri lo pida; al menos deja de ignorarse en silencio.
export function recurringAnchorWarning(rec, anchor, today = todayStr()) {
  if (!isPeriodStr(anchor)) return null;
  const created = isDateStr(rec?.createdAt) ? rec.createdAt.slice(0, 7) : today.slice(0, 7);
  if (anchor >= created) return null;
  return 'Guardado. Ojo: los meses anteriores a darlo de alta no se contarán como vencidos.';
}
export const isLastDayRecurring = rec =>
  rec?.lastDay === true || rec?.last_day === true ||
  ['last', 'ultimo', 'último', 'fin'].includes(normalizeText(rec?.day).trim());
export function recurringDueDate(rec, period) {
  const [y, m] = periodParts(period);
  // «Último día del mes» explícito (lastDay): 28/29 feb, 30 abr, 31 ene…
  // Sin él, el día 31 se sigue capando al último día real, como siempre.
  const wanted = isLastDayRecurring(rec) ? 31
    : Number.isFinite(rec.day) ? Math.min(31, Math.max(1, Math.round(rec.day))) : 1;
  const day = isLastDayRecurring(rec) ? daysInMonth(y, m)
    : Math.min(wanted, daysInMonth(y, m));
  const due = `${period}-${String(day).padStart(2, '0')}`;
  // «Último pago» el 30 con día 31: el pago de ese mes cae el 30, no se pierde.
  if (isDateStr(rec.endDate) && rec.endDate.slice(0, 7) === period && due > rec.endDate) return rec.endDate;
  return due;
}
export const isSkippedPeriod = (rec, period) =>
  Array.isArray(rec?.skippedPeriods) && rec.skippedPeriods.includes(period);
export function recurringStatus(st, rec, period, today = todayStr()) {
  if (rec.paidPeriods?.[period]) return 'pagado';
  if (!isRecurringPeriod(rec, period)) return 'no-toca';
  if (isPeriodStr(rec.anchorPeriod) && period < rec.anchorPeriod) return 'no-toca';
  if (isDateStr(rec.endDate) && period > rec.endDate.slice(0, 7)) return 'no-toca';
  if (isSkippedPeriod(rec, period)) return 'omitido';
  const due = recurringDueDate(rec, period);
  if (due < today) return 'vencido';
  if (due === today) return 'hoy';
  return 'pendiente';
}
// amountCentsOverride: apuntar ese mes con otro importe (la factura vino
// distinta) sin cambiar el importe habitual del pago fijo.
export function payRecurringImpl(st, recId, period, amountCentsOverride = null) {
  const rec = st.recurring.find(r => r.id === recId);
  if (!rec) throw new Error('Pago no encontrado');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period) || period.startsWith('0000')) throw new Error('Periodo no válido');
  const dueCheck = recurringDueDate(rec, period);
  const amountCents = amountCentsOverride ?? rec.amountCents;
  if (!Number.isInteger(amountCents) || amountCents < 0 || amountCents > LIMITS.MAX_CENTS) throw new Error('Importe del pago no válido');
  const kind = paymentKind(rec.kind); // antes de tocar nada: tipo raro, no se apunta
  if (!isRecurringPeriod(rec, period)) throw new Error('Ese periodo no toca: este pago no es mensual.');
  if (isPeriodStr(rec.anchorPeriod) && period < rec.anchorPeriod) throw new Error('Ese periodo es anterior al primer pago.');
  if (!st.accounts.some(a => a.id === rec.accountId)) throw new Error('La cuenta del pago ya no existe.');
  // El mes de creación sí se puede apuntar a mano aunque el vencimiento
  // caiga antes de darlo de alta (el coche del día 5 creado el día 10 ya
  // salió del banco); meses anteriores a la creación, no.
  if (isDateStr(rec.createdAt) && period < rec.createdAt.slice(0, 7)) throw new Error('Ese periodo es anterior a la creación del pago.');
  if (isDateStr(rec.endDate) && dueCheck > rec.endDate) throw new Error('Ese periodo es posterior al último pago.');
  rec.paidPeriods = rec.paidPeriods || {};
  if (rec.paidPeriods[period]) throw new Error('Este pago ya está apuntado en ese mes.');
  // Fijar el ancla al apuntar: editar luego la creación no mueve el ciclo.
  if (normalizeEveryMonths(rec.everyMonths) > 1 && !isPeriodStr(rec.anchorPeriod))
    rec.anchorPeriod = anchorPeriodOf(rec) || period;
  const m = {
    id: uid(), date: recurringDueDate(rec, period), kind,
    amountCents, accountId: rec.accountId, category: rec.category || 'Otros',
    note: rec.name, link: { type: 'recurring', id: rec.id, period },
  };
  st.movements.push(m);
  rec.paidPeriods[period] = m.id;
  if (Array.isArray(rec.skippedPeriods))
    rec.skippedPeriods = rec.skippedPeriods.filter(p => p !== period);
  return m;
}
// Omitir un mes (v11 Fase 2.4): ese periodo no vence ni descuenta de la
// previsión, sin apagar el pago. Campo opcional skippedPeriods; el
// deshacer de la UI restaura la foto anterior, como el resto.
export function skipRecurringImpl(st, recId, period) {
  const rec = st.recurring.find(r => r.id === recId);
  if (!rec) throw new Error('Pago no encontrado');
  if (!isPeriodStr(period) || period.startsWith('0000')) throw new Error('Periodo no válido');
  if (rec.paidPeriods?.[period]) throw new Error('Ese mes ya está apuntado: desapúntalo antes de omitirlo.');
  if (!isRecurringPeriod(rec, period)) throw new Error('Ese periodo no toca: este pago no es mensual.');
  rec.skippedPeriods = [...new Set([...(Array.isArray(rec.skippedPeriods)
    ? rec.skippedPeriods : []), period])].sort();
  return rec;
}
export function unskipRecurringImpl(st, recId, period) {
  const rec = st.recurring.find(r => r.id === recId);
  if (!rec || !Array.isArray(rec.skippedPeriods)) return rec || null;
  rec.skippedPeriods = rec.skippedPeriods.filter(p => p !== period);
  return rec;
}
export function unpayRecurringImpl(st, recId, period) {
  const rec = st.recurring.find(r => r.id === recId);
  const mid = rec?.paidPeriods?.[period];
  if (!mid) return;
  st.movements = st.movements.filter(m => m.id !== mid);
  delete rec.paidPeriods[period];
  scrubMovementRefsImpl(st, [mid]);
}
export function payScheduledImpl(st, id) {
  const p = st.scheduled.find(x => x.id === id);
  if (!p) throw new Error('Pago no encontrado');
  if (p.paidMovementId) throw new Error('Este pago ya está apuntado.');
  if (!isDateStr(p.date)) throw new Error('Fecha del pago no válida');
  if (!Number.isInteger(p.amountCents) || p.amountCents < 0 || p.amountCents > LIMITS.MAX_CENTS) throw new Error('Importe del pago no válido');
  if (!st.accounts.some(a => a.id === p.accountId)) throw new Error('La cuenta del pago ya no existe.');
  const m = {
    id: uid(), date: p.date, kind: paymentKind(p.kind), amountCents: p.amountCents,
    accountId: p.accountId, category: p.category || 'Otros', note: p.name,
    link: { type: 'scheduled', id: p.id },
  };
  st.movements.push(m);
  p.paidMovementId = m.id;
  return m;
}
// Borrar un pago (v273): los movimientos quedan sueltos, sin enlace
// colgando que al recargar cambiara «Puedes gastar» solo.
export function deletePaymentImpl(st, type, id) {
  if (type === 'recurring') st.recurring = st.recurring.filter(r => r.id !== id);
  else if (type === 'scheduled') st.scheduled = st.scheduled.filter(p => p.id !== id);
  else return;
  for (const m of st.movements)
    if (m.link?.type === type && String(m.link.id) === String(id)) m.link = null;
}
export function unpayScheduledImpl(st, id) {
  const p = st.scheduled.find(x => x.id === id);
  if (!p?.paidMovementId) return;
  const mid = p.paidMovementId;
  st.movements = st.movements.filter(m => m.id !== mid);
  p.paidMovementId = null;
  scrubMovementRefsImpl(st, [mid]);
}
// Pagos pendientes con vencimiento <= una fecha (incluye vencidos y hoy).
// pendingPayments es el caso «hasta fin de mes» de siempre; el horizonte
// de «puedes gastar» (Fase 2.1) pide unos días más con paymentsUntil.
export function paymentsUntil(st, today = todayStr(), until = null) {
  const out = [];
  const [y, m] = today.split('-').map(Number);
  const current = today.slice(0, 7);
  const monthEnd = `${current}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
  const limit = isDateStr(until) ? until : monthEnd;
  for (const rec of st.recurring) {
    // Vencidos desde recurringStartPeriod (ventana acotada a 50 años) y
    // saltando de ciclo en ciclo: un trimestral de 2010 no recorre 600 meses.
    const every = normalizeEveryMonths(rec.everyMonths);
    for (let period = recurringStartPeriod(rec, today);
         periodIndex(period) <= periodIndex(limit.slice(0, 7)); period = addPeriods(period, every)) {
      if (rec.paidPeriods?.[period] || isSkippedPeriod(rec, period)) continue;
      const due = recurringDueDate(rec, period);
      if (isDateStr(rec.createdAt) && due < rec.createdAt) continue; // creado tras vencer: apuntable en Finanzas, no vencido ni en previsión
      if (isPeriodStr(rec.anchorPeriod) && period < rec.anchorPeriod) continue;
      if (rec.endDate && due > rec.endDate) continue;
      if (due > limit) continue;
      const status = due < today ? 'vencido' : due === today ? 'hoy' : 'pendiente';
      out.push({ type: 'recurring', id: rec.id, period, name: rec.name, amountCents: rec.amountCents, date: due, status, kind: rec.kind || 'gasto' });
    }
  }
  for (const p of st.scheduled) {
    if (p.paidMovementId || !isDateStr(p.date)) continue;
    if (p.date <= limit) out.push({ type: 'scheduled', id: p.id, name: p.name, amountCents: p.amountCents, date: p.date, status: p.date < today ? 'vencido' : p.date === today ? 'hoy' : 'pendiente', kind: p.kind || 'gasto' });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
export function pendingPayments(st, today = todayStr()) {
  const [y, m] = today.split('-').map(Number);
  const monthEnd = `${today.slice(0, 7)}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
  return paymentsUntil(st, today, monthEnd);
}
// Pagos vencidos agrupados por fecha de vencimiento, para el punto
// discreto del calendario. Solo vencidos de verdad (fecha pasada y sin
// apuntar): un pago futuro o de hoy no marca el día, y uno apuntado
// desaparece del mapa. Reutiliza pendingPayments, que ya respeta el
// alta, el ancla, el fin y los periodos pagados.
export function overduePaymentsByDate(st, today = todayStr()) {
  const byDate = new Map();
  for (const p of pendingPayments(st, today)) {
    if (p.status !== 'vencido') continue;
    const rows = byDate.get(p.date) || [];
    rows.push(p);
    byDate.set(p.date, rows);
  }
  return byDate;
}
// Todos los pagos de un mes (apuntados y por apuntar), para la pestaña de
// Finanzas: un fijo solo aparece en los meses que le tocan, salvo que ya
// esté apuntado en ese mes (dato antiguo fuera de ciclo: se muestra igual).
export function allPaymentsForMonth(st, period, today = todayStr()) {
  if (!isPeriodStr(period) || period.startsWith('0000')) return [];
  const out = [];
  const movements = Array.isArray(st.movements) ? st.movements : [];
  for (const rec of (Array.isArray(st.recurring) ? st.recurring : [])) {
    if (!rec || typeof rec !== 'object') continue;
    const due = recurringDueDate(rec, period);
    const paid = !!rec.paidPeriods?.[period];
    if (!paid && !isRecurringPeriod(rec, period)) continue;
    if (!paid && isPeriodStr(rec.anchorPeriod) && period < rec.anchorPeriod) continue;
    if (!paid && isDateStr(rec.createdAt) && period < rec.createdAt.slice(0, 7)) continue;
    if (!paid && isDateStr(rec.endDate) && due > rec.endDate) continue;
    // Vencimiento anterior al alta en el mismo mes: apuntable a mano, pero
    // no vencido (la previsión tampoco lo descuenta).
    const status = !paid && !isSkippedPeriod(rec, period) && isDateStr(rec.createdAt) && due < rec.createdAt ? 'anterior-alta' : recurringStatus(st, rec, period, today);
    const paidMov = paid ? movements.find(mv => mv?.id === rec.paidPeriods[period]) : null;
    out.push({ type: 'recurring', id: rec.id, period, name: rec.name, amountCents: paidMov ? paidMov.amountCents : rec.amountCents, date: isDateStr(paidMov?.date) ? paidMov.date : due, kind: rec.kind || 'gasto', status });
  }
  for (const p of (Array.isArray(st.scheduled) ? st.scheduled : [])) {
    if (!p || typeof p !== 'object') continue;
    const paidMov = p.paidMovementId ? movements.find(mv => mv?.id === p.paidMovementId) : null;
    // Fila sin fecha: manda la del movimiento apuntado; sin ninguna, no
    // pertenece a ningún mes y se salta sin lanzar.
    const ownDate = isDateStr(p.date) ? p.date : null;
    const date = isDateStr(paidMov?.date) ? paidMov.date : ownDate;
    if (!date || monthKey(ownDate || date) !== period) continue;
    out.push({ type: 'scheduled', id: p.id, name: p.name, amountCents: paidMov ? paidMov.amountCents : p.amountCents, date, kind: p.kind || 'gasto', status: p.paidMovementId ? 'pagado' : date < today ? 'vencido' : date === today ? 'hoy' : 'pendiente' });
  }
  return out.sort((a, b) => String(a.date || '').localeCompare(String(b.date || '')));
}

// Calendario de vencimientos: pagos (fijos y fecha exacta) entre dos fechas,
// apuntados o no, con su estado. Para ver de un vistazo qué viene.
export function paymentCalendar(st, from, to, today = todayStr()) {
  if (!isDateStr(from) || !isDateStr(to) || to < from) return [];
  const out = [];
  let period = from.slice(0, 7);
  const last = to.slice(0, 7);
  for (let guard = 0; guard < 240 && periodIndex(period) <= periodIndex(last); guard++) {
    for (const p of allPaymentsForMonth(st, period, today))
      if (p.date >= from && p.date <= to) out.push(p);
    period = addPeriods(period, 1);
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'es'));
}
// Filtros rápidos de Finanzas (puros, sin estado de UI): periodo o rango,
// cuenta, categoría, tipo y solo pendientes. «Pendientes» no son
// movimientos: son pagos por apuntar y bote por cobrar del rango, que se
// devuelven aparte para pintarlos sin mezclarlos con lo ya apuntado.
export function filterMovements(st, { period = null, from = null, to = null,
    accountId = null, category = null, kind = null, pendingOnly = false,
    today = todayStr() } = {}) {
  const lo = from || (period ? `${period}-01` : null);
  const hi = to || (period ? `${period}-${String(daysInMonth(...periodParts(period))).padStart(2, '0')}` : null);
  const inRange = d => (!lo || d >= lo) && (!hi || d <= hi);
  const movements = pendingOnly ? [] : (st.movements || [])
    .filter(m => inRange(m.date)
      && (!accountId || String(m.accountId) === String(accountId))
      && (!category || normalizeText(m.category || 'Otros') === normalizeText(category))
      && (!kind || m.kind === kind))
    .sort((a, b) => b.date.localeCompare(a.date));
  let pending = [];
  if (pendingOnly) {
    // Sin rango («Todo»): vencidos de los últimos 5 años y futuro solo
    // hasta fin de mes; antes excluía vencidos y listaba un año futuro.
    const calFrom = lo || addDays(today, -1826);
    const calTo = hi && hi <= '9999-12-31' ? hi
      : `${today.slice(0, 7)}-${String(daysInMonth(...today.slice(0, 7).split('-').map(Number))).padStart(2, '0')}`;
    pending = paymentCalendar(st, calFrom, calTo, today)
      .filter(p => p.status !== 'pagado' && p.status !== 'omitido'
        && (!kind || (p.kind || 'gasto') === kind)
        && (!category || normalizeText(
          (p.type === 'recurring' ? st.recurring.find(r => r.id === p.id)
            : st.scheduled.find(x => x.id === p.id))?.category || 'Otros')
          === normalizeText(category))
        && (!accountId || String(
          (p.type === 'recurring' ? st.recurring.find(r => r.id === p.id)
            : st.scheduled.find(x => x.id === p.id))?.accountId) === String(accountId)));
    const botePendiente = (!kind || kind === 'ingreso') && !accountId
      && (!category || normalizeText(category) === 'bote')
      ? (st.bote || []).filter(b => b.status === 'pendiente' && inRange(b.date)) // importe aún desconocido (0) también es pendiente
          .map(b => ({ type: 'bote', id: b.id, name: 'Bote pendiente de cobrar',
            amountCents: b.amountCents, date: b.date, status: 'pendiente', kind: 'ingreso' }))
      : [];
    pending = [...pending, ...botePendiente].sort((a, b) => a.date.localeCompare(b.date));
  }
  return { movements, pending };
}
const fmtPeriod = (y, m) => `${y < 0 ? '-' + String(-y).padStart(4, '0') : String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}`;
export const prevPeriod = period => {
  const parts = period.split('-').map(Number);
  let y = period.startsWith('-') ? -parts[1] : parts[0];
  let m = period.startsWith('-') ? parts[2] : parts[1];
  m--; if (m === 0) { m = 12; y--; }
  return fmtPeriod(y, m);
};
export const nextPeriod = period => {
  const parts = period.split('-').map(Number);
  let y = period.startsWith('-') ? -parts[1] : parts[0];
  let m = period.startsWith('-') ? parts[2] : parts[1];
  m++; if (m === 13) { m = 1; y++; }
  return fmtPeriod(y, m);
};
