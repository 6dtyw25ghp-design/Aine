// Migraciones e importación heredada (v12 Fase 5): alias de Argent,
// Muse y Áine v3-v11, extraídos de model.js sin cambio de
// comportamiento. Importa utilidades del modelo y el modelo re-exporta
// importLegacy/importBackup/buildState: el ciclo es solo de funciones
// que se llaman en tiempo de ejecución, nunca al cargar el módulo.
// v316 (Fase 4c): importa de los submódulos, no de la fachada, para
// que cargar cualquier módulo primero no ejecute la fachada antes que
// dinero (los mutadores envueltos necesitan atomicMutator ya creado).
import { ENTRY_TOMBSTONE_COLLECTIONS, LIMITS, MAX_CATEGORY_RENAMES,
  MAX_ENTRY_STAMPS, MAX_ENTRY_TOMBSTONES, MAX_ROW_FIELD_STAMPS, PROFILE,
  SCHEMA_VERSION, bankAccount, emptyState, isDateStr, isTimeStr,
  normalizeBudgets, normalizeCategories, normalizeText, numericValue,
  parseEUR, pruneRowFieldStamps, roundHalfAway, signedCents, todayStr,
  uid } from './model-dinero.js';
import { isLastDayRecurring, isPeriodStr, normalizeEveryMonths,
  prevPeriod, recurringDueDate } from './model-pagos.js';
