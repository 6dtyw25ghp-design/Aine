// Importador CSV (v91): funciones puras; la hoja vive en sheets-misc.js.
// No toca nada hasta revisar y confirmar; filas como movimientos normales.
import { LIMITS, isDateStr, daysInMonth, normalizeText, categoriesFor, signedCents, uid,
  addPeriods, recurringDueDate, isRecurringPeriod, isSkippedPeriod,
  normalizeEveryMonths, anchorPeriodOf, isPeriodStr, upsertBote } from './model.js';

export const MAX_CSV_BYTES = 5 * 1024 * 1024;
export const MAX_CSV_ROWS = 20000;
export const MAX_CSV_COLS = 128; // v206: sin tope, un CSV hostil colgaba la hoja con millones de <option>
// Ventana para «parecido a uno que ya tienes»: el banco apunta a veces la
// compra uno o dos días después de que tú la apuntaras.
export const NEAR_DAYS = 3;

/** Los CSV de bancos españoles llegan en UTF-8 o en Windows-1252. UTF-8
 * estricto primero; si no es válido, Windows-1252 (así «ñ» y «€» no salen
 * como «�»).
 * @param {ArrayBuffer|Uint8Array} buffer */
export function decodeCsvBytes(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
  catch {
    // No dependemos del alias windows-1252 del motor: algunas compilaciones
    // de Node/WebKit devuelven U+0080 para 0x80 en vez de «€».
    const cp1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008DŽ\u008F\u0090‘’“”•–—˜™š›œ\u009DžŸ';
    const chunks = [];
    for (let offset = 0; offset < bytes.length; offset += 8192) {
      const part = bytes.subarray(offset, Math.min(offset + 8192, bytes.length));
      const chars = new Array(part.length);
      for (let i = 0; i < part.length; i++) {
        const byte = part[i];
        chars[i] = byte >= 0x80 && byte <= 0x9F
          ? cp1252[byte - 0x80]
          : String.fromCharCode(byte);
      }
      chunks.push(chars.join(''));
    }
    return chunks.join('');
  }
}

// ---------- Lectura del CSV ----------
const countOutsideQuotes = (line, ch) => {
  let n = 0, q = false;
  for (const c of line) { if (c === '"') q = !q; else if (c === ch && !q) n++; }
  return n;
};
/** Separador por consistencia: el que da el mismo número de columnas en más
 * líneas. En un CSV con «;» y coma decimal la coma varía de línea a línea y
 * pierde; «;» gana aunque haya líneas de cabecera con menos columnas.
 * @param {string} text */
export function detectDelimiter(text) {
  const lines = String(text).replace(/^\uFEFF/, '').split(/\r\n|\n|\r/)
    .filter(l => l.trim()).slice(0, 30);
  let best = ',', bestScore = 0;
  for (const ch of [';', '\t', '|', ',']) {
    const counts = lines.map(l => countOutsideQuotes(l, ch)).filter(n => n > 0);
    if (!counts.length) continue;
    const freq = new Map();
    for (const n of counts) freq.set(n, (freq.get(n) || 0) + 1);
    const score = Math.max(...freq.values());
    if (score > bestScore) { best = ch; bestScore = score; }
  }
  return best;
}
/** @param {string} text @param {string} [delimiter] @returns {string[][]} */
export function parseCsv(text, delimiter) {
  const src = String(text ?? '').replace(/^\uFEFF/, '');
  const sep = delimiter || detectDelimiter(src);
  const rows = [];
  let row = [], field = '', inQuotes = false;
  const endField = () => { row.push(field); field = ''; };
  const endRow = () => {
    endField();
    if (row.length > MAX_CSV_COLS)
      throw new Error(`El archivo tiene más de ${MAX_CSV_COLS} columnas: no parece un extracto de movimientos.`);
    if (row.some(c => c.trim() !== '')) rows.push(row.map(c => c.trim()));
    row = [];
    if (rows.length > MAX_CSV_ROWS)
      throw new Error(`El archivo tiene más de ${MAX_CSV_ROWS.toLocaleString('es-ES')} filas: divídelo por años.`);
  };
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQuotes) {
      if (c === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += c;
    } else if (c === '"' && field === '') inQuotes = true; // la comilla solo abre al principio del campo
    else if (c === sep) endField();
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; endRow(); }
    else field += c;
  }
  if (inQuotes) {
    const line = src.slice(0, src.lastIndexOf('"')).split('\n').length;
    throw new Error(`El archivo tiene comillas sin cerrar cerca de la línea ${line}: revísalo y vuelve a intentarlo.`);
  }
  if (field !== '' || row.length) endRow();
  return rows;
}

// ---------- Importes y fechas ----------
/** Importe a céntimos enteros, con signo, sin float. Acepta «1.234,56»,
 * «1,234.56», «-12,5», «(12,50)», «12,50-», «+3», «12 €».
 * Devuelve null si no es un importe (o no cabe en los límites).
 * @param {unknown} raw @returns {number|null} */
