// Áine — modelo de datos y reglas de negocio (sin DOM, testeable en Node).
// Dinero siempre en céntimos enteros; textos y formatos es-ES.
export const SCHEMA_VERSION = 2;
// Perfil de partida de Adri: constante, no un dato que se reescriba en
// estados ya existentes (sus 49 días naturales se conservan tal cual).
export const PROFILE = Object.freeze({
  vacationDays: 49, vacationCountMode: 'naturales', workdayMinutes: 480,
  municipality: '', boteIncome: true,
});
export const LIMITS = Object.freeze({
  MAX_CENTS: 99999999999, // 999.999.999,99 €
  MAX_ROWS_PER_COLLECTION: 200000,
  MAX_NAME_CHARS: 80, MAX_TEXT_CHARS: 500,
  MAX_BREAK_MINUTES: 720, MAX_WORKDAY_MINUTES: 1440,
  MAX_VACATION_DAYS: 366, MAX_HORA_MINUTES: 5270400, // 10 años en minutos
  MAX_LOCAL_HOLIDAYS: 1000,
  MAX_PENDING_MONTHS: 600, // ventana de vencidos: 50 años, acotada
  MAX_REPEAT_WEEKS: 52,
  MAX_CATEGORIES: 200,
});
export const MAX_CENTS = LIMITS.MAX_CENTS;
export const uid = () => {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch { /* contexto sin crypto: cae al generador clásico */ }
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36) +
    Math.random().toString(36).slice(2, 6);
};

// --- Festivos: tablas oficiales por año y heurística estimada ---
// 2026: Decreto 100/2025, de 1 de julio, del Consell (DOGV núm. 10145,
// 7-7-2025, CVE DOGV-C-2025-24690), contrastado fecha a fecha.
// 2027: Decreto 42/2026, de 20 de marzo, del Consell (DOGV núm. 10329,
// 25-3-2026, CVE DOGV-C-2026-8641), contrastado fecha a fecha.
// Solo esos años son oficiales. Para años futuros sin DOGV publicado se
// usa una heurística marcada «estimado» en la UI: candidatos nacionales
// y valencianos, domingo perdido y máximo 12 (si sobra uno cae San Juan;
// si aun así sobra, la Inmaculada si cae en sábado). No se presenta como
// dato oficial: al publicarse el DOGV de un año, se añade su tabla aquí.
// Los 2 locales van aparte en settings.localHolidays, nunca aquí.
export const HOLIDAY_REGIONS = Object.freeze({
  'comunitat-valenciana': 'Comunitat Valenciana',
  nacionales: 'Solo nacionales',
});
export const holidayRegion = settings =>
  Object.hasOwn(HOLIDAY_REGIONS, settings?.region) ? settings.region : 'comunitat-valenciana';
const official = rows => Object.freeze(Object.fromEntries(rows));
export const HOLIDAYS_OFFICIAL = Object.freeze({
  2026: official([
    ['2026-01-01', 'Año Nuevo'], ['2026-01-06', 'Epifanía del Señor'],
    ['2026-03-19', 'San José'], ['2026-04-03', 'Viernes Santo'],
    ['2026-04-06', 'Lunes de Pascua'], ['2026-05-01', 'Fiesta del Trabajo'],
    ['2026-06-24', 'San Juan'], ['2026-08-15', 'Asunción de la Virgen'],
    ['2026-10-09', 'Día de la Comunidad Valenciana'],
    ['2026-10-12', 'Fiesta Nacional Española'],
    ['2026-12-08', 'Inmaculada Concepción'],
    ['2026-12-25', 'Natividad del Señor'],
  ]),
  2027: official([
    ['2027-01-01', 'Año Nuevo'], ['2027-01-06', 'Epifanía del Señor'],
    ['2027-03-19', 'San José'], ['2027-03-26', 'Viernes Santo'],
    ['2027-03-29', 'Lunes de Pascua'], ['2027-05-01', 'Fiesta del Trabajo'],
    ['2027-10-09', 'Día de la Comunidad Valenciana'],
    ['2027-10-12', 'Fiesta Nacional Española'],
    ['2027-11-01', 'Día de Todos los Santos'],
    ['2027-12-06', 'Día de la Constitución'],
    ['2027-12-08', 'Inmaculada Concepción'],
    ['2027-12-25', 'Natividad del Señor'],
  ]),
});
export const isHolidayYearOfficial = (year, settings = null) =>
  holidayRegion(settings) === 'comunitat-valenciana' && Object.hasOwn(HOLIDAYS_OFFICIAL, Number(year));
const easterSunday = year => { // cómputo gregoriano anónimo
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};
function holidaysByRule(year, region = 'comunitat-valenciana') {
  const y = String(year).padStart(4, '0');
  const easter = easterSunday(year);
  const shift = (date, n) => { const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + n);
    const q = x => String(x).padStart(2, '0');
    return `${d.getFullYear()}-${q(d.getMonth() + 1)}-${q(d.getDate())}`; };
  const national = [
    [`${y}-01-01`, 'Año Nuevo'], [`${y}-01-06`, 'Epifanía del Señor'],
    [shift(easter, -2), 'Viernes Santo'], [`${y}-05-01`, 'Fiesta del Trabajo'],
    [`${y}-08-15`, 'Asunción de la Virgen'],
    [`${y}-10-12`, 'Fiesta Nacional Española'],
    [`${y}-11-01`, 'Día de Todos los Santos'],
    [`${y}-12-06`, 'Día de la Constitución'],
    [`${y}-12-08`, 'Inmaculada Concepción'], [`${y}-12-25`, 'Natividad del Señor'],
  ];
  const candidates = (region === 'nacionales' ? national : [
    ...national.slice(0, 2), [`${y}-03-19`, 'San José'], national[2],
    [shift(easter, 1), 'Lunes de Pascua'], national[3],
    [`${y}-06-24`, 'San Juan'], national[4],
    [`${y}-10-09`, 'Día de la Comunidad Valenciana'], ...national.slice(5),
  ]).filter(([date]) => new Date(date + 'T12:00:00').getDay() !== 0);
  let rows = candidates;
  if (region !== 'nacionales' && rows.length > 12)
    rows = rows.filter(([date]) => date !== `${y}-06-24`);
  if (region !== 'nacionales' && rows.length > 12) rows = rows.filter(([date]) =>
    !(date === `${y}-12-08` && new Date(date + 'T12:00:00').getDay() === 6));
  return Object.fromEntries(rows.sort((a, b) => a[0].localeCompare(b[0])));
}
export const HOLIDAY_YEARS_LOADED = Object.freeze([2026, 2027, 2028, 2029, 2030]);
export const HOLIDAYS = Object.freeze(Object.fromEntries(
  HOLIDAY_YEARS_LOADED.map(year => [year,
    HOLIDAYS_OFFICIAL[year] || Object.freeze(holidaysByRule(year))])));
