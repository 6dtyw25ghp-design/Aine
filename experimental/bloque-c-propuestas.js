// Bloque C de la auditoría v201: propuestas preparadas en aine-v204.
// C1 se activó en aine-v205 con el OK de Adri: la lógica vive en
// hasData de sync.js y hasDataPropuesto queda como referencia (hoy
// equivale a hasData). C2 sigue sin activar. Ningún módulo de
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
// en un Map y una desaparece sin conflicto. La normalización previa
// ya deduplica, así que el riesgo real es bajo. La propuesta no
// cambia la fusión: primero detectar y reportar; si algún día se
// activa, mergeStates debería devolver estos duplicados como
// conflictos para que quien llama pregunte, igual que con filas que
// difieren sin marca que desempate.
const keyOf = (c, row) => (c === 'shifts' || c === 'bote')
  ? String(row?.date || '') : String(row?.id ?? '');
export function duplicadosEnEstado(st) {
  const out = [];
  for (const c of MERGE_COLLECTIONS) {
    const seen = new Map();
    for (const row of (st && Array.isArray(st[c])) ? st[c] : []) {
      const key = keyOf(c, row);
      if (!key) continue;
      seen.set(key, (seen.get(key) || 0) + 1);
    }
    for (const [id, n] of seen) if (n > 1) out.push({ c, id, n });
  }
  return out;
}
export function informeDuplicados(local, cloud) {
  return {
    local: duplicadosEnEstado(local),
    cloud: duplicadosEnEstado(cloud),
  };
}