export function parseAmountCents(raw) {
  // v206: divisa solo como prefijo/sufijo único y espacios solo de
  // miles; «12eur34»/«1 2» ya no se leen como importes.
  let t = String(raw ?? '').trim().replace(/[−–—]/g, '-');
  if ((t.match(/€|euros?|eur/gi) || []).length > 1) return null;
  t = t.replace(/^(?:€|euros?|eur)\s*/i, '').replace(/\s*(?:€|euros?|eur)$/i, '');
  if (/€|eur/i.test(t)) return null;
  if (/\s/.test(t)) {
    if (!/^[+-]?\d{1,3}(?:[ \u00A0\u202F]\d{3})+(?:[.,]\d{1,2})?-?$/.test(t)) return null;
    t = t.replace(/[\s\u00A0\u202F]/g, '');
  }
  if (!t) return null;
  let neg = false;
  // v302 B2: paréntesis ya es el signo; otro signo dentro/fuera
  // («(-12,50)», «+(12,50)», «(12,50)-») es contradictorio: null.
  if (/^[+-]\(/.test(t) || /^\(.*\)[+-]$/.test(t)) return null;
  if (/^\(.*\)$/.test(t)) {
    neg = true; t = t.slice(1, -1).trim();
    if (/^[+-]/.test(t) || /-$/.test(t)) return null;
  }
  let plus = false;
  if (t.startsWith('-')) { neg = true; t = t.slice(1); }
  else if (t.startsWith('+')) { plus = true; t = t.slice(1); }
  if (t.endsWith('-')) { if (neg || plus) return null; neg = true; t = t.slice(0, -1); }
  if (/[+-]/.test(t)) return null;
  if (!/^[0-9.,]+$/.test(t) || !/\d/.test(t)) return null;
  const lastDot = t.lastIndexOf('.'), lastComma = t.lastIndexOf(',');
  const sepAt = Math.max(lastDot, lastComma);
  let whole = t, frac = '';
  // Miles bien agrupados: primer grupo 1-3 dígitos, resto exactamente 3.
  // Sin esto «12.34.56» se leía como 123.456 € en silencio.
  const grouped = (text, sep) => {
    const parts = text.split(sep);
    return parts.length > 1 && /^\d{1,3}$/.test(parts[0]) &&
      parts.slice(1).every(part => /^\d{3}$/.test(part));
  };
  if (sepAt !== -1) {
    const ch = t[sepAt];
    const after = t.slice(sepAt + 1);
    const both = lastDot !== -1 && lastComma !== -1;
    const sameCount = t.split(ch).length - 1;
    // Decimal: dos separadores (manda el último) o uno solo, una vez.
    // «1.234» es miles; «1,234»/«0,005» decimal es-ES: se rechaza (v273).
    const decimal = both || (sameCount === 1 && (after.length !== 3 || ch === ','));
    if (decimal) {
      if (after.length < 1 || after.length > 2) return null;
      whole = t.slice(0, sepAt); frac = after;
      const other = ch === '.' ? ',' : '.';
      if (whole.includes(ch)) return null;
      if (whole.includes(other)) {
        if (!grouped(whole, other)) return null;
        whole = whole.split(other).join('');
      } else if (!/^\d+$/.test(whole)) return null;
    } else {
      if (!grouped(t, ch)) return null;
      whole = t.split(ch).join('');
    }
  }
  whole = whole.replace(/^0+(?=\d)/, '') || '0';
  if (whole.length > 11) return null;
  const cents = Number(whole) * 100 + Number((frac + '00').slice(0, 2));
  if (!Number.isSafeInteger(cents) || cents > LIMITS.MAX_CENTS) return null;
  return neg && cents ? -cents : cents;
}

const MONTHS = { ene: 1, enero: 1, jan: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4, apr: 4,
  may: 5, mayo: 5, jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agosto: 8, aug: 8,
  sep: 9, sept: 9, septiembre: 9, set: 9, oct: 10, octubre: 10, nov: 11, noviembre: 11,
  dic: 12, diciembre: 12, dec: 12 };
const pad = n => String(n).padStart(2, '0');
const validYMD = (y, m, d) => y >= 1900 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);
const ymd = (y, m, d) => validYMD(y, m, d) ? `${y}-${pad(m)}-${pad(d)}` : null;
/** Fecha a AAAA-MM-DD. Formatos: 13/12/2026, 13-12-26, 13.12.2026, 2026-12-13
 * (con o sin hora), 20261213 y «13 dic 2026». `order` decide 'dmy' o 'mdy'.
 * @param {unknown} raw @param {'dmy'|'mdy'} [order] @returns {string|null} */
export function parseDate(raw, order = 'dmy') {
  let t = String(raw ?? '').trim()
    .replace(/[T\s]\d{1,2}:\d{2}(:\d{2}(\.\d+)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i, '').trim();
  if (!t) return null;
  let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d{2})$/);
  if (m) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return order === 'mdy' ? ymd(y, +m[1], +m[2]) : ymd(y, +m[2], +m[1]);
  }
  m = t.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (m) return ymd(+m[1], +m[2], +m[3]);
  m = normalizeText(t).match(/^(\d{1,2})[ \-/.]+([a-z]{3,10})\.?[ \-/.,]+(\d{4}|\d{2})$/);
  if (m && MONTHS[m[2]]) {
    const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
    return ymd(y, MONTHS[m[2]], +m[1]);
  }
  return null;
}
/** Con 13/12 está claro; con 03/04 se asume día/mes salvo que otra fecha del
 * archivo solo cuadre como mes/día (p. ej. 12/25).
 * @param {string[]} values @returns {'dmy'|'mdy'} */
export function detectDateOrder(values) {
  let dmy = false, mdy = false;
  for (const v of values) {
    const m = String(v ?? '').trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})/);
    if (!m) continue;
    if (+m[1] > 12 && +m[2] <= 12) dmy = true;
    if (+m[2] > 12 && +m[1] <= 12) mdy = true;
  }
  return mdy && !dmy ? 'mdy' : 'dmy';
}

// ---------- Columnas ----------
/** @typedef {{headerRow: number, date: number, concept: number, amount: number,
 *   debit: number, credit: number, currency: number,
 *   type: number, category: number, account: number,
 *   mode: 'signed'|'split'|'bote', legs?: number, status?: number,
 *   cash?: number, card?: number}} CsvMapping */
