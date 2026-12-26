// Áine v11 Fase 2: reglas de dinero.
// Comportamiento, no regex: horizonte, bote proyectado, saldo fijado,
// omitir un mes, cerrar el día en el modelo y bote aleatorio con semilla.
// Reloj fijo: este archivo compara textos que cambian con la fecha.
import { mock } from 'node:test';
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) });
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';

const rec = (over = {}) => ({ id: 'r1', name: 'Alquiler', amountCents: 60000, day: 1,
  kind: 'gasto', accountId: 'banco', category: 'Casa', createdAt: '2026-12-31',
  endDate: null, paidPeriods: {}, ...over });

test('2.1 horizonte: fin de mes descuenta también los 7 días siguientes', () => {
  const st = M.emptyState(); st.onboarded = true;
  M.adjustAccount(st, 'banco', 30000, '2026-12-31');
  st.recurring.push(rec()); // 600 € el 1 ene; diciembre ya venció antes del alta
  st.scheduled.push({ id: 's7', name: 'Seguro', amountCents: 1000, date: '2027-01-07',
    kind: 'gasto', accountId: 'banco', category: 'Casa', paidMovementId: null });
  st.scheduled.push({ id: 's8', name: 'Tarde', amountCents: 2000, date: '2027-01-08',
    kind: 'gasto', accountId: 'banco', category: 'Casa', paidMovementId: null });
  const f = M.forecast(st, '2026-12-31');
  assert.equal(f.horizonDate, '2027-01-07');
  assert.equal(f.horizonPendingCents, 61000); // 1 ene + 7 ene, no el 8
  assert.equal(f.puedesGastar, 30000 - 61000);
  assert.equal(f.pendingCents, 0); // nada pendiente dentro de diciembre
  assert.equal(f.cierre, 30000); // el cierre de mes no se come enero
  assert.deepEqual(f.horizonExtra.map(p => p.date), ['2027-01-01', '2027-01-07']);
});

test('2.1 horizonte opcional hasta el próximo cobro, con fecha que rueda', () => {
  const st = M.emptyState(); st.onboarded = true;
  M.adjustAccount(st, 'banco', 100000, '2026-12-11');
  st.settings.spendHorizon = 'payday';
  st.settings.nextPayDate = '2026-12-20';
  st.scheduled.push(
    { id: 'a', name: 'Antes', amountCents: 10000, date: '2026-12-19', kind: 'gasto',
      accountId: 'banco', category: 'Casa', paidMovementId: null },
    { id: 'b', name: 'El día del cobro', amountCents: 20000, date: '2026-12-20', kind: 'gasto',
      accountId: 'banco', category: 'Casa', paidMovementId: null },
    { id: 'c', name: 'Después', amountCents: 40000, date: '2026-12-25', kind: 'gasto',
      accountId: 'banco', category: 'Casa', paidMovementId: null });
  const f = M.forecast(st, '2026-12-11');
  assert.equal(f.horizonMode, 'payday');
  assert.equal(f.nextPayDate, '2026-12-20');
  assert.equal(f.horizonDate, '2026-12-19');
  assert.equal(f.puedesGastar, 90000); // solo lo que vence antes de cobrar
  assert.equal(f.daysLeft, 9); // hoy incluido, hasta la víspera del cobro
  assert.equal(f.perDay, Math.trunc(90000 / 9));
  // Fecha ya pasada: rueda al mes siguiente, no se queda caducada.
  const f2 = M.forecast(st, '2026-12-21');
  assert.equal(f2.nextPayDate, '2027-01-20');
  // Ida y vuelta de copia conserva el ajuste; sin ajuste, defecto mes+7.
  const round = M.importBackup(M.exportBackup(st));
  assert.equal(round.settings.spendHorizon, 'payday');
  assert.equal(round.settings.nextPayDate, '2026-12-20');
  const plain = M.importBackup(JSON.stringify({ data: { accounts: st.accounts,
    movements: [], settings: {} } }));
  assert.equal(M.forecast(plain, '2026-12-31').horizonMode, 'month');
});

