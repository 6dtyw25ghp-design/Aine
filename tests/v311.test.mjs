import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as M from '../model.js';
import { monthlyTotals } from '../home-model.js';
import { buildSeed } from './seed.mjs';

test('v311 gráfico separa mes final y fecha efectiva', () => {
  const st = buildSeed(M, '2026-12-28');
  const dec = monthlyTotals(st, 6, '2026-12', '2026-12-28').at(-1);
  assert.deepEqual(
    { period: dec.period, entra: dec.entra, sale: dec.sale },
    { period: '2026-12', entra: 150860, sale: 7230 },
  );
});

test('v311 gráfico de un mes pasado usa hoy como corte y excluye futuros', () => {
  const st = buildSeed(M, '2026-12-28');
  st.movements.push(
    { id: 'v311-nov-in', date: '2026-11-20', kind: 'ingreso', amountCents: 12345, accountId: 'banco', category: 'Otros' },
    { id: 'v311-nov-out', date: '2026-11-21', kind: 'gasto', amountCents: 2345, accountId: 'banco', category: 'Otros' },
    { id: 'v311-future', date: '2026-12-29', kind: 'ingreso', amountCents: 99999, accountId: 'banco', category: 'Otros' },
  );
  const rows = monthlyTotals(st, 6, '2026-11', '2026-12-28');
  assert.equal(rows.at(-1).period, '2026-11');
  assert.equal(rows.at(-1).entra, 12345);
  assert.equal(rows.at(-1).sale, 2345);
  assert.equal(monthlyTotals(st, 6, '2026-12', '2026-12-28').at(-1).entra, 150860);
});

test('v311 Finanzas pasa mes mostrado y hoy por separado', async () => {
  const src = await readFile(new URL('../view-finanzas.js', import.meta.url), 'utf8');
  assert.match(src, /monthlyTotals\(getState\(\), 6, getFinMonth\(\), today\(\)\)/);
  assert.doesNotMatch(src, /getFinMonth\(\)\}-15/);
});