export const HOLIDAYS_2027 = HOLIDAYS[2027];
const baseHolidays = (year, settings) => {
  const region = holidayRegion(settings);
  return region === 'comunitat-valenciana' && HOLIDAYS_OFFICIAL[year]
    ? HOLIDAYS_OFFICIAL[year] : holidaysByRule(year, region);
};
// Festivos de un año con los locales del usuario encima: un local con el
// mismo día renombra, y con nombre vacío suprime el festivo de ese día.
export function holidaysForYear(year, settings = null) {
  const y = Number(year);
  if (!Number.isInteger(y) || y < 1 || y > 9999) return {};
  const out = { ...baseHolidays(y, settings) };
  const local = settings?.localHolidays;
  if (local && typeof local === 'object') {
    for (const [date, name] of Object.entries(local)) {
      if (!date.startsWith(`${String(y).padStart(4, '0')}-`)) continue;
      if (typeof name === 'string' && name.trim()) out[date] = name.trim();
      else delete out[date];
    }
  }
  return Object.fromEntries(Object.entries(out).sort((a, b) => a[0].localeCompare(b[0])));
}
export function holidayName(date, settings = null) {
  if (!isDateStr(date)) return null;
  const local = settings?.localHolidays;
  if (local && typeof local === 'object' && Object.hasOwn(local, date)) {
    const name = local[date];
    return typeof name === 'string' && name.trim() ? name.trim() : null;
  }
  return baseHolidays(Number(date.slice(0, 4)), settings)[date] || null;
}
export const todayStr = (d = new Date()) => {
  const p = n => String(n).padStart(2, '0');
  const y = d.getFullYear();
  const ys = y < 0 ? '-' + String(-y).padStart(4, '0') : String(y).padStart(4, '0');
  return `${ys}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
export const isDateStr = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s + 'T12:00:00')) &&
  todayStr(new Date(s + 'T12:00:00')) === s;
export const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return todayStr(d); };
export const monthKey = s => s.slice(0, 7);
export const daysInMonth = (y, m) =>
  [31, (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] || 31;
export const fmtEUR = cents => {
  let v = (Number.isFinite(cents) ? cents : 0) / 100;
  if (Math.abs(v) < 0.005) v = 0; // nunca «-0,00 €»
  return new Intl.NumberFormat('es-ES', {
    style: 'currency', currency: 'EUR', minimumFractionDigits: 2, useGrouping: 'always',
  }).format(v);
};
// Formateador compacto único para celdas (calendario, barras, rápidos):
// céntimos enteros, sin pasar por float. Enteros sin decimales
// («25 €»), un decimal si el segundo es cero («58,9 €»), dos en el
// resto («58,95 €») y desde 1.000 € en miles con un decimal
// («1,2 k €»). El separador ante €/k es NBSP y se conserva tal cual:
// recortarlo con regex sobre fmtEUR era lo que rompía la celda.
export const fmtEURCell = cents => {
  const total = Number.isFinite(cents) ? Math.round(cents) : 0;
  const sign = total < 0 ? '-' : '';
  const abs = Math.abs(total);
  const NBSP = '\u00A0';
  if (abs >= 100000) { // ≥ 1.000 €: décimas de k, mitad alejándose del cero
    const tenths = Math.floor((abs + 5000) / 10000);
    const whole = Math.floor(tenths / 10), digit = tenths % 10;
    const grouped = new Intl.NumberFormat('es-ES', { useGrouping: 'always' }).format(whole);
    return `${sign}${grouped}${digit ? ',' + digit : ''}${NBSP}k${NBSP}€`;
  }
  const euros = Math.floor(abs / 100), rest = abs % 100;
  const decimals = rest === 0 ? '' : rest % 10 === 0 ? ',' + (rest / 10)
    : ',' + String(rest).padStart(2, '0');
  return `${sign}${euros}${decimals}${NBSP}€`;
};
// Número (euros) a céntimos por su texto decimal, no por el binario:
// 1.005 en binario es 1.0049999… y Math.round daría 100; por texto, 101.
// Redondeo mitad hacia fuera del cero. Admite notación exponencial.
const centsFromNumber = value => {
  if (!Number.isFinite(value)) return null;
  const m = String(value).match(/^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i);
  if (!m) return null;
  const digits = m[2] + (m[3] || ''); // sin recortar ceros: la posición del punto depende de ellos
  // Posición del punto decimal dentro de `digits`, ya en céntimos (×100).
  const point = m[2].length + Number(m[4] || 0) + 2;
  let cents;
  if (point <= 0) cents = point === 0 && digits[0] >= '5' ? 1n : 0n;
  else if (point >= digits.length) cents = BigInt(digits) * 10n ** BigInt(point - digits.length);
  else {
    cents = BigInt(digits.slice(0, point));
    if (digits[point] >= '5') cents += 1n;
  }
  if (cents > BigInt(LIMITS.MAX_CENTS)) return null;
  return Number(m[1] === '-' ? -cents : cents);
};
export const parseEUR = text => {
  if (typeof text === 'number') return centsFromNumber(text);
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
  return Number.isSafeInteger(signed) && Math.abs(signed) <= LIMITS.MAX_CENTS ? signed : null;
};
// Número venga como número o como texto («2500», «1250,5», «1.250,50»):
// misma unidad que el campo que lo trae (un *Cents en texto sigue en
// céntimos; la coma es el decimal es-ES, no un cambio a euros).
const numericValue = v => {
  if (Number.isFinite(v)) return v;
  if (typeof v !== 'string') return null;
  const t = v.trim().replace(/\s/g, '');
  if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  if (/^-?\d+(?:[.,]\d+)?$/.test(t)) return Number(t.replace(',', '.'));
  return null;
};
// Redondeo mitad alejándose del cero, también con negativos (-12,5 → -13).
const roundHalfAway = v => Math.sign(v) * Math.round(Math.abs(v));
export const isTimeStr = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
export const normalizeText = s => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

export function emptyState() {
  return {
    version: SCHEMA_VERSION, schemaVersion: SCHEMA_VERSION, onboarded: false,
    accounts: [
      { id: 'efectivo', name: 'Efectivo', type: 'efectivo', openingCents: 0, openingDate: null, openingBaselineCents: 0, confirmed: false },
      { id: 'banco', name: 'Banco', type: 'banco', openingCents: 0, openingDate: null, openingBaselineCents: 0, confirmed: false },
    ],
    movements: [], bote: [], shifts: [], recurring: [], scheduled: [], hora: [],
    categories: { gasto: ['Comida', 'Transporte', 'Casa', 'Ocio', 'Salud', 'Compras', 'Suscripciones', 'Otros'], ingreso: ['Nómina', 'Otros ingresos'] },
    settings: { workdayMinutes: PROFILE.workdayMinutes, vacationDays: 0,
      vacationCountMode: PROFILE.vacationCountMode, municipality: PROFILE.municipality,
      localHolidays: {}, theme: 'dark', vibration: true, boteIncome: PROFILE.boteIncome, salaryCents: null,
      budgets: { gasto: {}, ingreso: {} } },
  };
}
export const cashAccount = st => st.accounts.find(a => a.type === 'efectivo') || st.accounts[0];
export const bankAccount = st => st.accounts.find(a => a.type === 'banco') || st.accounts.find(a => a.type === 'tarjeta') || st.accounts[1] || st.accounts[0];
export const ACCOUNT_TYPES = { efectivo: 'Efectivo', banco: 'Banco', tarjeta: 'Tarjeta', otra: 'Otra' };
// Borrado seguro: nunca Efectivo (ahí entra el bote), nunca la última,
// y nunca una cuenta con movimientos o pagos que la referencien.
export function accountDeleteBlocker(st, accountId) {
  const a = st.accounts.find(x => x.id === accountId);
  if (!a) return 'Cuenta no encontrada.';
  if (a.type === 'efectivo' && !st.accounts.some(x => x.id !== accountId && x.type === 'efectivo'))
    return 'Efectivo no se puede borrar: ahí entra el bote.';
  if (st.accounts.length <= 1) return 'Es tu única cuenta: no se puede borrar.';
  if (st.movements.some(m => m.accountId === accountId)) return 'Tiene movimientos apuntados: no se puede borrar sin perderlos.';
  if (st.recurring.some(r => r.accountId === accountId) || st.scheduled.some(x => x.accountId === accountId))
    return 'Tiene pagos apuntados: cámbialos de cuenta antes de borrarla.';
  if (accountBalance(st, a) !== 0) return 'Tiene saldo: déjala a cero antes de borrarla, o ese dinero desaparece del total.';
  return null;
}
export function deleteAccount(st, accountId) {
  const blocker = accountDeleteBlocker(st, accountId);
  if (blocker) throw new Error(blocker);
  st.accounts = st.accounts.filter(a => a.id !== accountId);
}
// Rápidos aprendidos del teclado de importe: los importes que más repites
// (por frecuencia y recencia), completados con valores de partida.
export function quickAmountsFor(st, source) {
  const defaults = { bote: [2500, 4000, 4500, 5000, 6000, 7500],
    gasto: [500, 1000, 1500, 2000, 3000, 5000],
    ingreso: [2000, 5000, 10000, 20000, 50000, 100000] }[source] || [1000, 2000, 5000];
  const rows = source === 'bote'
    ? st.bote.filter(b => b.amountCents > 0).map(b => ({ cents: b.amountCents, date: b.date }))
    : st.movements.filter(m => m.kind === source && m.amountCents > 0 && !m.link)
        .map(m => ({ cents: m.amountCents, date: m.date }));
  const byCents = new Map();
  for (const r of rows) {
    const cur = byCents.get(r.cents) || { cents: r.cents, n: 0, last: '' };
    cur.n++; if (r.date > cur.last) cur.last = r.date;
    byCents.set(r.cents, cur);
  }
  const learned = [...byCents.values()].filter(x => x.n >= 2)
    .sort((a, b) => b.n - a.n || b.last.localeCompare(a.last)).map(x => x.cents);
  return [...learned, ...defaults.filter(d => !learned.includes(d))].slice(0, 6);
}
export const DEFAULT_CATEGORIES = { gasto: ['Comida', 'Transporte', 'Casa', 'Ocio', 'Salud', 'Compras', 'Suscripciones', 'Otros'], ingreso: ['Nómina', 'Otros ingresos'] };
// Categorías separadas Gasto/Ingreso; migra la lista única antigua sin perder nombres.
export function normalizeCategories(raw) {
  // Sin duplicados por mayúsculas/acentos («Comida» = «COMIDA» = «cómida»):
  // se queda la primera grafía que traía la copia.
  const clean = arr => {
    const seen = new Set(), out = [];
    for (const c of (Array.isArray(arr) ? arr : [])) {
      const name = (typeof c === 'string' ? c : String(c?.name || c?.nombre || ''))
        .trim().slice(0, LIMITS.MAX_NAME_CHARS);
      if (!name || seen.has(normalizeText(name))) continue;
      seen.add(normalizeText(name)); out.push(name);
      if (out.length >= LIMITS.MAX_CATEGORIES) break;
    }
    return out;
  };
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    // Una lista vacía explícita es una decisión (borró todas), no un hueco:
    // solo se rellena con las de partida si la clave ni siquiera es una lista.
    return {
      gasto: Array.isArray(raw.gasto) ? clean(raw.gasto) : [...DEFAULT_CATEGORIES.gasto],
      ingreso: Array.isArray(raw.ingreso) ? clean(raw.ingreso) : [...DEFAULT_CATEGORIES.ingreso],
    };
  }
  const list = clean(raw);
  if (!list.length) return { gasto: [...DEFAULT_CATEGORIES.gasto], ingreso: [...DEFAULT_CATEGORIES.ingreso] };
  const gastoNames = new Set(['comida','transporte','casa','ocio','salud','compras','suscripciones','otros']);
  const incomeNames = new Set(['nomina','bote','salario','ingreso','otros','otros ingresos']);
  const gasto = list.filter(c => gastoNames.has(normalizeText(c)) || !incomeNames.has(normalizeText(c)));
  const ingreso = list.filter(c => incomeNames.has(normalizeText(c)) || !gastoNames.has(normalizeText(c)));
  if (!gasto.some(c => normalizeText(c) === 'otros')) gasto.push('Otros');
  if (!ingreso.some(c => normalizeText(c) === 'otros')) ingreso.push('Otros');
  return { gasto, ingreso };
}
export const categoriesFor = (st, kind) => {
  const list = normalizeCategories(st.categories)[kind === 'ingreso' ? 'ingreso' : 'gasto'];
  return list.length ? list : ['Otros'];
};

// --- Presupuestos ligeros por categoría (Fase 3) ---
// Techo mensual opcional en settings.budgets[kind][categoría] = céntimos.
// Campo opcional y retrocompatible: un estado/copia anterior sin budgets
// se migra a {} sin tocar schemaVersion ni aine-data-v1; una Áine antigua
// que importe una copia nueva simplemente ignora el campo al reconstruir
// settings. Solo gasto/ingreso, importes positivos y acotados.
export function normalizeBudgets(raw) {
  const out = { gasto: {}, ingreso: {} };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const kind of ['gasto', 'ingreso']) {
    const src = raw[kind];
    if (!src || typeof src !== 'object' || Array.isArray(src)) continue;
    const seen = new Set();
    for (const [name, value] of Object.entries(src)) {
      const cat = String(name || '').trim().slice(0, LIMITS.MAX_NAME_CHARS);
      const cents = numericValue(value);
      if (!cat || seen.has(normalizeText(cat)) || cents === null) continue;
      const rounded = roundHalfAway(cents);
      if (rounded <= 0 || rounded > LIMITS.MAX_CENTS) continue;
      seen.add(normalizeText(cat));
      out[kind][cat] = rounded;
      if (Object.keys(out[kind]).length >= LIMITS.MAX_CATEGORIES) break;
    }
  }
  return out;
}
export const budgetsFor = st => normalizeBudgets(st?.settings?.budgets);
// Fija o quita (cents null/0) el techo de una categoría. Devuelve el techo.
export function setBudget(st, kind, category, cents) {
  const k = kind === 'ingreso' ? 'ingreso' : 'gasto';
  const cat = String(category || '').trim().slice(0, LIMITS.MAX_NAME_CHARS);
  if (!cat) throw new Error('Categoría no válida');
  st.settings = st.settings || {};
  st.settings.budgets = normalizeBudgets(st.settings.budgets);
  const existing = Object.keys(st.settings.budgets[k])
    .find(c => normalizeText(c) === normalizeText(cat));
  if (cents === null || cents === 0) {
    if (existing) delete st.settings.budgets[k][existing];
    return null;
  }
  if (!Number.isInteger(cents) || cents < 0 || cents > LIMITS.MAX_CENTS)
    throw new Error('Presupuesto no válido');
  if (existing && existing !== cat) delete st.settings.budgets[k][existing];
  st.settings.budgets[k][cat] = cents;
  return cents;
}
// Estado de cada sobre del mes: gastado (mismo criterio que el resumen por
// categoría), techo, resto y nivel: ok <80 %, near 80–100 %, over >100 %.
export function budgetStatus(st, period) {
  const budgets = budgetsFor(st);
  const rows = [];
  for (const kind of ['gasto', 'ingreso']) {
    const spent = new Map(categorySummary(st, period, kind)
      .map(r => [normalizeText(r.category), r]));
    for (const [category, limitCents] of Object.entries(budgets[kind])) {
      const hit = spent.get(normalizeText(category));
      const spentCents = hit?.totalCents || 0;
      const pct = limitCents ? Math.round(spentCents / limitCents * 100) : 0;
      rows.push({ category, kind, limitCents, spentCents,
        remainingCents: limitCents - spentCents, pct,
        level: spentCents > limitCents ? 'over' : pct >= 80 ? 'near' : 'ok',
        count: hit?.count || 0 });
    }
  }
  return rows.sort((a, b) => (a.kind === b.kind
    ? b.pct - a.pct || a.category.localeCompare(b.category, 'es')
    : a.kind === 'gasto' ? -1 : 1));
}

const signedCents = m => m.kind === 'ingreso' ? m.amountCents : -m.amountCents;
export function accountBalance(st, account) {
  // Saldo fijado menos lo que ya sumaban los movimientos de hasta ese día,
  // más todos los movimientos actuales: editar, borrar, mover de fecha o
  // apuntar algo con fecha anterior al corte mueve el saldo solo por la
  // diferencia real, nunca dos veces ni ninguna.
  let total = (account.openingCents || 0) - (account.openingBaselineCents || 0);
  for (const m of st.movements) if (m.accountId === account.id) total += signedCents(m);
  return total;
}
const balancesByAccount = st => {
  const byAccount = new Map(st.accounts.map(a =>
    [a.id, (a.openingCents || 0) - (a.openingBaselineCents || 0)]));
  for (const m of st.movements)
    if (byAccount.has(m.accountId)) byAccount.set(m.accountId, byAccount.get(m.accountId) + signedCents(m));
  return byAccount;
};
export const totalBalance = st =>
  [...balancesByAccount(st).values()].reduce((sum, v) => sum + v, 0);
// v10: saldo que cuenta en «puedes gastar». excludeFromSpendable es
// opcional (ausente = false = comportamiento de siempre): el ahorro
// marcado fuera no infla la previsión, pero sí suma en el total.
export const spendableBalance = st => {
  const byAccount = balancesByAccount(st);
  return st.accounts.filter(a => !a.excludeFromSpendable)
    .reduce((sum, a) => sum + (byAccount.get(a.id) || 0), 0);
};
export const excludedFromSpendable = st =>
  st.accounts.filter(a => a.excludeFromSpendable);

export function adjustAccount(st, accountId, desiredCents, date = todayStr()) {
  const a = st.accounts.find(x => x.id === accountId);
  if (!a) throw new Error('Cuenta no encontrada');
  if (!Number.isInteger(desiredCents) || Math.abs(desiredCents) > LIMITS.MAX_CENTS) throw new Error('Importe no válido');
  if (!isDateStr(date)) throw new Error('Fecha no válida');
  a.openingCents = desiredCents;
  a.openingDate = date;
  // Corte del mismo día: lo ya apuntado está reflejado en el saldo real; lo nuevo contará.
  a.openingBaselineCents = st.movements
    .filter(m => m.accountId === a.id && m.date <= date)
    .reduce((sum, m) => sum + signedCents(m), 0);
  delete a.openingCutoffIds; delete a.openingCutoffAmounts;
  a.confirmed = true;
  return a;
}

// Aviso (v11 Fase 2.3): apuntar un movimiento con fecha anterior o igual
// a la del saldo fijado mueve el saldo, porque ese saldo ya incluía ese
// día. No cambia el cálculo: solo avisa antes de guardar. La propuesta de
// cambiar la semántica (que lo anterior al corte no mueva el saldo) queda
// documentada en el CHANGELOG, sin aplicar.
export function openingBalanceWarning(st, { accountId, date, kind, amountCents } = {}) {
  const a = (st.accounts || []).find(x => String(x.id) === String(accountId));
  if (!a || !isDateStr(a.openingDate) || !isDateStr(date) || date > a.openingDate)
    return null;
  if (!Number.isInteger(amountCents) || amountCents <= 0) return null;
  const deltaCents = kind === 'ingreso' ? amountCents : -amountCents;
  return { accountId: a.id, accountName: a.name, openingDate: a.openingDate, deltaCents,
    text: `ese saldo ya incluía ese día; al apuntarlo ${deltaCents < 0 ? 'bajará' : 'subirá'} ${fmtEUR(Math.abs(deltaCents))}` };
}

// Al borrar movimientos, ninguna referencia de bote/pagos puede quedar
// colgando: un enlace compartido (copia corrupta) no debe bloquear re-apuntar.
export function scrubMovementRefs(st, removedIds) {
  const ids = new Set(removedIds);
  if (!ids.size) return;
  for (const b of st.bote) {
    if (b.movementIds) b.movementIds = b.movementIds.filter(id => !ids.has(id));
    if (b.movementId && ids.has(b.movementId)) b.movementId = b.movementIds?.[0] || null;
  }
  for (const r of st.recurring) for (const k of Object.keys(r.paidPeriods || {}))
    if (ids.has(r.paidPeriods[k])) delete r.paidPeriods[k];
  for (const x of st.scheduled) if (x.paidMovementId && ids.has(x.paidMovementId)) x.paidMovementId = null;
}

// --- Bote: cobrado entra en Efectivo una sola vez; día con bote = trabajado ---
export function upsertBote(st, { date, amountCents, status = 'cobrado', note = '', method = 'efectivo', cashCents = null, cardCents = null }, { historical = false } = {}) {
  if (!isDateStr(date)) throw new Error('Fecha no válida');
  if (!Number.isInteger(amountCents) || amountCents < 0 || amountCents > LIMITS.MAX_CENTS) throw new Error('Importe no válido');
  if (!['cobrado','pendiente'].includes(status)) throw new Error('Estado del bote no válido');
  method = ['efectivo','tarjeta','mixto'].includes(normalizeText(method)) ? normalizeText(method) : 'efectivo';
  let cashPart = amountCents, cardPart = 0;
  if (method === 'tarjeta') { cashPart = 0; cardPart = amountCents; }
  if (method === 'mixto') {
    const cashIn = numericValue(cashCents), cardIn = numericValue(cardCents);
    cashPart = cashIn !== null ? Math.min(amountCents, Math.max(0, Math.round(cashIn)))
      : cardIn !== null ? amountCents - Math.min(amountCents, Math.max(0, Math.round(cardIn)))
      : Math.round(amountCents / 2);
    cardPart = amountCents - cashPart;
  }
  let entry = st.bote.find(b => b.date === date);
  const wasPending = entry?.status === 'pendiente';
  const wasHistorical = !!entry?.historical && !entry?.incomeOff; // importado, no apagado
  if (!entry) { entry = { id: uid(), date, movementId: null, movementIds: [] }; st.bote.push(entry); }
  entry.amountCents = amountCents; entry.status = status;
  entry.note = String(note ?? '').slice(0, LIMITS.MAX_TEXT_CHARS);
  entry.method = method; entry.cashCents = cashPart; entry.cardCents = cardPart;
  if (status === 'pendiente') { entry.historical = false; entry.incomeOff = false; } // pendiente nunca es histórico: al cobrar entra
  else if (wasPending && status === 'cobrado') entry.historical = false;
  else if (historical && !wasPending) entry.historical = true;
  const oldIds = [...new Set([...(entry.movementIds || []), ...(entry.movementId ? [entry.movementId] : [])])];
  const oldLegs = st.movements.filter(m => oldIds.includes(m.id));
  // Si ya tenía patas, se reconstruyen siempre: apagar «el bote cuenta como
  // ingreso» y editar un bote no puede hacer desaparecer su dinero.
  const shouldMove = status === 'cobrado' && amountCents > 0 &&
    (oldIds.length > 0 || (st.settings.boteIncome !== false &&
      (wasPending || (!entry.historical && !historical))));
  // Reconstruir los movimientos enlazados: editar método/importe nunca duplica.
  st.movements = st.movements.filter(m => !oldIds.includes(m.id));
  scrubMovementRefs(st, oldIds);
  entry.movementIds = []; entry.movementId = null;
  // Cobrado sin patas: queda marcado para que editarlo nunca cree dinero
  // fantasma al reactivar el ajuste. incomeOff distingue «sin patas porque
  // el ajuste estaba apagado» (no es ingreso del mes; setBoteIncome puede
  // crearle las patas después) de «histórico importado» (sí cuenta como
  // ingreso del mes si el ajuste está encendido, y nunca se le crean patas).
  if (status === 'cobrado' && amountCents > 0 && !shouldMove) {
    entry.historical = true;
    if (!wasHistorical && !historical) entry.incomeOff = true;
    else if (wasHistorical) entry.incomeOff = false;
    // Si ya era incomeOff y la UI pasa historical por compatibilidad, se
    // conserva incomeOff: editarlo no lo convierte en histórico importado.
  }
  if (shouldMove) { entry.historical = false; entry.incomeOff = false; }
  // A 0 se conserva incomeOff si lo era: volver a poner importe no debe
  // convertirlo en histórico que cuenta sin patas.
  if (shouldMove) {
    // Editar solo la nota (mismo reparto) no mueve dinero de cuenta: si la
    // parte en efectivo/tarjeta suma lo mismo que las patas que ya había en
    // cuentas de ese tipo, se reutilizan esas cuentas tal cual (la pata
    // podía estar en una Tarjeta u Otra, no en el Banco por defecto).
    const accountById = new Map(st.accounts.map(a => [a.id, a]));
    const oldGroup = isCash => oldLegs.filter(m =>
      accountById.has(m.accountId) && (accountById.get(m.accountId).type === 'efectivo') === isCash);
    const partLegs = (part, isCash, label, fallback) => {
      if (part <= 0) return [];
      const group = oldGroup(isCash);
      if (group.length && group.reduce((s, m) => s + m.amountCents, 0) === part)
        return group.map(m => ({ cents: m.amountCents, accountId: m.accountId, label }));
      // Importe editado: la parte sigue en la cuenta donde vivía su pata
      // (la mayor del grupo), no salta al Banco/Efectivo por defecto.
      if (group.length) {
        const main = group.reduce((a, m) => m.amountCents > a.amountCents ? m : a, group[0]);
        return [{ cents: part, accountId: main.accountId, label }];
      }
      return fallback ? [{ cents: part, accountId: fallback.id, label }] : [];
    };
    let legs = [
      ...partLegs(cashPart, true, 'Bote · Efectivo', cashAccount(st)),
      ...partLegs(cardPart, false, 'Bote · Tarjeta', bankAccount(st)),
    ];
    // Una sola cuenta (sin Banco): las dos patas caerían en la misma y la
    // reconciliación al recargar las tomaría por duplicado. Una sola pata.
    if (legs.length > 1 && legs.every(l => l.accountId === legs[0].accountId))
      legs = [{ cents: amountCents, accountId: legs[0].accountId, label: 'Bote' }];
    else { // patas repetidas en la misma cuenta se funden (recargar no borra ninguna)
      const merged = new Map();
      for (const l of legs) {
        const key = `${l.accountId}|${l.label}`;
        const prev = merged.get(key);
        if (prev) prev.cents += l.cents; else merged.set(key, { ...l });
      }
      legs = [...merged.values()];
    }
    for (const leg of legs) {
      const m = { id: uid(), date, kind: 'ingreso', amountCents: leg.cents, accountId: leg.accountId,
        category: 'Bote', note: method === 'mixto' ? leg.label : 'Bote', link: { type: 'bote', id: entry.id } };
      st.movements.push(m); entry.movementIds.push(m.id);
    }
    entry.movementId = entry.movementIds[0] || null;
  }
  ensureWorkedMark(st, date);
  return entry;
}
export function deleteBote(st, date) {
  const entry = st.bote.find(b => b.date === date);
  if (!entry) return;
  const ids = new Set([...(entry.movementIds || []), ...(entry.movementId ? [entry.movementId] : [])]);
  st.movements = st.movements.filter(m => !ids.has(m.id));
  st.bote = st.bote.filter(b => b.date !== date);
  scrubMovementRefs(st, ids);
  const sh = st.shifts.find(s => s.date === date);
  if (sh?.auto) st.shifts = st.shifts.filter(s => s.date !== date);
  else if (sh?.previousType) {
    sh.type = sh.previousType; sh.previousType = null; sh.convertedFromPrevisto = false;
    // Vacaciones/libre/baja/festivo no llevan horario: el del turno trabajado no se hereda.
    if (!['trabajado', 'previsto'].includes(sh.type)) {
      sh.start = null; sh.end = null; sh.start2 = null; sh.end2 = null;
      sh.shiftMode = 'seguido'; sh.breakMinutes = 0;
    }
  }
}
export function ensureWorkedMark(st, date) {
  const sh = st.shifts.find(s => s.date === date);
  if (!sh) st.shifts.push({ id: uid(), date, type: 'trabajado', start: null, end: null, note: '', auto: true });
  else if (sh.type !== 'trabajado') {
    if (sh.type === 'previsto') sh.convertedFromPrevisto = true;
    sh.previousType = sh.type;
    sh.type = 'trabajado'; sh.auto = false;
  }
}

// Encender/apagar «el bote cuenta como ingreso». Sin applyExisting solo
// cambia el ajuste (lo ya apuntado no se toca). Con applyExisting:
//  - al encender, crea las patas de los botes incomeOff (cobrado sin patas
//    por el ajuste apagado); el histórico importado nunca recibe patas.
//  - al apagar, quita las patas de todo bote cobrado y lo marca incomeOff.
// Nunca duplica: las patas se reconstruyen por upsertBote / se borran por id.
// Devuelve { enabled, created, removed } para que la UI lo cuente.
export function setBoteIncome(st, enabled, applyExisting = false) {
  st.settings = st.settings || {};
  st.settings.boteIncome = !!enabled;
  let created = 0, removed = 0;
  if (!applyExisting) return { enabled: !!enabled, created, removed };
  if (enabled) {
    for (const b of [...st.bote]) {
      if (b.status === 'pendiente' || !(b.amountCents > 0) || !b.incomeOff) continue;
      const hasLegs = (b.movementIds?.length || b.movementId);
      if (hasLegs) { b.incomeOff = false; b.historical = false; continue; }
      b.historical = false; b.incomeOff = false; // que upsert cree las patas
      upsertBote(st, { date: b.date, amountCents: b.amountCents, status: 'cobrado',
        note: b.note || '', method: b.method || 'efectivo',
        cashCents: Number.isInteger(b.cashCents) ? b.cashCents : null,
        cardCents: Number.isInteger(b.cardCents) ? b.cardCents : null });
      created++;
    }
  } else {
    const removeIds = [];
    for (const b of st.bote) {
      if (b.status === 'pendiente' || !(b.amountCents > 0)) continue;
      const ids = [...new Set([...(b.movementIds || []), ...(b.movementId ? [b.movementId] : [])])];
      if (!ids.length) continue; // histórico sin patas: no se convierte en incomeOff
      removeIds.push(...ids); removed++;
      b.movementIds = []; b.movementId = null;
      b.incomeOff = true; b.historical = true;
    }
    if (removeIds.length) {
      const ids = new Set(removeIds);
      st.movements = st.movements.filter(m => !ids.has(m.id));
      scrubMovementRefs(st, ids);
    }
  }
  return { enabled: !!enabled, created, removed };
}

// Gasto de «Cerrar el día»: se identifica por origin, no por la nota
// (v11 Fase 2.5). Un movimiento manual con la misma nota no se toca; los
// antiguos sin origin se marcan al cargar (ver importBackup).
export const dayExpenseMovement = (st, date) =>
  (st.movements || []).find(m => m.date === date && m.kind === 'gasto' &&
    m.origin === 'cierre-dia' && !m.link) || null;

// Cerrar el día en el modelo: turno + bote + gasto opcional, con las
// mismas reglas que tenía la hoja. La UI valida y pregunta; aquí se
// aplica sin pisar vacaciones/baja/festivo ni el gasto manual.
export function closeDay(st, { date, worked = true, start = null, end = null,
    shiftMode = 'seguido', start2 = null, end2 = null, breakMinutes = 0,
    boteCents = null, method = 'efectivo', cashCents = null, cardCents = null,
    expenseCents = null, expenseCategory = 'Otros', expenseAccountId = null,
    clearExpense = false } = {}) {
  if (!isDateStr(date)) throw new Error('Fecha no válida');
  if (!worked && boteCents > 0)
    throw new Error('Con bote, el día queda como trabajado: activa «¿Has trabajado?» o quita el bote.');
  if (!worked && st.bote.some(b => b.date === date))
    throw new Error('Ese día tiene bote: queda como trabajado. Borra el bote si no trabajaste.');
  const target = st.shifts.find(s => s.date === date);
  if (worked && target && ['vacaciones', 'baja', 'festivo'].includes(target.type) &&
      !st.bote.some(b => b.date === date))
    throw new Error(`Ese día está como ${target.type}: cerrar el día no lo pisa.`);
  if (expenseCents !== null && expenseCents !== undefined &&
      (!Number.isInteger(expenseCents) || expenseCents < 0 || expenseCents > LIMITS.MAX_CENTS))
    throw new Error('Importe del gasto no válido');
  st.shifts = st.shifts.filter(s => s.date !== date);
  const shift = { ...(target || {}), id: target?.id || uid(), date,
    type: worked ? 'trabajado'
      : (target && ['vacaciones', 'baja', 'festivo', 'libre'].includes(target.type)
        ? target.type : 'libre'),
    previousType: worked && target && !['trabajado', 'previsto'].includes(target.type)
      ? target.type : (worked ? (target?.previousType || null) : null),
    convertedFromPrevisto: !!(worked &&
      (target?.type === 'previsto' || target?.convertedFromPrevisto)),
    confirmedFromPrevisto: !!(worked && target?.confirmedFromPrevisto),
    start: worked ? start : null, end: worked ? end : null,
    shiftMode: worked ? shiftMode : 'seguido',
    start2: worked && shiftMode === 'partido' ? start2 : null,
    end2: worked && shiftMode === 'partido' ? end2 : null,
    breakMinutes: worked
      ? Math.min(LIMITS.MAX_BREAK_MINUTES, Math.max(0, Math.round(breakMinutes) || 0)) : 0,
    note: target?.note ?? '', auto: target?.auto ?? false };
  st.shifts.push(shift);
  let bote = null;
  if (boteCents !== null && boteCents !== undefined && boteCents >= 0) {
    const prev = st.bote.find(b => b.date === date);
    bote = upsertBote(st, { date, amountCents: boteCents, status: 'cobrado', method,
      cashCents, cardCents, note: prev?.note || '' }, { historical: !!prev?.historical });
  }
  let expenseMovement = dayExpenseMovement(st, date);
  if (expenseCents > 0) {
    const data = { date, kind: 'gasto', amountCents: expenseCents,
      accountId: expenseAccountId || cashAccount(st).id,
      category: expenseCategory || 'Otros', note: 'Gasto del día',
      origin: 'cierre-dia', link: null };
    if (expenseMovement) Object.assign(expenseMovement, data);
    else { expenseMovement = { id: uid(), ...data }; st.movements.push(expenseMovement); }
  } else if (clearExpense && expenseMovement) {
    st.movements = st.movements.filter(m => m !== expenseMovement);
    expenseMovement = null;
  }
  return { shift, bote, expenseMovement };
}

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
export function repeatShiftWeeks(st, shift, weeks = 1) {
  const created = [];
  const n = Math.min(LIMITS.MAX_REPEAT_WEEKS, Math.max(0, Math.round(weeks) || 0));
  for (let i = 1; i <= n; i++) {
    const date = addDays(shift.date, i * 7);
    if (!isDateStr(date)) continue;
    if (st.shifts.some(s => s.date === date)) continue;
    if (st.bote.some(b => b.date === date) && shift.type !== 'trabajado') continue;
    const copy = { ...shift, id: uid(), date, auto: false, convertedFromPrevisto: false,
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
export function confirmShift(st, date) {
  const sh = st.shifts.find(s => s.date === date);
  if (!sh) return null;
  if (sh.type === 'previsto') { sh.type = 'trabajado'; sh.confirmedFromPrevisto = true; sh.previousType = null; sh.convertedFromPrevisto = false; }
  return sh;
}
export function hoursBankMinutes(st) {
  let total = st.hora.reduce((s, h) => s + (Number.isFinite(h.minutes) ? h.minutes : 0), 0);
  for (const sh of st.shifts) total += shiftImpact(st, sh);
  return total;
}
export const fmtHours = mins => {
  const abs = Number.isFinite(mins) ? Math.round(Math.abs(mins)) : 0;
  const sign = abs === 0 ? '' : mins < 0 ? '−' : '+'; // nunca «−0 h»
  const h = Math.floor(abs / 60), m = abs % 60;
  return `${sign}${h}${m ? ':' + String(m).padStart(2, '0') : ''} h`;
};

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
const isPeriodStr = v => typeof v === 'string' && /^-?\d{4}-(0[1-9]|1[0-2])$/.test(v) && !v.startsWith('0000-');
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
export const isLastDayRecurring = rec =>
  rec?.lastDay === true || rec?.last_day === true ||
  ['last', 'ultimo', 'último', 'fin'].includes(normalizeText(rec?.day).trim());
export function recurringDueDate(rec, period) {
  const [y, m] = period.split('-').map(Number);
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
  if (isSkippedPeriod(rec, period)) return 'omitido';
  const due = recurringDueDate(rec, period);
  if (due < today) return 'vencido';
  if (due === today) return 'hoy';
  return 'pendiente';
}
// amountCentsOverride: apuntar ese mes con otro importe (la factura vino
// distinta) sin cambiar el importe habitual del pago fijo.
export function payRecurring(st, recId, period, amountCentsOverride = null) {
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
export function skipRecurring(st, recId, period) {
  const rec = st.recurring.find(r => r.id === recId);
  if (!rec) throw new Error('Pago no encontrado');
  if (!isPeriodStr(period) || period.startsWith('0000')) throw new Error('Periodo no válido');
  if (rec.paidPeriods?.[period]) throw new Error('Ese mes ya está apuntado: desapúntalo antes de omitirlo.');
  if (!isRecurringPeriod(rec, period)) throw new Error('Ese periodo no toca: este pago no es mensual.');
  rec.skippedPeriods = [...new Set([...(Array.isArray(rec.skippedPeriods)
    ? rec.skippedPeriods : []), period])].sort();
  return rec;
}
export function unskipRecurring(st, recId, period) {
  const rec = st.recurring.find(r => r.id === recId);
  if (!rec || !Array.isArray(rec.skippedPeriods)) return rec || null;
  rec.skippedPeriods = rec.skippedPeriods.filter(p => p !== period);
  return rec;
}
export function unpayRecurring(st, recId, period) {
  const rec = st.recurring.find(r => r.id === recId);
  const mid = rec?.paidPeriods?.[period];
  if (!mid) return;
  st.movements = st.movements.filter(m => m.id !== mid);
  delete rec.paidPeriods[period];
  scrubMovementRefs(st, [mid]);
}
export function payScheduled(st, id) {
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
export function unpayScheduled(st, id) {
  const p = st.scheduled.find(x => x.id === id);
  if (!p?.paidMovementId) return;
  const mid = p.paidMovementId;
  st.movements = st.movements.filter(m => m.id !== mid);
  p.paidMovementId = null;
  scrubMovementRefs(st, [mid]);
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
    const status = !paid && !isSkippedPeriod(rec, period) && isDateStr(rec.createdAt) && due < rec.createdAt ? 'pendiente' : recurringStatus(st, rec, period, today);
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
  const hi = to || (period ? `${period}-${String(daysInMonth(...period.split('-').map(Number))).padStart(2, '0')}` : null);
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
// --- Export CSV (además del JSON): ; y coma decimal, listo para Excel es-ES ---
// Un movimiento es «de bote» si enlaza con una fila de bote, venga el
// enlace como link, boteId o el boteEntryId heredado de Argent. Una
// sola definición para modelo y vistas (v11 Fase 5.1).
export const isBoteMovement = m =>
  !!(m && (m.boteId || m.boteEntryId || m.link?.type === 'bote'));
const csvCell = v => {
  let t = String(v ?? '');
  if (/^[=+@\t\r]/.test(t) || /^-(?!\d)/.test(t)) t = "'" + t; // anti-fórmulas; -170,00 numérico no
  return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
};
const csvEUR = cents => (cents / 100).toFixed(2).replace('.', ',');
export function movementsCSV(st) {
  const accountName = id => st.accounts.find(a => String(a.id) === String(id))?.name || '';
  const rows = [['Fecha', 'Tipo', 'Categoría', 'Cuenta', 'Nota', 'Importe (€)']];
  for (const m of [...(st.movements || [])].sort((a, b) => a.date.localeCompare(b.date))) {
    const esBote = isBoteMovement(m);
    rows.push([m.date, m.link?.type === 'transfer' ? 'Transferencia'
      : esBote ? 'Bote' : m.kind === 'ingreso' ? 'Ingreso' : 'Gasto',
      m.category || 'Otros', accountName(m.accountId), m.note || '',
      csvEUR(m.kind === 'ingreso' ? m.amountCents : -m.amountCents)]);
  }
  return '\uFEFF' + rows.map(r => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
}
export function boteCSV(st) {
  const rows = [['Fecha', 'Importe (€)', 'Estado', 'Método', 'Efectivo (€)', 'Tarjeta (€)', 'Nota']];
  for (const b of [...(st.bote || [])].sort((a, b) => a.date.localeCompare(b.date)))
    rows.push([b.date, csvEUR(b.amountCents),
      b.status === 'pendiente' ? 'Pendiente' : 'Cobrado', b.method || 'efectivo',
      Number.isFinite(b.cashCents) ? csvEUR(b.cashCents) : '',
      Number.isFinite(b.cardCents) ? csvEUR(b.cardCents) : '', b.note || '']);
  return '\uFEFF' + rows.map(r => r.map(csvCell).join(';')).join('\r\n') + '\r\n';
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

// --- Resúmenes ---
export function boteInRange(st, from, to) {
  const rows = st.bote.filter(b => b.date >= from && b.date <= to && b.status !== 'pendiente' && b.amountCents > 0);
  return { totalCents: rows.reduce((s, b) => s + b.amountCents, 0), days: rows.length, rows };
}
export function monthSummary(st, period) {
  if (!isPeriodStr(period) || period.startsWith('0000'))
    return { entra: 0, sale: 0, queda: 0, bote: { totalCents: 0, days: 0, rows: [] } };
  const [y, m] = period.split('-').map(Number);
  const from = `${period}-01`, to = `${period}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
  let entra = 0, sale = 0;
  for (const mv of st.movements) {
    if (mv.date < from || mv.date > to) continue;
    if (mv.link?.type === 'transfer') continue; // mover entre cuentas no es entra ni sale
    if (mv.kind === 'ingreso') entra += mv.amountCents; else sale += mv.amountCents;
  }
  // Bote histórico sin movimiento enlazado también es ingreso del mes (una
  // sola vez); el incomeOff no: se cobró con el ajuste apagado a propósito.
  if (st.settings.boteIncome) {
    for (const b of st.bote) {
      if (b.date >= from && b.date <= to && b.status !== 'pendiente' && !b.incomeOff && !b.movementId && !b.movementIds?.length) entra += b.amountCents;
    }
  }
  return { entra, sale, queda: entra - sale, bote: boteInRange(st, from, to) };
}
// Media de bote por día con bote (v11 Fase 2.2): últimos 90 días si hay
// al menos 5 días con bote cobrado; si no, la del mes en curso; si tampoco
// hay, 0 y no se proyecta nada. El pendiente no cuenta: aún no es dinero.
export function boteAveragePerDay(st, today = todayStr()) {
  if (!isDateStr(today)) return 0;
  const rows = (st.bote || []).filter(b => b.status !== 'pendiente' && b.amountCents > 0);
  const from90 = addDays(today, -89);
  const recent = rows.filter(b => b.date >= from90 && b.date <= today);
  if (recent.length >= 5)
    return recent.reduce((sum, b) => sum + b.amountCents, 0) / recent.length;
  const month = rows.filter(b => b.date >= `${today.slice(0, 7)}-01` && b.date <= today);
  return month.length ? month.reduce((sum, b) => sum + b.amountCents, 0) / month.length : 0;
}
// Detalle de «Entra» del mes (v11 Fase 5.1, antes en view-finanzas):
// ingresos apuntados frente a bote cobrado, sin mezclar la nómina. El
// bote que suma en Entra es el cobrado no incomeOff y solo si el
// ajuste está encendido. Devuelve cifras y el texto ya compuesto.
export function monthEntraDetail(st, period) {
  const ms = monthSummary(st, period);
  const boteRows = (st.bote || []).filter(b => b.date.startsWith(period) &&
    b.status !== 'pendiente' && b.amountCents > 0);
  const boteCobrado = boteRows.reduce((sum, b) => sum + b.amountCents, 0);
  const boteEnEntra = st.settings?.boteIncome
    ? boteRows.filter(b => !b.incomeOff).reduce((sum, b) => sum + b.amountCents, 0) : 0;
  const ingresosApuntados = ms.entra - boteEnEntra;
  const botePendiente = (st.bote || []).filter(b => b.date.startsWith(period) &&
    b.status === 'pendiente' && b.amountCents > 0)
    .reduce((sum, b) => sum + b.amountCents, 0);
  const text = !boteCobrado
    ? `Ingresos apuntados ${fmtEUR(ingresosApuntados)} · sin bote cobrado este mes${botePendiente ? ` · bote pendiente de cobrar ${fmtEUR(botePendiente)}` : ''}`
    : !st.settings?.boteIncome
      ? `Ingresos apuntados ${fmtEUR(ingresosApuntados)} · bote cobrado ${fmtEUR(boteCobrado)} (no suma: el bote no cuenta como ingreso)`
      : boteEnEntra < boteCobrado
        ? `Ingresos apuntados ${fmtEUR(ingresosApuntados)} · bote cobrado ${fmtEUR(boteCobrado)} (parte cobrada con el ajuste apagado, no suma)`
        : `Ingresos apuntados ${fmtEUR(ingresosApuntados)} · bote cobrado ${fmtEUR(boteCobrado)} (aparte de tu nómina)`;
  return { ingresosApuntados, boteCobrado, boteEnEntra, botePendiente, text };
}
// Previsión de bote al cierre del mes en curso (v11 Fase 5.1): bote ya
// cobrado + media por día trabajado × turnos previstos que quedan.
// Fuera del mes en curso, sin media o sin previstos: null, no se pinta.
export function forecastBote(st, period, today = todayStr()) {
  if (period !== today.slice(0, 7)) return null;
  const avg = boteAveragePerDay(st, today);
  const previstos = (st.shifts || []).filter(sh => sh.type === 'previsto' &&
    sh.date >= today && sh.date.startsWith(period) &&
    !(sh.date === today && (st.bote || []).some(b => b.date === today &&
      b.status !== 'pendiente' && b.amountCents > 0))).length;
  if (!(avg > 0) || !previstos) return null;
  return monthSummary(st, period).bote.totalCents + Math.round(avg * previstos);
}
// Copiar la semana que empieza en `base` a la siguiente (v11 Fase 5.1,
// antes en app.js): lo trabajado pasa a previsto y un día con bote o
// ya marcado no se pisa. Devuelve cuántos días se copiaron.
export function copyWeek(st, base) {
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
export function vacationRangePlan(st, from, to, { mode = 'naturales', holidayName: isHoliday = () => null } = {}) {
  const span = Math.round((new Date(to + 'T12:00:00') - new Date(from + 'T12:00:00')) / 86400000) + 1;
  let marked = 0, skippedBote = 0, already = 0, countable = 0, weekendHoliday = 0;
  const countableByYear = {};
  for (let i = 0; i < span; i++) {
    const d = addDays(from, i);
    const dow = new Date(d + 'T12:00:00').getDay();
    const isCountable = mode === 'naturales' || (![0, 6].includes(dow) && !isHoliday(d));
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
export function markVacationRange(st, from, to) {
  const plan = vacationRangePlan(st, from, to);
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
export function spendHorizon(st, today = todayStr()) {
  const [y, m] = today.split('-').map(Number);
  const monthEnd = `${today.slice(0, 7)}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
  const s = st.settings || {};
  if (s.spendHorizon === 'payday' && isDateStr(s.nextPayDate)) {
    const wantedDay = Number(s.nextPayDate.slice(8, 10));
    let [py, pm] = s.nextPayDate.split('-').map(Number);
    let pay = s.nextPayDate;
    for (let guard = 0; pay <= today && guard < 240; guard++) {
      pm++; if (pm === 13) { pm = 1; py++; }
      if (py > 9999) break;
      pay = `${String(py).padStart(4, '0')}-${String(pm).padStart(2, '0')}-${String(Math.min(wantedDay, daysInMonth(py, pm))).padStart(2, '0')}`;
    }
    if (pay > today)
      return { mode: 'payday', monthEnd, nextPayDate: pay, date: addDays(pay, -1) };
  }
  const date = (y === 9999 && m === 12) ? monthEnd : addDays(monthEnd, 7);
  return { mode: 'month', monthEnd, nextPayDate: null, date };
}
export function forecast(st, today = todayStr(), pendingList = null) {
  const total = totalBalance(st);
  const horizon = spendHorizon(st, today);
  const monthPending = pendingList || pendingPayments(st, today);
  const horizonAll = paymentsUntil(st, today, horizon.date);
  // Con lista pasada por la UI manda esa lista dentro del mes; el extra
  // del horizonte (tras fin de mes) se añade sin duplicar.
  const keyOf = p => `${p.type}:${p.id}:${p.period || ''}:${p.date}`;
  const monthKeys = new Set(monthPending.map(keyOf));
  const horizonPending = pendingList
    ? [...monthPending.filter(p => p.date <= horizon.date),
       ...horizonAll.filter(p => p.date > horizon.monthEnd && !monthKeys.has(keyOf(p)))]
    : horizonAll;
  const pending = horizonPending.filter(p => p.kind === 'gasto');
  const horizonPendingCents = pending.reduce((s, p) => s + p.amountCents, 0);
  const horizonExtra = pending.filter(p => p.date > horizon.monthEnd);
  const pendingCents = monthPending.filter(p => p.kind === 'gasto')
    .reduce((s, p) => s + p.amountCents, 0);
  // Ingresos ya apuntados con fecha (no una nómina media): no engordan el
  // «puedes gastar» de hoy, pero sí el cierre previsto de fin de mes.
  const pendingIncomeCents = monthPending.filter(p => p.kind === 'ingreso')
    .reduce((s, p) => s + p.amountCents, 0);
  const spendable = spendableBalance(st);
  const puedesGastar = spendable - horizonPendingCents;
  const [y, m, d] = today.split('-').map(Number);
  const dim = daysInMonth(y, m);
  const daysLeft = horizon.mode === 'payday'
    ? Math.max(1, Math.round((new Date(horizon.date + 'T12:00:00') -
        new Date(today + 'T12:00:00')) / 86400000) + 1)
    : dim - d + 1; // incluyendo hoy
  // Ritmo de bote (media de 90 días o del mes) y turnos previstos que
  // quedan en el mes: el cierre sigue siendo el de fin de mes.
  const avgPerDay = boteAveragePerDay(st, today);
  const plannedLeft = st.shifts.filter(s => s.type === 'previsto' && s.date >= today && monthKey(s.date) === today.slice(0, 7) &&
    !(s.date === today && st.bote.some(b => b.date === today && b.status !== 'pendiente' && b.amountCents > 0))).length;
  const projectedBote = st.settings?.boteIncome === false ? 0 : Math.round(avgPerDay * plannedLeft);
  // Bote ya trabajado y pendiente de cobrar: no engorda el «puedes gastar»
  // de hoy, pero sí el cierre previsto (como un ingreso ya apuntado).
  const pendingBoteCents = st.settings?.boteIncome === false ? 0 : st.bote
    .filter(b => b.status === 'pendiente' && b.amountCents > 0 && b.date <= horizon.monthEnd)
    .reduce((s, b) => s + b.amountCents, 0);
  return { total, spendable, excludedCents: total - spendable, pending, pendingCents,
    pendingIncomeCents, pendingBoteCents, puedesGastar,
    perDay: Math.trunc(puedesGastar / daysLeft), daysLeft, projectedBote,
    boteAvgPerDay: avgPerDay,
    horizonMode: horizon.mode, horizonDate: horizon.date,
    nextPayDate: horizon.nextPayDate, horizonPendingCents, horizonExtra,
    cierre: spendable - pendingCents + pendingIncomeCents + pendingBoteCents + projectedBote };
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
  const rows = (Array.isArray(st.bote) ? st.bote : [])
    .filter(b => b && isDateStr(b.date) && b.date.startsWith(`${year}-`) && b.status !== 'pendiente' && b.amountCents > 0);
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
  const months = Array.from({ length: 12 }, (_, i) => ({
    period: `${year}-${String(i + 1).padStart(2, '0')}`, totalCents: 0, days: 0, rows: [],
  }));
  for (const b of rows) {
    const mo = months[Number(b.date.slice(5, 7)) - 1];
    if (mo) { mo.totalCents += b.amountCents; mo.days++; mo.rows.push(b); }
  }
  return { totalCents, days: rows.length, avgCents: rows.length ? totalCents / rows.length : 0, best, bestWeekday, months };
}

// Días de vacaciones usados en un año según settings.vacationCountMode:
// 'naturales' cuenta todos los días marcados (lo de Adri: 49 naturales);
// 'laborables' excluye fines de semana y festivos (con locales incluidos).
export function vacUsedCount(st, year) {
  const y = String(year);
  const laborables = st.settings?.vacationCountMode === 'laborables';
  let n = 0;
  for (const sh of st.shifts || []) {
    if (sh.type !== 'vacaciones' || !sh.date?.startsWith(`${y}-`)) continue;
    if (laborables) {
      const dow = new Date(sh.date + 'T12:00:00').getDay();
      if (dow === 0 || dow === 6) continue;
      if (holidayName(sh.date, st.settings)) continue;
    }
    n++;
  }
  return n;
}

// --- Categorías: resumen del mes y renombrar/borrar sin perder filas ---
// [{ category, kind, totalCents, count }] ordenado de mayor a menor.
// Sin kind suma gasto e ingreso por separado. Las transferencias entre
// cuentas no cuentan; el bote histórico sin patas cuenta en «Bote» como
// ingreso (igual que monthSummary), el incomeOff no.
export function categorySummary(st, period, kind = null) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period || '')) return [];
  const byKey = new Map();
  const add = (category, k, cents) => {
    if (kind && k !== kind) return;
    const key = `${k}:${category}`;
    const row = byKey.get(key) || { category, kind: k, totalCents: 0, count: 0 };
    row.totalCents += cents; row.count++;
    byKey.set(key, row);
  };
  for (const mv of st.movements || []) {
    if (!mv.date?.startsWith(period) || mv.link?.type === 'transfer') continue;
    add(mv.category || 'Otros', mv.kind === 'ingreso' ? 'ingreso' : 'gasto', mv.amountCents || 0);
  }
  if (st.settings?.boteIncome) { // mismo criterio que monthSummary
    for (const b of st.bote || []) {
      if (b.date?.startsWith(period) && b.status !== 'pendiente' && !b.incomeOff &&
          !b.movementId && !b.movementIds?.length && b.amountCents > 0)
        add('Bote', 'ingreso', b.amountCents);
    }
  }
  return [...byKey.values()].sort((a, b) => b.totalCents - a.totalCents ||
    a.category.localeCompare(b.category, 'es'));
}
const kindKey = kind => kind === 'ingreso' ? 'ingreso' : 'gasto';
function reassignCategoryRows(st, kind, fromName, toName) {
  const k = kindKey(kind);
  const from = normalizeText(fromName);
  let n = 0;
  const fix = row => {
    if (kindKey(row.kind) === k && normalizeText(row.category || 'Otros') === from) {
      row.category = toName; n++;
    }
  };
  (st.movements || []).forEach(fix);
  (st.recurring || []).forEach(fix);
  (st.scheduled || []).forEach(fix);
  return n;
}
// Renombra en la lista y en movimientos/pagos de ese tipo. Si el nombre
// nuevo ya existe, fusiona: las filas pasan a la categoría existente.
export function renameCategory(st, kind, oldName, newName) {
  const k = kindKey(kind);
  const from = String(oldName ?? '').trim();
  const to = String(newName ?? '').trim().slice(0, LIMITS.MAX_NAME_CHARS);
  if (!from || !to) throw new Error('Nombre de categoría no válido');
  st.categories = normalizeCategories(st.categories);
  const list = st.categories[k];
  const existing = list.find(c => normalizeText(c) === normalizeText(to));
  const canonical = existing || to;
  const idx = list.findIndex(c => normalizeText(c) === normalizeText(from));
  if (idx >= 0) list[idx] = canonical;
  else if (!existing) list.push(canonical);
  st.categories[k] = list.filter((c, i) =>
    list.findIndex(x => normalizeText(x) === normalizeText(c)) === i);
  const renamed = reassignCategoryRows(st, k, from, canonical);
  // El sobre sigue a su categoría (al fusionar, manda el techo destino).
  if (st.settings) {
    st.settings.budgets = normalizeBudgets(st.settings.budgets);
    const key = Object.keys(st.settings.budgets[k])
      .find(c => normalizeText(c) === normalizeText(from));
    if (key) {
      const limit = st.settings.budgets[k][key];
      delete st.settings.budgets[k][key];
      if (!(canonical in st.settings.budgets[k])) st.settings.budgets[k][canonical] = limit;
    }
  }
  return { renamed, merged: !!existing && normalizeText(from) !== normalizeText(to), category: canonical };
}
// Borra la categoría reasignando sus filas al destino (por defecto Otros /
// Otros ingresos, que se crea si no está). Nunca deja filas huérfanas.
export function deleteCategoryReassign(st, kind, name, target = null) {
  const k = kindKey(kind);
  const from = String(name ?? '').trim();
  const to = String(target ?? (k === 'ingreso' ? 'Otros ingresos' : 'Otros')).trim()
    .slice(0, LIMITS.MAX_NAME_CHARS);
  if (!from || !to) throw new Error('Nombre de categoría no válido');
  if (normalizeText(from) === normalizeText(to))
    throw new Error('Elige otra categoría destino para reasignar.');
  st.categories = normalizeCategories(st.categories);
  const list = st.categories[k];
  const existing = list.find(c => normalizeText(c) === normalizeText(to));
  const canonical = existing || to;
  st.categories[k] = list.filter(c => normalizeText(c) !== normalizeText(from));
  if (!st.categories[k].some(c => normalizeText(c) === normalizeText(canonical)))
    st.categories[k].push(canonical);
  const reassigned = reassignCategoryRows(st, k, from, canonical);
  if (st.settings) { // el sobre de la borrada no resucita en el destino
    st.settings.budgets = normalizeBudgets(st.settings.budgets);
    const key = Object.keys(st.settings.budgets[k])
      .find(c => normalizeText(c) === normalizeText(from));
    if (key) delete st.settings.budgets[k][key];
  }
  return { reassigned, target: canonical };
}

// Invariantes del estado, para diagnóstico: devuelve la lista de problemas
// (vacía si todo cuadra) y nunca lanza, ni con un estado corrupto.
export function assertInvariants(st) {
  const problems = [];
  const bad = msg => { if (problems.length < 100) problems.push(msg); };
  try {
    if (!st || typeof st !== 'object' || Array.isArray(st)) return ['El estado no es un objeto.'];
    if (Number(st.schemaVersion) > SCHEMA_VERSION)
      bad(`schemaVersion ${st.schemaVersion} es más nueva que la soportada (${SCHEMA_VERSION}).`);
    const collections = ['accounts', 'movements', 'bote', 'shifts', 'recurring', 'scheduled', 'hora'];
    for (const k of collections) if (!Array.isArray(st[k])) bad(`Falta la colección ${k}.`);
    if (st.tombstones != null && !Array.isArray(st.tombstones)) bad('tombstones no es una lista.');
    for (const t of Array.isArray(st.tombstones) ? st.tombstones : [])
      if (!t || !['accounts','movements','bote','shifts','recurring','scheduled','hora'].includes(t.c) ||
          !t.id || !(t.at > 0)) bad('Tombstone mal formado.');
    const accounts = Array.isArray(st.accounts) ? st.accounts : [];
    const movements = Array.isArray(st.movements) ? st.movements : [];
    const bote = Array.isArray(st.bote) ? st.bote : [];
    const shifts = Array.isArray(st.shifts) ? st.shifts : [];
    const recurring = Array.isArray(st.recurring) ? st.recurring : [];
    const scheduled = Array.isArray(st.scheduled) ? st.scheduled : [];
    if (!accounts.length) bad('No hay cuentas.');
    if (accounts.length && !accounts.some(a => a.type === 'efectivo')) bad('No hay cuenta Efectivo.');
    for (const [name, rows] of [['cuentas', accounts], ['movimientos', movements],
        ['bote', bote], ['turnos', shifts], ['pagos fijos', recurring], ['pagos con fecha', scheduled], ['bolsa de horas', Array.isArray(st.hora) ? st.hora : []]]) {
      const seen = new Set();
      for (const r of rows) {
        if (r?.id == null || r.id === '') { bad(`Fila sin id en ${name}.`); continue; }
        if (seen.has(String(r.id))) bad(`Id duplicado en ${name}: ${r.id}.`);
        seen.add(String(r.id));
      }
    }
    const accountIds = new Set(accounts.map(a => String(a.id)));
    const movementById = new Map(movements.map(m => [String(m.id), m]));
    for (const m of movements) {
      if (!isDateStr(m.date)) bad(`Movimiento ${m.id} con fecha no válida: ${m.date}.`);
      if (!Number.isInteger(m.amountCents) || m.amountCents < 0 || m.amountCents > LIMITS.MAX_CENTS)
        bad(`Movimiento ${m.id} con importe no válido: ${m.amountCents}.`);
      if (!['gasto', 'ingreso'].includes(m.kind)) bad(`Movimiento ${m.id} con tipo no válido: ${m.kind}.`);
      if (!accountIds.has(String(m.accountId))) bad(`Movimiento ${m.id} en cuenta desconocida: ${m.accountId}.`);
      if (m.origin != null && !['cierre-dia', 'manual'].includes(m.origin))
        bad(`Movimiento ${m.id} con origin no válido: ${m.origin}.`);
      if (m.link?.id != null) {
        const dest = m.link.type === 'scheduled' ? scheduled
          : m.link.type === 'recurring' ? recurring
          : m.link.type === 'bote' ? bote : null;
        if (dest && !dest.some(r => String(r.id) === String(m.link.id)))
          bad(`Movimiento ${m.id} enlaza un ${m.link.type} que no existe: ${m.link.id}.`);
      }
    }
    const shiftByDate = new Map();
    for (const sh of shifts) {
      if (!isDateStr(sh.date)) bad(`Turno ${sh.id} con fecha no válida: ${sh.date}.`);
      if (shiftByDate.has(sh.date)) bad(`Dos turnos el mismo día: ${sh.date}.`);
      shiftByDate.set(sh.date, sh);
      if (!['trabajado', 'libre', 'vacaciones', 'baja', 'festivo', 'previsto'].includes(sh.type))
        bad(`Turno del ${sh.date} con tipo no válido: ${sh.type}.`);
    }
    const boteDates = new Set();
    for (const b of bote) {
      if (!isDateStr(b.date)) bad(`Bote con fecha no válida: ${b.date}.`);
      if (boteDates.has(b.date)) bad(`Dos botes el mismo día: ${b.date}.`);
      boteDates.add(b.date);
      if (!Number.isInteger(b.amountCents) || b.amountCents < 0 || b.amountCents > LIMITS.MAX_CENTS)
        bad(`Bote del ${b.date} con importe no válido: ${b.amountCents}.`);
      if (Number.isFinite(b.cashCents) && Number.isFinite(b.cardCents) &&
          b.cashCents + b.cardCents !== b.amountCents)
        bad(`Bote del ${b.date}: efectivo + tarjeta no suma el total.`);
      const legIds = [...new Set([...(b.movementIds || []), ...(b.movementId ? [b.movementId] : [])])];
      let legSum = 0;
      for (const id of legIds) {
        const mv = movementById.get(String(id));
        if (!mv) { bad(`Bote del ${b.date} enlaza un movimiento que no existe: ${id}.`); continue; }
        legSum += mv.amountCents;
        if (mv.kind !== 'ingreso') bad(`Pata del bote del ${b.date} no es un ingreso.`);
        if (mv.date !== b.date) bad(`Pata del bote del ${b.date} con otra fecha: ${mv.date}.`);
      }
      if (legIds.length && legSum !== b.amountCents)
        bad(`Bote del ${b.date}: las patas suman ${legSum} y el bote es ${b.amountCents}.`);
      if (b.status === 'pendiente' && legIds.length) bad(`Bote pendiente del ${b.date} con patas en cuentas.`);
      if (b.incomeOff && legIds.length) bad(`Bote incomeOff del ${b.date} con patas en cuentas.`);
      if (b.status !== 'pendiente' && b.amountCents > 0 && !legIds.length && !b.historical && !b.incomeOff)
        bad(`Bote cobrado del ${b.date} sin patas y sin marcar histórico ni incomeOff.`);
      const sh = shiftByDate.get(b.date);
      if (isDateStr(b.date) && sh?.type !== 'trabajado')
        bad(`Día con bote no marcado como trabajado: ${b.date}.`);
    }
    for (const rec of recurring) {
      if (rec.skippedPeriods != null) {
        if (!Array.isArray(rec.skippedPeriods))
          bad(`Pago fijo ${rec.name || rec.id} con skippedPeriods que no es lista.`);
        else {
          const seenSkip = new Set();
          for (const per of rec.skippedPeriods) {
            if (!isPeriodStr(per)) bad(`Pago fijo ${rec.name || rec.id} con periodo omitido no válido: ${per}.`);
            if (seenSkip.has(per)) bad(`Pago fijo ${rec.name || rec.id} con periodo omitido duplicado: ${per}.`);
            seenSkip.add(per);
            if (rec.paidPeriods?.[per])
              bad(`Pago fijo ${rec.name || rec.id} apuntado y omitido en ${per}.`);
          }
        }
      }
      if (rec.everyMonths != null && !EVERY_MONTHS_OPTIONS.includes(rec.everyMonths))
        bad(`Pago fijo ${rec.name || rec.id} con everyMonths no válido: ${rec.everyMonths}.`);
      if (rec.anchorPeriod != null && !isPeriodStr(rec.anchorPeriod))
        bad(`Pago fijo ${rec.name || rec.id} con anchorPeriod no válido: ${rec.anchorPeriod}.`);
      for (const [period, mid] of Object.entries(rec.paidPeriods || {})) {
        if (!movementById.has(String(mid)))
          bad(`Pago fijo ${rec.name || rec.id} apuntado en ${period} sin movimiento.`);
        if (!isRecurringPeriod(rec, period))
          bad(`Pago fijo ${rec.name || rec.id} apuntado fuera de ciclo en ${period}.`);
      }
    }
    for (const p of scheduled) {
      if (p.paidMovementId && !movementById.has(String(p.paidMovementId)))
        bad(`Pago ${p.name || p.id} apuntado sin movimiento.`);
    }
    { // Un movimiento, un dueño: compartido entre bote/pagos se desapunta dos veces.
      const claimed = new Map();
      const claim = (mid, owner) => {
        if (mid == null) return;
        if (claimed.has(String(mid))) bad(`Movimiento ${mid} compartido entre ${claimed.get(String(mid))} y ${owner}.`);
        else claimed.set(String(mid), owner);
      };
      for (const b of bote) for (const id of new Set([...(b.movementIds || []), ...(b.movementId ? [b.movementId] : [])])) claim(id, `el bote del ${b.date}`);
      for (const rec of recurring) for (const [per, mid] of Object.entries(rec.paidPeriods || {})) claim(mid, `el pago ${rec.name || rec.id} de ${per}`);
      for (const p2 of scheduled) claim(p2.paidMovementId, `el pago ${p2.name || p2.id}`);
      const transfers = new Map();
      for (const m of movements) if (m.link?.type === 'transfer') {
        const rows = transfers.get(String(m.link.id)) || [];
        rows.push(m); transfers.set(String(m.link.id), rows);
      }
      for (const [tid, rows] of transfers) {
        const ok = rows.length === 2 && rows[0].kind !== rows[1].kind &&
          rows[0].amountCents === rows[1].amountCents && rows[0].date === rows[1].date &&
          String(rows[0].accountId) !== String(rows[1].accountId);
        if (!ok) bad(`Transferencia ${tid} incompleta o descuadrada (${rows.length} patas).`);
      }
    }
    for (const h of Array.isArray(st.hora) ? st.hora : []) {
      if (!isDateStr(h.date)) bad(`Ajuste de bolsa con fecha no válida: ${h.date}.`);
      if (!Number.isInteger(h.minutes) || Math.abs(h.minutes) > LIMITS.MAX_HORA_MINUTES)
        bad(`Ajuste de bolsa del ${h.date} con minutos no válidos: ${h.minutes}.`);
    }
    const s = st.settings;
    if (s && typeof s === 'object') {
      if (s.salaryCents != null && (!Number.isInteger(s.salaryCents) ||
          s.salaryCents < 0 || s.salaryCents > LIMITS.MAX_CENTS))
        bad(`salaryCents no válido: ${s.salaryCents}.`);
      if (s.spendHorizon != null && !['month', 'payday'].includes(s.spendHorizon))
        bad(`spendHorizon no válido: ${s.spendHorizon}.`);
      if (s.nextPayDate != null && !isDateStr(s.nextPayDate))
        bad(`nextPayDate no válida: ${s.nextPayDate}.`);
      if (s.vacationCountMode != null && !['naturales', 'laborables'].includes(s.vacationCountMode))
        bad(`vacationCountMode no válido: ${s.vacationCountMode}.`);
      if (s.vacationDays != null && (!Number.isFinite(s.vacationDays) || s.vacationDays < 0 || s.vacationDays > LIMITS.MAX_VACATION_DAYS))
        bad(`vacationDays fuera de rango: ${s.vacationDays}.`);
      if (s.budgets != null) {
        if (typeof s.budgets !== 'object' || Array.isArray(s.budgets))
          bad('budgets no es un mapa por tipo.');
        else for (const k of ['gasto', 'ingreso']) {
          const map = s.budgets[k];
          if (map == null) continue;
          if (typeof map !== 'object' || Array.isArray(map)) { bad(`budgets.${k} no es un mapa.`); continue; }
          for (const [cat, cents] of Object.entries(map))
            if (!cat.trim() || !Number.isInteger(cents) || cents <= 0 || cents > LIMITS.MAX_CENTS)
              bad(`Presupuesto no válido en ${k}: ${cat}.`);
        }
      }
      if (s.localHolidays != null) {
        if (typeof s.localHolidays !== 'object' || Array.isArray(s.localHolidays))
          bad('localHolidays no es un mapa fecha → nombre.');
        else for (const [date, name] of Object.entries(s.localHolidays))
          if (!isDateStr(date) || typeof name !== 'string')
            bad(`Festivo local no válido: ${date}.`);
      }
    }
    if (st.categories && typeof st.categories === 'object' && !Array.isArray(st.categories)) {
      for (const k of ['gasto', 'ingreso']) {
        const list = st.categories[k];
        if (list == null) continue;
        if (!Array.isArray(list)) { bad(`categories.${k} no es una lista.`); continue; }
        const seen = new Set();
        for (const c of list) {
          if (typeof c !== 'string' || !c.trim()) bad(`Categoría vacía en ${k}.`);
          else if (seen.has(normalizeText(c))) bad(`Categoría duplicada en ${k}: ${c}.`);
          seen.add(normalizeText(c));
        }
      }
    }
  } catch (err) {
    bad(`No se pudo comprobar el estado: ${err?.message || err}`);
  }
  return problems;
}

// --- Copia de seguridad: exportar / importar (acepta el formato de Muse y el propio) ---
export function exportBackup(st) {
  return JSON.stringify({ app: 'Áine', version: SCHEMA_VERSION, schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data: st }, null, 2);
}
const clampCents = v => Math.min(LIMITS.MAX_CENTS, Math.max(-LIMITS.MAX_CENTS, roundHalfAway(v)));
const centsOf = row => {
  for (const k of ['amountCents', 'amount_cents', 'cents']) {
    const v = numericValue(row?.[k]); // «4500» y «1250,5» siguen en céntimos
    if (v !== null) return clampCents(v);
  }
  for (const k of ['amountEuros', 'amount_euros', 'amount', 'importe']) {
    if (Number.isFinite(row?.[k])) return parseEUR(row[k]) ?? clampCents(row[k] * 100);
    if (typeof row?.[k] === 'string') { const c = parseEUR(row[k]); if (c !== null) return c; }
  }
  return 0;
};
const pick = (obj, keys) => { for (const k of keys) if (Array.isArray(obj?.[k])) return obj[k]; return []; };

// Importación completa con alias heredados (Argent, Muse, v3–v10):
// parsea el texto y construye el estado. La carga del estado propio
// ya guardado usa migrateState, que se salta el rodeo JSON cuando el
// estado ya viene en formato canónico (v11 Fase 5.8).
const COLLECTIONS = ['accounts','cuentas','movements','money_movements','moneyMovements','movimientos',
  'bote','bote_entries','boteEntries','tips','shifts','turnos','days','dias',
  'recurring','recurring_payments','recurringPayments','pagos_fijos',
  'scheduled','scheduled_payments','scheduledPayments','pagos_programados',
  'hora','horas','hora_movements','horaMovements','bolsa','categories_gasto','categories_ingreso','tombstones'];
const KNOWN = [...COLLECTIONS, 'categories','categorias','settings'];
export function importLegacy(jsonText) {
  let parsed;
  try { parsed = JSON.parse(String(jsonText ?? '').replace(/^\uFEFF/, '')); } catch { throw new Error('El archivo no es un JSON válido.'); }
  // Copia de una Áine más nueva (version del envoltorio o schemaVersion del
  // estado): se rechaza entera antes de tocar nada. Las copias antiguas
  // (v1, Argent sin versión) se migran abajo rellenando lo que falte.
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    const schema = Math.max(Number(parsed.schemaVersion) || 0,
      Number(parsed.data?.schemaVersion) || 0);
    const wrapped = normalizeText(parsed.app) === 'aine' ||
      (parsed.data && typeof parsed.data === 'object');
    if (schema > SCHEMA_VERSION || (wrapped && Number(parsed.version) > SCHEMA_VERSION))
      throw new Error('Esta copia es de una versión más nueva de Áine: actualiza la app antes de importarla.');
  }
  const src = parsed?.data && typeof parsed.data === 'object' ? parsed.data : parsed;
  if (!src || typeof src !== 'object' || Array.isArray(src)) throw new Error('La copia no tiene datos reconocibles.');
  return buildState(src);
}
function buildState(src) {
  // Una colección presente que no es una lista no se descarta en silencio
  // (eso perdería datos al importar): la copia se rechaza entera.
  for (const k of COLLECTIONS)
    if (k in src && src[k] !== undefined && !Array.isArray(src[k]))
      throw new Error(`La copia está dañada: «${k}» no es una lista. No se ha importado nada.`);
  for (const k of ['categories', 'categorias'])
    if (k in src && src[k] !== undefined && src[k] !== null &&
        typeof src[k] !== 'object')
      throw new Error(`La copia está dañada: «${k}» no es una lista. No se ha importado nada.`);
  // Argent exporta settings como tabla de una sola fila: [{...}]. Se acepta
  // esa forma exacta (una fila objeto) y el objeto propio de Áine; cualquier
  // otra cosa sigue siendo copia dañada.
  if ('settings' in src && src.settings !== undefined && src.settings !== null &&
      !((typeof src.settings === 'object' && !Array.isArray(src.settings)) ||
        (Array.isArray(src.settings) && src.settings.length === 1 &&
         src.settings[0] && typeof src.settings[0] === 'object' && !Array.isArray(src.settings[0]))))
    throw new Error('La copia está dañada: «settings» no es un objeto. No se ha importado nada.');
  const DATA_KEYS = [...COLLECTIONS.filter(k => !k.startsWith('categories_')), 'categories', 'categorias'];
  if (!DATA_KEYS.some(k => Array.isArray(src[k]) && src[k].length))
    throw new Error('La copia no parece de Áine ni de Argent: no se ha importado nada.');
  const st = emptyState();
  // Informe de carga (v11 Fase 1): qué filas se descartan al normalizar,
  // para que ninguna ruta pierda datos en silencio. No se persiste:
  // viaja como propiedad no enumerable del estado devuelto.
  const report = { dropped: { accounts: 0, movements: 0, bote: 0, shifts: 0,
    recurring: 0, scheduled: 0, hora: 0 }, repaired: [] };
  const countDropped = (key, rows, keep) => {
    report.dropped[key] += rows.filter(r => !keep(r)).length;
  };
  const str = (v, max = LIMITS.MAX_TEXT_CHARS) => typeof v === 'string' ? v.slice(0, max) : '';
  const intOr = (v, d) => { const n = numericValue(v); return n === null ? d : roundHalfAway(n); };
  const kindOf = v => ['ingreso','income','entrada','abono','credito'].includes(normalizeText(v).trim()) ? 'ingreso' : 'gasto';
  // Fechas con hora (ISO completo de Argent) valen por su día.
  const dateOf = v => {
    if (isDateStr(v)) return v;
    if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}[T ]/.test(v) && isDateStr(v.slice(0, 10))) return v.slice(0, 10);
    return null;
  };
  const idOf = v => (typeof v === 'string' && v) || typeof v === 'number' ? String(v) : uid();
  const linkOf = link => {
    if (!link || typeof link !== 'object') return null;
    if (!['bote', 'recurring', 'scheduled', 'transfer'].includes(link.type)) return null;
    if (!((typeof link.id === 'string' && link.id) || typeof link.id === 'number')) return null;
    const out = { type: link.type, id: String(link.id) };
    if (link.type === 'recurring') {
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(link.period || '')) return null;
      out.period = link.period;
    }
    return out;
  };
  // updatedAt (v11 Fase 3.2): marca de edición por fila para la fusión
  // entre aparatos. Opcional: las copias antiguas no la traen y se
  // conservan sin ella (la fusión trata su ausencia como conflicto si
  // el contenido difiere, nunca como «más nuevo»).
  const upd = row => {
    const v = numericValue(row?.updatedAt ?? row?.updated_at);
    return v !== null && v > 0 ? { updatedAt: Math.round(v) } : {};
  };
  // Copia absurda (no cabe en el dispositivo): se rechaza entera, no a medias.
  for (const k of KNOWN) if (Array.isArray(src[k]) && src[k].length > LIMITS.MAX_ROWS_PER_COLLECTION)
    throw new Error('La copia es demasiado grande: no se ha importado nada.');
  // IDs únicos: regenerar duplicados, pero recordar el id original de cada
  // fila (_origId, temporal) para desambiguar después las referencias que
  // apuntaban a ese id repetido por fecha/importe/cuenta, en vez de que
  // todas sigan a la primera fila y la segunda quede huérfana o duplicada.
  const dedupe = rows => {
    const seen = new Set();
    for (const r of rows) {
      r._origId = r.id;
      if (seen.has(r.id)) r.id = uid();
      seen.add(r.id);
    }
  };
  const origGroups = rows => {
    const groups = new Map();
    for (const r of rows) {
      const key = String(r._origId ?? r.id);
      const group = groups.get(key) || [];
      group.push(r); groups.set(key, group);
    }
    return groups;
  };
  // Mejor candidato según una puntuación; en empate, el primero (orden de la copia).
  const bestOf = (candidates, score) => {
    let best = null, bestScore = -Infinity;
    for (const c of candidates) {
      const s = score(c);
      if (s > bestScore) { best = c; bestScore = s; }
    }
    return best;
  };
  const accounts = pick(src, ['accounts', 'cuentas']);
  // Una fila sin ningún campo de cuenta ({}) no es una cuenta reconocible:
  // no se inventa una «Cuenta 1» que haga pasar el archivo por copia válida.
  const ACCOUNT_FIELDS = ['id', 'name', 'nombre', 'type', 'tipo', 'kind', 'openingCents', 'opening_cents',
    'openingEuros', 'opening_euros', 'openingDate', 'opening_date',
    'openingBaselineCents', 'opening_baseline_cents', 'excludeFromSpendable',
    'exclude_from_spendable'];
  countDropped('accounts', accounts, a => a && typeof a === 'object' && !Array.isArray(a) &&
    ACCOUNT_FIELDS.some(k => a[k] !== undefined && a[k] !== null && a[k] !== ''));
  const meaningfulAccounts = accounts.filter(a => a && typeof a === 'object' && !Array.isArray(a) &&
    ACCOUNT_FIELDS.some(k => a[k] !== undefined && a[k] !== null && a[k] !== ''));
  if (meaningfulAccounts.length) {
    st.accounts = meaningfulAccounts.map((a, i) => {
      const openingEuros = a.openingEuros ?? a.opening_euros;
      const baseline = numericValue(a.openingBaselineCents ?? a.opening_baseline_cents);
      return {
        id: idOf(a.id),
        name: str(a.name || a.nombre, LIMITS.MAX_NAME_CHARS) || `Cuenta ${i + 1}`,
        type: ({ efectivo: 'efectivo', cash: 'efectivo', banco: 'banco', bank: 'banco', tarjeta: 'tarjeta', card: 'tarjeta', otra: 'otra', other: 'otra' })[normalizeText(a.type || a.tipo || a.kind).trim()]
          || (normalizeText(a.name || a.nombre).includes('efectivo') ? 'efectivo' : 'banco'),
        openingCents: clampCents(intOr(a.openingCents ?? a.opening_cents ??
          (openingEuros !== undefined && openingEuros !== null
            ? (parseEUR(openingEuros) ?? (numericValue(openingEuros) ?? 0) * 100) : undefined), 0)),
        openingDate: dateOf(a.openingDate || a.opening_date),
        openingBaselineCents: baseline === null ? null : clampCents(baseline),
        confirmed: a.confirmed !== false,
        // v10: solo se guarda si es true; ausente = cuenta en «puedes gastar».
        ...((a.excludeFromSpendable ?? a.exclude_from_spendable) === true
          ? { excludeFromSpendable: true } : {}),
        ...upd(a),
      };
    });
    dedupe(st.accounts);
    if (!st.accounts.some(a => a.type === 'efectivo')) {
      const taken = new Set(st.accounts.map(a => a.id));
      st.accounts.unshift({ id: taken.has('efectivo') ? uid() : 'efectivo', name: 'Efectivo', type: 'efectivo', openingCents: 0, openingDate: null, openingBaselineCents: 0, confirmed: false, _origId: null });
    }
  }
  // Cuentas que compartían id en la copia: la referencia se desambigua con
  // el contexto de la fila que la trae (nota, método del bote, importe…).
  const accountGroups = origGroups(st.accounts);
  const accountCandidates = raw => accountGroups.get(String(raw)) || [];
  const accountId = raw => {
    const candidates = accountCandidates(raw);
    return candidates.length ? candidates[0].id : (bankAccount(st)?.id || st.accounts[0].id);
  };
  const resolveAccountId = (raw, score) => {
    const candidates = accountCandidates(raw);
    if (candidates.length <= 1) return accountId(raw);
    return bestOf(candidates, score).id;
  };
  // Argent enlaza movimientos con campos sueltos (boteEntryId,
  // recurringId+recurringPeriod) en vez de link:{...}. Un solo enlace
  // reconocible se reconstruye; si vinieran varios contradictorios, ninguno.
  const movementLink = m => {
    const explicit = linkOf(m.link);
    if (explicit) return explicit;
    const links = [];
    const boteId = m.boteEntryId ?? m.bote_entry_id;
    if (boteId != null) links.push(linkOf({ type: 'bote', id: boteId }));
    const recurringId = m.recurringId ?? m.recurring_id;
    if (recurringId != null)
      links.push(linkOf({ type: 'recurring', id: recurringId, period: m.recurringPeriod ?? m.recurring_period }));
    const scheduledId = m.scheduledId ?? m.scheduled_id ?? m.scheduledPaymentId ?? m.scheduled_payment_id;
    if (scheduledId != null) links.push(linkOf({ type: 'scheduled', id: scheduledId }));
    const valid = links.filter(Boolean);
    return valid.length === 1 && links.length === 1 ? valid[0] : null;
  };
  countDropped('movements', pick(src, ['movements', 'money_movements', 'moneyMovements', 'movimientos']),
    m => m && dateOf(m.date || m.fecha));
  st.movements = pick(src, ['movements', 'money_movements', 'moneyMovements', 'movimientos'])
    .filter(m => m && dateOf(m.date || m.fecha))
    .map(m => ({
      id: idOf(m.id), date: dateOf(m.date || m.fecha),
      // origin (v11 Fase 2.5): 'cierre-dia' es el gasto de Cerrar el día y
      // 'manual' un movimiento apuntado a mano con esa misma nota. Los
      // antiguos sin origin y con la nota exacta se marcan al cargar.
      ...((m.origin === 'cierre-dia' || m.origin === 'manual')
        ? { origin: m.origin }
        : (!movementLink(m) && (m.kind || m.tipo ? kindOf(m.kind || m.tipo) : 'gasto') === 'gasto' &&
           str(m.note || m.nota || m.name) === 'Gasto del día'
          ? { origin: 'cierre-dia' } : {})),
      // Sin tipo explícito, una pata de bote es un ingreso (Argent a veces
      // no trae kind); con tipo explícito manda el tipo, aunque descuadre.
      kind: (m.kind || m.tipo) ? kindOf(m.kind || m.tipo)
        : (movementLink(m)?.type === 'bote' ||
           normalizeText(m.category || m.categoria) === 'bote') ? 'ingreso' : 'gasto',
      amountCents: Math.abs(centsOf(m)), accountId: accountId(m.accountId ?? m.account_id),
      _rawAccountId: m.accountId ?? m.account_id,
      category: str(m.category || m.categoria, LIMITS.MAX_NAME_CHARS) || 'Otros', note: str(m.note || m.nota || m.name),
      link: movementLink(m), ...upd(m),
    }));
  dedupe(st.movements);
  const movementIds = new Set(st.movements.map(m => m.id));
  const movementGroups = origGroups(st.movements);
  // Referencia a un id de movimiento repetido en la copia: se elige el que
  // casa con quien lo reclama (fecha/tipo/importe), no siempre el primero.
  const movementRef = (raw, score) => {
    if (raw == null) return null;
    const candidates = movementGroups.get(String(raw)) || [];
    if (!candidates.length) return null;
    return (candidates.length === 1 ? candidates[0] : bestOf(candidates, score)).id;
  };
  countDropped('bote', pick(src, ['bote', 'bote_entries', 'boteEntries', 'tips']),
    b => b && dateOf(b.date || b.fecha));
  st.bote = pick(src, ['bote', 'bote_entries', 'boteEntries', 'tips'])
    .filter(b => b && dateOf(b.date || b.fecha))
    .map(b => {
      const date = dateOf(b.date || b.fecha);
      const amountCents = Math.abs(centsOf(b));
      const cashIn = numericValue(b.cashCents ?? b.cash_cents);
      const cardIn = numericValue(b.cardCents ?? b.card_cents);
      const legScore = mv =>
        (mv.date === date ? 100 : -100) + (mv.kind === 'ingreso' ? 50 : -50) +
        (mv.amountCents === amountCents ? 40 : 0) +
        (cashIn !== null && mv.amountCents === Math.round(cashIn) ? 20 : 0) +
        (cardIn !== null && mv.amountCents === Math.round(cardIn) ? 20 : 0) +
        (normalizeText(mv.category) === 'bote' ? 10 : 0);
      return {
        id: idOf(b.id), date, amountCents,
        status: ['pendiente','pending','sin cobrar','por cobrar','unpaid'].includes(normalizeText(b.status || b.estado).trim()) ? 'pendiente' : 'cobrado',
        note: str(b.note || b.nota), historical: !!b.historical, incomeOff: !!(b.incomeOff ?? b.income_off),
        method: ({ efectivo: 'efectivo', cash: 'efectivo', tarjeta: 'tarjeta', card: 'tarjeta', mixto: 'mixto', mixed: 'mixto' })[normalizeText(b.method || b.metodo).trim()] || 'efectivo',
        cashCents: cashIn === null ? null : roundHalfAway(cashIn),
        cardCents: cardIn === null ? null : roundHalfAway(cardIn),
        movementIds: [...new Set((Array.isArray(b.movementIds || b.movement_ids) ? (b.movementIds || b.movement_ids) : [])
          .map(raw => movementRef(raw, legScore)).filter(Boolean))],
        movementId: movementRef(b.movementId ?? b.movement_id, legScore),
        ...upd(b),
      };
    });
  dedupe(st.bote);
  const droppedBote = [];
  const boteByDate = new Map();
  for (const b of st.bote) {
    const prev = boteByDate.get(b.date);
    if (!prev) { boteByDate.set(b.date, b); continue; }
    // Fecha duplicada: un cobrado (dinero real) gana a un pendiente vacío.
    if (prev.status === 'pendiente' && b.status !== 'pendiente') {
      droppedBote.push(prev); boteByDate.set(b.date, b);
    } else droppedBote.push(b);
  }
  report.dropped.bote += droppedBote.length;
  st.bote = [...boteByDate.values()];
  const droppedBoteIds = new Set(droppedBote.map(b => b.id));
  const boteGroups = origGroups([...st.bote, ...droppedBote]);
  // Cuenta de cada movimiento cuando su id estaba repetido entre cuentas:
  // manda el contexto (nota «Bote · Tarjeta», método e importe del bote
  // dueño, nombre/tipo de cuenta citado en la nota o la categoría).
  const boteOwnerOf = m => {
    const explicit = st.bote.find(b => b.movementIds?.includes(m.id) || b.movementId === m.id);
    if (explicit) return explicit;
    if (m.link?.type === 'bote') {
      const candidates = (boteGroups.get(String(m.link.id)) || []).filter(b => !droppedBoteIds.has(b.id));
      if (candidates.length) return bestOf(candidates, b => (b.date === m.date ? 100 : -100) +
        (b.amountCents === m.amountCents ? 40 : 0));
    }
    return null;
  };
  for (const m of st.movements) {
    if (accountCandidates(m._rawAccountId).length <= 1) continue;
    const owner = boteOwnerOf(m);
    const text = normalizeText(`${m.note || ''} ${m.category || ''}`);
    m.accountId = resolveAccountId(m._rawAccountId, a => {
      let score = 0;
      if (text.includes('tarjeta')) score += a.type === 'efectivo' ? -50 : 50;
      if (text.includes('efectivo')) score += a.type === 'efectivo' ? 50 : -50;
      if (owner) {
        if (owner.method === 'efectivo') score += a.type === 'efectivo' ? 40 : -40;
        else if (owner.method === 'tarjeta') score += a.type === 'efectivo' ? -40 : 40;
        else if (owner.cashCents !== null && owner.cardCents !== null &&
                 owner.cashCents !== owner.cardCents) {
          if (m.amountCents === owner.cashCents) score += a.type === 'efectivo' ? 40 : -40;
          if (m.amountCents === owner.cardCents) score += a.type === 'efectivo' ? -40 : 40;
        }
      }
      const name = normalizeText(a.name).trim();
      if (name.length > 2 && text.includes(name)) score += 30;
      if (text.includes(a.type)) score += 20;
      return score;
    });
  }
  // Reconstruir enlace bote↔movimiento desde link, como en pagos. Si el id
  // del bote estaba repetido, la pata va al bote de su fecha/importe y el
  // link se reescribe a su id ya único (ida y vuelta estable).
  const accountTypeById = new Map(st.accounts.map(a => [a.id, a.type]));
  for (const m of st.movements) {
    if (m.link?.type !== 'bote') continue;
    const group = boteGroups.get(String(m.link.id)) || [];
    const candidates = group.filter(b => !droppedBoteIds.has(b.id));
    if (group.length && !candidates.length) continue; // bote descartado: su pata no crea dinero
    const b = candidates.length ? bestOf(candidates, cand =>
      (cand.date === m.date ? 100 : -100) +
      (cand.amountCents === m.amountCents ? 40 : 0) +
      (cand.cashCents === m.amountCents || cand.cardCents === m.amountCents ? 20 : 0) +
      (cand.movementIds?.includes(m.id) || cand.movementId === m.id ? 80 : 0) +
      (cand.status === 'cobrado' ? 10 : -10) +
      ((cand.method === 'efectivo') === (accountTypeById.get(m.accountId) === 'efectivo') ? 10 : 0))
      : boteByDate.get(m.date);
    if (b) {
      b.movementIds = [...new Set([...(b.movementIds || []), m.id])];
      if (!b.movementId) b.movementId = m.id;
      m.link = { type: 'bote', id: b.id };
    }
  }
  // Referencias a movimientos que no pueden ser pata del bote (ID duplicado
  // que en realidad era un gasto) se sueltan; el movimiento se queda.
  const movementById = new Map(st.movements.map(m => [m.id, m]));
  for (const b of st.bote) {
    const plausible = id => {
      const mv = movementById.get(id);
      // Una pata del bote es un ingreso de ese mismo día; un gasto o un
      // ingreso de otro día enlazado por error es dinero ajeno: se suelta
      // la referencia y el movimiento se queda como movimiento normal.
      return mv && mv.kind === 'ingreso' && mv.date === b.date;
    };
    b.movementIds = (b.movementIds || []).filter(plausible);
    if (b.movementId && !plausible(b.movementId)) b.movementId = b.movementIds[0] || null;
  }
  for (const b of st.bote) {
    if (!b.movementId && b.movementIds?.length) b.movementId = b.movementIds[0];
    if (b.method === 'mixto') {
      if (b.cashCents === null && b.cardCents === null && b.movementIds?.length) {
        b.cashCents = 0;
        for (const mid of b.movementIds) {
          const mv = movementById.get(mid);
          if (mv && accountTypeById.get(mv.accountId) === 'efectivo') b.cashCents += mv.amountCents;
        }
      } else if (b.cashCents === null && b.cardCents !== null) b.cashCents = b.amountCents - b.cardCents;
      b.cashCents = Math.min(b.amountCents, Math.max(0, Math.round(b.cashCents ?? Math.round(b.amountCents / 2))));
      b.cardCents = b.amountCents - b.cashCents;
    } else if (b.method === 'tarjeta') { b.cashCents = 0; b.cardCents = b.amountCents; }
    else { b.cashCents = b.amountCents; b.cardCents = 0; }
  }
  const typeMap = { seguido: 'trabajado', partido: 'trabajado', trabajado: 'trabajado', libre: 'libre', descanso: 'libre', vacaciones: 'vacaciones', vacacion: 'vacaciones', baja: 'baja', enfermo: 'baja', festivo: 'festivo', previsto: 'previsto', planned: 'previsto', worked: 'trabajado', off: 'libre', holiday: 'festivo', public_holiday: 'festivo', vacation: 'vacaciones', pto: 'vacaciones' };
  countDropped('shifts', pick(src, ['shifts', 'turnos', 'days', 'dias']),
    s2 => s2 && dateOf(s2.date || s2.fecha));
  st.shifts = pick(src, ['shifts', 'turnos', 'days', 'dias'])
    .filter(s2 => s2 && dateOf(s2.date || s2.fecha))
    .map(s2 => ({
      id: idOf(s2.id), date: dateOf(s2.date || s2.fecha),
      type: (s2.planned === true || s2.planned === 1 || s2.planned === '1') ? 'previsto'
        : typeMap[normalizeText(s2.type || s2.tipo || s2.kind)] || 'trabajado',
      start: isTimeStr(s2.start || s2.start1 || s2.inicio || s2.start_time) ? (s2.start || s2.start1 || s2.inicio || s2.start_time) : null,
      end: isTimeStr(s2.end || s2.end1 || s2.fin || s2.end_time) ? (s2.end || s2.end1 || s2.fin || s2.end_time) : null,
      shiftMode: normalizeText(s2.shiftMode || s2.shift_mode || s2.modo || s2.kind) === 'partido' ||
        (!(s2.shiftMode || s2.shift_mode || s2.modo) && (s2.start2 || s2.inicio2 || s2.end2 || s2.fin2)) ? 'partido' : 'seguido',
      start2: isTimeStr(s2.start2 || s2.inicio2) ? (s2.start2 || s2.inicio2) : null,
      end2: isTimeStr(s2.end2 || s2.fin2) ? (s2.end2 || s2.fin2) : null,
      breakMinutes: Math.min(LIMITS.MAX_BREAK_MINUTES, Math.max(0, intOr(s2.breakMinutes ?? s2.break_minutes ?? s2.descanso_minutos, 0))),
      note: str(s2.note || s2.nota), auto: !!(s2.auto || s2.autoFromBote || s2.auto_from_bote),
      convertedFromPrevisto: !!s2.convertedFromPrevisto, confirmedFromPrevisto: !!s2.confirmedFromPrevisto,
      previousType: (typeMap[normalizeText(s2.type || s2.tipo || s2.kind)] === 'trabajado' &&
        typeMap[normalizeText(s2.previousType || s2.previous_type)] !== 'trabajado')
        ? (typeMap[normalizeText(s2.previousType || s2.previous_type)] || null) : null,
      ...upd(s2),
    }));
  dedupe(st.shifts);
  const seenShift = new Set();
  const shiftsBeforeDedupe = st.shifts.length;
  st.shifts = st.shifts.filter(s2 => (seenShift.has(s2.date) ? false : seenShift.add(s2.date)));
  report.dropped.shifts += shiftsBeforeDedupe - st.shifts.length;
  for (const s2 of st.shifts) if (!['trabajado', 'previsto'].includes(s2.type)) {
    s2.start = null; s2.end = null; s2.start2 = null; s2.end2 = null;
    s2.shiftMode = 'seguido'; s2.breakMinutes = 0;
  }
  { // día con bote = trabajado, también pendiente a 0 (con mapa: sin O(n²))
    const shiftByDate = new Map(st.shifts.map(s2 => [s2.date, s2]));
    for (const b of st.bote) {
      const sh = shiftByDate.get(b.date);
      if (!sh) {
        const auto = { id: uid(), date: b.date, type: 'trabajado', start: null, end: null, note: '', auto: true };
        st.shifts.push(auto); shiftByDate.set(b.date, auto);
      } else if (sh.type !== 'trabajado') {
        if (sh.type === 'previsto') sh.convertedFromPrevisto = true;
        sh.previousType = sh.type; sh.type = 'trabajado'; sh.auto = false;
        sh.start = sh.start || null; sh.end = sh.end || null;
      }
    }
  }
  countDropped('recurring', pick(src, ['recurring', 'recurring_payments', 'recurringPayments', 'pagos_fijos']),
    r => r && typeof r === 'object');
  st.recurring = pick(src, ['recurring', 'recurring_payments', 'recurringPayments', 'pagos_fijos'])
    .filter(r => r && typeof r === 'object')
    .map(r => {
      const amountCents = Math.abs(centsOf(r));
      const day = Math.min(31, Math.max(1, intOr(r.day ?? r.dayOfMonth ?? r.day_of_month, 1)));
      const kind = kindOf(r.kind || r.tipo);
      const name = str(r.name || r.nombre, LIMITS.MAX_NAME_CHARS) || 'Pago fijo';
      const category = str(r.category || r.categoria, LIMITS.MAX_NAME_CHARS) || 'Otros';
      const pp = r.paidPeriods || r.paid_periods;
      const paidPeriods = {};
      // skippedPeriods (v11 Fase 2.4): lista de periodos omitidos; también
      // se acepta como mapa periodo->true de copias ajenas.
      const rawSkipped = r.skippedPeriods ?? r.skipped_periods ?? r.omitidos;
      const skippedPeriods = [...new Set(
        (Array.isArray(rawSkipped) ? rawSkipped
          : rawSkipped && typeof rawSkipped === 'object'
            ? Object.keys(rawSkipped).filter(k => rawSkipped[k]) : [])
          .filter(per => isPeriodStr(per) && !per.startsWith('0000')))].sort();
      if (pp && typeof pp === 'object' && !Array.isArray(pp)) for (const [per, mid] of Object.entries(pp)) {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(per)) continue;
        const due = recurringDueDate({ day, lastDay: isLastDayRecurring(r), endDate: dateOf(r.endDate || r.end_date || r.endsOn || r.ends_on) }, per);
        const chosen = movementRef(mid, mv =>
          (mv.date === due ? 60 : mv.date.startsWith(per) ? 30 : -30) +
          (mv.amountCents === amountCents ? 40 : 0) + (mv.kind === kind ? 30 : -30) +
          (String(mv._rawAccountId) === String(r.accountId ?? r.account_id) ? 20 : 0) +
          (mv.note === name ? 20 : 0) + (mv.category === category ? 10 : 0));
        if (chosen) paidPeriods[per] = chosen;
      }
      return {
        id: idOf(r.id), name,
        amountCents,
        day, lastDay: isLastDayRecurring(r),
        kind, kindExplicit: !!(r.kind || r.tipo),
        accountId: accountId(r.accountId ?? r.account_id), _rawAccountId: r.accountId ?? r.account_id,
        category,
        createdAt: dateOf(r.createdAt || r.created_at) || (() => {
          const ts = numericValue(r.createdAt ?? r.created_at);
          if (ts === null || ts <= 0) return null;
          const d = new Date(ts < 1e11 ? ts * 1000 : ts); // Argent: epoch ms
          return Number.isFinite(d.getTime()) ? todayStr(d) : null;
        })(),
        endDate: dateOf(r.endDate || r.end_date || r.endsOn || r.ends_on),
        everyMonths: normalizeEveryMonths(r.everyMonths ?? r.every_months ?? r.frequencyMonths ?? r.intervalMonths),
        anchorPeriod: isPeriodStr(r.anchorPeriod || r.anchor_period || r.startPeriod || r.firstPeriod)
          ? (r.anchorPeriod || r.anchor_period || r.startPeriod || r.firstPeriod) : null,
        paidPeriods,
        ...(skippedPeriods.length ? { skippedPeriods } : {}),
        ...upd(r),
      };
    });
  dedupe(st.recurring);
  const recGroups = origGroups(st.recurring);
  for (const m of st.movements) {
    if (m.link?.type !== 'recurring') continue;
    const candidates = recGroups.get(String(m.link.id)) || [];
    if (!candidates.length) continue;
    const period = m.link.period;
    const rec = bestOf(candidates, cand =>
      (m.date === recurringDueDate(cand, period) ? 60 : m.date.startsWith(period) ? 30 : -30) +
      (m.amountCents === cand.amountCents ? 40 : 0) + (m.kind === cand.kind ? 15 : -15) +
      (String(m._rawAccountId) === String(cand._rawAccountId) ? 20 : 0) +
      (m.note === cand.name ? 20 : 0) + (m.category === cand.category ? 10 : 0) +
      (cand.paidPeriods[period] === m.id ? 80 : cand.paidPeriods[period] ? -35 : 0));
    // Con id único, un periodo ya apuntado con otro movimiento manda (la
    // copia duplicada por enlace se descarta después); con id repetido, la
    // pata desambigua y el pago que casa queda apuntado con su movimiento.
    if (!rec.paidPeriods[period] || candidates.length > 1) {
      rec.paidPeriods[period] = m.id;
      m.link = { type: 'recurring', id: rec.id, period };
    }
  }
  // Cuenta del pago fijo si su id estaba repetido: la del movimiento que lo
  // apunta, o la citada por nombre/tipo en el propio pago.
  for (const rec of st.recurring) {
    if (accountCandidates(rec._rawAccountId).length <= 1) continue;
    const paidMov = Object.values(rec.paidPeriods)
      .map(mid => st.movements.find(mv => mv.id === mid)).find(Boolean);
    const text = normalizeText(`${rec.name} ${rec.category}`);
    rec.accountId = resolveAccountId(rec._rawAccountId, a =>
      (paidMov && paidMov.accountId === a.id ? 60 : 0) +
      (normalizeText(a.name).trim().length > 2 && text.includes(normalizeText(a.name).trim()) ? 30 : 0) +
      (text.includes(a.type) ? 20 : 0));
  }
  countDropped('scheduled', pick(src, ['scheduled', 'scheduled_payments', 'scheduledPayments', 'pagos_programados']),
    p2 => p2 && dateOf(p2.date || p2.fecha));
  st.scheduled = pick(src, ['scheduled', 'scheduled_payments', 'scheduledPayments', 'pagos_programados'])
    .filter(p2 => p2 && dateOf(p2.date || p2.fecha))
    .map(p2 => {
      const date = dateOf(p2.date || p2.fecha);
      const amountCents = Math.abs(centsOf(p2));
      const kind = kindOf(p2.kind || p2.tipo);
      const name = str(p2.name || p2.nombre, LIMITS.MAX_NAME_CHARS) || 'Pago';
      const category = str(p2.category || p2.categoria, LIMITS.MAX_NAME_CHARS) || 'Otros';
      return {
        id: idOf(p2.id), name,
        amountCents, date,
        kind, kindExplicit: !!(p2.kind || p2.tipo),
        accountId: accountId(p2.accountId ?? p2.account_id), _rawAccountId: p2.accountId ?? p2.account_id,
        category,
        paidMovementId: movementRef(p2.paidMovementId ?? p2.paid_movement_id, mv =>
          (mv.date === date ? 60 : -30) + (mv.amountCents === amountCents ? 40 : 0) +
          (mv.kind === kind ? 30 : -30) +
          (String(mv._rawAccountId) === String(p2.accountId ?? p2.account_id) ? 20 : 0) +
          (mv.note === name ? 20 : 0) + (mv.category === category ? 10 : 0)),
        ...upd(p2),
      };
    });
  dedupe(st.scheduled);
  const schedGroups = origGroups(st.scheduled);
  for (const m of st.movements) {
    if (m.link?.type !== 'scheduled') continue;
    const candidates = schedGroups.get(String(m.link.id)) || [];
    if (!candidates.length) continue;
    const p2 = bestOf(candidates, cand =>
      (m.date === cand.date ? 60 : -30) + (m.amountCents === cand.amountCents ? 40 : 0) +
      (m.kind === cand.kind ? 15 : -15) +
      (String(m._rawAccountId) === String(cand._rawAccountId) ? 20 : 0) +
      (m.note === cand.name ? 20 : 0) + (m.category === cand.category ? 10 : 0) +
      (cand.paidMovementId === m.id ? 80 : cand.paidMovementId ? -35 : 0));
    if (!p2.paidMovementId || candidates.length > 1) {
      p2.paidMovementId = m.id;
      m.link = { type: 'scheduled', id: p2.id };
    }
  }
  for (const p2 of st.scheduled) {
    if (accountCandidates(p2._rawAccountId).length <= 1) continue;
    const paidMov = p2.paidMovementId
      ? st.movements.find(mv => mv.id === p2.paidMovementId) : null;
    const text = normalizeText(`${p2.name} ${p2.category}`);
    p2.accountId = resolveAccountId(p2._rawAccountId, a =>
      (paidMov && paidMov.accountId === a.id ? 60 : 0) +
      (normalizeText(a.name).trim().length > 2 && text.includes(normalizeText(a.name).trim()) ? 30 : 0) +
      (text.includes(a.type) ? 20 : 0));
  }
  countDropped('hora', pick(src, ['hora', 'horas', 'hora_movements', 'horaMovements', 'bolsa']),
    h => h && dateOf(h.date || h.fecha));
  st.hora = pick(src, ['hora', 'horas', 'hora_movements', 'horaMovements', 'bolsa'])
    .filter(h => h && dateOf(h.date || h.fecha))
    .map(h => ({
      id: idOf(h.id), date: dateOf(h.date || h.fecha),
      minutes: Math.min(LIMITS.MAX_HORA_MINUTES, Math.max(-LIMITS.MAX_HORA_MINUTES, intOr(h.minutes ?? h.minutos ??
        (() => { const hrs = numericValue(h.hours ?? h.horas ?? h.movementHours);
                 return hrs === null ? undefined : hrs * 60; })(), 0))),
      note: str(h.note || h.nota || h.concept), ...upd(h),
    }));
  dedupe(st.hora);
  if ('categories' in src || 'categorias' in src || 'categories_gasto' in src || 'categories_ingreso' in src) {
    const rawCats = src.categories ?? src.categorias;
    if (rawCats && typeof rawCats === 'object' && !Array.isArray(rawCats)) st.categories = normalizeCategories(rawCats);
    else if (Array.isArray(rawCats) && rawCats.some(c => c && typeof c === 'object' && (c.kind || c.tipo))) {
      st.categories = normalizeCategories({
        gasto: rawCats.filter(c => kindOf(c?.kind || c?.tipo) === 'gasto').map(c => c?.name || c?.nombre),
        ingreso: rawCats.filter(c => kindOf(c?.kind || c?.tipo) === 'ingreso').map(c => c?.name || c?.nombre),
      });
    } else if (Array.isArray(src.categories_gasto) || Array.isArray(src.categories_ingreso)) {
      st.categories = normalizeCategories({ gasto: src.categories_gasto, ingreso: src.categories_ingreso });
    } else st.categories = normalizeCategories(rawCats);
  }
  const s = Array.isArray(src.settings) ? src.settings[0]
    : src.settings && typeof src.settings === 'object' ? src.settings : {};
  // Festivos locales: solo fechas reales con nombre; nombre vacío = suprime
  // el festivo de ese día (se conserva a propósito).
  const localHolidays = {};
  const rawLocal = s.localHolidays ?? s.local_holidays;
  if (rawLocal && typeof rawLocal === 'object' && !Array.isArray(rawLocal)) {
    for (const [date, name] of Object.entries(rawLocal)) {
      if (Object.keys(localHolidays).length >= LIMITS.MAX_LOCAL_HOLIDAYS) break;
      if (isDateStr(date) && typeof name === 'string')
        localHolidays[date] = name.trim().slice(0, LIMITS.MAX_NAME_CHARS);
    }
  }
  const vacMode = normalizeText(s.vacationCountMode ?? s.vacation_count_mode);
  st.settings = {
    workdayMinutes: Math.min(LIMITS.MAX_WORKDAY_MINUTES, Math.max(1, intOr(s.workdayMinutes ?? s.workday_minutes ?? s.refMinutesPerDay ?? s.ref_minutes_per_day, PROFILE.workdayMinutes))),
    vacationDays: Math.min(LIMITS.MAX_VACATION_DAYS, Math.max(0, intOr(s.vacationDays ?? s.vacation_days ?? s.vacationDaysYear, PROFILE.vacationDays))),
    vacationCountMode: ['laborables', 'laborable', 'habiles', 'working'].includes(vacMode) ? 'laborables' : 'naturales',
    municipality: str(s.municipality ?? s.municipio, LIMITS.MAX_NAME_CHARS),
    localHolidays,
    theme: ['dark','light','system'].includes(s.theme) ? s.theme : 'dark',
    vibration: s.vibration !== false,
    boteIncome: ![false, 0, '0', 'false'].includes((v => typeof v === 'string' ? normalizeText(v).trim() : v)(s.boteIncome ?? s.bote_counts_as_income ?? s.boteCountsAsIncome ?? true)),
    salaryCents: (() => { const v = numericValue(s.salaryCents ?? s.salary_cents ?? s.salaryNetCents ?? s.salary_net_cents);
      return v === null ? null : Math.min(LIMITS.MAX_CENTS, Math.max(0, Math.round(v))); })(),
    // Presupuestos: copia anterior sin el campo -> {} (migración suave).
    budgets: normalizeBudgets(s.budgets ?? s.presupuestos ?? s.sobres),
    // Horizonte de «puedes gastar» (v11 Fase 2.1): opcional, ausente =
    // fin de mes + 7 días. Solo se guarda si es un valor reconocible.
    ...(Object.hasOwn(HOLIDAY_REGIONS, s.region) ? { region: s.region } : {}),
    ...(['month', 'payday'].includes(s.spendHorizon ?? s.spend_horizon)
      ? { spendHorizon: s.spendHorizon ?? s.spend_horizon } : {}),
    ...(dateOf(s.nextPayDate ?? s.next_pay_date ?? s.paydayDate)
      ? { nextPayDate: dateOf(s.nextPayDate ?? s.next_pay_date ?? s.paydayDate) } : {}),
  };
  // Reconciliación: duplicados por enlace fuera, pendiente sin patas, referencias colgantes limpias.
  const seenLink = new Set();
  const movementsBeforeLinkDedupe = st.movements.length;
  st.movements = st.movements.filter(m => {
    if (!m.link?.type) return true;
    const key = m.link.type === 'recurring' ? `recurring:${m.link.id}:${m.link.period}`
      : m.link.type === 'scheduled' ? `scheduled:${m.link.id}`
      : m.link.type === 'bote' ? `bote:${m.link.id}:${m.accountId}:${m.amountCents}:${m.note}`
      : m.link.type === 'transfer' ? `transfer:${m.link.id}:${m.accountId}:${m.kind}` : null;
    if (!key) return true;
    if (seenLink.has(key)) return false;
    seenLink.add(key); return true;
  });
  report.dropped.movements += movementsBeforeLinkDedupe - st.movements.length;
  // Las patas de un bote descartado por fecha duplicada no crean dinero.
  const droppedLegIds = new Set(droppedBote.flatMap(b => [...(b.movementIds || []), ...(b.movementId ? [b.movementId] : [])]));
  const keptLegIds = new Set(st.bote.flatMap(b => [...(b.movementIds || []), ...(b.movementId ? [b.movementId] : [])]));
  const movementsBeforeLegDrop = st.movements.length;
  st.movements = st.movements.filter(m =>
    !(m.link?.type === 'bote' && droppedBoteIds.has(String(m.link.id))) &&
    !(droppedLegIds.has(m.id) && !keptLegIds.has(m.id)));
  report.dropped.movements += movementsBeforeLegDrop - st.movements.length;
  const liveIds = new Set(st.movements.map(m => m.id));
  const liveMovementById = new Map(st.movements.map(m => [m.id, m]));
  for (const b of st.bote) {
    b.movementIds = [...new Set([...(b.movementIds || []),
      ...(b.movementId ? [b.movementId] : [])])].filter(id => liveIds.has(id));
    b.movementId = b.movementIds[0] || null;
    if (b.status === 'pendiente') {
      // Pendiente con patas (vinieran en movementIds o solo en movementId):
      // se sueltan los enlaces y el movimiento se queda como ingreso
      // normal. Borrarlo haría desaparecer dinero del saldo, y dejarlo
      // enlazado lo borraría en la siguiente ida y vuelta de la copia.
      for (const id of b.movementIds) {
        const mv = liveMovementById.get(id);
        if (mv?.link?.type === 'bote') mv.link = null;
      }
      b.movementIds = []; b.movementId = null;
      b.historical = false; b.incomeOff = false;
    }
  }
  // Ningún movimiento puede quedar enlazado a un bote pendiente.
  const pendingBoteIds = new Set(st.bote.filter(b => b.status === 'pendiente').map(b => b.id));
  for (const m of st.movements)
    if (m.link?.type === 'bote' && pendingBoteIds.has(String(m.link.id))) m.link = null;
  // Pata huérfana de un bote cobrado sin patas (o con patas que no suman):
  // un ingreso de ese día, por el importe que falta y con pinta de bote
  // (categoría/nota/enlace) es su pata; enlazarla evita contar el bote
  // histórico y el movimiento dos veces en el «entra» del mes.
  {
    const claimedLegIds = new Set(st.bote.flatMap(b => b.movementIds || []));
    for (const b of st.bote) {
      if (b.status === 'pendiente' || b.incomeOff || !(b.amountCents > 0)) continue;
      let legSum = (b.movementIds || [])
        .reduce((sum, id) => sum + (liveMovementById.get(id)?.amountCents || 0), 0);
      if (legSum >= b.amountCents) continue;
      const candidates = st.movements.filter(mv =>
        !claimedLegIds.has(mv.id) && mv.kind === 'ingreso' && mv.date === b.date &&
        mv.amountCents > 0 && mv.amountCents <= b.amountCents - legSum &&
        !(mv.link?.type === 'bote' && droppedBoteIds.has(String(mv.link.id))) &&
        (mv.link?.type === 'bote' || normalizeText(mv.category) === 'bote' ||
         normalizeText(mv.note).startsWith('bote')));
      // El histórico marcado solo reclama patas enlazadas a él: un ingreso
      // suelto con categoría Bote puede ser dinero aparte del histórico.
      const usable = b.historical
        ? candidates.filter(mv => mv.link?.type === 'bote' && String(mv.link.id) === b.id)
        : candidates;
      usable.sort((x, y) =>
        ((y.amountCents === b.amountCents - legSum) - (x.amountCents === b.amountCents - legSum)) ||
        y.amountCents - x.amountCents);
      for (const mv of usable) {
        if (legSum >= b.amountCents) break;
        if (mv.amountCents > b.amountCents - legSum) continue;
        b.movementIds.push(mv.id); claimedLegIds.add(mv.id);
        mv.link = { type: 'bote', id: b.id };
        legSum += mv.amountCents;
      }
      if (b.movementIds.length) b.movementId = b.movementIds[0];
    }
  }
  for (const b of st.bote) {
    if (b.status !== 'pendiente' && b.amountCents > 0 && !b.movementIds?.length && !b.movementId) b.historical = true;
    // incomeOff solo tiene sentido cobrado y sin patas; si hay patas, mandan
    // las patas (el dinero está en cuentas) y la marca se suelta.
    if (b.status === 'pendiente' || b.movementIds?.length || b.movementId) b.incomeOff = false;
    if (b.movementIds?.length) b.historical = false;
  }
  // Reconciliación de patas: un movimiento, un dueño (el bote reclama
  // primero), y si las patas no suman el bote manda el dinero que hay en
  // cuentas: el importe del bote pasa a ser lo que suman sus patas, con el
  // reparto efectivo/tarjeta que dicen las cuentas de las patas. Un bote a
  // cero con patas las suelta como ingresos normales, sin borrar dinero.
  const claimedMovements = new Set();
  for (const b of st.bote) {
    // movementId suelto (copias antiguas) también es una pata reclamada.
    b.movementIds = [...new Set([...(b.movementIds || []),
      ...(b.movementId ? [b.movementId] : [])])];
    b.movementIds = b.movementIds.filter(id => {
      if (claimedMovements.has(id)) return false;
      claimedMovements.add(id); return true;
    });
    if (b.movementId && !b.movementIds.includes(b.movementId)) b.movementId = b.movementIds[0] || null;
    if (!b.movementIds.length) continue;
    const legs = b.movementIds.map(id => movementById.get(id)).filter(Boolean);
    const legSum = legs.reduce((sum, mv) => sum + mv.amountCents, 0);
    if (b.amountCents === 0) {
      for (const mv of legs) if (mv.link?.type === 'bote') mv.link = null;
      for (const id of b.movementIds) claimedMovements.delete(id);
      b.movementIds = []; b.movementId = null;
      continue;
    }
    // Método y reparto reflejan las cuentas reales de las patas, aunque el
    // total ya sumara: si la pata está en Banco, el método es tarjeta, y
    // editar la nota después no mueve el dinero a Efectivo.
    b.amountCents = legSum;
    b.cashCents = legs.filter(mv => accountTypeById.get(mv.accountId) === 'efectivo')
      .reduce((sum, mv) => sum + mv.amountCents, 0);
    b.cardCents = legSum - b.cashCents;
    b.method = b.cashCents && b.cardCents ? 'mixto' : b.cardCents ? 'tarjeta' : 'efectivo';
  }
  const live2 = new Set(st.movements.map(m => m.id));
  // Un pago de gasto «apuntado» con un ingreso (o al revés) es una referencia
  // corrupta: se suelta y el pago vuelve a pendiente; el movimiento se queda.
  // Si el tipo no venía en la copia, se aprende del movimiento enlazado.
  const liveById = new Map(st.movements.map(m => [m.id, m]));
  const kindMismatch = (pay, mid) => {
    const mv = liveById.get(mid);
    if (!mv || mv.kind === pay.kind) return false;
    if (!pay.kindExplicit) { pay.kind = mv.kind; return false; }
    return true;
  };
  // Un movimiento ya reclamado por el bote u otro pago no puede apuntar
  // también este: se suelta la referencia y el pago vuelve a pendiente,
  // en vez de que desapuntar uno desapunte los dos de golpe.
  const detachPaidLink = (mid, type, ownerId) => {
    const mv = liveById.get(mid);
    if (mv?.link?.type === type && String(mv.link.id) === String(ownerId)) mv.link = null;
  };
  const detachedPayments = [];
  for (const rec of st.recurring) for (const per of Object.keys(rec.paidPeriods || {})) {
    const mid = rec.paidPeriods[per];
    if (!live2.has(mid) || claimedMovements.has(mid) || kindMismatch(rec, mid)) {
      delete rec.paidPeriods[per]; detachPaidLink(mid, 'recurring', rec.id);
      detachedPayments.push({ type: 'recurring', pay: rec, period: per });
    } else claimedMovements.add(mid);
  }
  for (const p2 of st.scheduled) {
    const mid = p2.paidMovementId;
    if (mid && (!live2.has(mid) || claimedMovements.has(mid) || kindMismatch(p2, mid))) {
      p2.paidMovementId = null; detachPaidLink(mid, 'scheduled', p2.id);
      detachedPayments.push({ type: 'scheduled', pay: p2 });
    } else if (mid) claimedMovements.add(mid);
  }
  // Pago desenganchado porque su movimiento lo reclamó otro (id repetido o
  // referencia compartida): si queda un movimiento libre que casa por
  // fecha/importe/cuenta/tipo, es su pata y el pago no reaparece pendiente
  // para cobrarse dos veces. Sin candidato claro, sigue pendiente.
  for (const { type, pay, period } of detachedPayments) {
    const due = type === 'recurring' ? recurringDueDate(pay, period) : pay.date;
    const candidates = st.movements.filter(mv =>
      !claimedMovements.has(mv.id) && mv.kind === pay.kind &&
      mv.accountId === pay.accountId && mv.amountCents === pay.amountCents &&
      mv.date === due &&
      (!mv.link || mv.link.type === type) &&
      (mv.note === pay.name || mv.category === pay.category || mv.link?.type === type));
    if (!candidates.length) continue;
    const mv = candidates[0];
    claimedMovements.add(mv.id);
    mv.link = type === 'recurring'
      ? { type, id: pay.id, period } : { type, id: pay.id };
    if (type === 'recurring') pay.paidPeriods[period] = mv.id;
    else pay.paidMovementId = mv.id;
  }
  // Transferencia válida: dos patas opuestas, mismo importe y fecha,
  // cuentas distintas. Huérfana o descuadrada: se suelta el enlace y cada
  // pata cuenta como movimiento normal (el saldo no se toca, pero ya no
  // desaparece del entra/sale del mes ni se borra en pareja por error).
  const transferGroups = new Map();
  for (const m of st.movements) if (m.link?.type === 'transfer') {
    const rows = transferGroups.get(String(m.link.id)) || [];
    rows.push(m); transferGroups.set(String(m.link.id), rows);
  }
  for (const rows of transferGroups.values()) {
    const ok = rows.length === 2 && rows[0].kind !== rows[1].kind &&
      rows[0].amountCents === rows[1].amountCents && rows[0].date === rows[1].date &&
      rows[0].accountId !== rows[1].accountId;
    if (!ok) for (const m of rows) m.link = null;
  }
  // Enlaces a filas descartadas al importar: se sueltan, no quedan colgando.
  for (const m of st.movements) {
    if (!m.link?.id) continue;
    const dest = m.link.type === 'scheduled' ? st.scheduled
      : m.link.type === 'recurring' ? st.recurring
      : m.link.type === 'bote' ? st.bote : null;
    if (dest && !dest.some(r => String(r.id) === String(m.link.id))) m.link = null;
  }
  for (const rec of st.recurring) {
    delete rec.kindExplicit;
    if (Array.isArray(rec.skippedPeriods)) {
      rec.skippedPeriods = rec.skippedPeriods.filter(per => !rec.paidPeriods?.[per]);
      if (!rec.skippedPeriods.length) delete rec.skippedPeriods;
    }
  }
  for (const p2 of st.scheduled) delete p2.kindExplicit;
  // Grafía canónica de categoría en las filas: «comida» y «COMIDA» son la
  // misma categoría que «Comida» de la lista, también en los resúmenes.
  for (const row of [...st.movements, ...st.recurring, ...st.scheduled]) {
    const list = st.categories[row.kind === 'ingreso' ? 'ingreso' : 'gasto'] || [];
    const canonical = list.find(c => normalizeText(c) === normalizeText(row.category));
    if (canonical) row.category = canonical;
  }
  // Copias sin base (Argent o Áine antigua): la base es lo que sumaban los
  // movimientos hasta el día del saldo de partida, para no mover el saldo.
  for (const a of st.accounts) {
    if (!Number.isFinite(a.openingBaselineCents)) {
      a.openingBaselineCents = a.openingDate
        ? st.movements.filter(m => m.accountId === a.id && m.date <= a.openingDate)
            .reduce((sum, m) => sum + signedCents(m), 0)
        : 0;
    }
  }
  // Si todo lo que traía la copia era inválido, no es una copia: rechazar
  // en vez de sustituir los datos por un estado vacío.
  const validRows = (meaningfulAccounts.length ? meaningfulAccounts.length : 0) +
    st.movements.length + st.bote.length + st.shifts.length +
    st.recurring.length + st.scheduled.length + st.hora.length;
  if (!validRows) throw new Error('La copia no parece de Áine ni de Argent: no se ha importado nada.');
  // Campos temporales de la desambiguación: no salen en el estado.
  for (const row of [...st.accounts, ...st.movements, ...st.bote, ...st.shifts,
                     ...st.recurring, ...st.scheduled, ...st.hora]) {
    delete row._origId; delete row._rawAccountId;
  }
  Object.defineProperty(st, 'normalizeReport', { value: report, enumerable: false });
  // Marcas de ajustes por clave y tombstones (v11 Fase 3.2): opcionales,
  // se conservan tal cual si vienen bien formados; la purga de 90 días
  // la hace la fusión, no la carga (una copia vieja no pierde borrados).
  const rawSettingsAt = src.settingsUpdatedAt;
  if (rawSettingsAt && typeof rawSettingsAt === 'object' && !Array.isArray(rawSettingsAt)) {
    const clean = {};
    for (const [k, v] of Object.entries(rawSettingsAt)) {
      const n = numericValue(v);
      if (n !== null && n > 0 && k.length <= LIMITS.MAX_NAME_CHARS) clean[k] = Math.round(n);
    }
    if (Object.keys(clean).length) st.settingsUpdatedAt = clean;
  }
  if (Array.isArray(src.tombstones)) {
    const seenTomb = new Map();
    for (const t of src.tombstones) {
      if (!t || typeof t !== 'object') continue;
      const c = str(t.c, LIMITS.MAX_NAME_CHARS);
      const id = (typeof t.id === 'string' && t.id) || typeof t.id === 'number' ? String(t.id) : '';
      const at = numericValue(t.at);
      if (!['accounts','movements','bote','shifts','recurring','scheduled','hora'].includes(c) ||
          !id || at === null || at <= 0) continue;
      const key = c + ':' + id;
      const prev = seenTomb.get(key);
      if (!prev || at > prev.at) seenTomb.set(key, { c, id, at: Math.round(at) });
    }
    if (seenTomb.size) st.tombstones = [...seenTomb.values()].slice(0, LIMITS.MAX_ROWS_PER_COLLECTION);
  }
  st.onboarded = src.onboarded !== false;
  st.version = SCHEMA_VERSION; // migrado a la versión actual
  st.schemaVersion = SCHEMA_VERSION;
  return st;
}
export const importBackup = importLegacy;
// ¿Trae el estado alguna clave heredada (alias) o settings como tabla?
// Si no, es formato canónico propio y migrateState lo construye sin
// serializarlo entero a texto y volver a parsearlo en cada arranque.
const LEGACY_KEYS = ['cuentas', 'money_movements', 'moneyMovements', 'movimientos',
  'bote_entries', 'boteEntries', 'tips', 'turnos', 'days', 'dias',
  'recurring_payments', 'recurringPayments', 'pagos_fijos',
  'scheduled_payments', 'scheduledPayments', 'pagos_programados',
  'horas', 'hora_movements', 'horaMovements', 'bolsa', 'categorias',
  'categories_gasto', 'categories_ingreso'];
export function migrateState(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    return importLegacy(JSON.stringify(raw ?? null));
  const legacy = LEGACY_KEYS.some(k => k in raw) || Array.isArray(raw.settings) ||
    (raw.data && typeof raw.data === 'object');
  // Canónico: el mismo constructor de importLegacy, alimentado con el
  // objeto ya parseado (buildState no muta la fuente: crea filas nuevas).
  return legacy ? importLegacy(JSON.stringify(raw)) : buildState(raw);
}
// Normaliza un estado guardado (posiblemente antiguo o parcial) sin perder
// lo válido, y devuelve además el informe de lo descartado/reparado
// (v11 Fase 1): ninguna ruta de carga pierde filas en silencio.
const emptyReport = () => ({ dropped: { accounts: 0, movements: 0, bote: 0,
  shifts: 0, recurring: 0, scheduled: 0, hora: 0 }, repaired: [] });
export function droppedTotal(report) {
  return report ? Object.values(report.dropped || {}).reduce((a, b) => a + (b || 0), 0) : 0;
}
export function normalizeStateWithReport(raw) {
  const done = (state, report) => {
    try { Object.defineProperty(state, 'normalizeReport',
      { value: report, enumerable: false, configurable: true }); } catch { /* estado congelado */ }
    return { state, report };
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw))
    return done(emptyState(), emptyReport());
  // Estado guardado por una Áine más nueva: no se normaliza ni se vacía, se
  // devuelve tal cual para no perder datos (importar sí lo rechaza).
  if (Number(raw.schemaVersion) > SCHEMA_VERSION || Number(raw.version) > SCHEMA_VERSION)
    return done(raw, emptyReport());
  // Estado propio enorme (>200k filas en una colección): importar lo
  // rechazaría por tamaño, pero al cargar no se vacía lo guardado; se
  // devuelve tal cual, como el de una versión futura.
  for (const k of ['accounts', 'cuentas', 'movements', 'money_movements', 'moneyMovements',
                   'movimientos', 'bote', 'bote_entries', 'boteEntries', 'tips', 'shifts',
                   'turnos', 'days', 'dias', 'recurring', 'recurring_payments',
                   'recurringPayments', 'pagos_fijos', 'scheduled', 'scheduled_payments',
                   'scheduledPayments', 'pagos_programados', 'hora', 'hora_movements',
                   'horaMovements', 'bolsa', 'horas'])
    if (Array.isArray(raw[k]) && raw[k].length > LIMITS.MAX_ROWS_PER_COLLECTION)
      return done(raw, emptyReport());
  try {
    const st = migrateState(raw);
    st.onboarded = raw.onboarded === true;
    return done(st, st.normalizeReport || emptyReport());
  } catch {
    // Una colección dañada no vacía el resto: se descarta solo esa
    // colección y se conserva lo válido (cuentas, ajustes, demás filas).
    // El descarte queda en el informe para avisar y respaldar el original.
    try {
      const salvaged = { ...raw };
      const report = emptyReport();
      const canon = { cuentas: 'accounts', movimientos: 'movements', turnos: 'shifts',
        pagos_fijos: 'recurring', pagos_programados: 'scheduled', horas: 'hora' };
      for (const k of Object.keys(salvaged))
        if (['accounts', 'movements', 'bote', 'shifts', 'recurring', 'scheduled', 'hora',
             'cuentas', 'movimientos', 'turnos', 'pagos_fijos', 'pagos_programados', 'horas']
            .includes(k) && !Array.isArray(salvaged[k])) {
          report.dropped[canon[k] || k] += 1;
          delete salvaged[k];
        }
      if (!Array.isArray(salvaged.accounts) || !salvaged.accounts.length)
        salvaged.accounts = emptyState().accounts;
      const st = migrateState(salvaged);
      st.onboarded = raw.onboarded === true;
      const inner = st.normalizeReport || emptyReport();
      for (const k of Object.keys(report.dropped)) report.dropped[k] += inner.dropped[k] || 0;
      report.repaired = inner.repaired || [];
      return done(st, report);
    } catch {
      const report = emptyReport();
      for (const k of Object.keys(report.dropped))
        if (Array.isArray(raw[k])) report.dropped[k] = raw[k].length;
      return done(emptyState(), report);
    }
  }
}
export function normalizeState(raw) {
  return normalizeStateWithReport(raw).state;
}

// --- Fusión por registro entre aparatos (v11 Fase 3.2) ---
// Cada fila lleva `updatedAt` opcional (lo sella store.js al guardar
// comparando con lo último guardado) y los borrados dejan un tombstone
// {c, id, at} que se purga a los 90 días. mergeStates es puro: unión
// por id (turnos y bote por fecha, que es su identidad única), gana la
// edición más reciente, un borrado gana si es posterior a la fila y
// los ajustes se fusionan por clave con settingsUpdatedAt. Si la misma
// fila difiere sin marca que desempate (misma marca o legado sin
// marca), es conflicto: no se decide a ciegas y quien llama pregunta.
// `changed` cuenta lo adoptado de la nube que difiere de lo local.
export const MERGE_COLLECTIONS = Object.freeze(
  ['accounts', 'movements', 'bote', 'shifts', 'recurring', 'scheduled', 'hora']);
const mergeKeyOf = (c, row) =>
  (c === 'shifts' || c === 'bote') ? String(row?.date || '') : String(row?.id ?? '');
const rowContent = row => {
  if (!row || typeof row !== 'object') return '';
  const { updatedAt, ...rest } = row;
  return JSON.stringify(rest);
};
const cloneJSON = v => JSON.parse(JSON.stringify(v ?? null));
export function mergeStates(local, cloud, now = Date.now()) {
  const L = cloneJSON(local) || emptyState();
  const C = cloneJSON(cloud) || emptyState();
  const conflicts = [];
  let changed = 0;
  const out = cloneJSON(L);
  // Tombstones: unión quedándose con el más reciente por fila y purga.
  const tomb = new Map();
  for (const t of [...(L.tombstones || []), ...(C.tombstones || [])]) {
    if (!t || !MERGE_COLLECTIONS.includes(t.c) || !t.id || !(t.at > 0)) continue;
    if (now - t.at > 90 * 864e5) continue; // purga a los 90 días
    const key = t.c + ':' + t.id;
    if (!tomb.has(key) || t.at > tomb.get(key).at)
      tomb.set(key, { c: t.c, id: String(t.id), at: Math.round(t.at) });
  }
  for (const c of MERGE_COLLECTIONS) {
    const localRows = new Map((L[c] || []).map(r => [mergeKeyOf(c, r), r]));
    const cloudRows = new Map((C[c] || []).map(r => [mergeKeyOf(c, r), r]));
    const merged = [];
    for (const key of new Set([...localRows.keys(), ...cloudRows.keys()])) {
      const l = localRows.get(key), cl = cloudRows.get(key);
      let winner = null, fromCloud = false;
      if (l && cl) {
        if (rowContent(l) === rowContent(cl)) {
          winner = (cl.updatedAt || 0) > (l.updatedAt || 0) ? cl : l;
          fromCloud = winner === cl && (cl.updatedAt || 0) !== (l.updatedAt || 0);
        } else if (l.updatedAt && cl.updatedAt && l.updatedAt !== cl.updatedAt) {
          winner = cl.updatedAt > l.updatedAt ? cl : l;
          fromCloud = winner === cl;
        } else {
          conflicts.push({ c, id: key, local: l, cloud: cl });
          winner = l; // provisional: quien llama pregunta antes de aplicar
        }
      } else if (cl) { winner = cl; fromCloud = true; }
      else winner = l;
      if (!winner) continue;
      // Borrado posterior (o fila legada sin marca frente a tombstone):
      // la fila no resucita. Edición posterior al borrado: se queda.
      const t = tomb.get(c + ':' + key) ||
        (winner.id != null ? tomb.get(c + ':' + winner.id) : null);
      if (t && (!winner.updatedAt || t.at >= winner.updatedAt)) {
        if (l && !fromCloud) changed += 0; // borrado ya conocido en local
        else if (cl && fromCloud) changed++;
        continue;
      }
      if (fromCloud && (!l || rowContent(l) !== rowContent(winner) ||
          (l.updatedAt || 0) !== (winner.updatedAt || 0))) changed++;
      merged.push(winner);
    }
    out[c] = merged;
  }
  // Ajustes por clave (categories cuenta como una clave más).
  const lAt = L.settingsUpdatedAt || {}, cAt = C.settingsUpdatedAt || {};
  out.settings = { ...(L.settings || {}) };
  out.settingsUpdatedAt = { ...lAt };
  const settingKeys = new Set([...Object.keys(L.settings || {}),
    ...Object.keys(C.settings || {}), 'categories']);
  for (const k of settingKeys) {
    const lv = k === 'categories' ? L.categories : L.settings?.[k];
    const cv = k === 'categories' ? C.categories : C.settings?.[k];
    if (JSON.stringify(lv) === JSON.stringify(cv)) {
      const at = Math.max(lAt[k] || 0, cAt[k] || 0);
      if (at) out.settingsUpdatedAt[k] = at;
      continue;
    }
    if (lAt[k] && cAt[k] && lAt[k] === cAt[k]) {
      conflicts.push({ c: 'settings', id: k, local: lv, cloud: cv });
      continue;
    }
    if ((cAt[k] || 0) > (lAt[k] || 0)) {
      if (k === 'categories') out.categories = cloneJSON(cv);
      else if (cv === undefined) delete out.settings[k];
      else out.settings[k] = cloneJSON(cv);
      out.settingsUpdatedAt[k] = cAt[k];
      changed++;
    } else if (!lAt[k] && !cAt[k] && cv !== undefined && lv !== undefined) {
      // Legado sin marcas y valores distintos: conflicto, no adivinanza.
      conflicts.push({ c: 'settings', id: k, local: lv, cloud: cv });
    }
  }
  if (!Object.keys(out.settingsUpdatedAt).length) delete out.settingsUpdatedAt;
  out.onboarded = !!(L.onboarded || C.onboarded);
  out.tombstones = [...tomb.values()].sort((a, b) => a.at - b.at);
  if (!out.tombstones.length) delete out.tombstones;
  // Reconciliar enlaces (patas de bote, pagos apuntados) con la misma
  // normalización de siempre, conservando marcas y tombstones.
  const normalized = normalizeState(out);
  normalized.onboarded = out.onboarded;
  return { state: normalized, conflicts, changed };
}

// Sella lo que cambió entre lo último guardado y el estado nuevo:
// filas nuevas o editadas reciben updatedAt=now, las borradas dejan
// tombstone y los ajustes cambiados marcan su clave. Lo llama store.js
// en cada save(); deshacer también pasa por aquí (es una edición más:
// resucitar una fila la sella más nueva que su tombstone).
export function stampStateChanges(prev, next, now = Date.now()) {
  if (!prev || !next || typeof next !== 'object') return 0;
  let changed = 0;
  const tomb = new Map((next.tombstones || []).map(t => [t.c + ':' + t.id, t]));
  for (const c of MERGE_COLLECTIONS) {
    const before = new Map((prev[c] || []).map(r => [mergeKeyOf(c, r), r]));
    const afterKeys = new Set();
    for (const row of next[c] || []) {
      const key = mergeKeyOf(c, row);
      afterKeys.add(key);
      const old = before.get(key);
      if (!old || rowContent(old) !== rowContent(row)) {
        row.updatedAt = now;
        changed++;
      }
    }
    for (const [key, old] of before) {
      if (afterKeys.has(key)) continue;
      const id = (c === 'shifts' || c === 'bote') ? key : String(old.id ?? key);
      tomb.set(c + ':' + id, { c, id, at: now });
      changed++;
    }
  }
  const prevSettings = { ...(prev.settings || {}), categories: prev.categories };
  const nextSettings = { ...(next.settings || {}), categories: next.categories };
  for (const k of new Set([...Object.keys(prevSettings), ...Object.keys(nextSettings)])) {
    if (JSON.stringify(prevSettings[k]) === JSON.stringify(nextSettings[k])) continue;
    next.settingsUpdatedAt = next.settingsUpdatedAt || {};
    next.settingsUpdatedAt[k] = now;
    changed++;
  }
  // Purga de tombstones viejos también al guardar.
  const kept = [...tomb.values()].filter(t => now - t.at <= 90 * 864e5);
  if (kept.length) next.tombstones = kept.sort((a, b) => a.at - b.at);
  else delete next.tombstones;
  return changed;
}