test('2.2 projectedBote: media de 90 días, el día 1 ya proyecta', () => {
  const st = M.emptyState(); st.onboarded = true;
  // 6 días de bote en diciembre, media 50 €; enero aún sin bote.
  for (const d of ['2026-12-02', '2026-12-05', '2026-12-09', '2026-12-14', '2026-12-19', '2026-12-27'])
    st.bote.push({ id: 'b' + d, date: d, amountCents: 5000, status: 'cobrado',
      historical: true, movementId: null, movementIds: [] });
  st.shifts.push({ id: 'p1', date: '2027-01-03', type: 'previsto', start: '09:00', end: '17:00' },
    { id: 'p2', date: '2027-01-04', type: 'previsto', start: '09:00', end: '17:00' });
  const f = M.forecast(st, '2027-01-01');
  assert.equal(f.projectedBote, 10000); // 2 turnos × 50 € de media de 90 días
  assert.equal(M.boteAveragePerDay(st, '2027-01-01'), 5000);
  // Menos de 5 días en 90: manda la media del mes en curso.
  const st2 = M.emptyState();
  st2.bote.push({ id: 'x', date: '2026-12-10', amountCents: 9000, status: 'cobrado',
    historical: true, movementId: null, movementIds: [] });
  st2.shifts.push({ id: 'p', date: '2026-12-20', type: 'previsto', start: '09:00', end: '17:00' });
  assert.equal(M.forecast(st2, '2026-12-11').projectedBote, 9000);
  // Sin histórico ni mes: 0, no se inventa.
  const st3 = M.emptyState();
  st3.shifts.push({ id: 'p', date: '2026-12-20', type: 'previsto', start: '09:00', end: '17:00' });
  assert.equal(M.forecast(st3, '2026-12-11').projectedBote, 0);
  assert.equal(M.boteAveragePerDay(st3, '2026-12-11'), 0);
  // Pendiente no cuenta para la media; boteIncome apagado, tampoco proyecta.
  const st4 = M.emptyState(); st4.settings.boteIncome = false;
  st4.bote.push({ id: 'y', date: '2026-12-10', amountCents: 9000, status: 'pendiente',
    movementId: null, movementIds: [] });
  st4.shifts.push({ id: 'p', date: '2026-12-20', type: 'previsto', start: '09:00', end: '17:00' });
  assert.equal(M.forecast(st4, '2026-12-11').projectedBote, 0);
});

test('2.3 saldo fijado: aviso sin cambiar el cálculo', () => {
  const st = M.emptyState();
  M.adjustAccount(st, 'banco', 100000, '2026-12-10');
  const warn = M.openingBalanceWarning(st,
    { accountId: 'banco', date: '2026-12-05', kind: 'gasto', amountCents: 5000 });
  assert.equal(warn.openingDate, '2026-12-10');
  assert.equal(warn.deltaCents, -5000);
  assert.match(warn.text, /ya incluía ese día/);
  assert.match(warn.text, /bajará 50,00/);
  // El mismo día del corte también avisa; después, no.
  assert.ok(M.openingBalanceWarning(st,
    { accountId: 'banco', date: '2026-12-10', kind: 'ingreso', amountCents: 5000 }));
  assert.equal(M.openingBalanceWarning(st,
    { accountId: 'banco', date: '2026-12-11', kind: 'gasto', amountCents: 5000 }), null);
  // El cálculo no cambia: apuntarlo baja el saldo, como hasta ahora.
  st.movements.push({ id: 'm', date: '2026-12-05', kind: 'gasto', amountCents: 5000,
    accountId: 'banco', category: 'Otros', note: '' });
  assert.equal(M.accountBalance(st, st.accounts.find(a => a.id === 'banco')), 95000);
});

