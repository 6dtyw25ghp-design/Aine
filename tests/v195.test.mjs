// Fase 3 de la auditoría v192 (aine-v195): diseño y estructura.
// Comportamiento pintando las vistas reales; CSS solo para medidas que
// no tienen superficie sin DOM (la medida real vive en capturas/E2E).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import { createViewAjustes } from '../view-ajustes.js';
import { createViewCalendario } from '../view-calendario.js';
import { createViewFinanzas } from '../view-finanzas.js';
import { createViewHoy } from '../view-hoy.js';
import { homeModel } from '../home-model.js';
import { icon } from '../util.js';
const withFolds = v => v.renderFinanzas() + (v.renderInformes?.() || '') + ['ingresos-mes','mes-a-mes','chart','categorias'].map(k => v.renderFinanzasFold(k)).join(''); // v293: plegables perezosos, como al abrirlos

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const ios = read('ios.css');
const styles = read('styles.css');
const TODAY = '2026-12-11';
const header = (title, opts = {}) =>
  `<header><p>${opts.dateLine || ''}</p><h1>${title}</h1></header>`;
function seed() {
  const st = M.emptyState();
  st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; });
  return st;
}
const base = (st, subView = null) => ({
  getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
  field: (l, i) => `<div>${l}${i}</div>`, header,
  holidaysForYear: () => [['2026-12-25', 'Navidad']], holidayName: () => null,
  vacMode: () => 'naturales', vacUsedCount: () => 0,
  today: () => TODAY, clampPeriod: p => p,
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`,
  getCalMonth: () => '2026-12', setCalMonth: () => {}, getHoraShow: () => 8,
  getChartSel: () => null, setMonthSlide: () => {},
  shiftPeriod: (p, d) => d > 0 ? M.nextPeriod(p) : M.prevPeriod(p),
  dayCell: d => `<button class="day">${Number(d.slice(8))}</button>`,
  prefs: {}, corrupt: {}, safeGet: () => null,
  syncStatusText: () => '', syncClient: { session: null },
  localHolidayEntries: () => [], readHistory: () => [], readErrorLog: () => [],
  getSubView: () => subView,
});
const hoyHtml = st => createViewHoy({ ...base(st), save: () => true, toast: () => {},
  fmtSignedEUR: (c, sg) => c ? `${sg}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {},
  openDaySheet: () => {}, swipeRow: inner => inner, syncAlertState: () => ({}) }).renderHoy();
const calHtml = (st, sub = null) => { const v = createViewCalendario(base(st, sub)); return v.renderCalendario() + v.renderYearSummary(); }; // v293: resumen perezoso
const finanzasHtml = st => withFolds(createViewFinanzas({ ...base(st),
  categorySummaryRows: () => [], freqLabel: () => 'Día 5 de cada mes',
  fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
  monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: inner => inner, getFinShow: () => 120,
  getFinFiltersOpen: () => false }));
const ajustesHtml = (st, sub = null) => createViewAjustes(base(st, sub)).renderAjustes();

test('v195 · Hoy: cálculo próximos 7 días sin vencidos (sin tile desde v220)', () => {
  const st = seed();
  // Un vencido de gasto y uno dentro de los próximos 7 días: la cifra
  // de siempre solo suma el segundo (decisión documentada, sin tocar
  // el cálculo) y la etiqueta lo dice.
  st.scheduled = [
    { id: 'v1', name: 'Vencido', date: '2026-11-27', amountCents: 5000, kind: 'gasto' },
    { id: 'p1', name: 'Próximo', date: '2026-12-15', amountCents: 3000, kind: 'gasto' },
  ];
  const hm = homeModel(st, new Date('2026-12-11T12:00:00'));
  // Hoy pinta con la fecha real: mismos importes relativos a hoy.
  const real = M.todayStr();
  st.scheduled = [
    { id: 'v1', name: 'Vencido', date: M.addDays(real, -14), amountCents: 5000, kind: 'gasto' },
    { id: 'p1', name: 'Próximo', date: M.addDays(real, 4), amountCents: 3000, kind: 'gasto' },
  ];
  assert.equal(hm.tiles.next7.cents, 3000, 'el cálculo no cambia: sin vencidos');
  const html = hoyHtml(st);
  assert.doesNotMatch(html, /Próx\. 7 días|home-tiles/); // v220: tarjeta fuera, cálculo intacto
  // v196: medida real en el E2E «geometría v180-v195».
});

