// v282 · duplicados anotados en la revisión v280: cada cosa una vez,
// sin cambiar cifras/fórmulas/sync/formato. Test en rojo primero.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import { createViewHoy } from '../view-hoy.js';
import { createViewFinanzas } from '../view-finanzas.js';
const withFolds = v => v.renderFinanzas() + (v.renderInformes?.() || '') + ['ingresos-mes','mes-a-mes','chart','categorias'].map(k => v.renderFinanzasFold(k)).join(''); // v293: plegables perezosos, como al abrirlos

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const seed = () => { const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; a.openingCents = 100000; });
  return st; };
const signed = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);
const hoy = st => createViewHoy({
  getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
  header: t => `<h1>${t}</h1>`, holidayName: () => null, today: () => '2026-12-26',
  fmtSignedEUR: signed, prefs: {}, corrupt: {}, safeGet: () => null, setTab: () => {},
  setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
  syncClient: { session: null }, swipeRow: i => i, syncAlertState: () => ({}),
  save: () => true, toast: () => {},
}).renderHoy();
const finanzas = (st, filter = {}) => withFolds(createViewFinanzas({
  getState: () => st, header: t => `<h1>${t}</h1>`,
  categorySummaryRows: (period, kind) => M.categorySummary(st, period, kind),
  freqLabel: r => r.everyMonths > 1 ? `Cada ${r.everyMonths} meses` : `Día ${r.day} de cada mes`,
  today: () => '2026-12-26', fmtSignedEUR: signed, dias: n => `${n} días`,
  getFinMonth: () => filter.month || '2026-12', getFinCatKind: () => 'gasto',
  monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes',
    pendingOnly: false, ...filter }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null,
}));
const count = (html, re) => (html.match(re) || []).length;

test('v282 Hoy · vencidos una sola vez como resumen: píldora sí, cabecera no', () => {
  const st = seed();
  st.recurring.push({ id: 'r1', name: 'Coche', amountCents: 32735, day: 5, kind: 'gasto',
    accountId: 'banco', category: 'Transporte', startPeriod: '2026-12', anchorPeriod: '2026-12', createdAt: '2026-12-01', paidPeriods: { '2026-11': 'm-nov' }, skippedPeriods: {} });
  const html = hoy(st);
  assert.equal(count(html, /1 vencido · 327,35/g), 1, 'un solo resumen de vencidos');
  assert.match(html, /overdue-pill/, 'la píldora accionable se queda');
  assert.doesNotMatch(html, /overdue-summary/, 'la cabecera de Lo que viene no repite');
  assert.match(html, /Coche/, 'la fila accionable se queda');
});

test('v282 Finanzas · pago fijo representado no se repite en Con fecha fija', () => {
  const st = seed();
  st.recurring.push(
    { id: 'r1', name: 'Coche', amountCents: 32735, day: 5, kind: 'gasto', accountId: 'banco',
      category: 'Transporte', startPeriod: '2026-12', anchorPeriod: '2026-12', createdAt: '2026-12-01', paidPeriods: { '2026-11': 'm-nov' }, skippedPeriods: {} },
    { id: 'r2', name: 'Seguro anual', amountCents: 20000, day: 10, kind: 'gasto', accountId: 'banco',
      category: 'Otros', startPeriod: '2026-06', anchorPeriod: '2026-06', everyMonths: 12, paidPeriods: {}, skippedPeriods: {} });
  const html = finanzas(st);
  assert.equal(count(html, />Coche</g), 1, 'Coche una vez en Pagos');
  assert.match(html, /Seguro anual/, 'el no representado este mes sigue accesible');
  assert.match(html, /Otros pagos fijos/, 'la sección dice lo que es');
});