test('2.4 omitir este mes: estado, pendientes, copia y desomitir', () => {
  const st = M.emptyState(); st.onboarded = true;
  M.adjustAccount(st, 'banco', 100000, '2026-12-01');
  st.recurring.push(rec({ createdAt: '2026-11-01', day: 20, amountCents: 13177, name: 'Dentista' }));
  assert.equal(M.recurringStatus(st, st.recurring[0], '2026-12', '2026-12-25'), 'vencido');
  M.skipRecurring(st, 'r1', '2026-12');
  assert.deepEqual(st.recurring[0].skippedPeriods, ['2026-12']);
  assert.equal(M.recurringStatus(st, st.recurring[0], '2026-12', '2026-12-25'), 'omitido');
  assert.ok(!M.pendingPayments(st, '2026-12-25').some(p => p.period === '2026-12'));
  assert.equal(M.allPaymentsForMonth(st, '2026-12', '2026-12-25')[0].status, 'omitido');
  assert.ok(!M.filterMovements(st, { period: '2026-12', pendingOnly: true, today: '2026-12-25' })
    .pending.some(p => p.period === '2026-12'));
  assert.equal(M.forecast(st, '2026-12-25').pendingCents, 13177); // noviembre sigue vencido
  // Enero sigue tocando: omitir un mes no apaga el pago.
  assert.equal(M.recurringStatus(st, st.recurring[0], '2027-01', '2026-12-25'), 'pendiente');
  // Copia ida y vuelta y normalize conservan skippedPeriods.
  const round = M.importBackup(M.exportBackup(st));
  assert.deepEqual(round.recurring[0].skippedPeriods, ['2026-12']);
  assert.equal(M.recurringStatus(round, round.recurring[0], '2026-12', '2026-12-25'), 'omitido');
  assert.deepEqual(M.normalizeState(JSON.parse(JSON.stringify(st))).recurring[0].skippedPeriods,
    ['2026-12']);
  // Apuntar un mes omitido lo desomite; omitir un mes apuntado se rechaza.
  M.payRecurring(st, 'r1', '2026-12');
  assert.deepEqual(st.recurring[0].skippedPeriods, []);
  assert.throws(() => M.skipRecurring(st, 'r1', '2026-12'), /ya está apuntado/);
  M.unpayRecurring(st, 'r1', '2026-12');
  M.skipRecurring(st, 'r1', '2026-12');
  M.unskipRecurring(st, 'r1', '2026-12');
  assert.equal(M.recurringStatus(st, st.recurring[0], '2026-12', '2026-12-25'), 'vencido');
  assert.deepEqual(M.assertInvariants(st), []);
});

test('2.5 closeDay en el modelo: turno, bote y gasto con origin', () => {
  const st = M.emptyState(); st.onboarded = true;
  // Movimiento manual con la misma nota: no es el gasto del cierre.
  st.movements.push({ id: 'manual', date: '2026-12-11', kind: 'gasto', amountCents: 999,
    accountId: 'efectivo', category: 'Otros', note: 'Gasto del día', link: null });
  const out = M.closeDay(st, { date: '2026-12-11', worked: true, start: '09:00', end: '17:00',
    boteCents: 4500, method: 'efectivo', expenseCents: 1200,
    expenseCategory: 'Comida', expenseAccountId: 'efectivo' });
  assert.equal(out.shift.type, 'trabajado');
  assert.equal(out.expenseMovement.origin, 'cierre-dia');
  assert.equal(st.movements.find(m => m.id === 'manual').amountCents, 999);
  assert.equal(M.accountBalance(st, M.cashAccount(st)), 4500 - 1200 - 999);
  // Cerrar otra vez actualiza el gasto del cierre, no el manual ni duplica.
  M.closeDay(st, { date: '2026-12-11', worked: true, start: '09:00', end: '17:00',
    boteCents: 4500, method: 'efectivo', expenseCents: 1500,
    expenseCategory: 'Comida', expenseAccountId: 'efectivo' });
  assert.equal(st.movements.filter(m => m.origin === 'cierre-dia').length, 1);
  assert.equal(st.movements.find(m => m.id === 'manual').amountCents, 999);
  // Vaciar el gasto borra solo el del cierre.
  M.closeDay(st, { date: '2026-12-11', worked: true, start: '09:00', end: '17:00',
    expenseCents: null, clearExpense: true });
  assert.equal(st.movements.filter(m => m.origin === 'cierre-dia').length, 0);
  assert.ok(st.movements.some(m => m.id === 'manual'));
  assert.deepEqual(M.assertInvariants(st), []);
  // origin sobrevive a la copia; al cargar, la nota antigua sin link se marca.
  M.closeDay(st, { date: '2026-12-12', worked: true, start: '09:00', end: '17:00',
    expenseCents: 700, expenseCategory: 'Otros', expenseAccountId: 'efectivo' });
  const round = M.importBackup(M.exportBackup(st));
  assert.equal(round.movements.find(m => m.date === '2026-12-12').origin, 'cierre-dia');
  const legacy = M.normalizeState({ onboarded: true,
    accounts: st.accounts, movements: [{ id: 'old', date: '2026-12-01', kind: 'gasto',
      amountCents: 500, accountId: 'efectivo', category: 'Otros',
      note: 'Gasto del día', link: null }], settings: {} });
  assert.equal(legacy.movements[0].origin, 'cierre-dia');
  // Sin trabajar y con bote no se cierra a la fuerza.
  assert.throws(() => M.closeDay(st, { date: '2026-12-13', worked: false, boteCents: 1000 }),
    /trabajado/);
});

