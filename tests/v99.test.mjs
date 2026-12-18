// v99 · Los importes negativos de fmtEUR llevan el signo menos tipográfico (U+2212), como los gastos
// de filas y flujos. fmtEURCell conserva el guion (la celda del calendario va ajustada a 320 px).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const M = await import('../model.js');
const MENOS = '\u2212';

test('v99 · fmtEUR: negativos con «−» (U+2212), positivos y cero sin signo', () => {
  for (const c of [-1, -5000, -123456, -99999999]) {
    const t = M.fmtEUR(c);
    assert.equal(t[0], MENOS, `${c} → ${t}`);
    assert.doesNotMatch(t, /-/, 'ningún guion en el texto');
    assert.match(t, /\d,\d\d\u00A0€$/);
  }
  assert.equal(M.fmtEUR(-123456), `${MENOS}1.234,56\u00A0€`);
  for (const c of [0, -0, 4, 5000]) assert.doesNotMatch(M.fmtEUR(c), /[-\u2212]/, String(c));
  assert.equal(M.fmtEUR(-0.4), M.fmtEUR(0)); // nunca «−0,00 €»
});

test('v99 · parseEUR entiende «−» y guion, y la ida y vuelta de fmtEUR no pierde el signo', () => {
  assert.equal(M.parseEUR(`${MENOS}50,00 €`), -5000);
  assert.equal(M.parseEUR('-50,00 €'), -5000);
  assert.equal(M.parseEUR(`${MENOS}1.234,56`), -123456);
  for (const c of [-1, -5000, -123456, 7, 0, 99999])
    assert.equal(M.parseEUR(M.fmtEUR(c)), c, `ida y vuelta de ${c}`);
  assert.equal(M.parseEUR('50,00 −'), null); // el signo va delante: no se inventa otra gramática
});

test('v99 · fmtEURCell conserva el guion: la celda del calendario va ajustada a 320 px', () => {
  for (const c of [-5, -5000, -123456]) {
    const t = M.fmtEURCell(c);
    assert.equal(t[0], '-', t); assert.doesNotMatch(t, new RegExp(MENOS));
  }
});

test('v99 · el export a CSV no usa fmtEUR: los negativos siguen siendo numéricos para la hoja de cálculo', () => {
  const st = M.emptyState();
  st.accounts[0].confirmed = true;
  st.movements = [{ id: 'm1', date: '2026-12-02', kind: 'gasto', category: 'Comida', accountId: st.accounts[0].id, amountCents: 4230, note: 'Mercado' }];
  const csv = M.movementsCSV(st);
  assert.match(csv, /;-42,30\r\n/);
  assert.doesNotMatch(csv, new RegExp(MENOS));
});

test('[texto] v99 · el cambio vive en fmtEUR y parseEUR; ninguna otra pieza vuelve a escribir el signo a mano', () => {
  const src = readFileSync(join(root, 'model.js'), 'utf8');
  assert.match(src, /\.format\(v\)\.replace\(\/\^\[-\\u2212\]\/, '\\u2212'\)/);
  assert.match(src, /\.replace\(\/\\u2212\/g, '-'\)/);
});