import { HOLIDAY_REGIONS } from './holidays.js';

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
  'hora','horas','hora_movements','horaMovements','bolsa','categories_gasto','categories_ingreso','tombstones','entryTombstones','categoryRenames'];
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
export function buildState(src) {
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
  // v302 M1: canónico propio (schema 2, claves canónicas, settings
  // objeto) no se «repara» inventando Efectivo ni remapeando cuentas
  // huérfanas: se conserva tal cual y los invariantes lo marcan grave
  // para no aplicar. Legacy sí repara, pero queda en report.repaired.
  const LEGACY_ALIASES = ['cuentas','money_movements','moneyMovements','movimientos',
    'bote_entries','boteEntries','tips','turnos','days','dias','recurring_payments',
    'recurringPayments','pagos_fijos','scheduled_payments','scheduledPayments',
    'pagos_programados','horas','hora_movements','horaMovements','bolsa','categorias',
    'categories_gasto','categories_ingreso'];
  const canonical = (Number(src.schemaVersion) === SCHEMA_VERSION ||
      Number(src.version) === SCHEMA_VERSION) &&
    !LEGACY_ALIASES.some(k => k in src) && !Array.isArray(src.settings);
  const repairs = { cashCreated: 0, remapped: 0, boteAmount: 0, accountsCreated: 0 };
  // Informe de carga (v11 Fase 1): qué filas se descartan al normalizar,
  // para que ninguna ruta pierda datos en silencio. No se persiste:
  // viaja como propiedad no enumerable del estado devuelto.
  const report = { dropped: { accounts: 0, movements: 0, bote: 0, shifts: 0,
    recurring: 0, scheduled: 0, hora: 0, tombstones: 0,
    entryTombstones: 0 }, repaired: [] };
  const countDropped = (key, rows, keep) => {
    report.dropped[key] += rows.filter(r => !keep(r)).length;
  };
  /** @param {number} [max] */ const str = (v, max = LIMITS.MAX_TEXT_CHARS) => typeof v === 'string' ? v.slice(0, max) : '';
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
          || (canonical ? String(a.type || a.tipo || a.kind || '')
            : (normalizeText(a.name || a.nombre).includes('efectivo') ? 'efectivo' : 'banco')),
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
    if (!canonical && !st.accounts.some(a => a.type === 'efectivo')) {
      const taken = new Set(st.accounts.map(a => a.id));
      st.accounts.unshift({ id: taken.has('efectivo') ? uid() : 'efectivo', name: 'Efectivo', type: 'efectivo', openingCents: 0, openingDate: null, openingBaselineCents: 0, confirmed: false, _origId: null });
      repairs.cashCreated++;
    }
  } else if (canonical) {
    st.accounts = []; // sin cuentas: no inventar Efectivo/Banco
  } else if (accounts.length || pick(src, ['movements','movimientos']).length) {
    repairs.accountsCreated++;
  }
  // Cuentas que compartían id en la copia: la referencia se desambigua con
  // el contexto de la fila que la trae (nota, método del bote, importe…).
  const accountGroups = origGroups(st.accounts);
  const accountCandidates = raw => accountGroups.get(String(raw)) || [];
  const accountId = raw => {
    const candidates = accountCandidates(raw);
    if (candidates.length) return candidates[0].id;
    if (canonical) return raw == null ? null : String(raw); // huérfano visible, grave
    repairs.remapped++;
    return bankAccount(st)?.id || st.accounts[0].id;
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
  // D2 (v219): una sola pasada (antes countDropped+filter+map y
  // movementLink/kindOf/dateOf repetidos por fila); mismo resultado,
  // mismo informe de descartados y mismo orden.
  st.movements = [];
  for (const m of pick(src, ['movements', 'money_movements', 'moneyMovements', 'movimientos'])) {
    const date = m && dateOf(m.date || m.fecha);
    if (!date) { report.dropped.movements++; continue; }
    const link = movementLink(m);
    const explicitKind = (m.kind || m.tipo) ? kindOf(m.kind || m.tipo) : null;
    st.movements.push({
      id: idOf(m.id), date,
      // origin (v11 Fase 2.5): 'cierre-dia' es el gasto de Cerrar el día y
      // 'manual' un movimiento apuntado a mano con esa misma nota. Los
      // antiguos sin origin y con la nota exacta se marcan al cargar.
      ...((m.origin === 'cierre-dia' || m.origin === 'manual')
        ? { origin: m.origin }
        : (!link && (explicitKind || 'gasto') === 'gasto' &&
           str(m.note || m.nota || m.name) === 'Gasto del día'
          ? { origin: 'cierre-dia' } : {})),
      // Sin tipo explícito, una pata de bote es un ingreso (Argent a veces
      // no trae kind); con tipo explícito manda el tipo, aunque descuadre.
      kind: explicitKind || (link?.type === 'bote' ||
           normalizeText(m.category || m.categoria) === 'bote' ? 'ingreso' : 'gasto'),
      amountCents: Math.abs(centsOf(m)), accountId: accountId(m.accountId ?? m.account_id),
      _rawAccountId: m.accountId ?? m.account_id,
      category: str(m.category || m.categoria, LIMITS.MAX_NAME_CHARS) || 'Otros', note: str(m.note || m.nota || m.name),
      link, ...upd(m),
    });
  }
  dedupe(st.movements);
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
  // v286: pago heredado sin creación/ancla/pagados: materializar el
  // arranque (mes anterior, como siempre) para que la ventana no ruede
  // y un vencido no desaparezca al cambiar de mes/año.
  for (const r of st.recurring)
    if (!r.createdAt && !r.anchorPeriod && !Object.keys(r.paidPeriods || {}).length && !(r.skippedPeriods || []).length)
      r.anchorPeriod = prevPeriod(todayStr().slice(0, 7));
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
  /** @type {Record<string, string>} */ const localHolidays = {};
  const rawLocal = s.localHolidays ?? s.local_holidays;
  if (rawLocal && typeof rawLocal === 'object' && !Array.isArray(rawLocal)) {
    for (const [date, name] of Object.entries(rawLocal)) {
      if (Object.keys(localHolidays).length >= LIMITS.MAX_LOCAL_HOLIDAYS) break;
      if (isDateStr(date) && typeof name === 'string')
        localHolidays[date] = name.trim().slice(0, LIMITS.MAX_NAME_CHARS);
    }
  }
  const vacMode = normalizeText(s.vacationCountMode ?? s.vacation_count_mode);
  const goals = (Array.isArray(s.goals) ? s.goals : []).slice(0, 20).flatMap(g => {
    const cents = v => Math.max(-LIMITS.MAX_CENTS, Math.min(LIMITS.MAX_CENTS, Math.round(Number(v) || 0)));
    return g && typeof g.id === 'string' && typeof g.name === 'string' && cents(g.targetCents) > 0 && isDateStr(g.since)
      ? [{ id: g.id.slice(0, 80), name: g.name.trim().slice(0, 80), targetCents: cents(g.targetCents),
        savedCents: cents(g.savedCents), pct: Math.max(0, Math.min(100, Math.round(Number(g.pct) || 0))), since: g.since,
        ...(isDateStr(g.due) ? { due: g.due } : {}) }]
      : [];
  });
  st.settings = {
    ...(goals.length ? { goals } : {}),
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
    // v12 Fase 2, opcionales: ausentes = comportamiento de siempre.
    ...(Number.isFinite(Number(s.dayCutoffHour)) && Number(s.dayCutoffHour) > 0
      ? { dayCutoffHour: Math.min(12, Math.round(Number(s.dayCutoffHour))) } : {}),
    ...(Number.isFinite(Number(s.weeklyContractMinutes)) && Number(s.weeklyContractMinutes) > 0
      ? { weeklyContractMinutes: Math.min(7 * 24 * 60, Math.round(Number(s.weeklyContractMinutes))) } : {}),
    // v273: objetivo de días libres configurable; sin él manda el 95.
    ...(Number.isFinite(Number(s.freeDaysTarget)) && Number(s.freeDaysTarget) > 0
      ? { freeDaysTarget: Math.min(366, Math.round(Number(s.freeDaysTarget))) } : {}),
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
        (Number(y.amountCents === b.amountCents - legSum) - Number(x.amountCents === b.amountCents - legSum)) ||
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
    // v302 A2/M1: en canónico el importe NO se revierte a la suma de
    // patas (descuadre = grave, no se aplica); en legacy se ajusta y
    // queda reportado antes de confirmar la importación.
    if (canonical) {
      if (legSum !== b.amountCents) continue;
    } else {
      if (legSum !== b.amountCents) repairs.boteAmount++;
      b.amountCents = legSum;
    }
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
  if (repairs.cashCreated) report.repaired.push('Se ha creado la cuenta Efectivo que faltaba en la copia.');
  if (repairs.accountsCreated) report.repaired.push('La copia no traía cuentas reconocibles: se han creado Efectivo y Banco.');
  if (repairs.remapped) report.repaired.push(`${repairs.remapped} ${repairs.remapped === 1 ? 'fila apuntaba' : 'filas apuntaban'} a una cuenta que no está en la copia y se han pasado a otra cuenta existente.`);
  if (repairs.boteAmount) report.repaired.push(`${repairs.boteAmount} ${repairs.boteAmount === 1 ? 'bote se ha ajustado' : 'botes se han ajustado'} a lo que suman sus patas en cuentas.`);
  Object.defineProperty(st, 'normalizeReport', { value: report, enumerable: false });
  // Marcas de ajustes por clave y tombstones (v11 Fase 3.2): opcionales,
  // se conservan tal cual si vienen bien formados; la purga de 90 días
  // la hace la fusión, no la carga (una copia vieja no pierde borrados).
  const rawSettingsAt = src.settingsUpdatedAt;
  if (rawSettingsAt && typeof rawSettingsAt === 'object' && !Array.isArray(rawSettingsAt)) {
    /** @type {Record<string, number>} */ const clean = {};
    for (const [k, v] of Object.entries(rawSettingsAt)) {
      const n = numericValue(v);
      if (n !== null && n > 0 && k.length <= LIMITS.MAX_NAME_CHARS) clean[k] = Math.round(n);
    }
    if (Object.keys(clean).length) st.settingsUpdatedAt = clean;
  }
  if (Array.isArray(src.tombstones)) {
    const seenTomb = new Map();
    for (const t of src.tombstones) {
      if (!t || typeof t !== 'object') { report.dropped.tombstones++; continue; }
      const c = str(t.c, LIMITS.MAX_NAME_CHARS);
      const id = (typeof t.id === 'string' && t.id) || typeof t.id === 'number' ? String(t.id) : '';
      const at = numericValue(t.at);
      if (!['accounts','movements','bote','shifts','recurring','scheduled','hora'].includes(c) ||
          !id || at === null || at <= 0) { report.dropped.tombstones++; continue; }
      const key = c + ':' + id;
      const prev = seenTomb.get(key);
      if (!prev || at > prev.at) seenTomb.set(key, { c, id, at: Math.round(at) });
      else report.dropped.tombstones++;
    }
    // Si una copia supera el límite, conservar los borrados más recientes:
    // truncar por orden de entrada podía descartar tombstones nuevos y
    // resucitar registros borrados en la siguiente sincronización.
    const newest = [...seenTomb.values()].sort((a, b) => b.at - a.at);
    if (newest.length > LIMITS.MAX_ROWS_PER_COLLECTION)
      report.dropped.tombstones += newest.length - LIMITS.MAX_ROWS_PER_COLLECTION;
    const kept = newest.slice(0, LIMITS.MAX_ROWS_PER_COLLECTION).sort((a, b) => a.at - b.at);
    if (kept.length) st.tombstones = kept;
  }

  // Tombstones/marcas por entrada (v299): opcionales y separados de
  // `tombstones` para que una Áine antigua no los lea como daño.
  // Sin purga por antigüedad; solo tope duro conservando los más
  // recientes y contando lo descartado en el informe.
  if (Array.isArray(src.entryTombstones)) {
    const seenEntry = new Map();
    for (const t of src.entryTombstones) {
      if (!t || typeof t !== 'object') { report.dropped.entryTombstones++; continue; }
      const c = str(t.c, LIMITS.MAX_NAME_CHARS);
      const id = typeof t.id === 'string' ? t.id : '';
      const at = numericValue(t.at);
      if (!ENTRY_TOMBSTONE_COLLECTIONS.includes(c) || !id || id.length > 512 ||
          at === null || at <= 0) { report.dropped.entryTombstones++; continue; }
      const key = c + ':' + id, prev = seenEntry.get(key);
      if (!prev || at > prev.at) seenEntry.set(key, { c, id, at: Math.round(at) });
      else report.dropped.entryTombstones++;
    }
    const newest = [...seenEntry.values()].sort((a, b) => b.at - a.at);
    if (newest.length > MAX_ENTRY_TOMBSTONES)
      report.dropped.entryTombstones += newest.length - MAX_ENTRY_TOMBSTONES;
    const kept = newest.slice(0, MAX_ENTRY_TOMBSTONES).sort((a, b) => a.at - b.at);
    if (kept.length) st.entryTombstones = kept;
  }
  const rawEntryAt = src.entryUpdatedAt;
  if (rawEntryAt && typeof rawEntryAt === 'object' && !Array.isArray(rawEntryAt)) {
    /** @type {Record<string, number>} */ const clean = {};
    /** @type {Array<[string, number]>} */ const rows = [];
    for (const [k, v] of Object.entries(rawEntryAt)) {
      const i = k.indexOf(':'), n = numericValue(v);
      if (i > 0 && ENTRY_TOMBSTONE_COLLECTIONS.includes(k.slice(0, i)) &&
          k.length <= 560 && n !== null && n > 0) rows.push([k, Math.round(n)]);
      else report.dropped.entryTombstones++;
    }
    rows.sort((a, b) => b[1] - a[1]);
    if (rows.length > MAX_ENTRY_STAMPS)
      report.dropped.entryTombstones += rows.length - MAX_ENTRY_STAMPS;
    for (const [k, n] of rows.slice(0, MAX_ENTRY_STAMPS)) clean[k] = n;
    if (Object.keys(clean).length) st.entryUpdatedAt = clean;
  }
  // Ancla borrada con tombstone (v300): la materialización de arriba
  // no debe recrearla al cargar/fusionar.
  for (const rec of st.recurring) {
    const tomb = (st.entryTombstones || []).find(t =>
      t.c === 'anchorPeriod' && t.id === String(rec.id));
    const stamp = st.entryUpdatedAt?.['anchorPeriod:' + rec.id] || 0;
    if (tomb && tomb.at >= stamp) rec.anchorPeriod = null;
  }

  // Metadata opcional v301: marcas por campo, renombres y onboarding.
  // Una Áine antigua la ignora al reconstruir; la nueva la conserva en
  // copias/import/cifrado porque viaja dentro del estado.
  if (src.rowFieldUpdatedAt && typeof src.rowFieldUpdatedAt === 'object' &&
      !Array.isArray(src.rowFieldUpdatedAt)) {
    /** @type {Record<string, Record<string, number>>} */ /** @type {Record<string, Record<string, number>>} */ const clean = {}; let count = 0;
    /** @type {Array<[string,string,number]>} */ const rows = [];
    for (const [key, fields] of Object.entries(src.rowFieldUpdatedAt)) {
      const i = key.indexOf(':');
      if (i <= 0 || !['accounts','movements','bote','shifts','recurring','scheduled','hora'].includes(key.slice(0,i)) ||
          key.length > 560 || !fields || typeof fields !== 'object' || Array.isArray(fields)) {
        report.dropped.entryTombstones++; continue;
      }
      for (const [field, v] of Object.entries(fields)) {
        const n = numericValue(v);
        if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(field) || field === 'updatedAt' || n === null || n <= 0)
          report.dropped.entryTombstones++;
        else rows.push([key, field, Math.round(n)]);
      }
    }
    for (const [key, field, n] of rows) (clean[key] ||= {})[field] = n;
    const pruned = pruneRowFieldStamps(clean); // v302 A1: filas enteras
    count = Object.values(pruned).reduce((n, f) => n + Object.keys(f).length, 0);
    if (rows.length > count)
      report.dropped.entryTombstones += rows.length - count;
    if (count) st.rowFieldUpdatedAt = pruned;
  }
  if (Array.isArray(src.categoryRenames)) {
    const byKey = new Map();
    for (const r of src.categoryRenames) {
      const kind = r?.kind === 'ingreso' ? 'ingreso' : r?.kind === 'gasto' ? 'gasto' : null;
      const from = str(r?.from, LIMITS.MAX_NAME_CHARS).trim();
      const to = str(r?.to, LIMITS.MAX_NAME_CHARS).trim();
      const atRaw = numericValue(r?.at);
      if (!kind || !from || !to || normalizeText(from) === normalizeText(to)) {
        report.dropped.entryTombstones++; continue;
      }
      const at = atRaw !== null && atRaw > 0 ? Math.round(atRaw) : null;
      const key = kind + ':' + normalizeText(from), prev = byKey.get(key);
      if (!prev || (at || 0) >= (prev.at || 0)) byKey.set(key, {kind, from, to, at});
    }
    const kept = [...byKey.values()].sort((a,b)=>(a.at||0)-(b.at||0));
    if (kept.length > MAX_CATEGORY_RENAMES)
      report.dropped.entryTombstones += kept.length - MAX_CATEGORY_RENAMES;
    if (kept.length) st.categoryRenames = kept.slice(-MAX_CATEGORY_RENAMES);
    // Aplicar al importar/cargar: filas con nombre antiguo pasan al
    // destino solo si el antiguo ya no está en la lista.
    for (const r of st.categoryRenames || []) {
      if (st.categories[r.kind].some(c => normalizeText(c) === normalizeText(r.from))) continue;
      const canonical = st.categories[r.kind].find(c => normalizeText(c) === normalizeText(r.to)) || r.to;
      for (const row of [...st.movements, ...st.recurring, ...st.scheduled])
        if ((row.kind === 'ingreso' ? 'ingreso' : 'gasto') === r.kind &&
            normalizeText(row.category || 'Otros') === normalizeText(r.from))
          row.category = canonical;
      const budgets = st.settings?.budgets?.[r.kind];
      if (budgets) {
        const key = Object.keys(budgets).find(c => normalizeText(c) === normalizeText(r.from));
        if (key) {
          const cents = budgets[key]; delete budgets[key];
          if (!Object.hasOwn(budgets, canonical)) budgets[canonical] = cents;
        }
      }
    }
  }
  {
    const n = numericValue(src.onboardedUpdatedAt);
    if (n !== null && n > 0) st.onboardedUpdatedAt = Math.round(n);
  }
  st.onboarded = src.onboarded !== false;
  st.version = SCHEMA_VERSION; // migrado a la versión actual
  st.schemaVersion = SCHEMA_VERSION;
  return st;
}
export const importBackup = importLegacy;
