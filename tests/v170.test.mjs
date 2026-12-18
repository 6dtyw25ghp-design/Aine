import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

const state = () => {
  const s = M.emptyState();
  s.accounts = [
    { id: 1, name: 'Efectivo', type: 'efectivo', openingCents: 0, openingDate: '2026-01-01', confirmed: true },
    { id: 2, name: 'Banco', type: 'banco', openingCents: 0, openingDate: '2026-01-01', confirmed: true },
    { id: 3, name: 'Tarjeta prepago', type: 'tarjeta', openingCents: 0, openingDate: '2026-01-01', confirmed: true },
  ];
  return s;
};

test('v170 · mover un bote de fecha conserva la cuenta de su pata', () => {
  const s = state();
  M.upsertBote(s, { date: '2026-12-10', amountCents: 5000, status: 'cobrado', method: 'tarjeta' });
  // La pata vivía en la prepago, no en el Banco por defecto.
  s.movements[0].accountId = 3;
  const id = s.bote[0].id;
  M.moveBote(s, '2026-12-10', { date: '2026-12-11', amountCents: 5000, status: 'cobrado', method: 'tarjeta', note: '' });
  assert.equal(s.bote.length, 1);
  assert.equal(s.bote[0].id, id);
  assert.equal(s.bote[0].date, '2026-12-11');
  assert.deepEqual(s.movements.map(m => [m.date, m.accountId, m.amountCents]),
    [['2026-12-11', 3, 5000]]);
  // El día origen pierde la marca automática; el destino queda trabajado.
  assert.equal(s.shifts.find(x => x.date === '2026-12-10'), undefined);
  assert.equal(s.shifts.find(x => x.date === '2026-12-11')?.type, 'trabajado');
});

test('v170 · mover un bote incomeOff no lo convierte en histórico', () => {
  const s = state();
  s.settings.boteIncome = false;
  M.upsertBote(s, { date: '2026-12-10', amountCents: 5000, status: 'cobrado', method: 'efectivo' });
  assert.equal(s.bote[0].incomeOff, true);
  assert.equal(s.movements.length, 0);
  M.moveBote(s, '2026-12-10', { date: '2026-12-12', amountCents: 5000, status: 'cobrado', method: 'efectivo', note: '' });
  assert.equal(s.bote[0].date, '2026-12-12');
  assert.equal(s.bote[0].incomeOff, true);
  assert.equal(s.movements.length, 0);
});

test('v170 · mover a un día que ya tiene bote se rechaza sin tocar nada', () => {
  const s = state();
  M.upsertBote(s, { date: '2026-12-10', amountCents: 5000, status: 'cobrado', method: 'efectivo' });
  M.upsertBote(s, { date: '2026-12-11', amountCents: 3000, status: 'cobrado', method: 'efectivo' });
  assert.throws(() => M.moveBote(s, '2026-12-10',
    { date: '2026-12-11', amountCents: 5000, status: 'cobrado', method: 'efectivo', note: '' }),
    /ya tiene bote/);
  assert.deepEqual(s.bote.map(b => [b.date, b.amountCents]).sort(),
    [['2026-12-10', 5000], ['2026-12-11', 3000]]);
  assert.equal(s.movements.length, 2);
});

test('[texto] v170 · la hoja de bote mueve con moveBote, no borra y recrea', () => {
  const dia = read('sheets-dia.js');
  assert.match(dia, /M\.moveBote\(getState\(\), date,/);
  assert.doesNotMatch(dia, /if \(existing && d !== date\) M\.deleteBote/);
});

test('v170 · mes de inicio anterior a la creación avisa, no se ignora en silencio', () => {
  // Nuevo pago creado hoy con inicio pasado: esos meses no vencen.
  assert.match(M.recurringAnchorWarning(null, '2026-09', '2026-12-18'), /no se contarán como vencidos/);
  // Existente creado en diciembre con inicio en septiembre: igual.
  assert.match(M.recurringAnchorWarning({ createdAt: '2026-12-10' }, '2026-09', '2026-12-18'),
    /no se contarán como vencidos/);
  // Inicio en el mes de creación o futuro: sin aviso.
  assert.equal(M.recurringAnchorWarning({ createdAt: '2026-09-10' }, '2026-09', '2026-12-18'), null);
  assert.equal(M.recurringAnchorWarning(null, '2026-12', '2026-12-18'), null);
  assert.equal(M.recurringAnchorWarning(null, '2027-02', '2026-12-18'), null);
});

test('[texto] v170 · la hoja de pago fijo muestra el aviso de inicio pasado', () => {
  assert.match(read('sheets-dinero.js'), /M\.recurringAnchorWarning\(existing, anchor, today\(\)\)/);
});