test('v195 · Hoy: menos aire bajo el hero, «Cerrar el día» elevado y vencido con ancho', () => {
  const st = seed();
  const real = M.todayStr();
  st.shifts = [{ id: 's1', date: real, type: 'previsto', start: '00:00', end: '00:01' }];
  st.scheduled = [{ id: 'v1', name: 'Taller', date: M.addDays(real, -14), amountCents: 12113, kind: 'gasto' }];
  const html = hoyHtml(st);
  // v261: la franja del día va tras Mi dinero y antes de Este mes;
  // elevada, Cerrar el día queda alto y los vencidos nunca debajo.
  assert.ok(html.indexOf('Cerrar el día') < html.indexOf('Este mes'));
  assert.ok(html.indexOf('Cerrar el día') < html.indexOf('Lo que viene'));
  assert.match(html, /Venció hace 14 días/);
  // v196: medida real en el E2E «geometría v180-v195».
});

test('v195 · Hoy/Finanzas: pista de presupuesto visible y fila de pago unificada con iconos', () => {
  // v196: medida real en el E2E «geometría v180-v195».
  // Relleno contra pista ≥3:1 en oscuro y claro (colores literales).
  const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const f = v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + .05) / (Math.min(lum(a), lum(b)) + .05);
  assert.ok(ratio('#66b0ff', '#3a3a3c') >= 3, 'relleno oscuro contra pista');
  assert.ok(ratio('#005ec2', '#d9d9e0') >= 3, 'relleno claro contra pista');

  const st = seed();
  st.scheduled = [{ id: 'v1', name: 'Taller', date: '2026-11-27', amountCents: 12113, kind: 'gasto' },
    { id: 'p1', name: 'Coche', date: '2026-12-20', amountCents: 32735, kind: 'gasto' }];
  for (const [name, html] of [['Hoy', hoyHtml(st)], ['Finanzas', finanzasHtml(st)]]) {
    assert.doesNotMatch(html, /more-btn[^>]*>[⋯›]</, `${name}: sin glifos en la fila de pago`);
    assert.match(html, /class="pay-row[^"]*pay-unified/, `${name}: fila unificada`);
    assert.match(html, /tile-ico/, `${name}: icono de fila como en Hoy`);
  }
  assert.match(icon('ellipsis'), /<svg[^>]*>[\s\S]*<path|circle/, 'icono ellipsis real');
});

test('v195 · Calendario: analítica en «Resumen del año» (v260: plegable, sin push)', () => {
  const st = seed();
  const main = calHtml(st);
  assert.doesNotMatch(main, /data-action="push-view" data-v="resumen-ano"/);
  assert.match(main, /<details class="fold cal-year-fold"/);
  assert.match(main, /Resumen del año/);
  assert.match(main, /Bolsa de horas/, 'la bolsa queda en la página principal');
  assert.match(main, /El bote por meses/);
  assert.match(main, /El año en cifras/);
  const old = calHtml(st, 'resumen-ano');
  assert.match(old, /<details class="fold cal-year-fold"[^>]*\bopen\b/, 'ruta vieja abre el plegable');
  assert.match(old, /id="cal-track"/, 'ya no es pantalla aparte');
});

test('v195 · «Ir a un mes»: solo año ‹ › y rejilla de 12 meses', () => {
  // v196: comportamiento capturando la hoja (también en v180).
  let sheetHtml = '';
  createViewCalendario({ ...base(seed()), openSheet: h => { sheetHtml = h; } })
    .openMonthJump();
  assert.doesNotMatch(sheetHtml, /type="month"|mj-month|month-years|data-year=/);
  assert.match(sheetHtml, /id="mj-prev-year"/);
  assert.match(sheetHtml, /id="mj-next-year"/);
  assert.match(sheetHtml, /month-grid/);
  assert.equal((sheetHtml.match(/data-period=/g) || []).length, 12);
});