test('v282 Finanzas · resumen sin totales repetidos y % neto registrado', () => {
  const st = seed();
  st.movements.push(
    { id: 'm1', date: '2026-12-05', kind: 'ingreso', amountCents: 145000, accountId: 'banco', category: 'Nómina', note: 'Nómina' },
    { id: 'm2', date: '2026-12-06', kind: 'gasto', amountCents: 50000, accountId: 'banco', category: 'Otros', note: 'Gasto' });
  const html = finanzas(st);
  assert.doesNotMatch(html, /Porcentaje ahorrado/, 'no se llama ahorrado');
  assert.match(html, /% neto registrado/, 'se nombra lo que es');
  assert.doesNotMatch(html, /Total ingresos 2026/, 'el tile Ingresos ya es el total');
  assert.doesNotMatch(html, /Neto registrado del mes/, 'el hero ya da el balance');
  assert.equal(count(html, /Neto 950,00/g), 0, 'Mes a mes no repite el neto en el detalle');
});

test('v282 Finanzas · barra de categorías con escala etiquetada', () => {
  const st = seed();
  st.movements.push(
    { id: 'm1', date: '2026-12-06', kind: 'gasto', amountCents: 7500, accountId: 'banco', category: 'Comida', note: 'Super' },
    { id: 'm2', date: '2026-12-07', kind: 'gasto', amountCents: 2500, accountId: 'banco', category: 'Transporte', note: 'Bus' });
  const html = finanzas(st);
  assert.match(html, /75 % del gasto/, 'cuota sobre el total en la fila');
  assert.match(html, /25 % del gasto/);
  assert.match(html, /comparada con la categoría mayor/, 'leyenda de escala');
  assert.match(html, /cat-bar" aria-hidden="true"/, 'barra decorativa para lector');
});

test('v282 Finanzas · vacíos de Movimientos correctos por filtro', () => {
  const st = seed();
  const soloPend = finanzas(st, { pendingOnly: true });
  assert.match(soloPend, /Nada pendiente en diciembre/);
  assert.match(soloPend, /data-action="fin-pending"[^>]*>Ver movimientos|Ver movimientos/);
  const conFiltro = finanzas(st, { category: 'Comida' });
  assert.match(conFiltro, /Sin movimientos con esos filtros/);
  assert.match(conFiltro, /data-action="fin-clear-filters"[^>]*>Quitar filtros/);
  const todo = finanzas(st, { range: 'todo' });
  assert.match(todo, /Sin movimientos todavía/);
  assert.doesNotMatch(todo, /Este mes está en blanco/);
  const pasado = finanzas(st, { month: '2026-11' });
  assert.match(pasado, /Sin movimientos en noviembre/);
});

test('v282 Ajustes · Municipio fuera: no hacía nada visible', () => {
  assert.doesNotMatch(src('view-ajustes.js'), /set-municipality/);
});

test('v282 cuenta · un solo guardar coherente en la hoja', () => {
  const s = src('sheets-dinero.js');
  const sheet = s.slice(s.indexOf('function openAdjustSheet'), s.indexOf('function openCategoryMenu'));
  assert.equal(count(sheet, /id="a-save"|id="a-rename"/g), 1, 'un solo botón guardar');
  assert.match(sheet, /Guardar cuenta/);
});

test('v282 Añadir · cambiar a Transferencia y volver conserva lo tecleado', () => {
  const s = src('sheets-dinero.js');
  assert.match(s, /openTransferSheet\(draft|openTransferSheet\(\{/);
  assert.match(s, /openMovementSheet\(null, b\.dataset\.kind, draft|openMovementSheet\(null, [^)]*draft/);
  assert.match(s, /initialCents: draft\?\.cents|initialCents: existing \? m\.amountCents : draft/);
});

test('v282 búsqueda · el mismo bote no sale tres veces', () => {
  const s = src('sheets-misc.js');
  assert.match(s, /!M\.isBoteMovement\(m\)/, 'movimientos de bote fuera de Movimientos');
  assert.match(s, /boteDates|botes\.some/, 'días con bote ya en el grupo Bote no se repiten');
});

test('v282 toast instalar · info, no check verde de guardado', () => {
  assert.match(src('app.js'), /Añadir a pantalla de inicio[\s\S]{0,200}kind: 'info'/);
});
