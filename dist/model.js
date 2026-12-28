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

export * from './holidays.js';
import { holidayName as _holidayName } from './holidays.js';
export const todayStr = (d = new Date()) => {
  const p = n => String(n).padStart(2, '0');
  const y = d.getFullYear();
  const ys = y < 0 ? '-' + String(-y).padStart(4, '0') : String(y).padStart(4, '0');
  return `${ys}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};
// v219 D2: misma validez que parsear/reformatear, sin dos Date por fila.
export const isDateStr = s => {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const y = +s.slice(0, 4), m = +s.slice(5, 7), d = +s.slice(8, 10);
  const leap = y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0);
  return m >= 1 && m <= 12 && d >= 1 && d <= [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1];
};
export const addDays = (s, n) => { const d = new Date(s + 'T12:00:00'); d.setDate(d.getDate() + n); return todayStr(d); };
// Día efectivo para cerrar la jornada (v12 Fase 2): con hora de cambio
// de día (p. ej. 4), a la 1:30 aún se cierra «ayer», que es cuando
// acabó el turno que cruzó medianoche. Corte acotado a 0-12.
export function effectiveToday(now = new Date(), cutoffHour = 0) {
  const cut = Math.min(12, Math.max(0, Math.round(Number(cutoffHour) || 0)));
  const d = new Date(now);
  if (cut && d.getHours() < cut) d.setDate(d.getDate() - 1);
  return todayStr(d);
}
const monthKey = s => s.slice(0, 7);
export const daysInMonth = (y, m) =>
  [31, (y % 4 === 0 && (y % 100 !== 0 || y % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1] || 31;
const eurFormatter = new Intl.NumberFormat('es-ES', {
  style: 'currency', currency: 'EUR', minimumFractionDigits: 2, useGrouping: 'always',
});
const groupedFormatter = new Intl.NumberFormat('es-ES', { useGrouping: 'always' });
export const fmtEUR = cents => {
  let v = (Number.isFinite(cents) ? cents : 0) / 100;
  if (Math.abs(v) < 0.005) v = 0; // nunca «-0,00 €»
  // v99: el negativo lleva el signo menos tipográfico (U+2212), como los gastos de filas y flujos
  // («−12,00 €»); Intl con es-ES emite el guion. Solo es texto para pantalla: el CSV usa csvEUR
  // y los campos se leen con parseEUR, que acepta los dos signos.
  return eurFormatter.format(v).replace(/^[-\u2212]/, '\u2212');
};
// Formateador compacto único para celdas (calendario, barras, rápidos):
// céntimos enteros, sin pasar por float. Enteros sin decimales
// («25 €»), un decimal si el segundo es cero («58,9 €»), dos en el
// resto («58,95 €») y desde 1.000 € en miles con un decimal
// («1,2 k €»). El separador ante €/k es NBSP y se conserva tal cual:
// recortarlo con regex sobre fmtEUR era lo que rompía la celda.
// El negativo lleva guion («-50 €») a propósito: el «−» (U+2212) ensancha la celda, que va ajustada
// a 320 px; fmtEUR sí lo usa desde v99. Se decide con capturas.
export const fmtEURCell = cents => {
  const total = Number.isFinite(cents) ? Math.round(cents) : 0;
  const sign = total < 0 ? '-' : '';
  const abs = Math.abs(total);
  const NBSP = '\u00A0';
  if (abs >= 100000) { // ≥ 1.000 €: décimas de k, mitad alejándose del cero
    const tenths = Math.floor((abs + 5000) / 10000);
    const whole = Math.floor(tenths / 10), digit = tenths % 10;
    const grouped = groupedFormatter.format(whole);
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
  return cents === 0n ? 0 : Number(m[1] === '-' ? -cents : cents);
};
export const parseEUR = text => {
  if (typeof text === 'number') return centsFromNumber(text);
  // El «−» (U+2212) que pinta fmtEUR se entiende igual que el guion (texto copiado de la app).
  let t = String(text ?? '').trim().replace(/\u2212/g, '-');
  // v206: un solo € al principio o al final; espacios solo como miles
  // en grupos de 3 («1 234,56»); «12€34»/«1 2»/«- 12» ya no cuelan.
  if ((t.match(/€/g) || []).length > 1) return null;
  t = t.replace(/^€\s*/, '').replace(/\s*€$/, '');
  if (t.includes('€')) return null;
  if (/\s/.test(t)) {
    if (!/^-?\d{1,3}(?:[ \u00A0\u202F]\d{3})+(?:,\d{1,2})?$/.test(t)) return null;
    t = t.replace(/[\s\u00A0\u202F]/g, '');
  }
  if (!t) return null;
  // Gramática es-ES: miles con punto en grupos de 3, decimales tras coma (1-2).
  // Sin coma, un punto con 1-2 decimales es decimal; con 3 dígitos es miles.
  const m = t.match(/^(-?)(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/) ||
            t.match(/^(-?)(\d+)\.(\d{1,2})$/);
  if (!m) return null;
  const euros = Number(m[2].replace(/\./g, ''));
  const cents = euros * 100 + Number((m[3] || '0').padEnd(2, '0'));
  const signed = cents === 0 ? 0 : m[1] === '-' ? -cents : cents; // «-0» es 0, no -0
  return Number.isSafeInteger(signed) && Math.abs(signed) <= LIMITS.MAX_CENTS ? signed : null;
};
// Número venga como número o como texto («2500», «1250,5», «1.250,50»):
// misma unidad que el campo que lo trae (un *Cents en texto sigue en
// céntimos; la coma es el decimal es-ES, no un cambio a euros).
export const numericValue = v => {
  if (Number.isFinite(v)) return v;
  if (typeof v !== 'string') return null;
  let t = v.trim();
  if (/\s/.test(t)) {
    if (!/^-?\d{1,3}(?:[ \u00A0\u202F]\d{3})+(?:,\d+)?$/.test(t)) return null;
    t = t.replace(/[\s\u00A0\u202F]/g, '');
  }
  if (/^-?\d{1,3}(?:\.\d{3})+(?:,\d+)?$/.test(t)) return Number(t.replace(/\./g, '').replace(',', '.'));
  if (/^-?\d+(?:[.,]\d+)?$/.test(t)) return Number(t.replace(',', '.'));
  return null;
};
// Redondeo mitad alejándose del cero, también con negativos (-12,5 → -13).
export const roundHalfAway = v => Math.sign(v) * Math.round(Math.abs(v));
export const isTimeStr = s => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
const normalizeTextCache = new Map(); // v219 D2: textos cortos repetidos
export const normalizeText = s => {
  const text = String(s ?? '');
  if (text.length > 80) return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  let out = normalizeTextCache.get(text);
  if (out === undefined) {
    if (normalizeTextCache.size >= 512) normalizeTextCache.clear();
    normalizeTextCache.set(text, out = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase());
  }
  return out;
};

/** @returns {import('./types.js').AineState} */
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
// Atomicidad (v171): los mutadores trabajan sobre un borrador; si algo
// lanza, el estado recibido queda idéntico. Al confirmar se sustituye el
// contenido conservando la identidad del objeto estado.
const atomicMutator = impl => (st, ...args) => {
  const draft = JSON.parse(JSON.stringify(st));
  const result = impl(draft, ...args);
  const report = Object.getOwnPropertyDescriptor(st, 'normalizeReport');
  for (const k of Object.keys(st)) delete st[k];
  Object.assign(st, draft);
  if (report) Object.defineProperty(st, 'normalizeReport', report);
  return result;
};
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
  if (a.type === 'banco' && !st.accounts.some(x => x.id !== accountId && x.type === 'banco'))
    return 'Banco no se puede borrar: es tu única cuenta banco y ahí caen nómina y tarjeta.';
  if (st.accounts.length <= 1) return 'Es tu única cuenta: no se puede borrar.';
  if (st.movements.some(m => m.accountId === accountId)) return 'Tiene movimientos apuntados: no se puede borrar sin perderlos.';
  if (st.recurring.some(r => r.accountId === accountId) || st.scheduled.some(x => x.accountId === accountId))
    return 'Tiene pagos apuntados: cámbialos de cuenta antes de borrarla.';
  if (accountBalance(st, a) !== 0) return 'Tiene saldo: déjala a cero antes de borrarla, o ese dinero desaparece del total.';
  return null;
}
function deleteAccountImpl(st, accountId) {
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
// «__proto__» como clave de un mapa de sobres se pierde en silencio al
// asignar (v202): se rechaza como nombre de categoría en alta, sobre,
// renombrado y normalización de importados, con mensaje claro.
const isReservedCategoryName = name => String(name ?? '').trim() === '__proto__';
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
      if (!name || isReservedCategoryName(name) || seen.has(normalizeText(name))) continue;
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
/** @returns {{gasto: Record<string, number>, ingreso: Record<string, number>}} */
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
      if (!cat || isReservedCategoryName(cat) || seen.has(normalizeText(cat)) || cents === null) continue;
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
// --- Tombstones por entrada (v299) ---
// Campo opcional separado de `tombstones`: extender aquel con `c`
// nuevos haría que una Áine antigua lo contara como dato dañado y
// bloqueara el guardado. `entryTombstones` + `entryUpdatedAt` son
// opcionales dentro de aine-data-v1/schema 2: la antigua los ignora
// al reconstruir (degradación explicada en CHANGELOG), la nueva no
// resucita lo borrado ni pierde una recreación posterior.
export const ENTRY_TOMBSTONE_COLLECTIONS = Object.freeze([
  'budgets', 'categories', 'localHolidays',
  'skippedPeriods', 'paidPeriods', 'paidMovement', 'anchorPeriod',
]);
export const MAX_ENTRY_TOMBSTONES = 20000;
export const MAX_ENTRY_STAMPS = 50000;
export const MAX_ROW_FIELD_STAMPS = 100000;
export const MAX_CATEGORY_RENAMES = 5000;
const entryKeyOf = (c, id) => c + ':' + id;
// Entradas fusionables que viven dentro de mapas/listas/filas y cuya
// ausencia, sin marca, la unión entre aparatos resucitaba.
function entryMapOf(st) {
  const out = new Map();
  const put = (c, id, value, legacyAt = 0) =>
    out.set(entryKeyOf(c, id), { c, id: String(id), value, legacyAt });
  const budgets = budgetsFor(st);
  for (const kind of ['gasto', 'ingreso'])
    for (const [cat, cents] of Object.entries(budgets[kind]))
      put('budgets', kind + ':' + normalizeText(cat), cents,
        Number(st?.settingsUpdatedAt?.budgets) || 0);
  const categories = normalizeCategories(st?.categories);
  for (const kind of ['gasto', 'ingreso'])
    for (const name of categories[kind])
      put('categories', kind + ':' + normalizeText(name), name,
        Number(st?.settingsUpdatedAt?.categories) || 0);
  const holidays = st?.settings?.localHolidays;
  if (holidays && typeof holidays === 'object' && !Array.isArray(holidays))
    for (const [date, name] of Object.entries(holidays))
      if (isDateStr(date) && typeof name === 'string')
        put('localHolidays', date, name,
          Number(st?.settingsUpdatedAt?.localHolidays) || 0);
  for (const rec of Array.isArray(st?.recurring) ? st.recurring : []) {
    if (!rec || rec.id == null) continue;
    for (const per of Array.isArray(rec.skippedPeriods) ? rec.skippedPeriods : [])
      if (isPeriodStr(per))
        put('skippedPeriods', String(rec.id) + ':' + per, true,
          Number(rec.updatedAt) || 0);
    if (isPeriodStr(rec.anchorPeriod))
      put('anchorPeriod', String(rec.id), rec.anchorPeriod,
        Number(rec.updatedAt) || 0);
    const paid = rec.paidPeriods && typeof rec.paidPeriods === 'object' &&
      !Array.isArray(rec.paidPeriods) ? rec.paidPeriods : {};
    for (const [per, mid] of Object.entries(paid))
      if (isPeriodStr(per) && mid)
        put('paidPeriods', String(rec.id) + ':' + per, String(mid),
          Number(rec.updatedAt) || 0);
  }
  for (const p of Array.isArray(st?.scheduled) ? st.scheduled : [])
    if (p && p.id != null && p.paidMovementId)
      put('paidMovement', String(p.id), String(p.paidMovementId),
        Number(p.updatedAt) || 0);
  return out;
}
const validEntryKey = key => {
  if (typeof key !== 'string' || key.length > 560) return false;
  const i = key.indexOf(':');
  return i > 0 && ENTRY_TOMBSTONE_COLLECTIONS.includes(key.slice(0, i)) &&
    key.length > i + 1;
};
// Fija o quita (cents null/0) el techo de una categoría. Devuelve el techo.
function setBudgetImpl(st, kind, category, cents) {
  const k = kind === 'ingreso' ? 'ingreso' : 'gasto';
  const cat = String(category || '').trim().slice(0, LIMITS.MAX_NAME_CHARS);
  if (!cat || isReservedCategoryName(cat))
    throw new Error('Categoría no válida: ese nombre no se puede usar');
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
export function budgetStatus(st, period, today) {
  const budgets = budgetsFor(st);
  const rows = [];
  for (const kind of ['gasto', 'ingreso']) {
    const spent = new Map(categorySummary(st, period, kind, today)
      .map(r => [normalizeText(r.category), r]));
    for (const [category, limitCents] of Object.entries(budgets[kind])) {
      const hit = spent.get(normalizeText(category));
      const spentCents = hit?.totalCents || 0;
      const pct = limitCents ? Math.round(spentCents / limitCents * 100) : 0;
      rows.push({ category, kind, limitCents, spentCents,
        remainingCents: limitCents - spentCents, pct,
        // Nivel por la fracción exacta (v199): 79,6 % redondea a 80 en
        // pantalla pero aún no es «cerca» (ok <80 %, como dice arriba).
        level: spentCents > limitCents ? 'over'
          : limitCents && spentCents / limitCents >= 0.8 ? 'near' : 'ok',
        count: hit?.count || 0 });
    }
  }
  return rows.sort((a, b) => (a.kind === b.kind
    ? b.pct - a.pct || a.category.localeCompare(b.category, 'es')
    : a.kind === 'gasto' ? -1 : 1));
}

export const signedCents = m => m.kind === 'ingreso' ? m.amountCents : -m.amountCents;
// v252 (P0-2, decisión de Adri): saldo a fecha efectiva de hoy; un
// movimiento futuro es «Programado» y no cuenta hasta su fecha. La fecha
// por parámetro deja fijar el día en forecast/tests sin depender del reloj.
const balanceDate = (st, today) => isDateStr(today) ? today
  : effectiveToday(new Date(), st.settings?.dayCutoffHour || 0);
export function accountBalance(st, account, today) {
  // Saldo fijado menos su baseline, más movimientos hasta hoy: editar o
  // mover de fecha mueve solo la diferencia real. Lo futuro no entra.
  const until = balanceDate(st, today);
  let total = (account.openingCents || 0) - (account.openingBaselineCents || 0);
  for (const m of st.movements)
    if (m.accountId === account.id && isDateStr(m.date) && m.date <= until)
      total += signedCents(m);
  return total;
}
export function programmedMovements(st, today) {
  const from = balanceDate(st, today);
  return (st.movements || []).filter(m => isDateStr(m.date) && m.date > from)
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.id).localeCompare(String(b.id)));
}
export const accountProgrammedCents = (st, account, today) =>
  programmedMovements(st, today).filter(m => m.accountId === account.id)
    .reduce((sum, m) => sum + signedCents(m), 0);
const balancesByAccount = (st, today) => {
  const until = balanceDate(st, today);
  const byAccount = new Map(st.accounts.map(a =>
    [a.id, (a.openingCents || 0) - (a.openingBaselineCents || 0)]));
  for (const m of st.movements)
    if (byAccount.has(m.accountId) && isDateStr(m.date) && m.date <= until)
      byAccount.set(m.accountId, byAccount.get(m.accountId) + signedCents(m));
  return byAccount;
};
export const totalBalance = (st, today) =>
  [...balancesByAccount(st, today).values()].reduce((sum, v) => sum + v, 0);
// v10: saldo que cuenta en «puedes gastar». excludeFromSpendable es
// opcional (ausente = false = comportamiento de siempre): el ahorro
// marcado fuera no infla la previsión, pero sí suma en el total.
export const spendableBalance = (st, today) => {
  const byAccount = balancesByAccount(st, today);
  return st.accounts.filter(a => !a.excludeFromSpendable)
    .reduce((sum, a) => sum + (byAccount.get(a.id) || 0), 0);
};
export const excludedFromSpendable = st =>
  st.accounts.filter(a => a.excludeFromSpendable);

function adjustAccountImpl(st, accountId, desiredCents, date) {
  // v249 (P1-12): sin fecha, la efectiva (hora de cambio de día), no la natural.
  if (date === undefined) date = effectiveToday(new Date(), st.settings?.dayCutoffHour || 0);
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
/** @param {import('./types.js').AineState} st
 * @param {{accountId?: string, date?: string, kind?: string, amountCents?: number}} [opts] */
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
function scrubMovementRefsImpl(st, removedIds) {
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
function upsertBoteImpl(st, { date, amountCents, status = 'cobrado', note = '', method = 'efectivo', cashCents = null, cardCents = null, legs = null }, { historical = false } = {}) {
  if (!isDateStr(date)) throw new Error('Fecha no válida');
  if (!Number.isInteger(amountCents) || amountCents < 0 || amountCents > LIMITS.MAX_CENTS) throw new Error('Importe no válido');
  if (!['cobrado','pendiente'].includes(status)) throw new Error('Estado del bote no válido');
  method = ['efectivo','tarjeta','mixto'].includes(normalizeText(method)) ? normalizeText(method) : 'efectivo';
  // v302 M4: patas exactas (CSV): cuenta e importe por pata, validadas
  // enteras antes de tocar nada; el reparto sale de las cuentas reales.
  let exactLegs = null;
  if (legs != null) {
    if (!Array.isArray(legs) || !legs.length) throw new Error('Patas de bote no válidas');
    const byId = new Map(st.accounts.map(a => [String(a.id), a]));
    exactLegs = legs.map(l => {
      const acc = byId.get(String(l?.accountId));
      if (!acc || !Number.isInteger(l.amountCents) || l.amountCents <= 0)
        throw new Error('Patas de bote no válidas');
      return { accountId: acc.id, cents: l.amountCents,
        label: String(l.note || 'Bote').slice(0, LIMITS.MAX_TEXT_CHARS),
        cash: acc.type === 'efectivo' };
    });
    if (exactLegs.reduce((s, l) => s + l.cents, 0) !== amountCents)
      throw new Error('Las patas del bote no suman el total');
    { const merged = new Map();
      for (const l of exactLegs) {
        const key = `${l.accountId}|${l.label}`;
        if (merged.has(key)) merged.get(key).cents += l.cents;
        else merged.set(key, { ...l });
      }
      exactLegs = [...merged.values()]; }
    cashCents = exactLegs.filter(l => l.cash).reduce((s, l) => s + l.cents, 0);
    cardCents = amountCents - cashCents;
    method = cashCents && cardCents ? 'mixto' : cardCents ? 'tarjeta' : 'efectivo';
  }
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
  scrubMovementRefsImpl(st, oldIds);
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
    let legs = exactLegs || [
      ...partLegs(cashPart, true, 'Bote · Efectivo', cashAccount(st)),
      ...partLegs(cardPart, false, 'Bote · Tarjeta', bankAccount(st)),
    ];
    // Una sola cuenta (sin Banco): las dos patas caerían en la misma y la
    // reconciliación al recargar las tomaría por duplicado. Una sola pata.
    if (legs.length > 1 && legs.every(l => l.accountId === legs[0].accountId))
      legs = [{ cents: amountCents, accountId: legs[0].accountId, label: 'Bote' }];
    else if (!exactLegs) { // patas repetidas en la misma cuenta se funden (recargar no borra ninguna)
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
  ensureWorkedMarkImpl(st, date);
  return entry;
}
// Al quitar el bote de un día, su marca de trabajado automática se va y
// el tipo anterior (vacaciones, libre…) vuelve, sin heredar horario.
function restoreShiftAfterBote(st, date) {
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
function deleteBoteImpl(st, date) {
  const entry = st.bote.find(b => b.date === date);
  if (!entry) return;
  const ids = new Set([...(entry.movementIds || []), ...(entry.movementId ? [entry.movementId] : [])]);
  st.movements = st.movements.filter(m => !ids.has(m.id));
  st.bote = st.bote.filter(b => b.date !== date);
  scrubMovementRefsImpl(st, ids);
  restoreShiftAfterBote(st, date);
}
// Mover un bote a otro día sin borrarlo y recrearlo: recrear perdía la
// cuenta real de sus patas (volvían al Efectivo/Banco por defecto) y
// convertía un incomeOff en histórico que cuenta como ingreso. La
// entrada y sus patas viajan; upsertBote reconstruye con las cuentas
// que ya tenían y conserva incomeOff/historical.
function moveBoteImpl(st, fromDate, data) {
  const entry = st.bote.find(b => b.date === fromDate);
  if (!entry) throw new Error('Ese día no tiene bote.');
  if (!isDateStr(data?.date)) throw new Error('Fecha no válida');
  if (data.date !== fromDate && st.bote.some(b => b.date === data.date))
    throw new Error('Ese día ya tiene bote: edítalo o bórralo antes de mover este.');
  const historical = !!entry.historical;
  if (data.date !== fromDate) {
    entry.date = data.date;
    restoreShiftAfterBote(st, fromDate);
  }
  return upsertBoteImpl(st, data, { historical });
}
function ensureWorkedMarkImpl(st, date) {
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
function setBoteIncomeImpl(st, enabled, applyExisting = false) {
  if (typeof enabled !== 'boolean') throw new Error('Ajuste de bote no válido');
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
      upsertBoteImpl(st, { date: b.date, amountCents: b.amountCents, status: 'cobrado',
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
      scrubMovementRefsImpl(st, ids);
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
/** @param {import('./types.js').AineState} st
 * @param {{date?: string, worked?: boolean, start?: string|null, end?: string|null,
 * shiftMode?: string, start2?: string|null, end2?: string|null, breakMinutes?: number,
 * boteCents?: number|null, method?: string, cashCents?: number|null, cardCents?: number|null,
 * expenseCents?: number|null, expenseCategory?: string, expenseAccountId?: string|null,
 * clearExpense?: boolean}} [opts] */
function closeDayImpl(st, { date, worked = true, start = null, end = null,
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
  if (boteCents !== null && boteCents !== undefined && boteCents >= 0 && (worked || boteCents > 0)) { // v206: no trabajado + bote 0 no crea bote ni pisa vacaciones/libre
    const prev = st.bote.find(b => b.date === date);
    // v280: pendiente no se cobra al cerrar; exige «Ya cobrado» en Bote.
    bote = upsertBoteImpl(st, { date, amountCents: boteCents,
      status: prev?.status === 'pendiente' ? 'pendiente' : 'cobrado', method,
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
function repeatShiftWeeksImpl(st, shift, weeks = 1) {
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
function confirmShiftImpl(st, date) {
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
  const bote = boteInRange(st, weekStart, weekEnd);
  return { weekStart, weekEnd, days,
    workedMinutes: contract.workedMinutes,
    plannedMinutes: days.filter(d => d.type === 'previsto')
      .reduce((sum, d) => sum + d.minutes, 0),
    contractMinutes: contract.contractMinutes,
    diffMinutes: contract.diffMinutes,
    boteCents: bote.totalCents, boteDays: bote.days,
    botePending: days.filter(d => d.bote?.status === 'pendiente').length };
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

// --- Pagos ---
// Periodicidad: cada 1, 2, 3, 6 o 12 meses desde un periodo ancla
// (anchorPeriod; si falta, el mes de creación o el primer periodo pagado).
const EVERY_MONTHS_OPTIONS = Object.freeze([1, 2, 3, 6, 12]);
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
const periodParts = period => {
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
function payRecurringImpl(st, recId, period, amountCentsOverride = null) {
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
function skipRecurringImpl(st, recId, period) {
  const rec = st.recurring.find(r => r.id === recId);
  if (!rec) throw new Error('Pago no encontrado');
  if (!isPeriodStr(period) || period.startsWith('0000')) throw new Error('Periodo no válido');
  if (rec.paidPeriods?.[period]) throw new Error('Ese mes ya está apuntado: desapúntalo antes de omitirlo.');
  if (!isRecurringPeriod(rec, period)) throw new Error('Ese periodo no toca: este pago no es mensual.');
  rec.skippedPeriods = [...new Set([...(Array.isArray(rec.skippedPeriods)
    ? rec.skippedPeriods : []), period])].sort();
  return rec;
}
function unskipRecurringImpl(st, recId, period) {
  const rec = st.recurring.find(r => r.id === recId);
  if (!rec || !Array.isArray(rec.skippedPeriods)) return rec || null;
  rec.skippedPeriods = rec.skippedPeriods.filter(p => p !== period);
  return rec;
}
function unpayRecurringImpl(st, recId, period) {
  const rec = st.recurring.find(r => r.id === recId);
  const mid = rec?.paidPeriods?.[period];
  if (!mid) return;
  st.movements = st.movements.filter(m => m.id !== mid);
  delete rec.paidPeriods[period];
  scrubMovementRefsImpl(st, [mid]);
}
function payScheduledImpl(st, id) {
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
function deletePaymentImpl(st, type, id) {
  if (type === 'recurring') st.recurring = st.recurring.filter(r => r.id !== id);
  else if (type === 'scheduled') st.scheduled = st.scheduled.filter(p => p.id !== id);
  else return;
  for (const m of st.movements)
    if (m.link?.type === type && String(m.link.id) === String(id)) m.link = null;
}
function unpayScheduledImpl(st, id) {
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
// --- Export CSV (además del JSON): ; y coma decimal, listo para Excel es-ES ---
// Un movimiento es «de bote» si enlaza con una fila de bote, venga el
// enlace como link, boteId o el boteEntryId heredado de Argent. Una
// sola definición para modelo y vistas (v11 Fase 5.1).
export const isBoteMovement = m =>
  !!(m && (m.boteId || m.boteEntryId || m.link?.type === 'bote'));
const csvQuote = t => /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
// Columnas de texto: neutralizar siempre =, +, @ y - iniciales (también
// -<dígito>: Excel puede leer -2+3+cmd como fórmula, v216 F3). Las
// hojas ignoran espacios iniciales antes de interpretar la fórmula.
const csvText = v => {
  let t = String(v ?? '');
  if (/^[=+@-]/.test(t.replace(/^[\u0000-\u0020]+/, ''))) t = "'" + t;
  return csvQuote(t);
};
// Fecha e importes: sin neutralizar, -170,00 sigue numérico.
const csvCell = v => csvQuote(String(v ?? ''));
const csvRow = (r, textCols) => r.map((v, i) =>
  textCols.includes(i) ? csvText(v) : csvCell(v)).join(';');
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
  return '\uFEFF' + rows.map(r => csvRow(r, [1, 2, 3, 4])).join('\r\n') + '\r\n';
}
export function boteCSV(st) {
  // v302 M4: «Patas» conserva cuenta y reparto exactos por pata
  // (Cuenta=importe;…), para reimportar sin caer a Efectivo/Banco.
  const accountName = id => st.accounts.find(a => String(a.id) === String(id))?.name || '';
  const movementById = new Map((st.movements || []).map(m => [String(m.id), m]));
  const rows = [['Fecha', 'Importe (€)', 'Estado', 'Método', 'Efectivo (€)', 'Tarjeta (€)', 'Nota', 'Patas']];
  for (const b of [...(st.bote || [])].sort((a, b) => a.date.localeCompare(b.date))) {
    const legIds = [...new Set([...(b.movementIds || []), ...(b.movementId ? [b.movementId] : [])])];
    const legs = legIds.map(id => movementById.get(String(id))).filter(Boolean)
      .map(m => `${accountName(m.accountId)}=${csvEUR(m.amountCents)}`).join(';');
    rows.push([b.date, csvEUR(b.amountCents),
      b.status === 'pendiente' ? 'Pendiente' : 'Cobrado', b.method || 'efectivo',
      Number.isFinite(b.cashCents) ? csvEUR(b.cashCents) : '',
      Number.isFinite(b.cardCents) ? csvEUR(b.cardCents) : '', b.note || '', legs]);
  }
  return '\uFEFF' + rows.map(r => csvRow(r, [2, 3, 6, 7])).join('\r\n') + '\r\n';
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
// v304 (decisión de Adri): el resumen del mes cuenta solo lo ocurrido
// hasta la fecha efectiva; lo futuro del mismo mes es «Programado».
export function monthSummary(st, period, today) {
  if (!isPeriodStr(period) || period.startsWith('0000'))
    return { entra: 0, sale: 0, queda: 0, bote: { totalCents: 0, days: 0, rows: [] } };
  const [y, m] = periodParts(period);
  const from = `${period}-01`;
  const monthEnd = `${period}-${String(daysInMonth(y, m)).padStart(2, '0')}`;
  const until = balanceDate(st, today);
  const to = monthEnd < until ? monthEnd : until;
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
export function monthEntraDetail(st, period, today) {
  const until = balanceDate(st, today);
  const ms = monthSummary(st, period, until);
  const boteRows = (st.bote || []).filter(b => b.date.startsWith(period) && b.date <= until &&
    b.status !== 'pendiente' && b.amountCents > 0);
  const boteCobrado = boteRows.reduce((sum, b) => sum + b.amountCents, 0);
  const boteEnEntra = st.settings?.boteIncome
    ? boteRows.filter(b => !b.incomeOff).reduce((sum, b) => sum + b.amountCents, 0) : 0;
  const ingresosApuntados = ms.entra - boteEnEntra;
  const botePendiente = (st.bote || []).filter(b => b.date.startsWith(period) && b.date <= until &&
    b.status === 'pendiente' && b.amountCents > 0)
    .reduce((sum, b) => sum + b.amountCents, 0);
  // v283: el bote cobrado ya va en su tile del héroe; la frase no lo
  // repite ni dice «aparte de tu nómina» sin nómina. Solo avisa si el
  // bote no suma en Entra o si hay pendiente.
  const text = !boteCobrado
    ? `Ingresos apuntados ${fmtEUR(ingresosApuntados)} · sin bote cobrado este mes${botePendiente ? ` · bote pendiente de cobrar ${fmtEUR(botePendiente)}` : ''}`
    : !st.settings?.boteIncome
      ? `Ingresos apuntados ${fmtEUR(ingresosApuntados)} · el bote cobrado no suma en Entra (ajuste apagado)${botePendiente ? ` · bote pendiente de cobrar ${fmtEUR(botePendiente)}` : ''}`
      : boteEnEntra < boteCobrado
        ? `Ingresos apuntados ${fmtEUR(ingresosApuntados)} · parte del bote cobrado no suma (cobrada con el ajuste apagado)${botePendiente ? ` · bote pendiente de cobrar ${fmtEUR(botePendiente)}` : ''}`
        : `Ingresos apuntados ${fmtEUR(ingresosApuntados)}${botePendiente ? ` · bote pendiente de cobrar ${fmtEUR(botePendiente)}` : ''}`;
  return { ingresosApuntados, boteCobrado, boteEnEntra, botePendiente, text };
}
// Desglose de ingresos del mes (v256, Adri): nóminas + bote + otros,
// con el total idéntico al «Entra» de monthSummary (misma fórmula, solo
// clasifica). Nómina = ingreso cuya categoría o nota dice «nómina»;
// bote = movimiento enlazado a bote y bote histórico sin patas que suma
// en Entra; el resto, otros. Transferencias fuera; bote pendiente
// aparte, no suma. Céntimos enteros.
export function incomeBreakdown(st, period, today) {
  const until = balanceDate(st, today);
  const out = { nominaCents: 0, boteCents: 0, otrosCents: 0, totalCents: 0,
    nominaCount: 0, boteDays: 0, otrosCount: 0, botePendienteCents: 0 };
  if (!isPeriodStr(period) || period.startsWith('0000')) return out;
  for (const mv of st.movements || []) {
    if (!mv.date?.startsWith(period) || mv.date > until || mv.kind !== 'ingreso' || mv.link?.type === 'transfer') continue;
    if (isBoteMovement(mv)) { out.boteCents += mv.amountCents; }
    else if (/(^|[^a-z])nominas?([^a-z]|$)/.test(normalizeText(mv.category || '')) ||
      /(^|[^a-z])nominas?([^a-z]|$)/.test(normalizeText(mv.note || ''))) { // v273: palabra, no subcadena («Nominación» no)
      out.nominaCents += mv.amountCents; out.nominaCount++;
    } else { out.otrosCents += mv.amountCents; out.otrosCount++; }
  }
  for (const b of st.bote || []) {
    if (!b.date?.startsWith(period) || b.date > until || !(b.amountCents > 0)) continue;
    if (b.status === 'pendiente') { out.botePendienteCents += b.amountCents; continue; }
    out.boteDays++;
    if (st.settings?.boteIncome && !b.incomeOff && !b.movementId && !b.movementIds?.length)
      out.boteCents += b.amountCents;
  }
  out.totalCents = out.nominaCents + out.boteCents + out.otrosCents;
  return out;
}
// Año completo (v256): suma de los 12 meses con su detalle por mes.
export function incomeYearBreakdown(st, year, today) {
  const months = Array.from({ length: 12 }, (_, i) => {
    const period = `${year}-${String(i + 1).padStart(2, '0')}`;
    return { period, ...incomeBreakdown(st, period, today) };
  });
  const sum = k => months.reduce((s, m) => s + m[k], 0);
  return { year, months, nominaCents: sum('nominaCents'), boteCents: sum('boteCents'),
    otrosCents: sum('otrosCents'), totalCents: sum('totalCents'),
    nominaCount: sum('nominaCount'), boteDays: sum('boteDays'),
    otrosCount: sum('otrosCount'), botePendienteCents: sum('botePendienteCents') };
}
// Resumen financiero del año (v257, Adri): ingresos ya clasificados
// arriba + gastos registrados y neto, sin transferencias (monthSummary
// ya las excluye de Entra/Sale). Las medias dividen entre los meses
// transcurridos del año en curso y entre 12 en un año cerrado; en un
// año futuro no hay media (null), no un cero inventado. El porcentaje
// ahorrado solo existe si hay ingresos y gastos registrados: sin
// gastos apuntados sería un 100 % falso. Céntimos enteros.
export function financialYearSummary(st, year, today) {
  const y = Math.round(Number(year));
  const ref0 = balanceDate(st, today);
  const income = incomeYearBreakdown(st, y, ref0);
  const months = income.months.map(m => {
    const expenseCents = monthSummary(st, m.period, ref0).sale;
    return { ...m, incomeCents: m.totalCents, expenseCents,
      netCents: m.totalCents - expenseCents };
  });
  const incomeCents = income.totalCents;
  const expenseCents = months.reduce((s, m) => s + m.expenseCents, 0);
  const netCents = incomeCents - expenseCents;
  const ref = ref0;
  const refYear = Number(ref.slice(0, 4));
  const elapsedMonths = !Number.isFinite(y) || y > refYear ? 0
    : y < refYear ? 12 : Number(ref.slice(5, 7));
  // v312: media desde el primer mes del año con datos (ingreso o
  // gasto); los intermedios vacíos cuentan. Sin datos: null.
  const elapsed = months.slice(0, elapsedMonths);
  const firstData = elapsed.findIndex(m => m.incomeCents || m.expenseCents);
  const avgSlice = firstData < 0 ? [] : elapsed.slice(firstData);
  const avgMonths = avgSlice.length;
  const avg = key => avgMonths
    ? Math.round(avgSlice.reduce((s, m) => s + m[key], 0) / avgMonths) : null;
  return { year: y, months, income, incomeCents, expenseCents, netCents,
    elapsedMonths, avgMonths, firstDataPeriod: firstData < 0 ? null : elapsed[firstData].period,
    avgIncomeCents: avg('incomeCents'),
    avgExpenseCents: avg('expenseCents'), avgNetCents: avg('netCents'),
    savedPct: incomeCents > 0 && expenseCents > 0
      ? Math.round(netCents / incomeCents * 1000) / 10 : null };
}
// Previsión de bote al cierre del mes en curso (v11 Fase 5.1): bote ya
// cobrado + media por día trabajado × turnos previstos que quedan.
// Fuera del mes en curso, sin media o sin previstos: null, no se pinta.
export function forecastBote(st, period, today = todayStr()) {
  if (period !== today.slice(0, 7)) return null;
  const avg = boteAveragePerDay(st, today);
  // v271: un día con bote (cobrado o pendiente conocido) ya no proyecta
  // media encima; el pendiente conocido suma su importe real.
  const boteDates = new Set((st.bote || []).map(b => b.date));
  const previstos = (st.shifts || []).filter(sh => sh.type === 'previsto' &&
    sh.date >= today && sh.date.startsWith(period) && !boteDates.has(sh.date)).length;
  const pendiente = (st.bote || []).filter(b => b.date.startsWith(period) &&
    b.status === 'pendiente' && b.amountCents > 0)
    .reduce((sum, b) => sum + b.amountCents, 0);
  if (!(avg > 0) || (!previstos && !pendiente)) return null;
  return monthSummary(st, period, today).bote.totalCents + pendiente + Math.round(avg * previstos);
}
// Copiar la semana que empieza en `base` a la siguiente (v11 Fase 5.1,
// antes en app.js): lo trabajado pasa a previsto y un día con bote o
// ya marcado no se pisa. Devuelve cuántos días se copiaron.
function copyWeekImpl(st, base) {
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
function markVacationRangeImpl(st, from, to) {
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
  const total = totalBalance(st, today);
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
  // v252 (P0-2): un gasto programado en el horizonte resta en «Puedes
  // gastar» sin bajar hoy el saldo: el pago fijo adelantado pasa de
  // pendiente a programado y resta una vez. Transferencia interna futura
  // no castiga; pago enlazado en excluida reserva como su pendiente.
  const spendableIds = new Set(st.accounts.filter(a => !a.excludeFromSpendable).map(a => a.id));
  const programmed = programmedMovements(st, today);
  const transferInSpendable = new Set(programmed
    .filter(m => m.kind === 'ingreso' && m.link?.type === 'transfer' && spendableIds.has(m.accountId))
    .map(m => m.link.id));
  const isLinkedPayment = m => m.link?.type === 'recurring' || m.link?.type === 'scheduled';
  const programmedPending = programmed
    .filter(m => m.kind === 'gasto' && m.date <= horizon.date &&
      (spendableIds.has(m.accountId) || isLinkedPayment(m)) &&
      !(m.link?.type === 'transfer' && transferInSpendable.has(m.link.id)))
    .map(m => ({ type: 'programado', id: m.id, name: m.note || m.category || 'Programado',
      amountCents: m.amountCents, date: m.date, status: 'programado', kind: 'gasto',
      accountId: m.accountId }));
  const programmedPendingCents = programmedPending.reduce((s, p) => s + p.amountCents, 0);
  const horizonPendingCents = pending.reduce((s, p) => s + p.amountCents, 0) +
    programmedPendingCents;
  const horizonExtra = [...pending, ...programmedPending]
    .filter(p => p.date > horizon.monthEnd)
    .sort((a, b) => a.date.localeCompare(b.date));
  // Neto programado del cierre: disponibles y pagos enlazados.
  const programmedMonthCents = programmed
    .filter(m => m.date <= horizon.monthEnd &&
      (spendableIds.has(m.accountId) || isLinkedPayment(m)))
    .reduce((s, m) => s + signedCents(m), 0);
  const pendingCents = monthPending.filter(p => p.kind === 'gasto')
    .reduce((s, p) => s + p.amountCents, 0);
  // Ingresos ya apuntados con fecha (no una nómina media): no engordan el
  // «puedes gastar» de hoy, pero sí el cierre previsto de fin de mes.
  const pendingIncomeCents = monthPending.filter(p => p.kind === 'ingreso')
    .reduce((s, p) => s + p.amountCents, 0);
  const spendable = spendableBalance(st, today);
  const puedesGastar = spendable - horizonPendingCents;
    // Se reparte hasta la MISMA fecha que se muestra (incluida), en los dos
  // modos: dividir solo hasta fin de mes inflaba el €/día.
  const daysLeft = Math.max(1, Math.round((new Date(horizon.date + 'T12:00:00').getTime() -
    new Date(today + 'T12:00:00').getTime()) / 86400000) + 1);
  // Ritmo de bote (media de 90 días o del mes) y turnos previstos que
  // quedan en el mes: el cierre sigue siendo el de fin de mes.
  const avgPerDay = boteAveragePerDay(st, today);
  // v271: previsto con bote ya apuntado (también pendiente) no proyecta
  // media: su importe real ya suma en pendingBoteCents.
  const boteDates = new Set(st.bote.map(b => b.date));
  const plannedLeft = st.shifts.filter(s => s.type === 'previsto' && s.date >= today && monthKey(s.date) === today.slice(0, 7) &&
    !boteDates.has(s.date)).length;
  const projectedBote = st.settings?.boteIncome === false ? 0 : Math.round(avgPerDay * plannedLeft);
  // Bote ya trabajado y pendiente de cobrar: no engorda el «puedes gastar»
  // de hoy, pero sí el cierre previsto (como un ingreso ya apuntado).
  const pendingBoteCents = st.settings?.boteIncome === false ? 0 : st.bote
    .filter(b => b.status === 'pendiente' && b.amountCents > 0 && b.date <= horizon.monthEnd)
    .reduce((s, b) => s + b.amountCents, 0);
  const reservedPayments = [...pending, ...programmedPending]
    .sort((a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name, 'es'));
  return { total, spendable, excludedCents: total - spendable, pending, pendingCents, reservedPayments,
    pendingIncomeCents, pendingBoteCents, puedesGastar,
    programmedPending, programmedPendingCents, programmedMonthCents,
    perDay: Math.trunc(puedesGastar / daysLeft), daysLeft, projectedBote,
    boteAvgPerDay: avgPerDay,
    horizonMode: horizon.mode, horizonDate: horizon.date,
    nextPayDate: horizon.nextPayDate, horizonPendingCents, horizonExtra,
    cierre: spendable - pendingCents + pendingIncomeCents + pendingBoteCents +
      projectedBote + programmedMonthCents };
}
export function sameSpanComparison(st, today) {
  // v249 (P1-12): sin fecha, la efectiva (hora de cambio de día), no la natural.
  if (today === undefined) today = effectiveToday(new Date(), st.settings?.dayCutoffHour || 0);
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
export function yearStats(st, year, today = todayStr()) {
  const ref = isDateStr(today) ? today : todayStr();
  const rows = (Array.isArray(st.bote) ? st.bote : [])
    .filter(b => b && isDateStr(b.date) && b.date.startsWith(`${year}-`) && b.date <= ref && b.status !== 'pendiente' && b.amountCents > 0);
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

// --- Categorías: resumen del mes y renombrar/borrar sin perder filas ---
// [{ category, kind, totalCents, count }] ordenado de mayor a menor.
// Sin kind suma gasto e ingreso por separado. Las transferencias entre
// cuentas no cuentan; el bote histórico sin patas cuenta en «Bote» como
// ingreso (igual que monthSummary), el incomeOff no.
export function categorySummary(st, period, kind = null, today) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period || '')) return [];
  const until = balanceDate(st, today);
  const byKey = new Map();
  const add = (category, k, cents) => {
    if (kind && k !== kind) return;
    // v206: variantes de grafía/acentos («Comida»/«COMIDA»/«cómida») son
    // la misma categoría: agrupar por texto normalizado, nombre canónico
    // de la lista si casa. Sin esto el sobre infra-contaba.
    const key = `${k}:${normalizeText(category)}`;
    const canon = (st.categories?.[k] || []).find(c => normalizeText(c) === normalizeText(category));
    const row = byKey.get(key) || { category: canon || category, kind: k, totalCents: 0, count: 0 };
    row.totalCents += cents; row.count++;
    byKey.set(key, row);
  };
  for (const mv of st.movements || []) {
    if (!mv.date?.startsWith(period) || mv.date > until || mv.link?.type === 'transfer') continue;
    add(mv.category || 'Otros', mv.kind === 'ingreso' ? 'ingreso' : 'gasto', mv.amountCents || 0);
  }
  if (st.settings?.boteIncome) { // mismo criterio que monthSummary
    for (const b of st.bote || []) {
      if (b.date?.startsWith(period) && b.date <= until && b.status !== 'pendiente' && !b.incomeOff &&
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
function recordCategoryRename(st, kind, from, to) {
  const rows = Array.isArray(st.categoryRenames) ? st.categoryRenames : [];
  const key = kind + ':' + normalizeText(from);
  st.categoryRenames = [...rows.filter(r =>
    kindKey(r?.kind) + ':' + normalizeText(r?.from) !== key),
    { kind, from, to, at: null }].slice(-MAX_CATEGORY_RENAMES);
}
// Renombra en la lista y en movimientos/pagos de ese tipo. Si el nombre
// nuevo ya existe, fusiona: las filas pasan a la categoría existente.
function renameCategoryImpl(st, kind, oldName, newName) {
  const k = kindKey(kind);
  const from = String(oldName ?? '').trim();
  const to = String(newName ?? '').trim().slice(0, LIMITS.MAX_NAME_CHARS);
  if (!from || !to || isReservedCategoryName(to))
    throw new Error('Nombre de categoría no válido: ese nombre no se puede usar');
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
  if (normalizeText(from) !== normalizeText(canonical))
    recordCategoryRename(st, k, from, canonical);
  // El sobre sigue a su categoría (al fusionar, manda el techo destino).
  if (st.settings) {
    st.settings.budgets = normalizeBudgets(st.settings.budgets);
    const key = Object.keys(st.settings.budgets[k])
      .find(c => normalizeText(c) === normalizeText(from));
    if (key) {
      const limit = st.settings.budgets[k][key];
      delete st.settings.budgets[k][key];
      if (!Object.hasOwn(st.settings.budgets[k], canonical)) st.settings.budgets[k][canonical] = limit;
    }
  }
  return { renamed, merged: !!existing && normalizeText(from) !== normalizeText(to), category: canonical };
}
// Borra la categoría reasignando sus filas al destino (por defecto Otros /
// Otros ingresos, que se crea si no está). Nunca deja filas huérfanas.
function deleteCategoryReassignImpl(st, kind, name, target = null) {
  const k = kindKey(kind);
  const from = String(name ?? '').trim();
  const to = String(target ?? (k === 'ingreso' ? 'Otros ingresos' : 'Otros')).trim()
    .slice(0, LIMITS.MAX_NAME_CHARS);
  if (!from || !to || isReservedCategoryName(to))
    throw new Error('Nombre de categoría no válido: ese nombre no se puede usar');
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
  recordCategoryRename(st, k, from, canonical);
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
    if (st.entryTombstones != null && !Array.isArray(st.entryTombstones))
      bad('entryTombstones no es una lista.');
    for (const t of Array.isArray(st.entryTombstones) ? st.entryTombstones : [])
      if (!t || !ENTRY_TOMBSTONE_COLLECTIONS.includes(t.c) ||
          typeof t.id !== 'string' || !t.id || t.id.length > 512 || !(t.at > 0))
        bad('Tombstone de entrada mal formado.');
    if (st.entryUpdatedAt != null &&
        (typeof st.entryUpdatedAt !== 'object' || Array.isArray(st.entryUpdatedAt)))
      bad('entryUpdatedAt no es un mapa.');
    else for (const [k, v] of Object.entries(st.entryUpdatedAt || {}))
      if (!validEntryKey(k) || !(Number(v) > 0))
        bad('Marca de entrada mal formada.');
    if (st.rowFieldUpdatedAt != null &&
        (typeof st.rowFieldUpdatedAt !== 'object' || Array.isArray(st.rowFieldUpdatedAt)))
      bad('rowFieldUpdatedAt no es un mapa.');
    else {
      let fieldStamps = 0;
      for (const [key, fields] of Object.entries(st.rowFieldUpdatedAt || {})) {
        if (!fields || typeof fields !== 'object' || Array.isArray(fields)) {
          bad('Marca por campo mal formada.'); continue;
        }
        for (const [field, at] of Object.entries(fields)) {
          fieldStamps++;
          if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(field) || !(Number(at) > 0))
            bad('Marca por campo mal formada.');
        }
      }
      if (fieldStamps > MAX_ROW_FIELD_STAMPS) bad('Demasiadas marcas por campo.');
    }
    if (st.categoryRenames != null && !Array.isArray(st.categoryRenames))
      bad('categoryRenames no es una lista.');
    for (const r of Array.isArray(st.categoryRenames) ? st.categoryRenames : [])
      if (!r || !['gasto','ingreso'].includes(r.kind) || !r.from || !r.to ||
          (r.at != null && !(Number(r.at) > 0))) bad('Renombre de categoría mal formado.');
    if ((st.categoryRenames || []).length > MAX_CATEGORY_RENAMES)
      bad('Demasiados renombres de categoría.');
    if (st.onboardedUpdatedAt != null && !(Number(st.onboardedUpdatedAt) > 0))
      bad('onboardedUpdatedAt mal formado.');
    const accounts = Array.isArray(st.accounts) ? st.accounts : [];
    {
      const ids = new Set(accounts.map(a => String(a?.id)));
      for (const c of ['movements','recurring','scheduled'])
        for (const row of Array.isArray(st[c]) ? st[c] : [])
          if (row?.accountId != null && !ids.has(String(row.accountId)))
            bad('Referencia a cuenta inexistente: ' + row.accountId);
    }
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
export { importLegacy, importBackup, buildState } from './migrations.js';
import { importLegacy, buildState } from './migrations.js';
export function exportBackup(st) {
  return JSON.stringify({ app: 'Áine', version: SCHEMA_VERSION, schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), data: st }, null, 2);
}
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
  shifts: 0, recurring: 0, scheduled: 0, hora: 0, tombstones: 0,
  entryTombstones: 0 }, repaired: [], oversized: [] });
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
                   'horaMovements', 'bolsa', 'horas', 'tombstones', 'entryTombstones']) {
    const limit = k === 'entryTombstones'
      ? MAX_ENTRY_TOMBSTONES : LIMITS.MAX_ROWS_PER_COLLECTION;
    if (Array.isArray(raw[k]) && raw[k].length > limit) {
      const report = emptyReport();
      report.oversized.push(k);
      return done(raw, report);
    }
  }
  if (raw.rowFieldUpdatedAt && typeof raw.rowFieldUpdatedAt === 'object' &&
      !Array.isArray(raw.rowFieldUpdatedAt) &&
      Object.values(raw.rowFieldUpdatedAt).reduce((n,f) =>
        n + (f && typeof f === 'object' && !Array.isArray(f) ? Object.keys(f).length : 1), 0) >
        MAX_ROW_FIELD_STAMPS) {
    const report = emptyReport();
    report.oversized.push('rowFieldUpdatedAt');
    return done(raw, report);
  }
  if (raw.entryUpdatedAt && typeof raw.entryUpdatedAt === 'object' &&
      !Array.isArray(raw.entryUpdatedAt) &&
      Object.keys(raw.entryUpdatedAt).length > MAX_ENTRY_STAMPS) {
    const report = emptyReport();
    report.oversized.push('entryUpdatedAt');
    return done(raw, report);
  }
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
        pagos_fijos: 'recurring', pagos_programados: 'scheduled', horas: 'hora',
        tombstones: 'tombstones', entryTombstones: 'entryTombstones' };
      for (const k of Object.keys(salvaged))
        if (['accounts', 'movements', 'bote', 'shifts', 'recurring', 'scheduled', 'hora', 'tombstones', 'entryTombstones',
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
// {c, id, at} que no se purga por antigüedad (v12 Fase 1.6). mergeStates es puro: unión
// por id (turnos y bote por fecha, que es su identidad única), gana la
// edición más reciente, un borrado gana si es posterior a la fila y
// los ajustes se fusionan por clave con settingsUpdatedAt. Si la misma
// fila difiere sin marca que desempate (misma marca o legado sin
// marca), es conflicto: no se decide a ciegas y quien llama pregunta.
// `changed` cuenta lo adoptado de la nube que difiere de lo local.
// v248 (P0 auditoría externa): dentro de una fila, paidPeriods y
// skippedPeriods se fusionan periodo a periodo, paidMovementId como
// entrada única y las patas de bote como conjunto de la fila ganadora;
// una entrada solo desaparece si su movimiento tiene tombstone
// (desapuntado de verdad), nunca porque la fila ganadora no la traiga.
// localHolidays, budgets y categories se fusionan por entrada.
// `discarded` cuenta ediciones coincidentes (ambas marcas posteriores
// a `baseAt`, la última sync común) donde mandó la más reciente, para
// que sync-ui no diga «sin perder nada» cuando no es verdad. Sin
// baseAt no se cuenta: sin base no se sabe si ambos editaron.
export const MERGE_COLLECTIONS = Object.freeze(
  ['accounts', 'movements', 'bote', 'shifts', 'recurring', 'scheduled', 'hora']);
const mergeKeyOf = (c, row) =>
  (c === 'shifts' || c === 'bote') ? String(row?.date || '') : String(row?.id ?? '');
// JSON canónico: claves ordenadas en cada nivel. jsonb de Postgres reordena
// las claves al guardar, así que comparar con JSON.stringify daba falsos
// conflictos (budgets, paidPeriods) tras pasar por la nube.
const stableKeysCache = new Map(); // v219 D2: claves por forma de fila
const stable = v => {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (!v || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  const shape = Object.keys(v).join('\0');
  let sorted = stableKeysCache.get(shape);
  if (!sorted) {
    if (stableKeysCache.size >= 256) stableKeysCache.clear();
    stableKeysCache.set(shape, sorted = Object.keys(v).sort());
  }
  const parts = [];
  for (const k of sorted) if (v[k] !== undefined) parts.push(`${JSON.stringify(k)}:${stable(v[k])}`);
  return `{${parts.join(',')}}`;
};
const rowContentCache = new WeakMap();
const sameJSONValue = (a,b) => a===b || (a && b && typeof a==='object' && typeof b==='object' &&
  Array.isArray(a)===Array.isArray(b) && Object.keys(a).length===Object.keys(b).length &&
  Object.keys(a).every(k=>sameJSONValue(a[k],b[k])));
// v219 D1: conteo de cálculos reales de rowContent (test de tocadas).
let rowContentComputations = 0;
export const rowContentStats = () => ({ computations: rowContentComputations });
const rowContent = row => {
  if (!row || typeof row !== 'object') return '';
  const { updatedAt, ...rest } = row;
  const cached=rowContentCache.get(row);
  if(cached && sameJSONValue(cached.snapshot,rest)) return cached.text;
  rowContentComputations++;
  const text=stable(rest);
  rowContentCache.set(row,{snapshot:JSON.parse(JSON.stringify(rest)),text});
  return text;
};
const rowUnchanged = row => {
  if (!row || typeof row !== 'object') return false;
  const { updatedAt, ...rest } = row, cached = rowContentCache.get(row);
  return !!cached && sameJSONValue(cached.snapshot, rest);
};
const cloneJSON = v => JSON.parse(JSON.stringify(v ?? null));
// v302 A1: poda de marcas por campo por fila entera. Recortar campos
// sueltos dejaba mapas parciales no fusionables; una fila conservada
// conserva todos sus campos y la que no cabe se retira entera.
// Determinista: manda la marca más reciente de la fila y, en empate,
// la clave mayor (mismo resultado en ambos aparatos).
/** @param {Record<string, Record<string, number>>} stamps
 *  @returns {Record<string, Record<string, number>>} */
export function pruneRowFieldStamps(stamps, max = MAX_ROW_FIELD_STAMPS) {
  const rows = Object.entries(stamps || {})
    .filter(([, f]) => f && typeof f === 'object' && !Array.isArray(f) && Object.keys(f).length)
    .map(([key, fields]) => ({ key, fields,
      score: Math.max(...Object.values(fields).map(v => Number(v) || 0)),
      count: Object.keys(fields).length }))
    .sort((a, b) => b.score - a.score || (a.key < b.key ? 1 : -1));
  /** @type {Record<string, Record<string, number>>} */ const out = {}; let count = 0;
  for (const row of rows) {
    if (count + row.count > max) continue; // fila entera fuera, no parcial
    out[row.key] = row.fields; count += row.count;
  }
  return out;
}
const MAX_FUTURE_SKEW_MS = 864e5; // 24 h (v216 F2)
export function mergeStates(local, cloud, now = Date.now(), { baseAt = 0 } = {}) {
  const L = cloneJSON(local) || emptyState();
  const C = cloneJSON(cloud) || emptyState();
  // A4 (v219): marcas >24 h futuras se recortan a «ahora» (mismo
  // formato), desempate determinista: +12/+23/+24 ganan a now; +36
  // pierde contra now y contra edición tolerada (+1 h), gana a
  // anteriores; la causal (vista+1) gana. Empate sin recorte: conflicto.
  const metaOf = t => t > 0 ? { orig: t,
    eff: t > now + MAX_FUTURE_SKEW_MS ? now : t,
    clamped: t > now + MAX_FUTURE_SKEW_MS } : null;
  const cmpStamp = (a, b) => {
    if (!a || !b) return a ? 1 : b ? -1 : 0;
    if (a.clamped && b.clamped) return Math.sign(a.orig - b.orig);
    if (a.clamped !== b.clamped) {
      const clamped = a.clamped ? a : b, other = a.clamped ? b : a, sign = a.clamped ? 1 : -1;
      // Contra tolerada solo gana la de frontera (cap+1, causal +24 h).
      if (other.eff > now)
        return sign * (clamped.orig <= now + MAX_FUTURE_SKEW_MS + 1 ? 1 : -1);
      if (other.eff === now) return -sign; // recortada pierde el empate a now
      return sign; // recortada gana a marcas anteriores a now
    }
    return Math.sign(a.eff - b.eff);
  };
  const rowMeta = new WeakMap(), settingsMeta = new Map(), entryMeta = new Map();
  for (const S of [L, C]) {
    for (const c of MERGE_COLLECTIONS)
      for (const r of S[c] || []) if (r?.updatedAt) {
        const meta = metaOf(r.updatedAt);
        if (meta) { rowMeta.set(r, meta); r.updatedAt = meta.eff; }
      }
    const byKey = new Map();
    for (const k of Object.keys(S.settingsUpdatedAt || {})) {
      const meta = metaOf(S.settingsUpdatedAt[k]);
      if (meta) { byKey.set(k, meta); S.settingsUpdatedAt[k] = meta.eff; }
    }
    settingsMeta.set(S, byKey);
    const byEntry = new Map();
    for (const k of Object.keys(S.entryUpdatedAt || {})) {
      if (!validEntryKey(k)) continue;
      const meta = metaOf(S.entryUpdatedAt[k]);
      if (meta) { byEntry.set(k, meta); S.entryUpdatedAt[k] = meta.eff; }
    }
    entryMeta.set(S, byEntry);
  }
  const fieldMeta = new Map();
  for (const S of [L, C]) {
    const byRow = new Map();
    for (const [key, fields] of Object.entries(S.rowFieldUpdatedAt || {})) {
      if (!fields || typeof fields !== 'object' || Array.isArray(fields)) continue;
      const byField = new Map();
      for (const [field, at] of Object.entries(fields)) {
        const meta = metaOf(Number(at));
        if (meta && field !== 'updatedAt') {
          byField.set(field, meta);
          S.rowFieldUpdatedAt[key][field] = Math.round(meta.eff);
        }
      }
      if (byField.size) byRow.set(key, byField);
    }
    fieldMeta.set(S, byRow);
  }
  const conflicts = []; let changed = 0, discarded = 0;
  const out = { ...L }; // D2: sin tercer clon; L/C ya son clones
  const contentMemo = new WeakMap();
  const contentOf = row => contentMemo.get(row) ??
    (contentMemo.set(row, rowContent(row)), contentMemo.get(row));
  const tomb = new Map(), tombMeta = new Map(); // unión, el más reciente
  for (const t of [...(L.tombstones || []), ...(C.tombstones || [])]) {
    if (!t || !MERGE_COLLECTIONS.includes(t.c) || !t.id || !(t.at > 0)) continue;
    // Sin purga por antigüedad (v12 Fase 1.6): un aparato que vuelve
    // tras >90 días sin sincronizar no debe resucitar lo borrado. Un
    // tombstone son ~50 caracteres; conservarlos es barato y seguro.
    const key = t.c + ':' + t.id, meta = metaOf(t.at);
    if (!tomb.has(key) || cmpStamp(meta, tombMeta.get(key)) > 0) {
      tomb.set(key, { c: t.c, id: String(t.id), at: Math.round(meta.eff) });
      tombMeta.set(key, meta);
    }
  }
  const entryTomb = new Map(), entryTombMeta = new Map();
  for (const t of [...(L.entryTombstones || []), ...(C.entryTombstones || [])]) {
    if (!t || !ENTRY_TOMBSTONE_COLLECTIONS.includes(t.c) ||
        typeof t.id !== 'string' || !t.id || t.id.length > 512 || !(t.at > 0)) continue;
    const key = entryKeyOf(t.c, t.id), meta = metaOf(t.at);
    if (!entryTomb.has(key) || cmpStamp(meta, entryTombMeta.get(key)) > 0) {
      entryTomb.set(key, { c: t.c, id: t.id, at: Math.round(meta.eff) });
      entryTombMeta.set(key, meta);
    }
  }
  const entryStampMeta = (S, key, fallback = null) =>
    entryMeta.get(S)?.get(key) || fallback;
  // Borrado de entrada gana salvo recreación/edición posterior de esa
  // misma entrada. Sin marca por entrada (legado) se usa la marca de
  // la clave/fila como aproximación: copia vieja no resucita.
  const entryDeleted = (key, metas) => {
    const tm = entryTombMeta.get(key);
    if (!tm) return false;
    return !metas.some(m => m && cmpStamp(m, tm) > 0);
  };
  const entryBothAfterBase = (key, metas) => baseAt > 0 &&
    (entryTombMeta.get(key)?.eff || 0) > baseAt &&
    metas.some(m => m && m.eff > baseAt);
  // v248: edición coincidente = ambas marcas posteriores a la base
  // común. Sin baseAt no se cuenta (no se sabe si ambos editaron).
  const bothEdited = (lMeta, clMeta) => baseAt > 0 &&
    !!lMeta && !!clMeta && lMeta.eff > baseAt && clMeta.eff > baseAt;
  // Fusión por campo (v301): unidades atómicas para no mezclar mitades
  // de dinero. Campos/unidades distintos se unen; la misma unidad
  // cambiada en ambos tras la base manda la reciente y se cuenta en
  // discarded (aviso explícito), empate/sin marca es conflicto.
  const fieldUnits = (c, names) => {
    const groups = {
      accounts: [['openingCents','openingDate','openingBaselineCents','confirmed']],
      movements: [['amountCents','kind','accountId','date','link','origin']],
      bote: [names.filter(n => n !== 'note')],
      shifts: [names.filter(n => n !== 'note')],
      recurring: [names.filter(n => !['name','category'].includes(n))],
      scheduled: [names.filter(n => !['name','category'].includes(n))],
      hora: [],
    }[c] || [];
    const used = new Set(), units = [];
    for (const g of groups) {
      const unit = g.filter(n => names.includes(n));
      if (unit.length) { units.push(unit); unit.forEach(n => used.add(n)); }
    }
    for (const n of names) if (!used.has(n)) units.push([n]);
    return units;
  };
  const fieldMergeRow = (c, l, cl, exclude = []) => {
    const key = c + ':' + mergeKeyOf(c, l);
    const lFields = fieldMeta.get(L)?.get(key), cFields = fieldMeta.get(C)?.get(key);
    if (!lFields?.size && !cFields?.size) return null;
    const excluded = new Set(['updatedAt', ...exclude]);
    const names = [...new Set([...Object.keys(l), ...Object.keys(cl),
      ...(lFields ? lFields.keys() : []), ...(cFields ? cFields.keys() : [])])]
      .filter(n => !excluded.has(n));
    const row = {}; let conflict = false, adopted = false, lost = false;
    const winners = [];
    // v302 A1: con mapa parcial NO se cae a row.updatedAt (esa marca
    // puede ser de otro campo, p. ej. la nota): la unidad que difiere
    // sin marca propia en algún lado es conflicto explícito. Sin mapa
    // en absoluto (legado) se conserva el fallback de fila.
    const unitMeta = (fields, rowMetaSide, unit) => {
      if (fields?.size && unit.some(f => !fields.has(f))) return null;
      let best = null;
      for (const f of unit) {
        const m = fields?.get(f) || rowMetaSide;
        if (m && (!best || cmpStamp(m, best) > 0)) best = m;
      }
      return best;
    };
    for (const unit of fieldUnits(c, names)) {
      const lVal = Object.fromEntries(unit.filter(f => l[f] !== undefined)
        .map(f => [f, l[f]]));
      const cVal = Object.fromEntries(unit.filter(f => cl[f] !== undefined)
        .map(f => [f, cl[f]]));
      if (stable(lVal) === stable(cVal)) {
        winners.push('same');
        for (const f of unit) if (l[f] !== undefined) row[f] = cloneJSON(l[f]);
        continue;
      }
      const lMeta = unitMeta(lFields, rowMeta.get(l), unit);
      const cMeta = unitMeta(cFields, rowMeta.get(cl), unit);
      const cmp = cmpStamp(cMeta, lMeta);
      if (!lMeta || !cMeta || cmp === 0) { conflict = true; winners.push('conflict'); continue; }
      winners.push(cmp > 0 ? 'cloud' : 'local');
      if (baseAt > 0 && lMeta.eff > baseAt && cMeta.eff > baseAt) lost = true;
      const winner = cmp > 0 ? cl : l;
      for (const f of unit)
        if (winner[f] !== undefined) row[f] = cloneJSON(winner[f]);
      if (cmp > 0) adopted = true;
    }
    if (lost) discarded++;
    if (conflict) return { row: l, conflict: true, adopted: false, winners };
    const maxAt = Math.max(l.updatedAt || 0, cl.updatedAt || 0);
    if (maxAt) row.updatedAt = maxAt;
    return { row, conflict: false, adopted, winners,
      units: fieldUnits(c, names) };
  };
  // Movimientos por id en cada lado, para decidir si una entrada
  // apuntada sigue viva: solo muere con tombstone posterior a su
  // movimiento (desapuntado de verdad en el otro aparato).
  const movById = S => new Map((S.movements || []).map(m => [String(m?.id ?? ''), m]));
  const lMovs = movById(L), cMovs = movById(C);
  const movementAlive = id => {
    const rows = [lMovs.get(String(id)), cMovs.get(String(id))].filter(Boolean);
    if (!rows.length) return false;
    const tm = tombMeta.get('movements:' + id);
    if (!tm) return true;
    return rows.some(m => rowMeta.has(m) && cmpStamp(rowMeta.get(m), tm) > 0);
  };
  const movementOf = (side, id) =>
    (side === 'cloud' ? cMovs : lMovs).get(String(id)) ||
    (side === 'cloud' ? lMovs : cMovs).get(String(id)) || null;
  // Mismo pago apuntado en dos aparatos: si el dinero coincide
  // (importe, tipo y cuenta) es un duplicado y queda uno; si no,
  // conflicto. La elección es determinista para converger al
  // refusionar: manda la fila ganadora por marca y, en empate, el
  // id menor.
  const sameMoney = (a, b) => !!a && !!b &&
    a.amountCents === b.amountCents && a.kind === b.kind &&
    String(a.accountId) === String(b.accountId);
  const pickPaidId = (lId, clId, cmp) => {
    const lAlive = movementAlive(lId), clAlive = movementAlive(clId);
    if (lAlive !== clAlive) return { id: lAlive ? lId : clId, conflict: false };
    if (!lAlive) return { id: null, conflict: false };
    if (!sameMoney(movementOf('local', lId), movementOf('cloud', clId)))
      return { id: lId, conflict: true };
    const id = cmp > 0 ? clId : cmp < 0 ? lId
      : (String(lId) < String(clId) ? lId : clId);
    return { id, conflict: false };
  };
  const without = (row, keys) => {
    const rest = { ...row };
    for (const k of keys) delete rest[k];
    return rest;
  };
  // Subfusión v248 de una fila presente en ambos lados. Devuelve
  // {winner, fromCloud, conflict} o null si la fila se fusiona como
  // siempre (ganador por marca). `other` = campos que no se fusionan
  // por entrada: si coinciden, no hay conflicto aunque las marcas
  // empaten; si difieren, manda la marca y la coincidencia se cuenta.
  const subMergeRow = (c, l, cl, cmp) => {
    const stampWinner = cmp > 0 ? cl : l;
    const finish = (winner, { conflict = false, adopted = false } = {}) => {
      const maxAt = Math.max(l.updatedAt || 0, cl.updatedAt || 0);
      if (maxAt) winner.updatedAt = maxAt;
      return { winner, fromCloud: adopted, conflict };
    };
    if (c === 'recurring') {
      const otherKeys = ['paidPeriods', 'skippedPeriods', 'updatedAt'];
      const lOther = without(l, otherKeys), clOther = without(cl, otherKeys);
      // anchorPeriod lo fija apuntar: si solo un lado lo trae, se adopta
      // sin conflicto (no es una edición que compita con la otra).
      if (!lOther.anchorPeriod && clOther.anchorPeriod)
        lOther.anchorPeriod = clOther.anchorPeriod;
      if (!clOther.anchorPeriod && lOther.anchorPeriod)
        clOther.anchorPeriod = lOther.anchorPeriod;
      const otherEqual = stable(lOther) === stable(clOther);
      const fm = otherEqual ? null : fieldMergeRow(c, l, cl,
        ['paidPeriods', 'skippedPeriods', 'anchorPeriod']);
      if (fm?.conflict) return finish(l, { conflict: true });
      if (!otherEqual && !fm && !(rowMeta.has(l) && rowMeta.has(cl) && cmp !== 0))
        return finish(l, { conflict: true });
      const winner = fm ? { ...fm.row, paidPeriods: l.paidPeriods,
          skippedPeriods: l.skippedPeriods }
        : otherEqual ? stampWinner : (cmp > 0 ? cl : l);
      if (!otherEqual && !fm && bothEdited(rowMeta.get(l), rowMeta.get(cl))) discarded++;
      if (winner.anchorPeriod == null) {
        const anchor = l.anchorPeriod || cl.anchorPeriod;
        if (anchor) winner.anchorPeriod = anchor;
      }
      const paidPeriods = {};
      let conflict = false, adopted = fm ? fm.adopted : winner === cl && !otherEqual;
      const paidOf = r => (r.paidPeriods && typeof r.paidPeriods === 'object' &&
        !Array.isArray(r.paidPeriods)) ? r.paidPeriods : {};
      const skippedOf = r => Array.isArray(r.skippedPeriods) ? r.skippedPeriods : [];
      const periods = new Set([...Object.keys(paidOf(l)),
        ...Object.keys(paidOf(cl))]);
      for (const per of periods) {
        const eKey = entryKeyOf('paidPeriods', String(l.id) + ':' + per);
        if (entryDeleted(eKey, [entryStampMeta(L, eKey, rowMeta.get(l)),
            entryStampMeta(C, eKey, rowMeta.get(cl))])) {
          if (paidOf(l)[per] && !paidOf(cl)[per]) adopted = true;
          continue;
        }
        const lId = paidOf(l)[per], clId = paidOf(cl)[per];
        if (lId && clId && String(lId) !== String(clId)) {
          const pick = pickPaidId(lId, clId, cmp);
          if (pick.conflict) conflict = true;
          if (pick.id) paidPeriods[per] = pick.id;
          if (pick.id && String(pick.id) === String(clId) &&
              String(clId) !== String(lId)) adopted = true;
        } else {
          const id = lId || clId;
          if (id && movementAlive(id)) {
            paidPeriods[per] = id;
            if (!lId && clId) adopted = true;
          }
        }
      }
      if (conflict) return finish(l, { conflict: true });
      winner.paidPeriods = paidPeriods;
      // Omisiones: unión menos lo apuntado y menos lo desomitido con
      // tombstone de entrada posterior a la marca de esa omisión.
      const skipped = [...new Set([...skippedOf(l), ...skippedOf(cl)])]
        .filter(per => !paidPeriods[per] && !entryDeleted(
          entryKeyOf('skippedPeriods', String(l.id) + ':' + per),
          [entryStampMeta(L, entryKeyOf('skippedPeriods', String(l.id) + ':' + per), rowMeta.get(l)),
           entryStampMeta(C, entryKeyOf('skippedPeriods', String(l.id) + ':' + per), rowMeta.get(cl))]))
        .sort();
      if (skippedOf(l).some(per => !skipped.includes(per) &&
          !paidPeriods[per] && !skippedOf(cl).includes(per))) adopted = true;
      if (skipped.length) winner.skippedPeriods = skipped;
      else delete winner.skippedPeriods;
      if (skippedOf(cl).some(per =>
          !skippedOf(l).includes(per) && skipped.includes(per)))
        adopted = true;
      return finish(winner, { adopted });
    }
    if (c === 'scheduled') {
      const otherKeys = ['paidMovementId', 'updatedAt'];
      const otherEqual = stable(without(l, otherKeys)) ===
        stable(without(cl, otherKeys));
      const fm = otherEqual ? null : fieldMergeRow(c, l, cl, ['paidMovementId']);
      if (fm?.conflict) return finish(l, { conflict: true });
      if (!otherEqual && !fm && !(rowMeta.has(l) && rowMeta.has(cl) && cmp !== 0))
        return finish(l, { conflict: true });
      const winner = fm ? { ...fm.row, paidMovementId: l.paidMovementId }
        : cmp > 0 ? cl : l;
      if (!otherEqual && !fm && bothEdited(rowMeta.get(l), rowMeta.get(cl))) discarded++;
      const eKey = entryKeyOf('paidMovement', String(l.id));
      if (entryDeleted(eKey, [entryStampMeta(L, eKey, rowMeta.get(l)),
          entryStampMeta(C, eKey, rowMeta.get(cl))])) {
        winner.paidMovementId = null;
        return finish(winner, { adopted: !!l.paidMovementId && !cl.paidMovementId });
      }
      const lId = l.paidMovementId, clId = cl.paidMovementId;
      let adopted = fm ? fm.adopted : winner === cl && !otherEqual;
      if (lId && clId && String(lId) !== String(clId)) {
        const pick = pickPaidId(lId, clId, cmp);
        if (pick.conflict) return finish(l, { conflict: true });
        winner.paidMovementId = pick.id;
        if (pick.id && String(pick.id) === String(clId)) adopted = true;
      } else {
        const id = lId || clId;
        winner.paidMovementId = id && movementAlive(id) ? id : null;
        if (!lId && clId && winner.paidMovementId) adopted = true;
      }
      return finish(winner, { adopted });
    }
    if (c === 'bote' || c === 'shifts') {
      // Identidad por fecha: el id puede diferir entre aparatos y las
      // patas de bote se reconstruyen al editar (ids nuevos). Si el
      // resto coincide, es la misma fila: quedan las patas de un lado
      // (determinista) y la poda retira las del otro, sin duplicar.
      const otherKeys = c === 'bote'
        ? ['id', 'movementId', 'movementIds', 'updatedAt']
        : ['id', 'updatedAt'];
      const otherEqual = stable(without(l, otherKeys)) ===
        stable(without(cl, otherKeys));
      if (otherEqual) {
        const winner = cmp !== 0 ? stampWinner
          : (String(l.id) <= String(cl.id) ? l : cl);
        return finish(winner);
      }
      const fm = fieldMergeRow(c, l, cl, otherKeys);
      if (fm?.conflict) return finish(l, { conflict: true });
      if (fm) {
        // v302 A2: identidad y patas siguen al ganador del NÚCLEO
        // (importe/reparto en bote, horario en turnos), no al ganador
        // por updatedAt total, que puede ser solo la nota. Si las
        // patas del núcleo no suman el importe, conflicto explícito:
        // nunca revertir el importe a la suma de patas en silencio.
        const coreIdx = (fm.units || []).findIndex(u =>
          u.includes(c === 'bote' ? 'amountCents' : 'type'));
        const coreSide = coreIdx >= 0 ? fm.winners[coreIdx] : 'same';
        const identity = coreSide === 'cloud' ? cl : coreSide === 'local' ? l
          : (cmp !== 0 ? stampWinner : (String(l.id) <= String(cl.id) ? l : cl));
        const winner = { ...fm.row, id: identity.id };
        if (c === 'bote') {
          winner.movementIds = identity.movementIds;
          winner.movementId = identity.movementId;
          const sideMovs = identity === cl ? cMovs : lMovs;
          const sideAccounts = new Map((identity === cl ? C : L).accounts
            ?.map(a => [String(a.id), a.type]) || []);
          const legIds = [...new Set([...(identity.movementIds || []),
            ...(identity.movementId ? [identity.movementId] : [])])];
          const legs = legIds.map(id => sideMovs.get(String(id))).filter(Boolean);
          const needsLegs = winner.status !== 'pendiente' &&
            winner.amountCents > 0 && !winner.historical && !winner.incomeOff;
          const legSum = legs.reduce((s, m) => s + (m.amountCents || 0), 0);
          const cashSum = legs.filter(m => sideAccounts.get(String(m.accountId)) === 'efectivo')
            .reduce((s, m) => s + (m.amountCents || 0), 0);
          if ((needsLegs && (legs.length !== legIds.length || legSum !== winner.amountCents)) ||
              (legIds.length && legSum !== winner.amountCents) ||
              (legIds.length && Number.isFinite(winner.cashCents) &&
               Number.isFinite(winner.cardCents) &&
               (cashSum !== winner.cashCents || legSum - cashSum !== winner.cardCents)))
            return finish(l, { conflict: true });
        }
        return finish(winner, { adopted: fm.adopted || identity === cl });
      }
      if (!(rowMeta.has(l) && rowMeta.has(cl) && cmp !== 0))
        return finish(l, { conflict: true });
      if (bothEdited(rowMeta.get(l), rowMeta.get(cl))) discarded++;
      return finish(stampWinner, { adopted: stampWinner === cl });
    }
    return null;
  };
  // v302 M2: mismo id de bote en fechas distintas = mover contra
  // edición en la fecha vieja. Sin tombstone que lo resuelva es
  // conflicto explícito y provisionalmente queda solo lo local (con
  // sus patas): conservar ambas filas duplicaba importe/estadísticas.
  const movedBoteConflicts = [];
  {
    const cloudById = new Map((C.bote || []).map(b => [String(b.id), b]));
    for (const l of L.bote || []) {
      const cl = cloudById.get(String(l.id));
      if (!cl || cl.date === l.date) continue;
      const resolved = row => {
        const keys = ['bote:' + row.date, 'bote:' + row.id];
        return keys.some(k => tombMeta.has(k) &&
          (!rowMeta.has(row) || cmpStamp(tombMeta.get(k), rowMeta.get(row)) >= 0));
      };
      if (resolved(l) || resolved(cl)) continue;
      movedBoteConflicts.push({ id: String(l.id), local: l, cloud: cl });
      conflicts.push({ c: 'bote', id: String(l.id), local: l, cloud: cl });
    }
  }
  const movedCloudDates = new Set(movedBoteConflicts.map(x => x.cloud.date));
  const movedCloudLegIds = new Set(movedBoteConflicts.flatMap(x =>
    [...(x.cloud.movementIds || []), ...(x.cloud.movementId ? [x.cloud.movementId] : [])]
      .map(String)));
  for (const c of MERGE_COLLECTIONS) {
    const localRows = new Map((L[c] || []).map(r => [mergeKeyOf(c, r), r]));
    const cloudRows = new Map((C[c] || []).map(r => [mergeKeyOf(c, r), r])), merged = [];
    for (const key of new Set([...localRows.keys(), ...cloudRows.keys()])) {
      const l = localRows.get(key), cl = cloudRows.get(key);
      let winner = null, fromCloud = false, forceChanged = false;
      const lContent = l ? contentOf(l) : null, clContent = cl ? contentOf(cl) : null;
      if (l && cl) {
        const cmp = cmpStamp(rowMeta.get(cl), rowMeta.get(l));
        const sub = lContent === clContent ? null : subMergeRow(c, l, cl, cmp);
        const fm = !sub && lContent !== clContent ? fieldMergeRow(c, l, cl) : null;
        if (lContent === clContent) {
          winner = cmp > 0 ? cl : l;
          fromCloud = winner === cl && (cl.updatedAt || 0) !== (l.updatedAt || 0);
        } else if (sub) {
          winner = sub.winner; fromCloud = sub.fromCloud;
          forceChanged = sub.fromCloud; // la fila ganadora mutó al subfusionar
          if (sub.conflict) conflicts.push({ c, id: key, local: l, cloud: cl });
        } else if (fm) {
          winner = fm.row; fromCloud = fm.adopted; forceChanged = fm.adopted;
          if (fm.conflict) { conflicts.push({ c, id: key, local: l, cloud: cl }); winner = l; }
        } else if (rowMeta.has(l) && rowMeta.has(cl) && cmp !== 0) {
          winner = cmp > 0 ? cl : l; fromCloud = winner === cl;
          if (bothEdited(rowMeta.get(l), rowMeta.get(cl))) discarded++;
        } else {
          conflicts.push({ c, id: key, local: l, cloud: cl });
          winner = l; // provisional: quien llama pregunta antes de aplicar
        }
      } else if (cl) { winner = cl; fromCloud = true; } else winner = l;
      if (!winner) continue;
      if (c === 'bote' && !l && movedCloudDates.has(key)) continue; // M2 provisional local
      // Borrado posterior (o fila legada sin marca frente a tombstone):
      // la fila no resucita. Edición posterior al borrado: se queda.
      const tombKey = tomb.has(c + ':' + key) ? c + ':' + key
        : (winner.id != null && tomb.has(c + ':' + winner.id) ? c + ':' + winner.id : null);
      if (tombKey && (!rowMeta.has(winner) ||
          cmpStamp(tombMeta.get(tombKey), rowMeta.get(winner)) >= 0)) {
        if (cl && fromCloud) changed++;
        continue;
      }
      if (forceChanged || (fromCloud && (!l || lContent !== contentOf(winner) || (l.updatedAt || 0) !== (winner.updatedAt || 0)))) changed++;
      merged.push(winner);
    }
    out[c] = merged;
  }
  // Filas que solo trae un lado (o idénticas, sin subfusión): sus
  // entradas omitidas/apuntadas también obedecen al tombstone.
  for (const rec of out.recurring || []) {
    if (Array.isArray(rec.skippedPeriods)) {
      const before = rec.skippedPeriods.length;
      rec.skippedPeriods = rec.skippedPeriods.filter(per => {
        const key = entryKeyOf('skippedPeriods', String(rec.id) + ':' + per);
        return !entryDeleted(key, [entryStampMeta(L, key, rowMeta.get(rec)),
          entryStampMeta(C, key, rowMeta.get(rec))]);
      });
      if (!rec.skippedPeriods.length) delete rec.skippedPeriods;
      if (before && !rec.skippedPeriods?.length) { /* adopción contada por fila */ }
    }
    {
      const key = entryKeyOf('anchorPeriod', String(rec.id));
      if (rec.anchorPeriod && entryDeleted(key,
          [entryStampMeta(L, key, rowMeta.get(rec)),
           entryStampMeta(C, key, rowMeta.get(rec))]))
        rec.anchorPeriod = null;
    }
    if (rec.paidPeriods && typeof rec.paidPeriods === 'object')
      for (const per of Object.keys(rec.paidPeriods)) {
        const key = entryKeyOf('paidPeriods', String(rec.id) + ':' + per);
        if (entryDeleted(key, [entryStampMeta(L, key, rowMeta.get(rec)),
            entryStampMeta(C, key, rowMeta.get(rec))]))
          delete rec.paidPeriods[per];
      }
  }
  for (const p of out.scheduled || []) {
    const key = entryKeyOf('paidMovement', String(p.id));
    if (p.paidMovementId && entryDeleted(key,
        [entryStampMeta(L, key, rowMeta.get(p)),
         entryStampMeta(C, key, rowMeta.get(p))]))
      p.paidMovementId = null;
  }
  const lAt = L.settingsUpdatedAt || {}, cAt = C.settingsUpdatedAt || {}; // ajustes por clave
  out.settings = { ...(L.settings || {}) }; out.settingsUpdatedAt = { ...lAt };
  const settingKeys = new Set([...Object.keys(L.settings || {}), ...Object.keys(C.settings || {}),
    ...Object.keys(lAt), ...Object.keys(cAt), 'categories']);
  settingKeys.delete('theme'); // v172: tema local de cada aparato, no sync
  // v248: claves-mapa/lista se fusionan por entrada, no como bloque:
  // añadir un festivo/presupuesto/categoría en cada aparato une ambos.
  // Borrar o renombrar una entrada no deja rastro en el formato
  // actual, así que el borrado puede resucitar desde el otro aparato
  // (parcial v248; propuesta de tombstones por entrada en CHANGELOG).
  const ENTRY_KEYS = new Set(['localHolidays', 'budgets', 'categories']);
  const mergeEntryKey = (k, lv, cv, cmp) => {
    // Por entrada: marca propia si existe; si no, marca de la clave
    // (legado). Tombstone posterior a la marca presente borra;
    // edición/recreación posterior de esa entrada gana.
    let adopted = false, conflict = false;
    const both = bothEdited(settingsMeta.get(L).get(k), settingsMeta.get(C).get(k));
    const pickEntry = (entryC, entryId, lVal, cVal) => {
      const key = entryKeyOf(entryC, entryId);
      const lMeta = entryStampMeta(L, key, settingsMeta.get(L).get(k));
      const cMeta = entryStampMeta(C, key, settingsMeta.get(C).get(k));
      const presentMetas = [lVal !== undefined ? lMeta : null,
        cVal !== undefined ? cMeta : null];
      if (entryDeleted(key, presentMetas)) {
        if (lVal !== undefined && cVal === undefined) adopted = true;
        if (entryBothAfterBase(key, presentMetas)) discarded++;
        return undefined;
      }
      if (stable(lVal) === stable(cVal)) return lVal;
      if (lVal === undefined) { adopted = true; return cVal; }
      if (cVal === undefined) return lVal;
      const eCmp = cmpStamp(cMeta, lMeta);
      if (entryMeta.get(L).has(key) && entryMeta.get(C).has(key) && eCmp !== 0) {
        if (bothEdited(lMeta, cMeta)) discarded++;
        if (eCmp > 0) adopted = true;
        return eCmp > 0 ? cVal : lVal;
      }
      if (!(lAt[k] && cAt[k] && cmp !== 0)) { conflict = true; return lVal; }
      if (both) discarded++;
      if (cmp > 0) adopted = true;
      return cmp > 0 ? cVal : lVal;
    };
    if (k === 'localHolidays') {
      const value = {};
      for (const date of new Set([...Object.keys(lv || {}), ...Object.keys(cv || {})])) {
        const name = pickEntry('localHolidays', date, lv?.[date], cv?.[date]);
        if (name !== undefined) value[date] = name;
      }
      return { value, adopted, conflict };
    }
    if (k === 'budgets') {
      const value = { gasto: {}, ingreso: {} };
      for (const kind of ['gasto', 'ingreso']) {
        const byNorm = side => new Map(Object.entries(side?.[kind] || {})
          .map(([cat, cents]) => [normalizeText(cat), { cat, cents }]));
        const lMap = byNorm(lv), cMap = byNorm(cv);
        for (const norm of new Set([...lMap.keys(), ...cMap.keys()])) {
          const lHit = lMap.get(norm), cHit = cMap.get(norm);
          const cents = pickEntry('budgets', kind + ':' + norm,
            lHit?.cents, cHit?.cents);
          if (cents !== undefined)
            value[kind][(cents === cHit?.cents && cHit ? cHit.cat : lHit.cat)] = cents;
        }
      }
      return { value, adopted, conflict };
    }
    // categories: unión por nombre normalizado, filtrada por
    // tombstone; grafía de la marca de entrada más reciente y orden
    // del lado ganador de la clave, extras detrás.
    const value = { gasto: [], ingreso: [] };
    for (const kind of ['gasto', 'ingreso']) {
      const byNorm = side => new Map((side?.[kind] || [])
        .map(name => [normalizeText(name), name]));
      const lMap = byNorm(lv), cMap = byNorm(cv);
      const first = cmp > 0 ? cv?.[kind] : lv?.[kind];
      const second = cmp > 0 ? lv?.[kind] : cv?.[kind];
      const seen = new Set(), list = [];
      for (const rawName of [...(first || []), ...(second || [])]) {
        const norm = normalizeText(rawName);
        if (!norm || seen.has(norm)) continue;
        seen.add(norm);
        const name = pickEntry('categories', kind + ':' + norm,
          lMap.get(norm), cMap.get(norm));
        if (name !== undefined) list.push(name);
        else if (lMap.has(norm) && !cMap.has(norm)) adopted = true;
      }
      value[kind] = list;
      if ((cv?.[kind] || []).some(name => {
        const norm = normalizeText(name);
        return !lMap.has(norm) && list.some(n => normalizeText(n) === norm);
      })) adopted = true;
    }
    return { value, adopted, conflict };
  };
  for (const k of settingKeys) {
    const lv = k === 'categories' ? L.categories : L.settings?.[k];
    const cv = k === 'categories' ? C.categories : C.settings?.[k];
    if (stable(lv) === stable(cv) && !ENTRY_KEYS.has(k)) {
      const at = Math.max(lAt[k] || 0, cAt[k] || 0);
      if (at) out.settingsUpdatedAt[k] = at;
      continue;
    }
    const cmp = cmpStamp(settingsMeta.get(C).get(k), settingsMeta.get(L).get(k));
    if (ENTRY_KEYS.has(k)) {
      const merged = mergeEntryKey(k, lv, cv, cmp);
      if (merged.conflict) {
        conflicts.push({ c: 'settings', id: k, local: lv, cloud: cv });
        continue;
      }
      if (k === 'categories') out.categories = merged.value;
      else out.settings[k] = merged.value;
      const at = Math.max(lAt[k] || 0, cAt[k] || 0);
      if (at) out.settingsUpdatedAt[k] = at;
      if (merged.adopted) changed++;
      continue;
    }
    if (lAt[k] && cAt[k] && cmp === 0) {
      conflicts.push({ c: 'settings', id: k, local: lv, cloud: cv }); continue;
    }
    if (cAt[k] && cmp > 0) {
      if (cv === undefined) delete out.settings[k];
      else out.settings[k] = cloneJSON(cv);
      out.settingsUpdatedAt[k] = cAt[k]; changed++;
      if (bothEdited(settingsMeta.get(L).get(k), settingsMeta.get(C).get(k)))
        discarded++;
    } else if (lAt[k] && cmp < 0) {
      if (bothEdited(settingsMeta.get(L).get(k), settingsMeta.get(C).get(k)))
        discarded++;
    } else if (!lAt[k] && !cAt[k] && cv !== undefined && lv !== undefined) {
      // Legado sin marcas y valores distintos: conflicto, no adivinanza.
      conflicts.push({ c: 'settings', id: k, local: lv, cloud: cv });
    }
  }
  if (!Object.keys(out.settingsUpdatedAt).length) delete out.settingsUpdatedAt;
  // Onboarding con marca (v301): volver a false ya no lo pisa un true
  // viejo; legado sin marca conserva el OR histórico.
  {
    const lMeta = metaOf(Number(L.onboardedUpdatedAt) || 0);
    const cMeta = metaOf(Number(C.onboardedUpdatedAt) || 0);
    if (lMeta || cMeta) {
      const cmp = cmpStamp(cMeta, lMeta);
      if (cmp === 0 && !!L.onboarded !== !!C.onboarded)
        conflicts.push({ c: 'settings', id: 'onboarded',
          local: !!L.onboarded, cloud: !!C.onboarded });
      out.onboarded = cmp > 0 ? !!C.onboarded : !!L.onboarded;
      out.onboardedUpdatedAt = Math.round((cmp > 0 ? cMeta : lMeta).eff);
      if (cmp > 0 && !!L.onboarded !== !!C.onboarded) changed++;
    } else {
      out.onboarded = !!(L.onboarded || C.onboarded);
      delete out.onboardedUpdatedAt;
    }
  }
  // Renombres de categoría: unión por origen, manda el más reciente.
  {
    const byKey = new Map();
    for (const r of [...(L.categoryRenames || []), ...(C.categoryRenames || [])]) {
      if (!r || !['gasto','ingreso'].includes(r.kind) || !r.from || !r.to) continue;
      const key = r.kind + ':' + normalizeText(r.from);
      const meta = metaOf(Number(r.at) || 0);
      const prev = byKey.get(key);
      if (!prev || cmpStamp(meta, prev.meta) >= 0)
        byKey.set(key, { row: { kind: r.kind, from: r.from, to: r.to,
          at: meta ? Math.round(meta.eff) : null }, meta });
    }
    const rows = [...byKey.values()].map(x => x.row)
      .sort((a,b)=>(a.at||0)-(b.at||0)).slice(-MAX_CATEGORY_RENAMES);
    if (rows.length) out.categoryRenames = rows; else delete out.categoryRenames;
    // Mapear filas creadas en el otro aparato con el nombre antiguo.
    // Si el nombre antiguo volvió a crearse y está en la lista, no se toca.
    for (const r of rows) {
      const list = out.categories?.[r.kind] || [];
      if (list.some(c => normalizeText(c) === normalizeText(r.from))) continue;
      const canonical = list.find(c => normalizeText(c) === normalizeText(r.to)) || r.to;
      for (const row of [...(out.movements || []), ...(out.recurring || []),
                         ...(out.scheduled || [])])
        if ((row.kind === 'ingreso' ? 'ingreso' : 'gasto') === r.kind &&
            normalizeText(row.category || 'Otros') === normalizeText(r.from)) {
          row.category = canonical;
          if ((L.movements || []).some(m => String(m.id) === String(row.id) &&
              normalizeText(m.category || 'Otros') === normalizeText(r.from))) changed++;
        }
      const budgets = out.settings?.budgets?.[r.kind];
      if (budgets) {
        const key = Object.keys(budgets)
          .find(c => normalizeText(c) === normalizeText(r.from));
        if (key) {
          const cents = budgets[key]; delete budgets[key];
          const oldKey = entryKeyOf('budgets', r.kind + ':' + normalizeText(r.from));
          const newKey = entryKeyOf('budgets', r.kind + ':' + normalizeText(canonical));
          const oldAt = Math.max(entryMeta.get(L)?.get(oldKey)?.eff || 0,
            entryMeta.get(C)?.get(oldKey)?.eff || 0);
          const newAt = Math.max(entryMeta.get(L)?.get(newKey)?.eff || 0,
            entryMeta.get(C)?.get(newKey)?.eff || 0);
          if (!Object.hasOwn(budgets, canonical) || oldAt > newAt)
            budgets[canonical] = cents;
          if (oldAt > newAt && baseAt > 0 && newAt > baseAt) discarded++;
        }
      }
    }
  }
  // Marcas por campo: unión conservando la más reciente por campo.
  {
    /** @type {Record<string, Record<string, number>>} */ const stamps = {};
    for (const S of [L, C])
      for (const [key, fields] of fieldMeta.get(S) || [])
        for (const [field, meta] of fields) {
          const at = Math.round(meta.eff);
          if (!stamps[key]?.[field] || at > stamps[key][field])
            (stamps[key] ||= {})[field] = at;
        }
    // Backfill determinista de filas presentes con mapa: los campos
    // sin marca heredan la marca de fila (o 1), nunca «ahora».
    for (const c of MERGE_COLLECTIONS)
      for (const row of out[c] || []) {
        const key = c + ':' + mergeKeyOf(c, row);
        if (!stamps[key]) continue;
        for (const f of Object.keys(row))
          if (f !== 'updatedAt' && !(Number(stamps[key][f]) > 0))
            stamps[key][f] = Math.max(1, Math.round(Number(row.updatedAt) || 1));
      }
    const pruned = pruneRowFieldStamps(stamps);
    if (Object.keys(pruned).length) out.rowFieldUpdatedAt = pruned;
    else delete out.rowFieldUpdatedAt;
  }
  out.tombstones = [...tomb.values()].sort((a, b) => a.at - b.at);
  if (!out.tombstones.length) delete out.tombstones;
  out.entryTombstones = [...entryTomb.values()].sort((a, b) => a.at - b.at);
  if (!out.entryTombstones.length) delete out.entryTombstones;
  {
    const stamps = {};
    for (const S of [L, C])
      for (const [key, meta] of entryMeta.get(S) || [])
        if (!stamps[key] || meta.eff > stamps[key]) stamps[key] = Math.round(meta.eff);
    if (Object.keys(stamps).length) out.entryUpdatedAt = stamps;
    else delete out.entryUpdatedAt;
  }
  // Movimientos enlazados que la fila ganadora ya no referencia:
  // solo se poda el duplicado demostrado (mismo propietario/periodo
  // o fecha de bote y mismo dinero que el referenciado, p. ej. el
  // mismo pago apuntado en dos aparatos). Si el propietario o la
  // entrada se borraron y el movimiento sigue vivo (editado después),
  // el dinero queda suelto sin enlace, como deletePayment en local:
  // podarlo entero haría desaparecer dinero.
  {
    const keep = new Set();
    for (const b of out.bote || []) {
      for (const id of b.movementIds || []) keep.add(String(id));
      if (b.movementId) keep.add(String(b.movementId));
    }
    for (const r of out.recurring || [])
      for (const id of Object.values(r.paidPeriods || {})) if (id) keep.add(String(id));
    for (const p of out.scheduled || [])
      if (p.paidMovementId) keep.add(String(p.paidMovementId));
    const keptMovs = (out.movements || []).filter(m => keep.has(String(m.id)));
    const isDuplicate = m => keptMovs.some(k => String(k.id) !== String(m.id) &&
      k.link?.type === m.link?.type &&
      (m.link?.type === 'bote' || String(k.link?.id) === String(m.link?.id)) &&
      (k.link?.period || null) === (m.link?.period || null) &&
      k.amountCents === m.amountCents && k.kind === m.kind &&
      String(k.accountId) === String(m.accountId) &&
      (m.link?.type !== 'bote' || k.date === m.date));
    const boteIds = new Set((out.bote || []).map(b => String(b.id)));
    out.movements = (out.movements || []).filter(m => {
      if (movedCloudLegIds.has(String(m.id)) && !keep.has(String(m.id))) return false; // M2
      const t = m?.link?.type;
      if (t !== 'bote' && t !== 'recurring' && t !== 'scheduled') return true;
      if (keep.has(String(m.id))) return true;
      if (t === 'bote' && boteIds.has(String(m.link.id))) {
        const b = (out.bote || []).find(x => String(x.id) === String(m.link.id));
        if (b && b.status !== 'pendiente' && !b.incomeOff &&
            !(b.movementIds?.length || b.movementId)) return true;
      }
      if (isDuplicate(m)) return false;
      // Bote vivo esa fecha con otras patas (o pendiente): la pata
      // no referenciada está superada, no es dinero suelto.
      if (t === 'bote' && (out.bote || []).some(b => b.date === m.date))
        return false;
      m.link = null; // dinero vivo suelto, no podado
      return true;
    });
  }
  // Reconciliar enlaces (patas de bote, pagos apuntados) con la misma
  // normalización de siempre, conservando marcas y tombstones.
  const preAccounts = cloneJSON(out.accounts || []);
  const missingCash = !preAccounts.some(a => a?.type === 'efectivo');
  const missingBank = !preAccounts.some(a => a?.type === 'banco');
  const hadAccounts = (L.accounts || []).length || (C.accounts || []).length ||
    [...tomb.values()].some(t => t.c === 'accounts');
  const preIds0 = new Set(preAccounts.map(a => String(a.id)));
  const orphanRefs = ['movements','recurring','scheduled'].some(c =>
    (out[c] || []).some(row => row.accountId != null &&
      !preIds0.has(String(row.accountId))));
  const accountProblem = hadAccounts && (missingCash || missingBank || orphanRefs);
  if (accountProblem)
    conflicts.push({ c: 'accounts', id: '__missing_cash__',
      local: L.accounts || [], cloud: C.accounts || [] });
  const preRefs = new Map();
  for (const c of ['movements', 'recurring', 'scheduled'])
    for (const row of out[c] || []) preRefs.set(c + ':' + row.id, row.accountId);
  const normalized = normalizeState(out);
  if (accountProblem) {
    // No inventar cuentas/dinero: retirar la sintética de normalizar y
    // conservar referencias huérfanas para que la decisión/recuperación
    // vea el estado real. Sync no aplica: hay conflicto + grave.
    const preIds = new Set(preAccounts.map(a => String(a.id)));
    normalized.accounts = preAccounts.length
      ? (normalized.accounts || []).filter(a => preIds.has(String(a.id)))
      : [];
    for (const c of ['movements', 'recurring', 'scheduled'])
      for (const row of normalized[c] || []) {
        const ref = preRefs.get(c + ':' + row.id);
        if (ref !== undefined) row.accountId = ref;
      }
  }
  normalized.onboarded = out.onboarded;
  if (out.onboardedUpdatedAt) normalized.onboardedUpdatedAt = out.onboardedUpdatedAt;
  else delete normalized.onboardedUpdatedAt;
  if (out.categoryRenames) normalized.categoryRenames = out.categoryRenames;
  if (out.rowFieldUpdatedAt) normalized.rowFieldUpdatedAt = out.rowFieldUpdatedAt;
  // Marcas de entradas ya ausentes no aportan: recrearlas las resella.
  if (normalized.entryUpdatedAt) {
    const present = entryMapOf(normalized);
    for (const key of Object.keys(normalized.entryUpdatedAt))
      if (!present.has(key)) delete normalized.entryUpdatedAt[key];
    if (!Object.keys(normalized.entryUpdatedAt).length)
      delete normalized.entryUpdatedAt;
  }
  // La unión de dos aparatos puede superar el límite aunque cada lado
  // sea válido por separado. Exponerlo para que sync-ui no aplique ni
  // suba una fusión que luego no se pueda cargar/importar con seguridad.
  const oversized = [...(normalized.normalizeReport?.oversized || [])];
  if (entryTomb.size > MAX_ENTRY_TOMBSTONES &&
      !oversized.includes('entryTombstones')) oversized.push('entryTombstones');
  if (Object.keys(out.entryUpdatedAt || {}).length > MAX_ENTRY_STAMPS &&
      !oversized.includes('entryUpdatedAt')) oversized.push('entryUpdatedAt');
  if (Object.values(out.rowFieldUpdatedAt || {})
      .reduce((n,f)=>n+Object.keys(f||{}).length,0) > MAX_ROW_FIELD_STAMPS &&
      !oversized.includes('rowFieldUpdatedAt')) oversized.push('rowFieldUpdatedAt');
  return { state: normalized, conflicts, changed, oversized, discarded };
}

// --- D1 (v219): sellado por tocadas con fallback diff ---
// Baseline = identidad+contenido al guardar (debe corresponder a
// `prev`; store.js lo garantiza por texto). Duplicadas/sin baseline:
// colección omitida → diff completo, resultado idéntico (v219-core).
export function createStampBaseline(state) {
  const rows = new Map(); for (const c of MERGE_COLLECTIONS) {
    const byKey = new Map(); let duplicate = false;
    for (const row of state?.[c] || []) {
      const key = mergeKeyOf(c, row);
      if (byKey.has(key)) duplicate = true;
      byKey.set(key, { row, text: rowContent(row) });
    }
    rows.set(c, duplicate ? null : byKey);
  }
  return { rows };
}
export function updateStampBaseline(baseline,state,touched){if(!baseline?.rows||!touched)return createStampBaseline(state);
 for(const c of MERGE_COLLECTIONS){const byKey=baseline.rows.get(c),keys=touched[c];if(!byKey||!(keys instanceof Set))return createStampBaseline(state);
  const rows=new Map((state?.[c]||[]).map(r=>[mergeKeyOf(c,r),r]));for(const key of keys){const row=rows.get(key);if(row)byKey.set(key,{row,text:rowContent(row)});else byKey.delete(key);}}return baseline;}
export function touchedSinceStamp(baseline, next) {
  const touched = {}; if (!baseline?.rows || !next) return touched;
  for (const c of MERGE_COLLECTIONS) {
    const byKey = baseline.rows.get(c);
    if (!byKey) continue; // duplicadas en baseline: fallback diff
    const keys = new Set(), seenKeys = new Set(); let duplicate = false;
    for (const row of next[c] || []) {
      const key = mergeKeyOf(c, row);
      if (seenKeys.has(key)) { duplicate = true; break; }
      seenKeys.add(key);
      const base = byKey.get(key);
      if (!base) keys.add(key);
      else if (base.row === row && rowUnchanged(row)) continue;
      // Identidad nueva: solo su contenido; si coincide, intacta.
      else if (rowContent(row) !== base.text) keys.add(key);
    }
    if (duplicate) continue; // fallback diff de esta colección
    for (const key of byKey.keys()) if (!seenKeys.has(key)) keys.add(key);
    touched[c] = keys;
  }
  return touched;
}
// Sella lo cambiado; lo llama store.js en cada save(). `touched`: Set por
// colección; omitidas por diff completo.
export function stampStateChanges(prev, next, now = Date.now(), touched = null) {
  if (!prev || !next || typeof next !== 'object') return 0;
  // Reloj híbrido (v12 1.2): marca = max(ahora, mayor vista + 1).
  let seen = 0;
  for (const st of [prev, next]) {
    for (const c of MERGE_COLLECTIONS)
      for (const r of st[c] || []) seen = Math.max(seen, Number(r?.updatedAt) || 0);
    for (const t of st.tombstones || []) seen = Math.max(seen, Number(t?.at) || 0);
    for (const t of st.entryTombstones || []) seen = Math.max(seen, Number(t?.at) || 0);
    for (const v of Object.values(st.settingsUpdatedAt || {})) seen = Math.max(seen, Number(v) || 0);
    for (const v of Object.values(st.entryUpdatedAt || {})) seen = Math.max(seen, Number(v) || 0);
    for (const fields of Object.values(st.rowFieldUpdatedAt || {}))
      for (const v of Object.values(fields || {})) seen = Math.max(seen, Number(v) || 0);
    for (const r of st.categoryRenames || []) seen = Math.max(seen, Number(r?.at) || 0);
    seen = Math.max(seen, Number(st.onboardedUpdatedAt) || 0);
  }
  now = Math.max(now, seen + 1); let changed = 0;
  const tomb = new Map((next.tombstones || []).map(t => [t.c + ':' + t.id, t]));
  for (const c of MERGE_COLLECTIONS) {
    const before = new Map((prev[c] || []).map(r => [mergeKeyOf(c, r), r]));
    const after = new Map(), afterKeys = new Set(); let duplicate = false;
    for (const row of next[c] || []) {
      const key = mergeKeyOf(c, row);
      if (afterKeys.has(key)) duplicate = true;
      afterKeys.add(key); after.set(key, row);
    }
    const hint = touched?.[c]; // con hint solo tocadas; sin él, diff completo
    const keys = hint instanceof Set && !duplicate ? hint : new Set([...afterKeys, ...before.keys()]);
    if (duplicate && !(hint instanceof Set))
      for (const row of next[c] || []) {
        const old = before.get(mergeKeyOf(c, row));
        if (!old || rowContent(old) !== rowContent(row)) { row.updatedAt = now; changed++; }
      }
    for (const key of keys) {
      const row = after.get(key), old = before.get(key);
      if (row && !duplicate) {
        if (!old || rowContent(old) !== rowContent(row)) { row.updatedAt = now; changed++; }
      } else if (!row && old) {
        const id = (c === 'shifts' || c === 'bote') ? key : String(old.id ?? key);
        tomb.set(c + ':' + id, { c, id, at: now }); changed++;
      }
    }
  }

  // Marcas por campo (v301): solo campos cambiados; legado sin marca
  // conserva la marca de fila anterior para no fingir edición ahora.
  {
    /** @type {Record<string, Record<string, number>>} */ const stamps = {};
    for (const [key, fields] of Object.entries(next.rowFieldUpdatedAt || {}))
      if (fields && typeof fields === 'object' && !Array.isArray(fields))
        stamps[key] = { ...fields };
    for (const c of MERGE_COLLECTIONS) {
      const before = new Map((prev[c] || []).map(r => [mergeKeyOf(c, r), r]));
      const after = new Map((next[c] || []).map(r => [mergeKeyOf(c, r), r]));
      const hint = touched?.[c];
      // v302 A1: se procesa lo tocado/cambiado y TODA fila con mapa
      // heredado (aunque no se toque), para completar parciales.
      const keysToStamp = new Set(hint instanceof Set ? hint : after.keys());
      for (const key of after.keys())
        if (stamps[c + ':' + key]) keysToStamp.add(key);
      for (const key of keysToStamp) {
        const row = after.get(key); if (!row) continue;
        const mapKey = c + ':' + key, old = before.get(key);
        const existing = stamps[mapKey] || {};
        const fields = { ...existing };
        const names = new Set([...Object.keys(old || {}), ...Object.keys(row || {}),
          ...Object.keys(existing)]);
        names.delete('updatedAt');
        let anyChanged = false;
        for (const field of names)
          if (!old || stable(old[field]) !== stable(row[field])) anyChanged = true;
        // Sin mapa previo y sin cambios: legado intacto, sin metadata.
        if (!Object.keys(existing).length && !anyChanged) continue;
        for (const field of names) {
          const changedField = !old || stable(old[field]) !== stable(row[field]);
          if (changedField) fields[field] = now;
          else if (!(Number(fields[field]) > 0))
            fields[field] = Math.max(1, Math.round(Number(old?.updatedAt) || 1));
        }
        if (Object.keys(fields).length) stamps[mapKey] = fields;
      }
      for (const key of (hint instanceof Set ? hint : before.keys()))
        if (!after.has(key)) delete stamps[c + ':' + key];
      for (const mapKey of Object.keys(stamps))
        if (mapKey.startsWith(c + ':') && !after.has(mapKey.slice(c.length + 1)))
          delete stamps[mapKey];
    }
    const pruned = pruneRowFieldStamps(stamps);
    if (Object.keys(pruned).length) next.rowFieldUpdatedAt = pruned;
    else delete next.rowFieldUpdatedAt;
  }
  if (!!prev.onboarded !== !!next.onboarded) {
    next.onboardedUpdatedAt = now; changed++;
  }
  if (Array.isArray(next.categoryRenames)) {
    const prevRenames = new Map((prev.categoryRenames || []).map(r =>
      [kindKey(r?.kind)+':'+normalizeText(r?.from), r]));
    for (const r of next.categoryRenames) {
      const old = prevRenames.get(kindKey(r?.kind)+':'+normalizeText(r?.from));
      if (!(Number(r.at) > 0) || !old || normalizeText(old.to) !== normalizeText(r.to)) {
        if (!(Number(r.at) > 0) || (old && normalizeText(old.to) !== normalizeText(r.to))) {
          r.at = now; changed++;
        }
      }
    }
    next.categoryRenames = next.categoryRenames.slice(-MAX_CATEGORY_RENAMES);
    if (!next.categoryRenames.length) delete next.categoryRenames;
  }
  const prevSettings = { ...(prev.settings || {}), categories: prev.categories };
  const nextSettings = { ...(next.settings || {}), categories: next.categories };
  for (const k of new Set([...Object.keys(prevSettings), ...Object.keys(nextSettings)])) {
    if(k==='theme') continue; // v172: preferencia local
    if (stable(prevSettings[k]) === stable(nextSettings[k])) continue;
    next.settingsUpdatedAt = next.settingsUpdatedAt || {};
    next.settingsUpdatedAt[k] = now; changed++;
  }
  // Entradas (v299): alta/edición sella solo esa entrada; baja crea
  // tombstone. Legado presente sin marca se rellena con la marca de
  // su clave/fila (o 1), nunca con «ahora»: actualizar un aparato
  // viejo no debe convertir sus copias antiguas en recreaciones.
  {
    const prevEntries = entryMapOf(prev), nextEntries = entryMapOf(next);
    const entryTomb = new Map((next.entryTombstones || [])
      .filter(t => t && ENTRY_TOMBSTONE_COLLECTIONS.includes(t.c) && t.id)
      .map(t => [entryKeyOf(t.c, t.id), t]));
    const stamps = { ...(next.entryUpdatedAt || {}) };
    const backfill = changed > 0 || Object.keys(stamps).length > 0 ||
      entryTomb.size > 0;
    for (const [key, entry] of nextEntries) {
      const old = prevEntries.get(key);
      if (!old || stable(old.value) !== stable(entry.value)) {
        stamps[key] = now; changed++;
      } else if (backfill && !(Number(stamps[key]) > 0)) {
        const legacy = Number(prev.entryUpdatedAt?.[key]) || old.legacyAt || 1;
        stamps[key] = Math.max(1, Math.round(legacy));
      }
    }
    for (const [key, entry] of prevEntries) {
      if (nextEntries.has(key)) continue;
      entryTomb.set(key, { c: entry.c, id: entry.id, at: now });
      delete stamps[key]; changed++;
    }
    for (const key of Object.keys(stamps))
      if (!nextEntries.has(key) || !validEntryKey(key)) delete stamps[key];
    const keptEntry = [...entryTomb.values()].sort((a, b) => a.at - b.at);
    if (keptEntry.length) next.entryTombstones = keptEntry;
    else delete next.entryTombstones;
    if (Object.keys(stamps).length) next.entryUpdatedAt = stamps;
    else delete next.entryUpdatedAt;
  }
  // Sin purga por antigüedad también al guardar (v12 Fase 1.6).
  const kept = [...tomb.values()];
  if (kept.length) next.tombstones = kept.sort((a, b) => a.at - b.at); else delete next.tombstones;
  return changed;
}
// Mutadores atómicos v171 (implementaciones arriba).
export const deleteAccount = atomicMutator(deleteAccountImpl);
export const setBudget = atomicMutator(setBudgetImpl);
export const adjustAccount = atomicMutator(adjustAccountImpl);
export const upsertBote = atomicMutator(upsertBoteImpl);
export const deleteBote = atomicMutator(deleteBoteImpl);
export const moveBote = atomicMutator(moveBoteImpl);
export const setBoteIncome = atomicMutator(setBoteIncomeImpl);
export const closeDay = atomicMutator(closeDayImpl);
export const repeatShiftWeeks = atomicMutator(repeatShiftWeeksImpl);
export const confirmShift = atomicMutator(confirmShiftImpl);
export const payRecurring = atomicMutator(payRecurringImpl);
export const skipRecurring = atomicMutator(skipRecurringImpl);
export const unskipRecurring = atomicMutator(unskipRecurringImpl);
export const unpayRecurring = atomicMutator(unpayRecurringImpl);
export const payScheduled = atomicMutator(payScheduledImpl);
export const unpayScheduled = atomicMutator(unpayScheduledImpl);
export const deletePayment = atomicMutator(deletePaymentImpl);
export const copyWeek = atomicMutator(copyWeekImpl);
export const markVacationRange = atomicMutator(markVacationRangeImpl);
export const renameCategory = atomicMutator(renameCategoryImpl);
export const deleteCategoryReassign = atomicMutator(deleteCategoryReassignImpl);
