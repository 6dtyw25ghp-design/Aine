// v249 · Tanda P1 (6-12) de la auditoría externa sobre v246.
// Conductual: vistas pintadas, búsqueda con hoja falsa, modelo puro e
// importador CSV. Sin tocar Supabase real.
import { mock } from 'node:test';
// Madrugada del 12 con cambio de día a las 4: la fecha efectiva es el 11.
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 12, 2, 0) });
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const M = await import('../model.js');
const I = await import('../import-csv.js');
const { createViewHoy } = await import('../view-hoy.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const { createViewAjustes } = await import('../view-ajustes.js');
const { createSheetsMisc } = await import('../sheets-misc.js');
const { homeModel } = await import('../home-model.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-11'; // fecha efectiva (natural: 2026-12-12 02:00)
const header = (t, o = {}) => `<header><p>${o.dateLine || ''}</p><h1>${t}</h1></header>`;
const fmtSignedEUR = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.settings.dayCutoffHour = 4;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-10-01'; a.openingCents = 100000; });
  return st;
}
const hoyHtml = st => createViewHoy({ getState: () => st, save: () => true, render: () => {},
  toast: () => {}, openSheet: () => {}, closeSheet: () => {}, header, holidayName: () => null,
  today: () => TODAY, fmtSignedEUR, prefs: {}, corrupt: {}, safeGet: () => String(Date.now()),
  setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
  syncClient: { session: null }, swipeRow: i => i, syncAlertState: () => ({}) }).renderHoy();
const finanzasHtml = (st, finMonth) => createViewFinanzas({ getState: () => st, header,
  categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
  freqLabel: () => 'Cada mes', today: () => TODAY, fmtSignedEUR,
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`, getFinMonth: () => finMonth,
  getFinCatKind: () => 'gasto', monthNav: () => '',
  getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false,
  getChartSel: () => null }).renderFinanzas();
const alquiler = (extra = {}) => ({ id: 'r-alq', name: 'Alquiler', day: 1, amountCents: 60000,
  kind: 'gasto', accountId: 'banco', category: 'Casa', everyMonths: 1,
  createdAt: '2026-10-01', paidPeriods: {}, ...extra });

test('v249 P1-6 · buscar una categoría lleva a Finanzas → categorías, con su tipo', () => {
  const st = seed();
  const calls = [];
  let sheetCb = null;
  const misc = createSheetsMisc({ getState: () => st, setState: () => {}, save: () => true,
    render: () => calls.push(['render']), toast: () => {}, snapshot: () => {}, pushUndo: () => {},
    dispatch: () => true, markImportedState: () => {}, accountOptions: () => '',
    categoryOptions: () => '', openSheet: (html, cb) => { sheetCb = cb; },
    closeSheet: () => {}, chainSheet: fn => fn(), holidayName: () => null,
    freqLabel: () => '', today: () => TODAY, dias: n => `${n}`, corrupt: {},
    safeGet: () => null, saveAutoBackup: () => {}, getAutoBackups: async () => [],
    getTab: () => 'hoy', setTab: (...a) => calls.push(['setTab', ...a]),
    setCalMonth: () => {}, setCatKind: k => calls.push(['setCatKind', k]),
    setSkipTypedOnce: () => {}, openHoraAdjust: () => {}, openBoteSheet: () => {},
    openShiftSheet: () => {}, openCloseDay: () => {}, openDaySheet: () => {},
    openTransferSheet: () => {}, openMovementSheet: () => {},
    openRecurringSheet: () => {}, openScheduledSheet: () => {} });
  misc.openSearch();
  const input = { value: 'nomina' };
  const status = { textContent: '' };
  const results = { innerHTML: '', querySelector: () => null, _btns: null, _html: null,
    querySelectorAll(sel) {
      if (sel !== '[data-go]') return [];
      if (this._html === this.innerHTML) return this._btns;
      this._html = this.innerHTML;
      return this._btns = [...this.innerHTML.matchAll(/<button class="row" data-go="([^"]+)"([^>]*)>/g)]
        .map(m => {
          const dataset = { go: m[1] };
          for (const a of m[2].matchAll(/data-(\w+)="([^"]*)"/g)) dataset[a[1]] = a[2];
          return { dataset, onclick: null };
        });
    } };
  const sheet = { querySelector: sel =>
    sel === '#q' ? input : sel === '#q-status' ? status : results };
  sheetCb(sheet);
  input.oninput();
  const catBtn = results.querySelectorAll('[data-go]')
    .find(b => results.innerHTML.includes('Nómina'));
  // El botón de categoría es el único resultado: pulsarlo navega.
  const buttons = results.querySelectorAll('[data-go]');
  assert.equal(buttons.length, 1, results.innerHTML);
  buttons[0].onclick();
  assert.ok(catBtn);
  assert.deepEqual(calls.filter(c => c[0] !== 'render'),
    [['setCatKind', 'ingreso'], ['setTab', 'finanzas', 'fin-categorias']]);
});

test('v249 P1-7 · privacidad: borrar la cuenta se hace en la app, no pidiendo al administrador', () => {
  const st = seed();
  const html = createViewAjustes({ getState: () => st, prefs: {}, header,
    vacMode: () => 'naturales', today: () => TODAY, dias: n => `${n} días`,
    corrupt: {}, safeGet: () => null, syncStatusText: () => '',
    syncClient: { session: null }, localHolidayEntries: () => [],
    readHistory: () => [], readErrorLog: () => [], gesturesOff: () => false,
    autoBackupInfo: () => ({ rows: [], warning: '' }), e2eState: () => 'off',
    ledgerObservationText: () => '', hasLegacyCopy: () => false,
    getSubView: () => 'datos' }).renderAjustes();
  assert.match(html, /Privacidad, en claro/);
  assert.doesNotMatch(html, /pide a quien administra el proyecto que la borre/);
  assert.match(html, /«Borrar mi cuenta»/);
});

test('v249 P1-8 · un solo nombre: «Puedes gastar» en Hoy y en Finanzas', () => {
  const st = seed();
  const hoy = hoyHtml(st);
  assert.match(hoy, /home-spend-label" aria-hidden="true">Puedes gastar /); // v302 UI6
  assert.doesNotMatch(hoy, /Puedo gastar/);
  const fin = finanzasHtml(st, '2026-12');
  assert.match(fin, /spend-kicker">Puedes gastar</);
  assert.doesNotMatch(fin, /Puedo gastar/);
});

test('v249 P1-9 · Finanzas en un mes pasado no enseña cifras de hoy', () => {
  const st = seed();
  st.recurring.push(alquiler());
  st.scheduled.push({ id: 's1', name: 'Taller', date: '2026-12-31', amountCents: 12113,
    kind: 'gasto', accountId: 'banco', category: 'Transporte', paidMovementId: null });
  st.movements.push({ id: 'm-nov', date: '2026-11-15', kind: 'gasto', amountCents: 4230,
    accountId: 'banco', category: 'Comida', note: 'Mercado noviembre', link: null });
  const past = finanzasHtml(st, '2026-11');
  // Fuera lo de hoy: banner, cuentas con saldo actual, vencidos de
  // cualquier mes y cuotas pendientes actuales.
  assert.doesNotMatch(past, /spend-banner|Puedes gastar|account-row/);
  assert.doesNotMatch(past, /overdue-fold|Todas las cuotas pendientes/);
  // Dentro lo del mes visto: resumen, su pago pendiente y movimientos.
  assert.match(past, /Balance de noviembre/); // v258 hero
  assert.match(past, /Alquiler/);
  assert.match(past, /Mercado noviembre/);
  assert.match(past, /Por categoría · Noviembre/);
  // En el mes en curso todo eso sigue en su sitio.
  const cur = finanzasHtml(st, '2026-12');
  assert.match(cur, /spend-banner/);
  assert.match(cur, /Puedes gastar/);
  assert.match(cur, /overdue-fold/);
  assert.match(cur, /Pagos con fecha exacta sin apuntar, incl\. vencidos y futuros \(1\)/);
});

test('v249 P1-10 · vencidos: el recuento cuenta lo mismo que la suma (gastos)', () => {
  const st = seed();
  st.recurring.push(alquiler({ paidPeriods: { '2026-10': 'm-oct', '2026-11': 'm-nov' } }),
    { id: 'r-nom', name: 'Nómina esperada', day: 5, amountCents: 145000, kind: 'ingreso',
      accountId: 'banco', category: 'Nómina', everyMonths: 1,
      createdAt: '2026-12-01', paidPeriods: {} });
  // Alquiler de diciembre vencido (600 €) + ingreso vencido: 1 y 600 €.
  const hm = homeModel(st, new Date(2026, 11, 11, 10, 0), {});
  assert.equal(hm.coming.overdueCount, 1);
  assert.equal(hm.coming.overdueCents, 60000);
  const hoy = hoyHtml(st);
  assert.match(hoy, /1 vencido · 600,00/);
  assert.doesNotMatch(hoy, /2 vencidos/);
  const fin = finanzasHtml(st, '2026-12');
  assert.match(fin, /Vencidos<span class="fold-count">1 vencido · 600,00/);
  // El ingreso vencido sigue listado dentro, solo no infla el recuento.
  assert.match(fin, /Nómina esperada/);
});

test('v249 P1-11 · CSV: el alquiler importado se enlaza a su pago y deja de vencer', () => {
  const st = seed();
  st.recurring.push(alquiler());
  const rows = I.parseCsv('Fecha;Concepto;Importe\n02/12/2026;ALQUILER PISO;-600,00');
  const { items } = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
  assert.equal(items.length, 1);
  assert.equal(items[0].payCandidates?.length, 1, 'un candidato: el alquiler de diciembre');
  assert.equal(items[0].category, 'Casa', 'la categoría vista es la del pago');
  assert.deepEqual(items[0].payLink,
    { type: 'recurring', id: 'r-alq', period: '2026-12' },
    'sugerido en revisión, visible y desmarcable');
  const before = M.forecast(st, TODAY);
  I.applyImport(st, items, 'banco');
  assert.equal(st.movements.length, 1, 'un solo movimiento, sin duplicar');
  assert.deepEqual(st.movements[0].link,
    { type: 'recurring', id: 'r-alq', period: '2026-12' });
  assert.equal(st.recurring[0].paidPeriods['2026-12'], st.movements[0].id);
  assert.ok(!M.pendingPayments(st, TODAY).some(p => p.id === 'r-alq' && p.period === '2026-12'),
    'ya no sigue vencido');
  // La previsión ya no lo descuenta otra vez: baja solo el movimiento.
  const after = M.forecast(st, TODAY);
  assert.equal(after.puedesGastar, before.puedesGastar);
  assert.deepEqual(M.assertInvariants(st), []);
});

test('v249 P1-11 · CSV ambiguo: varios candidatos, ninguno enlazado hasta elegir', () => {
  const st = seed();
  st.scheduled.push(
    { id: 's-a', name: 'Taller', date: '2026-12-10', amountCents: 12113, kind: 'gasto',
      accountId: 'banco', category: 'Transporte', paidMovementId: null },
    { id: 's-b', name: 'Seguro', date: '2026-12-10', amountCents: 12113, kind: 'gasto',
      accountId: 'banco', category: 'Casa', paidMovementId: null });
  const rows = I.parseCsv('Fecha;Concepto;Importe\n10/12/2026;CARGO;-121,13');
  const { items } = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
  assert.equal(items[0].payCandidates?.length, 2);
  assert.equal(items[0].payLink, null, 'ambiguo: no se enlaza en silencio');
  // La persona elige en revisión y entonces sí se enlaza ese.
  items[0].payLink = { type: 'scheduled', id: 's-b' };
  I.applyImport(st, items, 'banco');
  assert.equal(st.scheduled[1].paidMovementId, st.movements[0].id);
  assert.equal(st.scheduled[0].paidMovementId, null);
  assert.deepEqual(st.movements[0].link, { type: 'scheduled', id: 's-b' });
});

test('v249 P1-11 · CSV sin casar: importe distinto, fecha lejana u otra cuenta no sugieren', () => {
  const mk = (csv, accountId = 'banco') => {
    const st = seed(); st.recurring.push(alquiler());
    const rows = I.parseCsv(csv);
    return I.prepareImport(rows, I.guessMapping(rows).mapping, st, accountId).items[0];
  };
  assert.equal(mk('Fecha;Concepto;Importe\n02/12/2026;ALQUILER;-599,00').payCandidates?.length || 0, 0);
  assert.equal(mk('Fecha;Concepto;Importe\n20/12/2026;ALQUILER;-600,00').payCandidates?.length || 0, 0,
    '19 días tras el vencimiento ya no es fecha cercana');
  assert.equal(mk('Fecha;Concepto;Importe\n02/12/2026;ALQUILER;-600,00', 'efectivo')
    .payCandidates?.length || 0, 0, 'el pago sale de Banco, no de Efectivo');
  // Ya apuntado ese periodo: nada que enlazar.
  const st = seed();
  st.recurring.push(alquiler({ paidPeriods: { '2026-12': 'm-x' } }));
  st.movements.push({ id: 'm-x', date: '2026-12-01', kind: 'gasto', amountCents: 60000,
    accountId: 'banco', category: 'Casa', note: 'Alquiler',
    link: { type: 'recurring', id: 'r-alq', period: '2026-12' } });
  const rows = I.parseCsv('Fecha;Concepto;Importe\n02/12/2026;OTRO CARGO;-600,00');
  const it = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco').items[0];
  assert.equal(it.payCandidates?.length || 0, 0);
});

test('v249 P1-11 · revisión CSV: la sugerencia se ve y se puede quitar', async () => {
  const st = seed();
  st.recurring.push(alquiler());
  let sheetCb = null, dispatched = null;
  const misc = createSheetsMisc({ getState: () => st, setState: () => {}, save: () => true,
    render: () => {}, toast: () => {}, snapshot: () => {}, pushUndo: () => {},
    dispatch: o => { dispatched = o; o.mutate(); return true; },
    markImportedState: () => {}, accountOptions: sel => `<option value="banco" selected>Banco</option>`,
    categoryOptions: sel => `<option selected>${sel}</option>`,
    openSheet: (html, cb) => { sheetCb = cb; }, closeSheet: () => {},
    chainSheet: fn => fn(), holidayName: () => null, freqLabel: () => '',
    today: () => TODAY, dias: n => `${n}`, corrupt: {}, safeGet: () => null,
    saveAutoBackup: () => {}, getAutoBackups: async () => [], getTab: () => 'ajustes',
    setTab: () => {}, setCalMonth: () => {}, setCatKind: () => {},
    setSkipTypedOnce: () => {}, openHoraAdjust: () => {}, openBoteSheet: () => {},
    openShiftSheet: () => {}, openCloseDay: () => {}, openDaySheet: () => {},
    openTransferSheet: () => {}, openMovementSheet: () => {},
    openRecurringSheet: () => {}, openScheduledSheet: () => {} });
  const text = 'Fecha;Concepto;Importe\n02/12/2026;ALQUILER PISO;-600,00';
  misc.importCsvFromFile({ size: text.length,
    arrayBuffer: async () => new TextEncoder().encode(text).buffer });
  await new Promise(r => setTimeout(r, 10));
  assert.ok(sheetCb, 'la hoja de revisión se abre');
  const els = new Map();
  const el = sel => {
    if (!els.has(sel)) els.set(sel, { hidden: false, innerHTML: '', textContent: '',
      disabled: false, closest: () => null });
    return els.get(sel);
  };
  const listeners = {};
  const sheet = { querySelector: el,
    addEventListener: (type, fn) => { listeners[type] = fn; } };
  sheetCb(sheet);
  const list = el('#csv-list').innerHTML;
  assert.match(list, /Este es tu pago Alquiler/);
  assert.match(list, /data-csv-pay="0"/);
  assert.match(list, /<option value="recurring:r-alq:2026-12" selected>/,
    'sugerido y marcado en revisión');
  // Quitar el enlace en revisión: entra como movimiento suelto.
  listeners.change({ target: { dataset: { csvPay: '0' }, value: '' } });
  listeners.click({ target: { closest: () => ({ id: 'csv-go' }) } });
  assert.ok(dispatched, 'importa al pulsar');
  assert.equal(st.movements.length, 1);
  assert.equal(st.movements[0].link, null);
  assert.deepEqual(st.recurring[0].paidPeriods, {});
});

test('v249 P1-12 · fecha efectiva: comparación y ajuste de cuenta usan el día efectivo', () => {
  const st = seed(); // dayCutoffHour 4; ahora 2026-12-12 02:00 → efectivo 11
  st.bote.push(
    { id: 'b1', date: '2026-11-11', amountCents: 10000, status: 'cobrado', method: 'efectivo' },
    { id: 'b2', date: '2026-12-11', amountCents: 15000, status: 'cobrado', method: 'efectivo' },
    { id: 'b3', date: '2026-12-12', amountCents: 99000, status: 'cobrado', method: 'efectivo' });
  const cmp = M.sameSpanComparison(st);
  assert.equal(cmp.day, 11, 'mismo tramo hasta el día efectivo, no el natural');
  assert.equal(cmp.cur.totalCents, 15000);
  M.adjustAccount(st, 'banco', 123456);
  assert.equal(st.accounts.find(a => a.id === 'banco').openingDate, '2026-12-11',
    'el saldo se fija a fecha efectiva');
});

test('v249 · versión y caché aine-v280', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v313'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v313'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v313$/m);
});