const heading = h => normalizeText(h).replace(/[^a-z0-9]+/g, ' ').trim();
/** @type {[string, RegExp, (h: string) => number][]} */
const ROLE = [
  ['date', /\b(fecha|date|f oper|f contab|f valor)\b|^f /, h =>
    /oper/.test(h) ? 5 : /^fecha$|^date$/.test(h) ? 5 : /contab/.test(h) ? 3 : /valor/.test(h) ? 1 : 4],
  ['concept', /concepto|descripc|detalle|movimiento|observac|beneficiario|comercio|description|memo|payee|referencia|\bnota\b/, h =>
    /concepto|descripc|description/.test(h) ? 5 : /detalle|comercio|payee|^nota$/.test(h) ? 4
      : /movimiento|beneficiario/.test(h) ? 3 : /observ|memo/.test(h) ? 2 : 1],
  ['amount', /cargo.*abono|abono.*cargo|debe.*haber|haber.*debe/, () => 5], // v318: una columna con signo
  ['debit', /\b(cargo|cargos|debe|debit|salida|retirada)\b/, () => 3],
  ['credit', /\b(abono|abonos|haber|credit|entrada|deposito)\b/, () => 3],
  ['amount', /^(importe|amount|cantidad|monto|valor)\b|\b(importe|amount)$/, () => 3],
  ['currency', /\b(divisa|moneda|currency)\b/, () => 3],
];
const fraction = (rows, col, test) => {
  let seen = 0, ok = 0;
  for (const r of rows) { const v = (r[col] ?? '').trim(); if (!v) continue; seen++; if (test(v)) ok++; }
  return seen ? ok / seen : 0;
};
/** Adivina la fila de cabecera y las columnas. Si no hay cabecera
 * reconocible, lo hace por el contenido (qué columna son fechas, cuál
 * importes). Siempre devuelve algo que la persona puede corregir.
 * @param {string[][]} rows @returns {{mapping: CsvMapping, headers: string[], width: number}} */
export function guessMapping(rows) {
  const width = rows.reduce((w, r) => Math.max(w, r.length), 0);
  /** @type {CsvMapping} */
  const mapping = { headerRow: -1, date: -1, concept: -1, amount: -1, debit: -1, credit: -1, currency: -1, type: -1, category: -1, account: -1, mode: 'signed' };
  let headers = [];
  for (let i = 0; i < Math.min(rows.length, 40); i++) {
    const best = {};
    rows[i].forEach((cell, col) => {
      const h = heading(cell);
      if (!h) return;
      for (const [role, re, prio] of ROLE) {
        if (!re.test(h)) continue;
        const p = prio(h);
        if (!best[role] || p > best[role].p) best[role] = { col, p };
        break; // una columna, un papel
      }
    });
    if (best.date && (best.amount || (best.debit && best.credit) || best.debit || best.credit)) {
      mapping.headerRow = i; headers = rows[i];
      for (const role of ['date', 'concept', 'amount', 'debit', 'credit', 'currency'])
        if (best[role]) mapping[role] = best[role].col;
      // v273: solo el CSV propio (cabeceras exactas) trae tipo/categoría/cuenta.
      const heads = rows[i].map(heading);
      if (heads[0] === 'fecha' && heads[1] === 'tipo' && heads[2] === 'categoria'
          && heads[3] === 'cuenta' && heads[4] === 'nota' && /^importe/.test(heads[5] || '')) {
        mapping.type = 1; mapping.category = 2; mapping.account = 3;
      }
      // v302 M4: CSV de bote propio (con Patas cuenta=importe).
      if (heads[0] === 'fecha' && /^importe/.test(heads[1] || '') &&
          heads[2] === 'estado' && heads[3] === 'metodo') {
        mapping.mode = 'bote'; mapping.date = 0; mapping.amount = 1;
        mapping.status = 2; mapping.cash = 4; mapping.card = 5;
        mapping.concept = 6; mapping.legs = heads[7] === 'patas' ? 7 : -1;
      }
      break;
    }
  }
  const data = rows.slice(mapping.headerRow + 1);
  // Sin cabecera, o con cabecera a medias: completa por contenido.
  if (mapping.date < 0) {
    let bestCol = -1, bestFrac = 0.6;
    for (let c = 0; c < width; c++) {
      const f = fraction(data, c, v => parseDate(v) !== null);
      if (f > bestFrac) { bestFrac = f; bestCol = c; }
    }
    mapping.date = bestCol;
  }
  if (mapping.amount < 0 && mapping.debit < 0 && mapping.credit < 0) {
    let bestCol = -1, bestFrac = 0.6;
    for (let c = 0; c < width; c++) {
      if (c === mapping.date) continue;
      const f = fraction(data, c, v => parseAmountCents(v) !== null && /\d[.,]\d{1,2}$|^\d+$/.test(v.replace(/[\s€]/g, '')));
      const decimals = fraction(data, c, v => /[.,]\d{1,2}\D*$/.test(v));
      if (f > bestFrac && decimals >= 0.5) { bestFrac = f; bestCol = c; }
    }
    mapping.amount = bestCol; // la primera columna de importes (a la izquierda del saldo)
  }
  if (mapping.concept < 0) {
    let bestCol = -1, bestLen = 0;
    for (let c = 0; c < width; c++) {
      if ([mapping.date, mapping.amount, mapping.debit, mapping.credit, mapping.currency].includes(c)) continue;
      const texts = data.map(r => r[c] ?? '').filter(v => v && parseAmountCents(v) === null && parseDate(v) === null);
      const avg = texts.length ? texts.reduce((s, v) => s + v.length, 0) / texts.length : 0;
      if (avg > bestLen) { bestLen = avg; bestCol = c; }
    }
    mapping.concept = bestCol;
  }
  if (mapping.mode !== 'bote')
    mapping.mode = mapping.amount < 0 && (mapping.debit >= 0 || mapping.credit >= 0) ? 'split' : 'signed';
  return { mapping, headers, width };
}
/** ¿Todo lo necesario está elegido? @param {CsvMapping} m */
export const mappingReady = m => m.mode === 'bote' ? m.date >= 0 && m.amount >= 0
  : m.date >= 0 &&
  // v206: la misma columna no puede ser fecha e importe a la vez.
  (m.mode === 'split'
    ? (m.debit >= 0 || m.credit >= 0) && m.debit !== m.date && m.credit !== m.date && m.debit !== m.credit
    : m.amount >= 0 && m.amount !== m.date);

/** Con una sola columna con signo, si ninguna fila trae importe negativo lo
 * normal es el extracto de una tarjeta (los gastos en positivo): propone
 * «gastos» en vez de «ingresos» para los importes positivos.
 * @param {string[][]} rows @param {CsvMapping} mapping @returns {'ingreso'|'gasto'} */
export function signHint(rows, mapping) {
  if (mapping.mode !== 'signed' || mapping.amount < 0) return 'ingreso';
  let any = false;
  for (const r of rows.slice(mapping.headerRow + 1)) {
    const v = parseAmountCents(r[mapping.amount]);
    if (v === null) continue;
    if (v < 0) return 'ingreso';
    any = true;
  }
  return any ? 'gasto' : 'ingreso';
}