test('2.6 bote aleatorio con semilla: invariantes y saldo esperado', () => {
  // PRNG con semilla fija: la misma secuencia en cada ejecución.
  const mulberry32 = seed => () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
  const dates = Array.from({ length: 20 }, (_, i) =>
    `2026-${String(1 + Math.floor(i / 4)).padStart(2, '0')}-${String(2 + (i % 4) * 6).padStart(2, '0')}`);
  let sequences = 0, ops = 0;
  for (let seq = 0; seq < 240; seq++) {
    const rnd = mulberry32(20261211 + seq);
    let st = M.emptyState(); st.onboarded = true;
    st.accounts[0].openingCents = 100000; st.accounts[0].confirmed = true;
    st.accounts[1].openingCents = 200000; st.accounts[1].confirmed = true;
    const opening = 300000;
    // Oráculo independiente: por fecha, importe y si tiene patas en cuentas.
    const oracle = new Map(); // date -> {amount, legs, historical, incomeOff, status}
    const expectedTotal = () => opening +
      [...oracle.values()].reduce((s, o) => s + (o.legs ? o.amount : 0), 0);
    for (let step = 0; step < 14; step++) {
      ops++;
      const roll = rnd();
      const date = dates[Math.floor(rnd() * dates.length)];
      if (roll < 0.55) { // upsertBote
        const amount = [0, 1000, 2550, 4500, 6000, 12345][Math.floor(rnd() * 6)];
        const status = rnd() < 0.25 ? 'pendiente' : 'cobrado';
        const historical = rnd() < 0.2;
        const method = ['efectivo', 'tarjeta', 'mixto'][Math.floor(rnd() * 3)];
        const prev = oracle.get(date);
        M.upsertBote(st, { date, amountCents: amount, status, method,
          cashCents: method === 'mixto' ? Math.floor(amount / 3) : null },
          { historical });
        let legs = false, hist = false, off = false;
        if (status === 'cobrado' && amount > 0) {
          if (prev?.legs) legs = true;
          else if (st.settings.boteIncome !== false &&
              (prev?.status === 'pendiente' || (!prev?.historical && !historical))) legs = true;
          else { hist = true;
            // Histórico importado nunca es incomeOff; un incomeOff editado
            // lo sigue siendo aunque la UI pase historical; nuevo con el
            // ajuste apagado nace incomeOff; nuevo histórico, no.
            off = prev?.historical && !prev?.incomeOff ? false
              : prev?.incomeOff ? true : !historical; }
        }
        if (status === 'cobrado' && amount === 0) { hist = !!prev?.historical; off = !!prev?.incomeOff; }
        oracle.set(date, { amount, legs, historical: hist, incomeOff: off, status });
      } else if (roll < 0.7) { // deleteBote
        M.deleteBote(st, date);
        oracle.delete(date);
      } else if (roll < 0.85) { // setBoteIncome
        const enabled = rnd() < 0.5;
        const apply = rnd() < 0.7;
        M.setBoteIncome(st, enabled, apply);
        if (apply && enabled)
          for (const o of oracle.values())
            if (o.status !== 'pendiente' && o.amount > 0 && o.incomeOff) {
              o.legs = true; o.incomeOff = false; o.historical = false; }
        if (apply && !enabled)
          for (const o of oracle.values())
            if (o.status !== 'pendiente' && o.amount > 0 && o.legs) {
              o.legs = false; o.incomeOff = true; o.historical = true; }
      } else { // exportar/importar: ni un céntimo se mueve
        const before = M.totalBalance(st);
        st = M.importBackup(M.exportBackup(st));
        assert.equal(M.totalBalance(st), before, `seq ${seq} paso ${step}: copia mueve dinero`);
      }
      assert.deepEqual(M.assertInvariants(st), [],
        `seq ${seq} paso ${step}: invariantes`);
      assert.equal(M.totalBalance(st), expectedTotal(),
        `seq ${seq} paso ${step}: saldo esperado`);
    }
    sequences++;
  }
  assert.ok(sequences >= 200 && ops >= 200 * 14);
});

