// Bloque C de la auditoría v201: propuestas preparadas en aine-v204
// y revisadas en aine-v210 (Fase 3) tras v208/v209, sin activar nada.
// C1 se activó en aine-v205 con el OK de Adri: la lógica vive en
// hasData de sync.js y hasDataPropuesto queda como referencia (hoy
// equivale a hasData); no se rehace. C2 sigue sin activar. Ningún módulo de
// runtime importa este archivo: no va en ASSETS del service worker
// ni en modulepreload. Ver docs/bloque-c-diseno.md. No tocar
// producción desde aquí.
import { emptyState, MERGE_COLLECTIONS } from '../model.js';
import { hasData } from '../sync.js';

// C1 · hasData ampliado (H1), activado en v205. Antes, un estado solo con boteIncome:false,
// dayCutoffHour, weeklyContractMinutes, spendHorizon/nextPayDate,
// salaryCents:0 o cuentas renombradas/con excludeFromSpendable cuenta
// como «sin datos» y decideSync podía bajar la nube encima sin
// preguntar en un aparato nuevo. La lógica activada suma a hasData:
// todo ajuste distinto del perfil de partida (emptyState) y toda
// cuenta distinta de las dos de partida. El tema se excluye: es local
// de cada aparato (v172) y no debe provocar una decisión de sync.
const SETTING_KEYS = ['boteIncome', 'dayCutoffHour',
  'weeklyContractMinutes', 'spendHorizon', 'nextPayDate',
  'salaryCents', 'region', 'vibration'];
export function hasDataPropuesto(st) {
  if (!st) return false;
  if (hasData(st)) return true;
  const base = emptyState();
  const s = st.settings || {};
  // salaryCents:0 es un dato (sueldo fijado a cero), no la ausencia
  // (null/undefined) del perfil de partida.
  if (SETTING_KEYS.some(k => k in s &&
      JSON.stringify(s[k]) !== JSON.stringify(base.settings[k]))) return true;
  const baseAccounts = new Map(base.accounts.map(a => [a.id, a]));
  return Array.isArray(st.accounts) && st.accounts.some(a => {
    const b = a && baseAccounts.get(a.id);
    if (!b) return true; // cuenta que no es de partida
    return a.name !== b.name || a.type !== b.type ||
      !!a.excludeFromSpendable !== !!b.excludeFromSpendable ||
      (a.openingDate || null) !== (b.openingDate || null);
  });
}

// C2 · mergeStates colapsa duplicados en silencio (H11): dos filas con
// el mismo id (o misma fecha en shifts/bote) en un mismo lado entran
// en un Map y una desaparece sin conflicto; gana la ÚLTIMA del array,
// aunque su updatedAt sea más viejo (verificado en v210). La
// normalización previa ya deduplica (movimientos: id nuevo para la
// segunda; bote por fecha: gana el cobrado; turnos por fecha: queda
// uno) y sync-ui fusiona sobre normalizeState(cloud.data), así que
// en el flujo actual el riesgo real es bajo: quedaría para llamantes
// con estados en crudo. La propuesta no cambia la fusión: primero
// detectar y reportar; si algún día se activa con el OK de Adri,
// mergeStates debería devolver como conflictos solo los duplicados
// `distintos` (los idénticos colapsan sin perder nada) para que
// quien llama pregunte, igual que con filas que difieren sin marca
// que desempate. Ver docs/bloque-c-diseno.md.
const keyOf = (c, row) => (c === 'shifts' || c === 'bote')
  ? String(row?.date || '') : String(row?.id ?? '');
// Contenido canónico para decidir si dos duplicados difieren de
// verdad: claves ordenadas, updatedAt cuenta (perder la marca más
// nueva afecta a tombstones) y el id se compara en texto, porque
// mergeStates ya trata 7 y '7' como la misma clave.
const canonico = v => Array.isArray(v)
  ? `[${v.map(canonico).join(',')}]`
  : v && typeof v === 'object'
    ? `{${Object.keys(v).sort().filter(k => v[k] !== undefined)
        .map(k => `${JSON.stringify(k)}:${canonico(
          k === 'id' && v[k] != null ? String(v[k]) : v[k])}`)
        .join(',')}}`
    : (JSON.stringify(v) ?? 'null');
export function duplicadosEnEstado(st) {
  const out = [];
  for (const c of MERGE_COLLECTIONS) {
    const seen = new Map();
    const rows = (st && Array.isArray(st[c])) ? st[c] : [];
    rows.forEach((row, i) => {
      // Sin clave ('') también colapsa en el Map de mergeStates:
      // se informa con sinClave en vez de saltarlo (v210).
      const key = keyOf(c, row);
      const prev = seen.get(key);
      if (prev) {
        prev.n++;
        prev.sobrevive = i; // el Map se queda con la última
        if (canonico(row) !== prev.primera) prev.distintos = true;
      } else {
        seen.set(key, { c, id: key, n: 1, distintos: false,
          sinClave: !key, sobrevive: i, primera: canonico(row) });
      }
    });
    for (const { primera, ...dup } of seen.values())
      if (dup.n > 1) out.push(dup);
  }
  return out;
}
export function informeDuplicados(local, cloud) {
  return {
    local: duplicadosEnEstado(local),
    cloud: duplicadosEnEstado(cloud),
  };
}