// ---------- Filas a movimientos ----------
const cleanNote = s => String(s ?? '').replace(/^'(?=[=+@\t\r-])/, '').replace(/\s+/g, ' ').trim()
  .slice(0, 160);
/** @typedef {{type: 'recurring'|'scheduled', id: string, period: string|null,
 *   name: string, date: string, amountCents: number, kind: string,
 *   category: string, conceptMatch: boolean, gapDays: number}} PayCandidate */
/** @typedef {{line: number, date: string, kind: 'gasto'|'ingreso', amountCents: number,
 *   note: string, category: string, status: 'new'|'dup'|'near', matchId: string|null,
 *   include: boolean, edited: boolean, payCandidates: PayCandidate[],
 *   csvType?: string, categoryName?: string, accountName?: string, accountId?: string,
 *   payLink: {type: 'recurring'|'scheduled', id: string, period?: string}|null,
 *   boteStatus?: 'cobrado'|'pendiente'|'historico', accountUnresolved?: boolean}} CsvItem */
/** Convierte las filas de datos según la correspondencia. `positive` dice qué
 * son los importes positivos cuando hay una sola columna con signo: lo
 * normal en una cuenta son los ingresos; en el extracto de una tarjeta suelen
 * ser los gastos.
 * @param {string[][]} rows @param {CsvMapping} mapping
 * @param {{positive?: 'ingreso'|'gasto', dateOrder?: 'dmy'|'mdy'}} [opts] */
export function buildItems(rows, mapping, { positive = 'ingreso', dateOrder } = {}) {
  const data = rows.slice(mapping.headerRow + 1);
  const order = dateOrder || detectDateOrder(data.map(r => r[mapping.date] ?? ''));
  /** @type {Omit<CsvItem, 'category'|'status'|'matchId'|'include'|'edited'|'payCandidates'|'payLink'>[]} */
  const items = [];
  const skipped = { fecha: 0, importe: 0, cero: 0, divisa: 0, doble: 0 };
  data.forEach((r, i) => {
    const line = mapping.headerRow + 2 + i; // fila del archivo, contando desde 1
    const date = parseDate(r[mapping.date], order);
    if (!date) { skipped.fecha++; return; }
    if (mapping.currency >= 0) {
      const cur = String(r[mapping.currency] ?? '').trim().toUpperCase();
      if (cur && cur !== 'EUR' && cur !== '€') { skipped.divisa++; return; }
    }
    if (mapping.mode === 'bote') {
      const total = parseAmountCents(r[mapping.amount]);
      if (total === null || total < 0) { skipped.importe++; return; }
      const statusText = normalizeText(r[mapping.status] ?? '').trim();
      const pending = statusText === 'pendiente';
      const historical = statusText === 'historico' || statusText === 'sin patas';
      const note = cleanNote(r[mapping.concept]);
      if (pending || total === 0 || historical) {
        items.push({ line, date, kind: 'ingreso', amountCents: total,
          note, csvType: 'bote',
          boteStatus: historical && total > 0 ? 'historico' : 'pendiente' });
        return;
      }
      const legsText = mapping.legs >= 0 ? String(r[mapping.legs] ?? '').trim() : '';
      const legs = [];
      if (legsText) {
        for (const part of legsText.split(';')) {
          const eq = part.lastIndexOf('=');
          const cents = eq > 0 ? parseAmountCents(part.slice(eq + 1)) : null;
          if (cents === null || cents <= 0) { legs.length = 0; break; }
          legs.push({ accountName: cleanNote(part.slice(0, eq).replaceAll('%3B', ';').replaceAll('%3D', '=').replaceAll('%25', '%')), amountCents: cents });
        }
      }
      if (!legs.length) {
        const cash = mapping.cash >= 0 ? parseAmountCents(r[mapping.cash]) : null;
        const card = mapping.card >= 0 ? parseAmountCents(r[mapping.card]) : null;
        if (cash > 0) legs.push({ accountName: 'Efectivo', amountCents: cash });
        if (card > 0) legs.push({ accountName: 'Banco', amountCents: card });
      }
      if (!legs.length || legs.reduce((s, l) => s + l.amountCents, 0) !== total) {
        skipped.importe++; return;
      }
      for (const leg of legs)
        items.push({ line, date, kind: 'ingreso', amountCents: leg.amountCents,
          note, csvType: 'bote', boteStatus: 'cobrado', accountName: leg.accountName });
      return;
    }
    /** @type {'gasto'|'ingreso'} */ let kind;
    /** @type {number} */ let cents;
    if (mapping.mode === 'split') {
      const d = mapping.debit >= 0 ? parseAmountCents(r[mapping.debit]) : null;
      const c = mapping.credit >= 0 ? parseAmountCents(r[mapping.credit]) : null;
      const dAbs = d ? Math.abs(d) : 0, cAbs = c ? Math.abs(c) : 0;
      if (dAbs && cAbs) { skipped.doble++; return; }
      if (!dAbs && !cAbs) { if (d === null && c === null) skipped.importe++; else skipped.cero++; return; }
      kind = dAbs ? 'gasto' : 'ingreso'; cents = dAbs || cAbs;
    } else {
      const v = parseAmountCents(r[mapping.amount]);
      if (v === null) { skipped.importe++; return; }
      if (v === 0) { skipped.cero++; return; }
      const isPositive = v > 0;
      kind = (isPositive === (positive === 'ingreso')) ? 'ingreso' : 'gasto';
      cents = Math.abs(v);
    }
    items.push({ line, date, kind, amountCents: cents, note: cleanNote(r[mapping.concept]),
      ...(mapping.type >= 0 ? { csvType: normalizeText(r[mapping.type] ?? '').trim() } : {}),
      ...(mapping.category >= 0 ? { categoryName: cleanNote(r[mapping.category]) } : {}),
      ...(mapping.account >= 0 ? { accountName: cleanNote(r[mapping.account]) } : {}) });
  });
  const skippedTotal = Object.values(skipped).reduce((a, b) => a + b, 0);
  return { items, skipped, skippedTotal, dateOrder: order };
}

// ---------- Duplicados ----------
const dayNumber = s => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5;
const STOP = new Set(['compra', 'compras', 'tarjeta', 'tarj', 'pago', 'pagos', 'con', 'sin', 'por', 'para', 'recibo',
  'comercio', 'pos', 'tpv', 'cargo', 'abono', 'del', 'los', 'las', 'una', 'uno', 'ref', 'num', 'esp', 'spain',
  'visa', 'mastercard', 'debito', 'credito', 'mov', 'operacion', 'card', 'payment', 'purchase', 'xxxx']);
const tokens = text => normalizeText(text).replace(/[^a-z0-9 ]+/g, ' ').split(' ')
  .filter(t => t.length >= 3 && !/\d/.test(t) && !STOP.has(t));
// v278: el concepto manda. Misma cuenta/tipo/importe/fecha con otro
// concepto es otro movimiento (una compra de 327,35 el día del coche no
// es el coche), y dos cargos del mismo comercio con referencias
// distintas son dos cargos. Sin concepto en algún lado no se puede
// distinguir: se conserva el criterio anterior (dup/near) para no
// duplicar dinero en silencio; la fila queda visible para marcarla.
const GENERIC = new Set(['otros', 'ingresos', 'transferencia', 'bote', 'gasto', 'dia']);
const conceptTokens = (note, category) =>
  new Set(tokens(`${note || ''} ${category || ''}`).filter(t => !GENERIC.has(t)));
const refsOf = note => new Set(String(note || '').match(/\d{6,}/g) || []);
/** @param {{note?: string}} it @param {{note?: string, category?: string}} m */
const sameConcept = (it, m) => {
  const aRefs = refsOf(it.note), bRefs = refsOf(m.note);
  if (aRefs.size && bRefs.size)
    return [...aRefs].some(r => bRefs.has(r));
  const a = conceptTokens(it.note, '');
  const b = conceptTokens(m.note, m.category);
  if (!a.size || !b.size) return true;
  return [...a].some(t => b.has(t));
};
/** Marca cada fila como nueva, «ya la tienes» (misma cuenta, día, tipo,
 * importe y concepto compatible) o «parecida» (igual, hasta NEAR_DAYS
 * días de diferencia). Cada movimiento ya apuntado casa como mucho con
 * una fila: dos cafés iguales el mismo día siguen siendo dos si solo
 * tenías uno.
 * @param {{date: string, kind: string, amountCents: number, note?: string, accountId?: string}[]} items
 * @param {import('./types.js').AineState} st @param {string} accountId */
export function matchExisting(items, st, accountId) {
  const pool = new Map(); // cuenta|tipo|importe -> movimientos
  for (const m of st.movements || []) {
    if (!m) continue;
    const key = `${m.accountId}|${m.kind}|${m.amountCents}`;
    if (!pool.has(key)) pool.set(key, []);
    pool.get(key).push({ id: m.id, date: m.date, day: dayNumber(m.date),
      note: m.note, category: m.category, used: false });
  }
  const result = items.map(() => ({ status: 'new', matchId: null }));
  items.forEach((it, i) => { // 1.º el mismo día
    const cand = pool.get(`${it.accountId || accountId}|${it.kind}|${it.amountCents}`)
      ?.find(c => !c.used && c.date === it.date && sameConcept(it, c));
    if (cand) { cand.used = true; result[i] = { status: 'dup', matchId: cand.id }; }
  });
  items.forEach((it, i) => { // 2.º los parecidos, el más cercano
    if (result[i].status !== 'new') return;
    const day = dayNumber(it.date);
    let best = null;
    for (const c of pool.get(`${it.accountId || accountId}|${it.kind}|${it.amountCents}`) || []) {
      const gap = Math.abs(c.day - day);
      if (!c.used && gap <= NEAR_DAYS && sameConcept(it, c) && (!best || gap < best.gap)) best = { c, gap };
    }
    if (best) { best.c.used = true; result[i] = { status: 'near', matchId: best.c.id }; }
  });
  return result;
}

// ---------- Categorías ----------
/** Clave de comercio: sus dos primeras palabras significativas. Sirve para
 * aplicar a las filas parecidas la categoría que la persona acaba de elegir.
 * @param {string} note */
export const merchantKey = note => tokens(note).slice(0, 2).join(' ');
/** Aprende de lo ya apuntado: palabra -> categorías con las que apareció.
 * Devuelve (tipo, nota) -> categoría, o la de siempre («Otros») si no sabe.
 * @param {import('./types.js').AineState} st */
export function categorizer(st) {
  const model = { gasto: new Map(), ingreso: new Map() };
  for (const m of st.movements || []) {
    if (m.origin === 'cierre-dia' || m.link || !m.note) continue;
    if (!categoriesFor(st, m.kind).includes(m.category)) continue;
    const byToken = model[m.kind === 'ingreso' ? 'ingreso' : 'gasto'];
    for (const t of new Set(tokens(m.note))) {
      if (!byToken.has(t)) byToken.set(t, new Map());
      const cats = byToken.get(t);
      cats.set(m.category, (cats.get(m.category) || 0) + 1);
    }
  }
  const fallback = kind => {
    const list = categoriesFor(st, kind);
    return (kind === 'ingreso' ? ['Otros ingresos', 'Otros'] : ['Otros']).find(c => list.includes(c))
      || list[list.length - 1] || 'Otros';
  };
  return (kind, note) => {
    const byToken = model[kind === 'ingreso' ? 'ingreso' : 'gasto'];
    const score = new Map();
    for (const t of new Set(tokens(note))) {
      const cats = byToken.get(t);
      if (!cats) continue;
      const total = [...cats.values()].reduce((a, b) => a + b, 0);
      for (const [c, n] of cats) score.set(c, (score.get(c) || 0) + n / total);
    }
    let best = null, bestScore = 0;
    for (const [c, s] of score) if (s > bestScore) { best = c; bestScore = s; }
    return best || fallback(kind);
  };
}

// ---------- Enlace con pagos pendientes (v249, P1-11) ----------
// Sugiere «Este es tu pago X»: importe exacto, misma cuenta/tipo y
// vencimiento ≤10 días. Ambiguo: nada marcado, elige la persona.
export const PAY_LINK_DAYS = 10;
/** @param {{type: string, id: string, period?: string|null}} c */
export const payCandidateKey = c => `${c.type}:${c.id}:${c.period || ''}`;
/** @param {CsvItem[]} items @param {import('./types.js').AineState} st
 *  @param {string} accountId */
export function suggestPaymentLinks(items, st, accountId) {
  const pending = (st.recurring || []).map(rec => ({ rec }));
  const scheduled = (st.scheduled || []).filter(p => !p.paidMovementId && isDateStr(p.date));
  const perItem = items.map(it => {
    if (it.status !== 'new' || it.csvType === 'transferencia' || it.csvType === 'bote') return [];
    const itemAccount = it.accountId || accountId;
    const noteTokens = new Set(tokens(it.note));
    const conceptMatch = (name, category) =>
      tokens(`${name || ''} ${category || ''}`).some(t => noteTokens.has(t));
    /** @type {PayCandidate[]} */ const out = [];
    for (const { rec } of pending) {
      if (rec.accountId !== itemAccount) continue;
      if ((rec.kind || 'gasto') !== it.kind || rec.amountCents !== it.amountCents) continue;
      for (const off of [-1, 0, 1]) {
        const period = addPeriods(it.date.slice(0, 7), off);
        if (!isRecurringPeriod(rec, period)) continue;
        if (rec.paidPeriods?.[period] || isSkippedPeriod(rec, period)) continue;
        if (isPeriodStr(rec.anchorPeriod) && period < rec.anchorPeriod) continue;
        if (isDateStr(rec.createdAt) && period < rec.createdAt.slice(0, 7)) continue;
        const due = recurringDueDate(rec, period);
        if (isDateStr(rec.endDate) && due > rec.endDate) continue;
        const gapDays = Math.abs(dayNumber(due) - dayNumber(it.date));
        if (gapDays > PAY_LINK_DAYS) continue;
        out.push({ type: 'recurring', id: rec.id, period, name: rec.name,
          date: due, amountCents: rec.amountCents, kind: rec.kind || 'gasto',
          category: rec.category || 'Otros',
          conceptMatch: conceptMatch(rec.name, rec.category), gapDays });
      }
    }
    for (const p of scheduled) {
      if (p.accountId !== itemAccount) continue;
      if ((p.kind || 'gasto') !== it.kind || p.amountCents !== it.amountCents) continue;
      const gapDays = Math.abs(dayNumber(p.date) - dayNumber(it.date));
      if (gapDays > PAY_LINK_DAYS) continue;
      out.push({ type: 'scheduled', id: p.id, period: null, name: p.name,
        date: p.date, amountCents: p.amountCents, kind: p.kind || 'gasto',
        category: p.category || 'Otros',
        conceptMatch: conceptMatch(p.name, p.category), gapDays });
    }
    return out.sort((a, b) => Number(b.conceptMatch) - Number(a.conceptMatch)
      || a.gapDays - b.gapDays || a.date.localeCompare(b.date));
  });
  // Un pago que casa con varias filas es ambiguo para todas.
  const claims = new Map();
  for (const cands of perItem) for (const c of cands)
    claims.set(payCandidateKey(c), (claims.get(payCandidateKey(c)) || 0) + 1);
  return perItem.map(cands => {
    const only = cands.length === 1 ? cands[0] : null;
    const preselect = only && claims.get(payCandidateKey(only)) === 1
      && (only.conceptMatch || only.gapDays <= 2);
    return { payCandidates: cands,
      payLink: /** @type {CsvItem['payLink']} */ (preselect
        ? (only.type === 'recurring'
          ? { type: 'recurring', id: only.id, period: /** @type {string} */ (only.period) }
          : { type: 'scheduled', id: only.id })
        : null) };
  });
}

/** Todo junto: filas -> elementos listos para revisar.
 * @param {string[][]} rows @param {CsvMapping} mapping
 * @param {import('./types.js').AineState} st @param {string} accountId
 * @param {{positive?: 'ingreso'|'gasto', dateOrder?: 'dmy'|'mdy'}} [opts] */
export function prepareImport(rows, mapping, st, accountId, opts = {}) {
  const built = buildItems(rows, mapping, opts);
  // v273: cuenta por nombre único; categoría de la lista si casa.
  for (const it of built.items) {
    if (it.accountName) {
      const hits = (st.accounts || []).filter(a =>
        normalizeText(a.name) === normalizeText(it.accountName));
      if (hits.length === 1) it.accountId = hits[0].id;
      else it.accountUnresolved = true; // v318: no caer en silencio a la cuenta elegida
    }
  }
  const matches = matchExisting(built.items, st, accountId);
  const suggest = categorizer(st);
  /** @type {CsvItem[]} */
  const items = built.items.map((it, i) => ({
    ...it, category: (() => {
      if (it.csvType === 'transferencia') return 'Transferencia';
      const canon = it.categoryName && categoriesFor(st, it.kind)
        .find(c => normalizeText(c) === normalizeText(it.categoryName));
      return canon || suggest(it.kind, it.note);
    })(),
    status: /** @type {'new'|'dup'|'near'} */ (matches[i].status), matchId: matches[i].matchId,
    include: matches[i].status === 'new', edited: false,
    payCandidates: [], payLink: null,
  }));
  const links = suggestPaymentLinks(items, st, accountId);
  items.forEach((it, i) => {
    it.payCandidates = links[i].payCandidates; it.payLink = links[i].payLink;
    // Enlace sugerido: la categoría que se ve en revisión es la del pago.
    const cand = it.payLink && it.payCandidates.find(c =>
      payCandidateKey(c) === payCandidateKey(it.payLink));
    if (cand) it.category = cand.category;
  });
  // Lo más reciente primero, como en Finanzas; a igual día, el orden del archivo.
  items.sort((a, b) => b.date.localeCompare(a.date) || a.line - b.line);
  return { ...built, items };
}

/** Resumen de lo elegido para el pie de la hoja.
 * v280: byAccount, previsión por cuenta afectada.
 * @param {CsvItem[]} items @param {any} account @param {string} [today]
 * @param {any[]} [accounts] */
export function summarize(items, account, today, accounts = []) {
  const chosen = items.filter(i => i.include);
  const signed = i => (i.csvType === 'bote' && i.boteStatus !== 'cobrado') ? 0
    : i.kind === 'ingreso' ? i.amountCents : -i.amountCents; // v318: pendiente no es ingreso ni saldo
  const income = chosen.filter(i => i.kind === 'ingreso' && signed(i) > 0).reduce((s, i) => s + i.amountCents, 0);
  const spent = chosen.filter(i => i.kind === 'gasto').reduce((s, i) => s + i.amountCents, 0);
  const byId = new Map((accounts || []).map(a => [a.id, a]));
  if (account && !byId.has(account.id)) byId.set(account.id, account);
  const cutoffOf = id => { const a = byId.get(id);
    return a && isDateStr(a.openingDate) ? a.openingDate : null; };
  const cutoff = account && isDateStr(account.openingDate) ? account.openingDate : null;
  const beforeCutoff = chosen.filter(i => { const c = cutoffOf(i.accountId || account?.id);
    return c && i.date <= c; });
  // v252: lo futuro entra como Programado y no mueve el saldo de hoy.
  const future = isDateStr(today) ? chosen.filter(i => i.date > today) : [];
  const byAccountMap = new Map();
  for (const i of chosen) {
    const id = i.accountId || account?.id;
    if (!id) continue;
    if (!byAccountMap.has(id)) byAccountMap.set(id, { accountId: id, chosen: 0,
      net: 0, futureNet: 0, beforeCutoff: 0, beforeCutoffNet: 0,
      cutoff: cutoffOf(id) });
    const row = byAccountMap.get(id);
    row.chosen++; row.net += signed(i);
    if (isDateStr(today) && i.date > today) row.futureNet += signed(i);
    if (row.cutoff && i.date <= row.cutoff) { row.beforeCutoff++; row.beforeCutoffNet += signed(i); }
  }
  return {
    chosen: chosen.length, income, spent, net: income - spent,
    dup: items.filter(i => i.status === 'dup').length,
    near: items.filter(i => i.status === 'near').length,
    cutoff, beforeCutoff: beforeCutoff.length,
    beforeCutoffNet: beforeCutoff.reduce((s, i) => s + signed(i), 0),
    future: future.length,
    futureNet: future.reduce((s, i) => s + signed(i), 0),
    byAccount: [...byAccountMap.values()],
  };
}

/** Aplica lo elegido al estado (dentro de dispatch, que ya hace la foto para
 * deshacer). Con keepBalance, lo anterior a la fecha del saldo fijado se
 * descuenta del corte: ese saldo ya lo incluía y no debe moverse.
 * @param {import('./types.js').AineState} st @param {CsvItem[]} items
 * @param {string} accountId @param {{keepBalance?: boolean}} [opts] */
export function applyImport(st, items, accountId, { keepBalance = true } = {}) {
  const account = st.accounts.find(a => a.id === accountId);
  if (!account) throw new Error('Cuenta no encontrada.');
  const chosen = items.filter(i => i.include);
  // v280: validar todo antes de mutar, sin huérfanos.
  const accountIds = new Set((st.accounts || []).map(a => a.id));
  for (const i of chosen) {
    if (!accountIds.has(i.accountId || accountId))
      throw new Error('Una fila va a una cuenta que ya no existe: revisa la importación.');
    if (!isDateStr(i.date))
      throw new Error('Una fila tiene una fecha no válida: revisa la importación.');
    if (!['ingreso', 'gasto'].includes(i.kind))
      throw new Error('Una fila tiene un tipo no válido: revisa la importación.');
    if (!Number.isInteger(i.amountCents) || i.amountCents < 0 ||
        (i.amountCents === 0 && !(i.csvType === 'bote' && i.boteStatus !== 'cobrado')) ||
        i.amountCents > LIMITS.MAX_CENTS)
      throw new Error('Una fila tiene un importe no válido: revisa la importación.');
    if (i.accountUnresolved)
      throw new Error('Una fila va a una cuenta que no existe o es ambigua: revisa la importación.');
    if (i.csvType === 'bote' && i.kind !== 'ingreso')
      throw new Error('Una fila de bote viene como gasto: corrige el archivo, el bote no puede entrar como ingreso.');
  }
  // v298: importar bote sobre un día con bote distinto no lo pisa en
  // silencio; se avisa y no entra nada (validación antes de mutar).
  const boteTotals = new Map();
  for (const i of chosen) if (i.csvType === 'bote' && !i.payLink)
    boteTotals.set(i.date, (boteTotals.get(i.date) || 0) + i.amountCents);
  for (const [date, total] of boteTotals) {
    const existing = (st.bote || []).find(b => b.date === date);
    if (existing && existing.status !== 'pendiente' &&
        chosen.some(i => i.csvType === 'bote' && i.date === date && i.boteStatus === 'pendiente'))
      throw new Error(`El bote del ${date} ya está cobrado: un CSV pendiente no lo degrada.`);
    if (existing && existing.amountCents !== total)
      throw new Error(`El bote del ${date} ya está apuntado con otro importe: revisa la importación para no pisarlo.`);
  }
  if (st.movements.length + chosen.length > LIMITS.MAX_ROWS_PER_COLLECTION)
    throw new Error('Con esto superarías el máximo de movimientos que Áine guarda.');
  // v280: dup aparecido tras revisar («new») no entra; dup/near a mano, sí.
  const fresh = matchExisting(chosen, st, accountId);
  if (chosen.some((i, idx) => i.status === 'new' && fresh[idx].status === 'dup'))
    throw new Error('Un movimiento ya está apuntado desde que revisaste el archivo: vuelve a revisarlo para no duplicarlo.');
  // v249: enlaces validados enteros antes de tocar nada; si algo no
  // casa, no entra nada en vez de importar suelto en silencio.
  const linkKeys = new Set();
  const targets = chosen.map(i => {
    if (!i.payLink) return null;
    const key = payCandidateKey(i.payLink);
    if (linkKeys.has(key))
      throw new Error('Dos movimientos del archivo enlazan con el mismo pago: deja solo uno enlazado.');
    linkKeys.add(key);
    const bad = () => new Error('Un pago enlazado ya no está pendiente o ya no casa: revisa la importación.');
    if (i.payLink.type === 'recurring') {
      const rec = (st.recurring || []).find(r => r.id === i.payLink.id);
      const period = i.payLink.period || '';
      if (!rec || rec.accountId !== (i.accountId || accountId) || (rec.kind || 'gasto') !== i.kind
        || rec.amountCents !== i.amountCents || !isPeriodStr(period)
        || rec.paidPeriods?.[period] || isSkippedPeriod(rec, period)
        || !isRecurringPeriod(rec, period)) throw bad();
      return { rec, period };
    }
    const pay = (st.scheduled || []).find(x => x.id === i.payLink.id);
    if (!pay || pay.paidMovementId || pay.accountId !== (i.accountId || accountId)
      || (pay.kind || 'gasto') !== i.kind || pay.amountCents !== i.amountCents) throw bad();
    return { pay };
  });
  // v273: transferencia propia reconstruida por patas opuestas.
  const transferLink = new Map();
  const legs = chosen.map((i, idx) => ({ i, idx }))
    .filter(({ i }) => i.csvType === 'transferencia' && !i.payLink);
  const usedLeg = new Set();
  for (const a of legs) {
    if (usedLeg.has(a.idx) || a.i.kind !== 'gasto') continue;
    const b = legs.find(x => !usedLeg.has(x.idx) && x.i.kind === 'ingreso'
      && x.i.date === a.i.date && x.i.amountCents === a.i.amountCents
      && (x.i.accountId || accountId) !== (a.i.accountId || accountId));
    if (!b) continue;
    const linkId = uid();
    transferLink.set(a.idx, linkId); transferLink.set(b.idx, linkId);
    usedLeg.add(a.idx); usedLeg.add(b.idx);
  }
  // v283: el CSV propio marca Tipo=Bote; reimportarlo reconstruye el
  // bote (fila + patas + trabajado), no un ingreso genérico que luego
  // se duplicaría al apuntar el bote de ese día.
  const boteRows = chosen.filter(i => i.csvType === 'bote' && !i.payLink);
  const added = chosen.map((i, idx) => i.csvType === 'bote' && !i.payLink ? null
    : ({ id: uid(), date: i.date, kind: i.kind, amountCents: i.amountCents,
    accountId: i.accountId || accountId, category: i.category, note: i.note, origin: 'manual',
    link: transferLink.has(idx) ? { type: 'transfer', id: transferLink.get(idx) }
      : !targets[idx] ? null
      : i.payLink.type === 'recurring'
        ? { type: 'recurring', id: i.payLink.id, period: i.payLink.period }
        : { type: 'scheduled', id: i.payLink.id } }));
  for (const m of added) if (m) st.movements.push(/** @type {any} */ (m));
  // Patas del mismo día se agrupan: efectivo en cuenta efectivo,
  // resto tarjeta; mixto si hay de los dos.
  const boteByDate = new Map();
  for (const i of boteRows) {
    const g = boteByDate.get(i.date) || { total: 0, cash: 0, note: '', legs: [], pending: false, historical: false };
    g.total += i.amountCents;
    if (i.boteStatus === 'pendiente') g.pending = true;
    if (i.boteStatus === 'historico') g.historical = true;
    const acc = st.accounts.find(a => a.id === (i.accountId || accountId));
    if (acc?.type === 'efectivo') g.cash += i.amountCents;
    // v302 M4: pata exacta por cuenta, no agregado efectivo/tarjeta.
    g.legs.push({ accountId: i.accountId || accountId, amountCents: i.amountCents,
      note: /^bote( ·|$)/i.test(i.note || '') ? i.note : 'Bote' });
    if (!g.note && i.note && !/^bote( ·|$)/i.test(i.note)) g.note = i.note;
    boteByDate.set(i.date, g);
  }
  for (const [date, g] of boteByDate) {
    const beforeIds = new Set(st.movements.map(m => m.id));
    if (g.pending) {
      upsertBote(st, { date, amountCents: g.total, status: 'pendiente', note: g.note });
    } else if (g.historical) {
      upsertBote(st, { date, amountCents: g.total, status: 'cobrado', note: g.note },
        { historical: true });
    } else {
      upsertBote(st, { date, amountCents: g.total, status: 'cobrado', note: g.note,
        method: g.cash === g.total ? 'efectivo' : g.cash === 0 ? 'tarjeta' : 'mixto',
        cashCents: g.cash, legs: g.legs });
    }
    for (const m of st.movements) if (!beforeIds.has(m.id)) added.push(m);
  }
  // Periodo apuntado sobre el movimiento importado, sin duplicar.
  let linked = 0;
  targets.forEach((t, idx) => {
    if (!t) return;
    linked++;
    if (t.rec) {
      const rec = t.rec, period = /** @type {string} */ (t.period);
      if (normalizeEveryMonths(rec.everyMonths) > 1 && !isPeriodStr(rec.anchorPeriod))
        rec.anchorPeriod = anchorPeriodOf(rec) || period;
      rec.paidPeriods = rec.paidPeriods || {};
      rec.paidPeriods[period] = added[idx].id;
      if (Array.isArray(rec.skippedPeriods))
        rec.skippedPeriods = rec.skippedPeriods.filter(x => x !== period);
    } else if (t.pay) t.pay.paidMovementId = added[idx].id;
  });
  let keptCents = 0;
  if (keepBalance) {
    // Por cuenta (v273): cada saldo fijado descuenta solo lo suyo.
    for (const acc of st.accounts || []) {
      if (!isDateStr(acc.openingDate)) continue;
      const kept = added.filter(m => m && m.accountId === acc.id && m.date <= acc.openingDate)
        .reduce((s, m) => s + signedCents(m), 0);
      if (!kept) continue;
      acc.openingBaselineCents = (acc.openingBaselineCents || 0) + kept;
      if (acc.id === accountId) keptCents = kept;
    }
  }
  return { added: added.filter(Boolean).length, keptCents, linked };
}
