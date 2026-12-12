// Regresión: Postgres (jsonb) reordena las claves al guardar. La fusión
// comparaba con JSON.stringify (sensible al orden) y daba falsos conflictos
// en ajustes (budgets) y en objetos anidados de filas (paidPeriods).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import { buildSeed } from './seed.mjs';

const jsonbOrder = v => Array.isArray(v) ? v.map(jsonbOrder)
  : v && typeof v === 'object'
    ? Object.fromEntries(Object.keys(v)
        .sort((a, b) => a.length - b.length || (a < b ? -1 : a > b ? 1 : 0))
        .map(k => [k, jsonbOrder(v[k])]))
    : v;

test('fusión: mismo contenido con otro orden de claves no es conflicto', () => {
  const now = Date.now();
  const st = buildSeed(M);
  const rec = st.recurring[0];
  st.movements.push(
    { id: 'pm-dec', date: '2026-12-05', kind: 'gasto', category: 'Transporte', accountId: 'banco', amountCents: 32735, note: '', link: { type: 'recurring', id: rec.id, period: '2026-12' } },
    { id: 'pm-nov', date: '2026-11-05', kind: 'gasto', category: 'Transporte', accountId: 'banco', amountCents: 32735, note: '', link: { type: 'recurring', id: rec.id, period: '2026-11' } });
  rec.paidPeriods = { '2026-12': 'pm-dec', '2026-11': 'pm-nov' };
  M.stampStateChanges(M.emptyState(), st, now - 10000);
  const local = M.normalizeState(JSON.parse(JSON.stringify(st)));
  const cloud = M.normalizeState(jsonbOrder(JSON.parse(JSON.stringify(st))));
  const r = M.mergeStates(local, cloud, now);
  assert.deepEqual(r.conflicts, []);
});