test('v195 · Finanzas: gráfico legible y acciones arriba', () => {
  const st = seed();
  // Un mes atípico enorme frente al resto.
  st.movements = [
    { id: 'm1', date: '2026-07-10', kind: 'ingreso', amountCents: 100000, category: 'Nómina', accountId: st.accounts[0].id },
    { id: 'm2', date: '2026-08-10', kind: 'ingreso', amountCents: 110000, category: 'Nómina', accountId: st.accounts[0].id },
    { id: 'm3', date: '2026-09-10', kind: 'ingreso', amountCents: 90000, category: 'Nómina', accountId: st.accounts[0].id },
    { id: 'm4', date: '2026-10-10', kind: 'ingreso', amountCents: 2000000, category: 'Extra', accountId: st.accounts[0].id },
    { id: 'm5', date: '2026-12-10', kind: 'gasto', amountCents: 50000, category: 'Casa', accountId: st.accounts[0].id },
  ];
  const html = finanzasHtml(st);
  assert.ok(html.indexOf('quick-actions') < html.indexOf('fin-summary'),
    'Gasto/Ingreso/Transferencia antes del resumen');
  assert.match(html, /fin-chart-grid/, 'cuadrícula con valores');
  assert.match(html, /capped/, 'el atípico se recorta y se marca');
  assert.match(html, /Escala recortada/);
  // v196: medida real en el E2E «geometría v180-v195».
});

test('v195 · Ajustes: índice iOS con subpantallas push y Avanzado oculto', () => {
  const st = seed();
  const index = ajustesHtml(st);
  for (const v of ['dinero', 'turnos', 'apariencia', 'datos', 'cuenta', 'avanzado'])
    assert.match(index, new RegExp(`data-action="push-view" data-v="${v}"`), v);
  for (const t of ['Dinero', 'Turnos y bote', 'Apariencia', 'Datos y copia',
    'Cuenta y sincronización', 'Avanzado'])
    assert.ok(index.includes(t), t);
  // Ningún término técnico ni campo en la pantalla principal.
  assert.doesNotMatch(index, /Tombstones|ledger|Diagnóstico|Registro de errores|Últimas acciones|Gestos avanzados/i);
  assert.doesNotMatch(index, /id="set-work"|id="set-salary"/);

  const dinero = ajustesHtml(st, 'dinero');
  for (const t of ['Cuentas', 'Presupuestos', 'Categorías', 'Salario (opcional)',
    '«Puedes gastar» mira hasta', 'El bote cuenta como ingreso'])
    assert.ok(dinero.includes(t), `Dinero: ${t}`);
  const turnos = ajustesHtml(st, 'turnos');
  for (const t of ['Jornada de referencia', 'Contrato semanal', 'Hora de cambio de día',
    'Vacaciones', 'Festivos de referencia', 'Festivos locales'])
    assert.ok(turnos.includes(t), `Turnos: ${t}`);
  assert.match(ajustesHtml(st, 'apariencia'), /Tema/);
  assert.match(ajustesHtml(st, 'datos'), /Exportar copia/);
  assert.match(ajustesHtml(st, 'cuenta'), /Sin cuenta|Sesión iniciada/);
  assert.match(ajustesHtml(st, 'apariencia'), /Gestos avanzados/); // v250 P2-20
  const avanzado = ajustesHtml(st, 'avanzado');
  for (const t of ['Diagnóstico', 'Tombstones',
    'Registro de errores', 'Últimas acciones'])
    assert.ok(avanzado.includes(t), `Avanzado: ${t}`);
  assert.ok(!avanzado.includes('Sincronización ledger'), 'v314: fila ledger retirada');
  for (const sub of ['dinero', 'turnos', 'apariencia', 'datos', 'cuenta', 'avanzado'])
    assert.match(ajustesHtml(st, sub), /data-action="pop-view"/, `${sub}: volver`);
});

test('v195 · Ajustes: ayudas de una línea y el resto tras ⓘ', () => {
  const dinero = ajustesHtml(seed(), 'dinero');
  assert.match(dinero, /set-info/);
  assert.match(icon('info'), /<svg[^>]*>[\s\S]*<path|circle/, 'icono info real');
  // Ninguna ayuda visible larga: las .set-hint visibles son cortas.
  for (const m of dinero.matchAll(/<p class="set-hint">([^<]+)<\/p>/g))
    assert.ok(m[1].length <= 90, `ayuda larga visible: «${m[1]}»`);
});

test('v195 · versión en constants y sw (invariante)', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v314'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v314'/);
});
