// Áine — modelo de datos y reglas de negocio (sin DOM, testeable en Node).
export const HOLIDAYS_2027 = {
  '2027-01-01': 'Año Nuevo', '2027-01-06': 'Epifanía del Señor',
  '2027-03-19': 'San José', '2027-03-26': 'Viernes Santo',
  '2027-03-29': 'Lunes de Pascua', '2027-05-01': 'Fiesta del Trabajo',
  '2027-10-09': 'Día de la Comunidad Valenciana', '2027-10-12': 'Fiesta Nacional Española',
  '2027-11-01': 'Día de Todos los Santos', '2027-11-15': 'Fiestas de Benidorm',
  '2027-11-16': 'Fiestas de Benidorm', '2027-12-06': 'Día de la Constitución',
  '2027-12-08': 'Inmaculada Concepción', '2027-12-25': 'Natividad del Señor',
};
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
export const todayStr = (d = new Date()) => {
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
export const isDateStr = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s + 'T12:00:00')) &&
  todayStr(new Date(s + 'T12:00:00')) === s;
export const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return todayStr(d); };
export const monthKey = s => s.slice(0, 7);
export const daysInMonth = (y, m) => new Date(y, m, 0).getDate();
export const fmtEUR = cents => new Intl.NumberFormat('es-ES', {
  style: 'currency', currency: 'EUR', minimumFractionDigits: 2, useGrouping: 'always',
}).format((cents || 0) / 100);
export const fmtEURCell = cents => {
  const v = (Number.isFinite(cents) ? cents : 0) / 100;
  const txt = Number.isInteger(v)
    ? new Intl.NumberFormat('es-ES', { useGrouping: 'always' }).format(v)
    : new Intl.NumberFormat('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' }).format(v).replace(/0$/, '');
  return txt + ' €';
};
export const parseEUR = text => {
  if (typeof text === 'number') return Number.isFinite(text) ? Math.round(text * 100) : null;
  const t = String(text ?? '').trim().replace(/[€\s]/g, '');
  if (!t) return null;
  // Gramática es-ES: miles con punto en grupos de 3, decimales tras coma (1-2).
  // Sin coma, un punto con 1-2 decimales es decimal; con 3 dígitos es miles.
  const m = t.match(/^(-?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/) ||
            t.match(/^(-?)(\d+)\.(\d{1,2})$/);
  if (!m) return null;
  const euros = Number(m[2].replace(/\./g, ''));
  const cents = euros * 100 + Number((m[3] || '0').padEnd(2, '0'));
  const signed = m[1] === '-' ? -cents : cents;
  return Number.isSafeInteger(signed) && Math.abs(signed) <= 99999999999 ? signed : null;
};
export const isTimeStr = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const normalizeText = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function emptyState() {
  return {
    version: 1, onboarded: false,
    accounts: [
      { id: 'efectivo', name: 'Efectivo', type: 'efectivo', openingCents: 0, openingDate: null, confirmed: false },
      { id: 'banco', name: 'Banco', type: 'banco', openingCents: 0, openingDate: null, confirmed: false },
    ],
    movements: [], bote: [], shifts: [], recurring: [], scheduled: [], hora: [],
    categories: ['Nómina', 'Bote', 'Transporte', 'Salud', 'Comida', 'Ocio', 'Casa', 'Otros'],
    settings: { workdayMinutes: 480, vacationDays: 49, theme: 'dark', vibration: true, boteIncome: true, salaryCents: null },
  };
}
export const cashAccount = st => st.accounts.find(a => a.type === 'efectivo') || st.accounts[0];
export const bankAccount = st => st.accounts.find(a => a.type === 'banco') || st.accounts[1] || st.accounts[0];

export function accountBalance(st, account) {
  let total = account.openingCents || 0;
  for (const m of st.movements) {
    if (m.accountId !== account.id) continue;
    if (account.openingDate && m.date < account.openingDate) continue;
    if (account.openingDate && m.date === account.openingDate && account.openingCutoffIds?.includes(m.id)) continue;
    total += m.kind === 'ingreso' ? m.amountCents : -m.amountCents;
  }
  return total;
}
export const totalBalance = st => st.accounts.reduce((s, a) => s + accountBalance(st, a), 0);

export function adjustAccount(st, accountId, desiredCents, date = todayStr()) {
  const a = st.accounts.find(x => x.id === accountId);
  if (!a) throw new Error('Cuenta no encontrada');
  a.openingCents = desiredCents;
  a.openingDate = date;
  // Corte del mismo día: lo ya apuntado está reflejado en el saldo real; lo nuevo contará.
  a.openingCutoffIds = st.movements.filter(m => m.accountId === a.id && m.date === date).map(m => m.id);
  a.confirmed = true;
  return a;
}

// --- Bote: cobrado entra en Efectivo una sola vez; día con bote = trabajado ---
export function upsertBote(st, { date, amountCents, status = 'cobrado', note = '' }, { historical = false } = {}) {
  if (!isDateStr(date)) throw new Error('Fecha no válida');
  if (!Number.isInteger(amountCents) || amountCents < 0) throw new Error('Importe no válido');
  let entry = st.bote.find(b => b.date === date);
  const wasPending = entry?.status === 'pendiente';
  if (!entry) { entry = { id: uid(), date, movementId: null }; st.bote.push(entry); }
  entry.amountCents = amountCents; entry.status = status; entry.note = note;
  if (historical && !wasPending) entry.historical = true;
  const cash = cashAccount(st);
  if (status === 'cobrado' && amountCents > 0 && cash && st.settings.boteIncome !== false) {
    if (entry.movementId) {
      const m = st.movements.find(x => x.id === entry.movementId);
      if (m) { m.amountCents = amountCents; m.date = date; }
      else entry.movementId = null;
    }
    // No crear dinero fantasma al editar histórico sin movimiento; sí al cobrar uno pendiente o apuntar uno nuevo.
    if (!entry.movementId && !entry.historical && (!historical || wasPending)) {
      const m = { id: uid(), date, kind: 'ingreso', amountCents, accountId: cash.id, category: 'Bote', note: 'Bote', link: { type: 'bote', id: entry.id } };
      st.movements.push(m); entry.movementId = m.id;
    }
  } else if (entry.movementId) {
    st.movements = st.movements.filter(m => m.id !== entry.movementId);
    entry.movementId = null;
  }
  ensureWorkedMark(st, date);
  return entry;
}
export function deleteBote(st, date) {
  const entry = st.bote.find(b => b.date === date);
  if (!entry) return;
  if (entry.movementId) st.movements = st.movements.filter(m => m.id !== entry.movementId);
  st.bote = st.bote.filter(b => b.date !== date);
  const sh = st.shifts.find(s => s.date === date);
  if (sh?.auto) st.shifts = st.shifts.filter(s => s.date !== date);
  else if (sh?.convertedFromPrevisto) { sh.type = 'previsto'; sh.convertedFromPrevisto = false; }
}
export function ensureWorkedMark(st, date) {
  const sh = st.shifts.find(s => s.date === date);
  if (!sh) st.shifts.push({ id: uid(), date, type: 'trabajado', start: null, end: null, note: '', auto: true });
  else if (sh.type !== 'trabajado') {
    if (sh.type === 'previsto') sh.convertedFromPrevisto = true;
    sh.type = 'trabajado'; sh.auto = false;
  }
}

// --- Turnos y bolsa ---
export function shiftMinutes(sh) {
  if (!isTimeStr(sh?.start) || !isTimeStr(sh?.end) || sh.start === sh.end) return 0;
  const [h1, m1] = sh.start.split(':').map(Number), [h2, m2] = sh.end.split(':').map(Number);
  let mins = (h2 * 60 + m2) - (h1 * 60 + m1);
  if (mins < 0) mins += 1440; // cruza medianoche
  return mins;
}
export function shiftImpact(st, sh) {
  if (!sh || sh.type !== 'trabajado' || !sh.start) return 0;
  return shiftMinutes(sh) - (st.settings.workdayMinutes || 480);
}
export function hoursBankMinutes(st) {
  let total = st.hora.reduce((s, h) => s + (h.minutes || 0), 0);
  for (const sh of st.shifts) total += shiftImpact(st, sh);
  return total;
}
export const fmtHours = mins => {
  const sign = mins < 0 ? '−' : mins > 0 ? '+' : '';
  const abs = Math.round(Math.abs(mins)), h = Math.floor(abs / 60), m = abs % 60;
  return `${sign}${h}${m ? ':' + String(m).padStart(2, '0') : ''} h`;
};

// --- Pagos ---
export function recurringDueDate(rec, period) {
  const [y, m] = period.split('-').map(Number);
  const day = Math.min(rec.day, daysInMonth(y, m));
  return `${period}-${String(day).padStart(2, '0')}`;
}
export function recurringStatus(st, rec, period, today = todayStr()) {
  if (rec.paidPeriods?.[period]) return 'pagado';
  const due = recurringDueDate(rec, period);
  if (due < today) return 'vencido';
  if (due === today) return 'hoy';
  return 'pendiente';
}
export function payRecurring(st, recId, period) {
  const rec = st.recurring.find(r => r.id === recId);
  if (!rec) throw new Error('Pago no encontrado');
  rec.paidPeriods = rec.paidPeriods || {};
  if (rec.paidPeriods[period]) throw new Error('Este pago ya está apuntado en ese mes.');
  const m = {
    id: uid(), date: recurringDueDate(rec, period), kind: rec.kind || 'gasto',
    amountCents: rec.amountCents, accountId: rec.accountId, category: rec.category || 'Otros',
    note: rec.name, link: { type: 'recurring', id: rec.id, period },
  };
  st.movements.push(m);
  rec.paidPeriods[period] = m.id;
  return m;
}
export function unpayRecurring(st, recId, period) {
  const rec = st.recurring.find(r => r.id === recId);
  const mid = rec?.paidPeriods?.[period];
  if (!mid) return;
  st.movements = st.movements.filter(m => m.id !== mid);
  delete rec.paidPeriods[period];
}
export function payScheduled(st, id) {
  const p = st.scheduled.find(x => x.id === id);
  if (!p) throw new Error('Pago no encontrado');
  if (p.paidMovementId) throw new Error('Este pago ya está apuntado.');
  const m = {
    id: uid(), date: p.date, kind: p.kind || 'gasto', amountCents: p.amountCents,
    accountId: p.accountId, category: p.category || 'Otros', note: p.name,
    link: { type: 'scheduled', id: p.id },
  };
  st.movements.push(m);
  p.paidMovementId = m.id;
  return m;
}
export function unpayScheduled(st, id) {
  const p = st.scheduled.find(x => x.id === id);
  if (!p?.paidMovementId) return;
  st.movements = st.movements.filter(m => m.id !== p.paidMovementId);
  p.paidMovementId = null;
}
// Pagos pendientes con vencimiento <= fin de mes (incluye vencidos y hoy).
export function pendingPayments(st, today = todayStr()) {
  const out = [];
  const [y, m] = today.split('-').map(Number);
  const monthEnd = `${today.slice(0, 7)}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
  for (const rec of st.recurring) {
    // Todos los periodos desde la creación (tope 10 años) para no olvidar vencidos viejos.
    let periods;
    if (isDateStr(rec.createdAt)) {
      periods = [];
      for (let per = rec.createdAt.slice(0, 7), i = 0; per <= today.slice(0, 7) && i < 120; per = nextPeriod(per), i++) periods.push(per);
    } else periods = [prevPeriod(today.slice(0, 7)), today.slice(0, 7)];
    for (const period of periods) {
      if (isDateStr(rec.createdAt) && recurringDueDate(rec, period) < rec.createdAt) continue;
      if (rec.endDate && recurringDueDate(rec, period) > rec.endDate) continue;
      const status = recurringStatus(st, rec, period, today);
      if (status === 'pagado') continue;
      const due = recurringDueDate(rec, period);
      if (due <= monthEnd) out.push({ type: 'recurring', id: rec.id, period, name: rec.name, amountCents: rec.amountCents, date: due, status, kind: rec.kind || 'gasto' });
    }
  }
  for (const p of st.scheduled) {
    if (p.paidMovementId) continue;
    if (p.date <= monthEnd) out.push({ type: 'scheduled', id: p.id, name: p.name, amountCents: p.amountCents, date: p.date, status: p.date < today ? 'vencido' : p.date === today ? 'hoy' : 'pendiente', kind: p.kind || 'gasto' });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date));
}
export const prevPeriod = period => {
  let [y, m] = period.split('-').map(Number);
  m--; if (m === 0) { m = 12; y--; }
  return `${y}-${String(m).padStart(2, '0')}`;
};
export const nextPeriod = period => {
  let [y, m] = period.split('-').map(Number);
  m++; if (m === 13) { m = 1; y++; }
  return `${y}-${String(m).padStart(2, '0')}`;
};

// --- Resúmenes ---
export function boteInRange(st, from, to) {
  const rows = st.bote.filter(b => b.date >= from && b.date <= to && b.status !== 'pendiente' && b.amountCents > 0);
  return { totalCents: rows.reduce((s, b) => s + b.amountCents, 0), days: rows.length, rows };
}
export function monthSummary(st, period) {
  const [y, m] = period.split('-').map(Number);
  const from = `${period}-01`, to = `${period}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
  let entra = 0, sale = 0;
  for (const mv of st.movements) {
    if (mv.date < from || mv.date > to) continue;
    if (mv.link?.type === 'transfer') continue; // mover entre cuentas no es entra ni sale
    if (mv.kind === 'ingreso') entra += mv.amountCents; else sale += mv.amountCents;
  }
  // Bote histórico sin movimiento enlazado también es ingreso del mes (una sola vez).
  if (st.settings.boteIncome) {
    for (const b of st.bote) {
      if (b.date >= from && b.date <= to && b.status !== 'pendiente' && !b.movementId) entra += b.amountCents;
    }
  }
  return { entra, sale, queda: entra - sale, bote: boteInRange(st, from, to) };
}
export function forecast(st, today = todayStr()) {
  const total = totalBalance(st);
  const pending = pendingPayments(st, today).filter(p => p.kind === 'gasto');
  const pendingCents = pending.reduce((s, p) => s + p.amountCents, 0);
  const puedesGastar = total - pendingCents;
  const [y, m, d] = today.split('-').map(Number);
  const dim = daysInMonth(y, m);
  const daysLeft = dim - d + 1; // incluyendo hoy
  // Ritmo de bote por día trabajado del mes y turnos previstos restantes.
  const monthBote = boteInRange(st, `${today.slice(0, 7)}-01`, today);
  const avgPerDay = monthBote.days ? monthBote.totalCents / monthBote.days : 0;
  const plannedLeft = st.shifts.filter(s => s.type === 'previsto' && s.date >= today && monthKey(s.date) === today.slice(0, 7)).length;
  const projectedBote = Math.round(avgPerDay * plannedLeft);
  return { total, pending, pendingCents, puedesGastar, perDay: Math.trunc(puedesGastar / daysLeft), daysLeft, projectedBote, cierre: puedesGastar + projectedBote };
}
export function sameSpanComparison(st, today = todayStr()) {
  const prev = prevPeriod(today.slice(0, 7));
  const [py, pm] = prev.split('-').map(Number);
  // Mismo tramo justo: si el mes anterior es más corto, capar también el actual.
  const day = Math.min(Number(today.slice(8, 10)), daysInMonth(py, pm));
  const cur = boteInRange(st, `${today.slice(0, 7)}-01`, `${today.slice(0, 7)}-${String(day).padStart(2, '0')}`);
  const prevTo = `${prev}-${String(day).padStart(2, '0')}`;
  const prevSpan = boteInRange(st, `${prev}-01`, prevTo);
  const pct = prevSpan.totalCents ? Math.round((cur.totalCents - prevSpan.totalCents) / prevSpan.totalCents * 100) : null;
  return { cur, prevSpan, pct, day };
}
export function yearStats(st, year) {
  const rows = st.bote.filter(b => b.date.startsWith(`${year}-`) && b.status !== 'pendiente' && b.amountCents > 0);
  const totalCents = rows.reduce((s, b) => s + b.amountCents, 0);
  const best = rows.reduce((a, b) => (!a || b.amountCents > a.amountCents ? b : a), null);
  const byWeekday = Array.from({ length: 7 }, () => ({ total: 0, days: 0 }));
  for (const b of rows) {
    const wd = new Date(b.date + 'T12:00:00').getDay();
    byWeekday[wd].total += b.amountCents; byWeekday[wd].days++;
  }
  let bestWeekday = null;
  byWeekday.forEach((w, i) => {
    if (w.days && (!bestWeekday || w.total / w.days > bestWeekday.avg)) bestWeekday = { weekday: i, avg: w.total / w.days, days: w.days };
  });
  const months = Array.from({ length: 12 }, (_, i) => {
    const period = `${year}-${String(i + 1).padStart(2, '0')}`;
    return { period, ...boteInRange(st, `${period}-01`, `${period}-${String(daysInMonth(year, i + 1)).padStart(2, '0')}`) };
  });
  return { totalCents, days: rows.length, avgCents: rows.length ? totalCents / rows.length : 0, best, bestWeekday, months };
}

// --- Copia de seguridad: exportar / importar (acepta el formato de Muse y el propio) ---
export function exportBackup(st) {
  return JSON.stringify({ app: 'Áine', version: 1, exportedAt: new Date().toISOString(), data: st }, null, 2);
}
const centsOf = row => {
  for (const k of ['amountCents', 'amount_cents', 'cents']) if (Number.isFinite(row?.[k])) return Math.round(row[k]);
  for (const k of ['amountEuros', 'amount_euros', 'amount', 'importe']) if (Number.isFinite(row?.[k])) return Math.round(row[k] * 100);
  return 0;
};
const pick = (obj, keys) => { for (const k of keys) if (Array.isArray(obj?.[k])) return obj[k]; return []; };

export function importBackup(jsonText) {
  let parsed;
  try { parsed = JSON.parse(jsonText); } catch { throw new Error('El archivo no es un JSON válido.'); }
  const src = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
  if (!src || typeof src !== 'object' || Array.isArray(src)) throw new Error('La copia no tiene datos reconocibles.');
  const KNOWN = ['accounts','cuentas','movements','money_movements','movimientos','bote','bote_entries','tips','shifts','turnos','recurring','recurring_payments','scheduled','scheduled_payments','hora','hora_movements','categories','categorias','settings'];
  if (!KNOWN.some(k => k in src)) throw new Error('La copia no parece de Áine ni de Argent: no se ha importado nada.');
  const st = emptyState();
  const str = v => typeof v === 'string' ? v : '';
  const intOr = (v, d) => Number.isFinite(v) ? Math.round(v) : d;
  const kindOf = v => normalizeText(v) === 'ingreso' ? 'ingreso' : 'gasto';
  // IDs únicos: regenerar duplicados y remapear referencias por colección.
  const dedupe = rows => {
    const seen = new Set(), remap = new Map();
    for (const r of rows) {
      if (seen.has(r.id)) { const old = r.id; r.id = uid(); if (!remap.has(old)) remap.set(old, r.id); }
      seen.add(r.id);
    }
    return remap;
  };
  const accounts = pick(src, ['accounts', 'cuentas']);
  if (accounts.length) {
    st.accounts = accounts.filter(a => a && typeof a === 'object').map((a, i) => ({
      id: String(a.id ?? uid()),
      name: str(a.name || a.nombre) || `Cuenta ${i + 1}`,
      type: ['efectivo','banco'].includes(normalizeText(a.type || a.tipo)) ? normalizeText(a.type || a.tipo)
        : (normalizeText(a.name || a.nombre).includes('efectivo') ? 'efectivo' : 'banco'),
      openingCents: intOr(a.openingCents ?? a.opening_cents ?? (Number.isFinite(a.openingEuros) ? a.openingEuros * 100 : undefined), 0),
      openingDate: isDateStr(a.openingDate || a.opening_date) ? (a.openingDate || a.opening_date) : null,
      openingCutoffIds: Array.isArray(a.openingCutoffIds) ? a.openingCutoffIds.map(String) : [],
      confirmed: a.confirmed !== false,
    }));
    dedupe(st.accounts);
    if (!st.accounts.some(a => a.type === 'efectivo')) st.accounts.unshift({ id: 'efectivo', name: 'Efectivo', type: 'efectivo', openingCents: 0, openingDate: null, openingCutoffIds: [], confirmed: false });
    if (!st.accounts.length) st.accounts = emptyState().accounts;
  }
  const accountId = raw => {
    const found = st.accounts.find(a => String(a.id) === String(raw));
    return found ? found.id : (bankAccount(st)?.id || st.accounts[0].id);
  };
  st.movements = pick(src, ['movements', 'money_movements', 'moneyMovements', 'movimientos'])
    .filter(m => m && isDateStr(m.date || m.fecha))
    .map(m => ({
      id: String(m.id ?? uid()), date: m.date || m.fecha,
      kind: kindOf(m.kind || m.tipo),
      amountCents: Math.abs(centsOf(m)), accountId: accountId(m.accountId ?? m.account_id),
      category: str(m.category || m.categoria) || 'Otros', note: str(m.note || m.nota || m.name),
      link: m.link && typeof m.link === 'object' ? m.link : null,
    }));
  dedupe(st.movements);
  const movementIds = new Set(st.movements.map(m => m.id));
  st.bote = pick(src, ['bote', 'bote_entries', 'boteEntries', 'tips'])
    .filter(b => b && isDateStr(b.date || b.fecha))
    .map(b => {
      const mid = b.movementId ?? b.movement_id;
      return {
        id: String(b.id ?? uid()), date: b.date || b.fecha, amountCents: Math.abs(centsOf(b)),
        status: normalizeText(b.status || b.estado) === 'pendiente' ? 'pendiente' : 'cobrado',
        note: str(b.note || b.nota), historical: !!b.historical,
        movementId: mid != null && movementIds.has(String(mid)) ? String(mid) : null,
      };
    });
  dedupe(st.bote);
  const seen = new Set();
  st.bote = st.bote.filter(b => (seen.has(b.date) ? false : seen.add(b.date)));
  // Reconstruir enlace bote↔movimiento desde link, como en pagos.
  for (const m of st.movements) {
    if (m.link?.type === 'bote') {
      const b = st.bote.find(x => x.id === String(m.link.id)) || st.bote.find(x => x.date === m.date);
      if (b && !b.movementId) b.movementId = m.id;
    }
  }
  const typeMap = { trabajado: 'trabajado', libre: 'libre', vacaciones: 'vacaciones', baja: 'baja', festivo: 'festivo', previsto: 'previsto', planned: 'previsto', worked: 'trabajado', off: 'libre', holiday: 'vacaciones' };
  st.shifts = pick(src, ['shifts', 'turnos', 'days', 'dias'])
    .filter(s2 => s2 && isDateStr(s2.date || s2.fecha))
    .map(s2 => ({
      id: String(s2.id ?? uid()), date: s2.date || s2.fecha,
      type: typeMap[normalizeText(s2.type || s2.tipo)] || 'trabajado',
      start: isTimeStr(s2.start || s2.inicio) ? (s2.start || s2.inicio) : null,
      end: isTimeStr(s2.end || s2.fin) ? (s2.end || s2.fin) : null,
      note: str(s2.note || s2.nota), auto: !!s2.auto,
      convertedFromPrevisto: !!s2.convertedFromPrevisto,
    }));
  dedupe(st.shifts);
  const seenShift = new Set();
  st.shifts = st.shifts.filter(s2 => (seenShift.has(s2.date) ? false : seenShift.add(s2.date)));
  for (const b of st.bote) if (b.amountCents > 0) ensureWorkedMark(st, b.date);
  st.recurring = pick(src, ['recurring', 'recurring_payments', 'recurringPayments', 'pagos_fijos'])
    .filter(r => r && typeof r === 'object')
    .map(r => {
      const pp = r.paidPeriods || r.paid_periods;
      const paidPeriods = {};
      if (pp && typeof pp === 'object') for (const [per, mid] of Object.entries(pp))
        if (/^\d{4}-\d{2}$/.test(per) && movementIds.has(String(mid))) paidPeriods[per] = String(mid);
      return {
        id: String(r.id ?? uid()), name: str(r.name || r.nombre) || 'Pago fijo',
        amountCents: Math.abs(centsOf(r)),
        day: Math.min(31, Math.max(1, intOr(r.day ?? r.dayOfMonth ?? r.day_of_month, 1))),
        kind: kindOf(r.kind || r.tipo),
        accountId: accountId(r.accountId ?? r.account_id), category: str(r.category || r.categoria) || 'Otros',
        createdAt: isDateStr(r.createdAt || r.created_at) ? (r.createdAt || r.created_at) : null,
        endDate: isDateStr(r.endDate || r.end_date) ? (r.endDate || r.end_date) : null,
        paidPeriods,
      };
    });
  dedupe(st.recurring);
  for (const m of st.movements) {
    if (m.link?.type === 'recurring' && m.link.period) {
      const rec = st.recurring.find(r => r.id === String(m.link.id));
      if (rec && !rec.paidPeriods[m.link.period]) rec.paidPeriods[m.link.period] = m.id;
    }
  }
  st.scheduled = pick(src, ['scheduled', 'scheduled_payments', 'scheduledPayments', 'pagos_programados'])
    .filter(p2 => p2 && isDateStr(p2.date || p2.fecha))
    .map(p2 => {
      const mid = p2.paidMovementId ?? p2.paid_movement_id;
      return {
        id: String(p2.id ?? uid()), name: str(p2.name || p2.nombre) || 'Pago',
        amountCents: Math.abs(centsOf(p2)), date: p2.date || p2.fecha,
        kind: kindOf(p2.kind || p2.tipo),
        accountId: accountId(p2.accountId ?? p2.account_id), category: str(p2.category || p2.categoria) || 'Otros',
        paidMovementId: mid != null && movementIds.has(String(mid)) ? String(mid) : null,
      };
    });
  dedupe(st.scheduled);
  for (const m of st.movements) {
    if (m.link?.type === 'scheduled') {
      const p2 = st.scheduled.find(x => x.id === String(m.link.id));
      if (p2 && !p2.paidMovementId) p2.paidMovementId = m.id;
    }
  }
  st.hora = pick(src, ['hora', 'hora_movements', 'horaMovements', 'bolsa'])
    .filter(h => h && isDateStr(h.date || h.fecha))
    .map(h => ({
      id: String(h.id ?? uid()), date: h.date || h.fecha,
      minutes: intOr(h.minutes ?? h.minutos ?? (Number.isFinite(h.hours || h.horas || h.movementHours) ? (h.hours || h.horas || h.movementHours) * 60 : undefined), 0),
      note: str(h.note || h.nota || h.concept),
    }));
  dedupe(st.hora);
  if ('categories' in src || 'categorias' in src) {
    const cats = pick(src, ['categories', 'categorias']);
    st.categories = cats.map(c => typeof c === 'string' ? c : str(c?.name)).filter(Boolean);
  }
  const s = src.settings && typeof src.settings === 'object' ? src.settings : {};
  st.settings = {
    workdayMinutes: Math.min(1440, Math.max(1, intOr(s.workdayMinutes ?? s.workday_minutes, 480))),
    vacationDays: Math.min(366, Math.max(0, intOr(s.vacationDays ?? s.vacation_days ?? s.vacationDaysYear, 49))),
    theme: ['dark','light','system'].includes(s.theme) ? s.theme : 'dark',
    vibration: s.vibration !== false,
    boteIncome: (s.boteIncome ?? s.bote_counts_as_income ?? true) !== false,
    salaryCents: Number.isFinite(s.salaryCents) ? Math.round(s.salaryCents) : null,
  };
  st.onboarded = src.onboarded !== false;
  return st;
}
// Normaliza un estado guardado (posiblemente antiguo o parcial) sin perder lo válido.
export function normalizeState(raw) {
  if (!raw || typeof raw !== 'object') return emptyState();
  try {
    const st = importBackup(JSON.stringify(raw));
    st.onboarded = raw.onboarded === true;
    return st;
  } catch { return emptyState(); }
}