test('2.1/2.4 UI: Hoy dice el horizonte, Ajustes lo ofrece y Finanzas omite', async () => {
  const { projectFileExists } = await import('./sources.mjs');
  const plano = projectFileExists('app.js');
  const imp = n => import(plano ? `../${n}` : `../js/${n}`);
  const { createViewHoy } = await imp('view-hoy.js');
  const { createViewFinanzas } = await imp('view-finanzas.js');
  const { createViewAjustes } = await imp('view-ajustes.js');
  const st = M.emptyState(); st.onboarded = true;
  M.adjustAccount(st, 'banco', 30000, '2026-12-31');
  st.recurring.push(rec());
  const ctx = { getState: () => st, save: () => true, render: () => {}, toast: () => {},
    openSheet: () => {}, closeSheet: () => {},
    field: (l, i) => `<div class="field"><label>${l}</label>${i}</div>`,
    header: t => `<header><h1>${t}</h1></header>`, holidayName: () => null,
    holidaysForYear: () => [], holidayYearsLoaded: () => [2026], vacMode: () => 'naturales',
    vacUsedCount: () => 0, today: () => '2026-12-31', clampPeriod: p => p,
    fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
    dias: n => `${n} días`, prefs: { calcOpen: true }, corrupt: {},
    safeGet: () => String(Date.now()), syncPill: () => '', syncStatusText: () => '',
    syncClient: { session: null }, getCatKind: () => 'gasto', readHistory: () => [],
    localHolidayEntries: () => [], categorySummaryRows: () => [],
    freqLabel: () => 'Cada mes', getFinMonth: () => '2027-01', getFinCatKind: () => 'gasto',
    monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
    swipeRow: (inner, actions) => inner + actions, getFinShow: () => 120,
    getFinView: () => 'pagos', getFinFiltersOpen: () => false,
    autoBackupInfo: () => ({ rows: [], warning: '' }), getSubView: () => 'dinero' }; // v195: en su subpantalla push
  const hoy = createViewHoy(ctx).renderHoy();
  // v214 (Adri): Hoy manda Patrimonio (300,00) y «Puedes gastar»
  // (−300,00, con su horizonte) vive en Finanzas; el extra del
  // horizonte ya no se pinta en Hoy.
  // v261: héroe = Puedes gastar (−300,00); total 300,00 secundario.
  assert.match(hoy, /Mi dinero[\s\S]*?home-spend-amount[^>]*>−300<span class=\"hero-cents\">,00/);
  assert.match(hoy, /Total 300,00/);
  assert.doesNotMatch(hoy, /Patrimonio total|Incluye 600,00/i);
  // v249 (P1-9): el banner es cifra de hoy, solo en el mes en curso;
  // en enero (mes visto futuro) no se enseña bajo su cabecera.
  assert.doesNotMatch(createViewFinanzas(ctx).renderFinanzas(), /spend-banner/);
  const finBanner = createViewFinanzas({ ...ctx, getFinMonth: () => '2026-12' }).renderFinanzas();
  assert.match(finBanner, /Puedes gastar[\s\S]*?−300,00/);
  const ajustes = createViewAjustes(ctx).renderAjustes();
  assert.match(ajustes, /Fin de mes \+ 7 días/);
  assert.match(ajustes, /Tu próximo cobro/);
  st.settings.spendHorizon = 'payday'; st.settings.nextPayDate = '2027-01-15';
  assert.match(createViewAjustes(ctx).renderAjustes(), /id="set-next-pay" value="2027-01-15"/);
  delete st.settings.spendHorizon; delete st.settings.nextPayDate;
  const fin = createViewFinanzas(ctx).renderFinanzas();
  assert.match(fin, /Omitir este mes/);
  M.skipRecurring(st, 'r1', '2027-01');
  const fin2 = createViewFinanzas(ctx).renderFinanzas();
  assert.match(fin2, /Omitidos este mes/);
  assert.match(fin2, /Volver a contar/);
});
