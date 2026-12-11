// Seed construido DESDE el modelo (Fase 4 v9): nada de JSON a mano que
// pueda divergir de emptyState/upsertBote/payRecurring. Lo usan los tests
// de comportamiento (fase4-v9), la suite E2E (tests/e2e/) y el generador
// de la vista previa (fuera del paquete). Recibe el módulo model.js ya
// importado para valer igual en aine-plano (../model.js) y en argent-pwa
// (../js/model.js) sin depender de la disposición.

// Seed vivo relativo a `today`: bote cobrado y pendiente, turno previsto,
// pago vencido con fecha exacta, pago fijo y movimientos del mes. Sirve
// para Hoy/Finanzas/Calendario y para los flujos E2E (cerrar día, pagar
// vencido, importes) cualquier día del año.
export function buildSeed(M, today = M.todayStr()) {
  const d = n => M.addDays(today, n);
  const st = M.emptyState();
  st.onboarded = true;
  st.settings.municipality = 'Benidorm';
  st.settings.budgets = { gasto: { Comida: 30000, Ocio: 10000 }, ingreso: {} };
  // Saldos fijados hace 10 días: lo apuntado después suma/resta encima.
  M.adjustAccount(st, 'efectivo', 20000, d(-10));
  M.adjustAccount(st, 'banco', 111515, d(-10));
  st.movements.push(
    { id: 'seed-m1', date: d(-9), kind: 'ingreso', category: 'Nómina', accountId: 'banco', amountCents: 145000, note: 'Nómina', link: null },
    { id: 'seed-m2', date: d(-8), kind: 'gasto', category: 'Comida', accountId: 'banco', amountCents: 4230, note: 'Mercado', link: null },
    { id: 'seed-m3', date: d(-2), kind: 'gasto', category: 'Transporte', accountId: 'banco', amountCents: 3000, note: 'Gasolina', link: null },
  );
  const shift = (date, type, start = null, end = null) =>
    st.shifts.push({ id: `seed-sh-${date}`, date, type, start, end, note: '', auto: false });
  shift(d(-3), 'libre');
  shift(d(-1), 'trabajado', '09:00', '17:00');
  shift(d(1), 'previsto', '09:00', '17:00');
  shift(d(2), 'previsto', '09:00', '17:00');
  shift(d(20), 'vacaciones');
  // Bote cobrado ayer (con patas en Efectivo) y pendiente de anteayer.
  M.upsertBote(st, { date: d(-1), amountCents: 5860, status: 'cobrado', method: 'efectivo' });
  M.upsertBote(st, { date: d(-4), amountCents: 0, status: 'pendiente', method: 'efectivo' });
  // Pago con fecha exacta vencido ayer: el flujo «pagar vencido» del E2E.
  st.scheduled.push({ id: 'seed-vencido', name: 'Taller', date: d(-1), amountCents: 12113,
    kind: 'gasto', accountId: 'banco', category: 'Transporte', paidMovementId: null });
  st.scheduled.push({ id: 'seed-futuro', name: 'Dentista', date: d(9), amountCents: 13177,
    kind: 'gasto', accountId: 'banco', category: 'Salud', paidMovementId: null });
  // Pago fijo mensual (día 5) sin apuntar este mes.
  st.recurring.push({ id: 'seed-coche', name: 'Coche', kind: 'gasto', amountCents: 32735, day: 5,
    accountId: 'banco', category: 'Transporte', everyMonths: 1, createdAt: d(-20), paidPeriods: {} });
  st.hora.push({ id: 'seed-hora-1', date: d(-5), minutes: -60, note: 'Debe una hora' });
  return st;
}

// Seed fijo de la vista previa (diciembre de 2026, los mismos datos que la
// preview anterior a la v9 para comparar antes/después en igualdad):
// Banco 1.115,15 € fijado, Efectivo 0,00 sin fijar, bote histórico
// 210,60 € sin patas y Coche de diciembre ya apuntado sin descuadrar.
export function buildPreviewSeed(M) {
  const st = M.emptyState();
  st.onboarded = true;
  st.settings.vacationDays = 49;
  st.settings.municipality = 'Benidorm';
  const shift = (date, type, start = null, end = null) =>
    st.shifts.push({ id: `seed-sh-${date}`, date, type, start, end, note: '', auto: false });
  shift('2026-12-03', 'libre'); shift('2026-12-04', 'libre');
  shift('2026-12-07', 'trabajado', '09:00', '17:00');
  shift('2026-12-08', 'trabajado', '09:00', '17:00');
  shift('2026-12-09', 'libre'); shift('2026-12-10', 'libre'); shift('2026-12-11', 'libre');
  shift('2026-12-12', 'previsto', '09:00', '17:00');
  shift('2026-12-13', 'previsto', '09:00', '17:00');
  for (const [date, cents] of [['2026-12-01', 4120], ['2026-12-02', 4050],
      ['2026-12-05', 2500], ['2026-12-06', 4500], ['2026-12-07', 5890]])
    M.upsertBote(st, { date, amountCents: cents, status: 'cobrado', method: 'efectivo' }, { historical: true });
  const coche = { id: 'seed-coche', name: 'Coche', kind: 'gasto', amountCents: 32735, day: 5,
    accountId: 'banco', category: 'Transporte', everyMonths: 1, createdAt: '2026-12-10', paidPeriods: {} };
  st.recurring.push(coche);
  M.payRecurring(st, coche.id, '2026-12');
  M.adjustAccount(st, 'banco', 111515, '2026-12-10');
  return st;
}
