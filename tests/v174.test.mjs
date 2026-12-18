// Fase 4 (auditoría v170): calidad del modelo y pruebas.
// 4.1 fuzz con semilla, 4.4 limpieza, 4.5 aviso global de errores.
// Sin campo mode (4.2 necesita OK) y sin tocar cifras visibles.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as M from '../model.js';
import { createErrorNoticeGate } from '../diagnostics.js';

const mulberry32 = seed => () => {
  seed |= 0; seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const clone = x => JSON.parse(JSON.stringify(x));

function seededState() {
  const st = M.emptyState();
  st.recurring.push({ id: 'r1', name: 'Coche', amountCents: 32735, day: 5,
    kind: 'gasto', accountId: 'banco', category: 'Transporte',
    createdAt: '2026-11-01', endDate: null, paidPeriods: {} });
  st.scheduled.push({ id: 's1', name: 'Taller', amountCents: 12113,
    date: '2026-12-31', kind: 'gasto', accountId: 'banco',
    category: 'Transporte', paidMovementId: null });
  return st;
}

test('v174 · fuzz con semilla: invariantes tras cada operación', () => {
  const seed = Number(process.env.AINE_FUZZ_SEED || 20261218);
  const rnd = mulberry32(seed);
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const dates = Array.from({ length: 40 }, (_, i) => M.addDays('2026-12-01', i));
  const st = seededState();
  for (let step = 0; step < 400; step++) {
    const date = pick(dates);
    const op = Math.floor(rnd() * 9);
    try {
      if (op === 0) M.upsertBote(st, { date, amountCents: Math.floor(rnd() * 12000),
        status: pick(['cobrado', 'cobrado', 'pendiente']),
        method: pick(['efectivo', 'tarjeta', 'mixto']),
        cashCents: Math.floor(rnd() * 6000) });
      else if (op === 1) M.closeDay(st, { date, worked: true,
        start: '09:00', end: pick(['17:00', '18:30', '16:00']),
        boteCents: Math.floor(rnd() * 9000),
        expenseCents: pick([null, 0, 350, 1200]) });
      else if (op === 2) {
        const from = pick(st.bote)?.date;
        if (from) M.moveBote(st, from, { date, amountCents: Math.floor(rnd() * 9000) });
      } else if (op === 3) M.setBoteIncome(st, rnd() < 0.5, true);
      else if (op === 4) M.payRecurring(st, 'r1', pick(['2026-12', '2027-01']));
      else if (op === 5) M.unpayRecurring(st, 'r1', pick(['2026-12', '2027-01']));
      else if (op === 6) M.deleteBote(st, date);
      else if (op === 7) M.adjustAccount(st, pick(['efectivo', 'banco']),
        Math.floor(rnd() * 200000) - 5000, date);
      else if (rnd() < 0.5) M.payScheduled(st, 's1');
      else M.unpayScheduled(st, 's1');
    } catch { /* operación rechazada: el estado debe seguir íntegro */ }
    assert.deepEqual(M.assertInvariants(st), [],
      `semilla ${seed} paso ${step} op ${op}`);
  }
});

test('v174 · fusión: idempotente, conmutativa sin conflicto y sin resucitar borrados', () => {
  const base = seededState();
  M.upsertBote(base, { date: '2026-12-10', amountCents: 5000 });
  M.stampStateChanges(M.emptyState(), base, 1000);
  const self = M.mergeStates(clone(base), clone(base), 2000);
  assert.deepEqual(M.assertInvariants(self.state), []);
  assert.equal(self.state.bote.length, 1);
  assert.equal(self.state.bote[0].amountCents, 5000);

  const a = clone(base), b = clone(base);
  M.upsertBote(a, { date: '2026-12-11', amountCents: 4000 });
  M.upsertBote(b, { date: '2026-12-12', amountCents: 6000 });
  M.stampStateChanges(base, a, 3000);
  M.stampStateChanges(base, b, 3000);
  const ab = M.mergeStates(clone(a), clone(b), 4000).state;
  const ba = M.mergeStates(clone(b), clone(a), 4000).state;
  const amounts = s => s.bote.map(x => x.amountCents).sort((x, y) => x - y);
  assert.deepEqual(amounts(ab), [4000, 5000, 6000]);
  assert.deepEqual(amounts(ba), amounts(ab));
  assert.deepEqual(M.assertInvariants(ab), []);

  const deleted = clone(base);
  M.deleteBote(deleted, '2026-12-10');
  M.stampStateChanges(base, deleted, 5000);
  const merged = M.mergeStates(clone(deleted), clone(base), 6000).state;
  assert.equal(merged.bote.some(x => x.date === '2026-12-10'), false,
    'el borrado sellado no resucita desde la nube antigua');
  assert.deepEqual(M.assertInvariants(merged), []);
});

test('v174 · ida y vuelta parseEUR/fmtEUR/fmtEURCell con semilla', () => {
  const rnd = mulberry32(42);
  for (let i = 0; i < 500; i++) {
    const cents = Math.floor(rnd() * 2000000) - 1000000;
    assert.equal(M.parseEUR(M.fmtEUR(cents)), cents);
    // fmtEURCell es compacto y con pérdida desde 1.000 € («1,2 k €»):
    // ida y vuelta exacta solo por debajo; por encima, formato k.
    if (Math.abs(cents) < 100000) assert.equal(M.parseEUR(M.fmtEURCell(cents)), cents);
    else assert.match(M.fmtEURCell(cents), /k\u00A0€$/);
  }
});

test('v174 · repeatShiftWeeks crea previsto, no trabajado: la bolsa no sube', () => {
  const st = seededState();
  st.shifts.push({ id: 'w1', date: '2026-12-14', type: 'trabajado',
    start: '09:00', end: '19:00', note: '' });
  const before = M.hoursBankMinutes(st);
  const created = M.repeatShiftWeeks(st, st.shifts[0], 2);
  assert.equal(created.length, 2);
  assert.ok(created.every(s => s.type === 'previsto'));
  assert.equal(M.hoursBankMinutes(st), before);
});

test("v174 · parseEUR('-0') es 0, no -0", () => {
  assert.ok(Object.is(M.parseEUR('-0'), 0));
  assert.ok(Object.is(M.parseEUR('-0,00'), 0));
  assert.ok(Object.is(M.parseEUR(-0), 0));
});

test('v174 · aviso de errores: mismo origen, deduplicado y uno por minuto', () => {
  let now = 100000;
  const gate = createErrorNoticeGate({ origin: 'https://ejemplo.test', now: () => now });
  assert.equal(gate.shouldNotify({ message: 'boom', filename: 'https://otro.test/x.js' }), false);
  assert.equal(gate.shouldNotify({ message: 'boom', filename: 'https://ejemplo.test/app.js' }), true);
  assert.equal(gate.shouldNotify({ message: 'boom', filename: 'https://ejemplo.test/app.js' }), false);
  now += 30000;
  assert.equal(gate.shouldNotify({ message: 'otro', filename: 'https://ejemplo.test/app.js' }), false);
  now += 31000;
  assert.equal(gate.shouldNotify({ message: 'otro', filename: '' }), true);
});

test('v174 · script de exports sin importadores', () => {
  const out = execFileSync(process.execPath,
    ['scripts/unused-exports.mjs', 'model.js'], { encoding: 'utf8' });
  assert.match(out, /exports sin importadores/);
});
