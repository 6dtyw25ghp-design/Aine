// Presupuestos medidos (v12 Fase 5): arranque/normalizar, resumen y
// previsión con 6.000 y 20.000 movimientos. Solo tests, fuera del zip
// de la app no: viaja en tests/ como el resto de herramientas.
// Uso: node tests/bench.mjs
import * as M from '../model.js';
import { buildSeed } from './seed.mjs';
import { homeModel, monthlyTotals } from '../home-model.js';
for (const n of [6000, 10000, 20000]) {
  const st = buildSeed(M);
  for (let i = st.movements.length; i < n; i++)
    st.movements.push({ id: 'b' + i, date: '2026-12-01', kind: i % 3 ? 'gasto' : 'ingreso',
      category: 'Comida', accountId: 'banco', amountCents: 100 + (i % 500), note: '', link: null });
  const time = (label, fn) => {
    const t0 = performance.now(); fn();
    console.log(`${n} movimientos · ${label}: ${(performance.now() - t0).toFixed(1)} ms`);
  };
  time('normalizeState', () => M.normalizeState(JSON.parse(JSON.stringify(st))));
  time('resumen del mes', () => M.monthSummary(st, '2026-12'));
  time('forecast', () => M.forecast(st, M.todayStr()));
  time('stateHash-ish JSON', () => JSON.stringify(st));
  time('homeModel (Hoy)', () => homeModel(st, new Date('2026-12-11T14:00:00')));
  time('monthlyTotals 6m', () => monthlyTotals(st, 6, '2026-12-15'));
}
