// v283 · revisión finita tras v282: regresiones y hallazgos reales
// restantes (datos, gestos, interfaz). Test en rojo primero.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import { createViewHoy } from '../view-hoy.js';
import { createViewFinanzas } from '../view-finanzas.js';

const src = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const seed = () => { const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; a.openingCents = 100000; });
  return st; };
const signed = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);
const count = (html, re) => (html.match(re) || []).length;

test('v283 store · saveDurable no dedup contra un intento posterior distinto', () => {
  const s = src('store.js');
  assert.match(s, /a\.text === text && !a\.settled && a === lastDurableAttempt/,
    'solo se reutiliza el intento si es el último: X→Y→X encola escritura nueva');
});

test('v283 bote · apuntar en un día que ya tiene bote no lo sobrescribe en silencio', () => {
  const s = src('sheets-dia.js');
  assert.match(s, /getState\(\)\.bote\.some\(b => b\.date === d\) && !\(existing && d === date\)/,
    'la guarda cubre también abrir sin bote y cambiar la fecha');
});

test('v283 cerrar día · el gasto precargado no viaja a otra fecha sin tocarlo', () => {
  const s = src('sheets-dia.js');
  assert.match(s, /expenseTouched/, 'se sabe si el gasto se tocó');
  assert.match(s, /d !== date && !expenseTouched/, 'sin tocar y con otra fecha, no se aplica ni se borra');
});

test('v283 cuenta · el único Banco tampoco se convierte a otra cosa', () => {
  const s = src('sheets-dinero.js');
  assert.match(s, /soleBank/, 'Banco es papel único como Efectivo');
});

test('v283 borrador · Hasta se conserva y no nace igual que Desde', () => {
  const s = src('sheets-dinero.js');
  assert.match(s, /toAccountId/, 'el borrador lleva la cuenta destino');
  assert.match(s, /accounts\.find\(a => String\(a\.id\) !== String\(fromId\)\)/,
    'Hasta por defecto es otra cuenta distinta de Desde');
});

test('v283 movimiento existente · cambiar de tipo no cambia su categoría', () => {
  const s = src('sheets-dinero.js');
  assert.match(s, /let catTouched = !!existing/, 'la categoría existente cuenta como elegida');
});

test('v283 CSV · error al importar se anuncia y el botón revive', () => {
  const s = src('sheets-misc.js');
  assert.match(s, /catch \(e\) \{[^}]*toast\(e\.message/, 'el motivo del throw llega a un toast');
  assert.match(s, /finally \{ ui\.csvBusy = false; \}/, 'csvBusy siempre se resetea');
});

test('v283 sync · la fusión cierra la hoja que editaba el estado anterior', () => {
  const s = src('sync-ui.js');
  const mergeAt = s.indexOf('setState(ensureStateShape(merged.state))');
  assert.ok(mergeAt > 0);
  assert.match(s.slice(mergeAt, mergeAt + 400), /closeSheet\(\)/,
    'como la descarga y otra pestaña: la hoja vieja no pisa la fusión');
});

test('v283 hojas · una acción async no cierra la hoja siguiente', () => {
  assert.match(src('sheets.js'), /closeSheetIfCurrent/, 'existe cierre por identidad');
  assert.match(src('sheets-misc.js'), /closeSheetIfCurrent\(sheet\)/, 'importar cierra solo su hoja');
  assert.match(src('sync-ui.js'), /closeSheetIfCurrent\(sheet\)/, 'elecciones sync cierran solo su hoja');
});

test('v283 hojas · la que sale por flick ya no es tocable y re-agarrar no salta', () => {
  const s = src('sheets.js');
  assert.match(s, /sheetEl\.classList\.add\('closing'\)/, 'flick marca closing (pointer-events none)');
  assert.match(s, /if \(draggingSheet\) return; sheetEl\.style\.transition = ''/,
    'el timeout de vuelta no limpia un arrastre nuevo');
});

test('v283 sync · cifrar de nuevo y entrar no admiten doble envío', () => {
  const s = src('sync-ui.js');
  assert.match(s, /reencryptBusy/, 'guarda propia del botón interior');
  assert.match(s, /let authBusy/, 'Enter no salta el botón deshabilitado');
});

test('v283 barra · pulsación larga + deslizar no repinta otra pestaña; vertical cancela', () => {
  const s = src('gestures.js');
  assert.match(s, /if \(longFired\) \{[^}]*paintTabs\(barState\.activeIdx/,
    'al soltar tras long-press se restaura la pestaña activa');
  assert.match(s, /Math\.abs\(e\.clientY - startY\) > 44/, 'deslizar fuera en vertical cancela el toque');
});

test('v283 borde · pointercancel no hace pop', () => {
  const s = src('gestures.js');
  assert.match(s, /ev\.type !== 'pointercancel' && navPopDecision\(dx, velocity, width\)/, 'cancelación del sistema no vuelve atrás'); // v290
});

test('v283 signOut global · si el servidor no confirma, no se anuncia', () => {
  assert.match(src('sync.js'), /return true;|return false;/, 'signOut devuelve si el servidor confirmó');
  assert.match(src('actions.js'), /const globalOk = await syncClient\.signOut\('global'\)/,
    'el toast depende del resultado real');
});

test('v283 Hoy · día cerrado sin repetir horas y bote', () => {
  const st = seed();
  const hoy = M.todayStr(); // v286: no depender del día en que se escribió
  st.shifts.push({ id: 's1', date: hoy, type: 'trabajado', start: '09:00', end: '17:00' });
  st.bote.push({ id: 'b1', date: hoy, amountCents: 5860, status: 'cobrado', method: 'efectivo' });
  const html = createViewHoy({
    getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
    header: t => `<h1>${t}</h1>`, holidayName: () => null, today: () => hoy,
    fmtSignedEUR: signed, prefs: {}, corrupt: {}, safeGet: () => null, setTab: () => {},
    setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
    syncClient: { session: null }, swipeRow: i => i, syncAlertState: () => ({}),
    save: () => true, toast: () => {},
  }).renderHoy();
  const strip = html.slice(html.indexOf('work-strip'), html.indexOf('work-strip') + 900);
  assert.equal(count(strip, /(?<!\d)58,60/g), 1, 'el bote de hoy una vez en la franja');
  assert.match(html, /Día cerrado ✓/, 'la marca de cerrado se queda');
});

test('v283 Finanzas · el bote cobrado no se repite tras el tile ni finge nómina', () => {
  const st = seed();
  st.movements.push({ id: 'm1', date: '2026-12-05', kind: 'ingreso', amountCents: 50000,
    accountId: 'banco', category: 'Otros ingresos', note: 'Venta' });
  M.upsertBote(st, { date: '2026-12-06', amountCents: 5860, status: 'cobrado', method: 'efectivo' });
  const html = createViewFinanzas({
    getState: () => st, header: t => `<h1>${t}</h1>`,
    categorySummaryRows: (period, kind) => M.categorySummary(st, period, kind),
    freqLabel: r => `Día ${r.day}`, today: () => '2026-12-26', fmtSignedEUR: signed,
    dias: n => `${n} días`, getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
    monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
    swipeRow: i => i, getFinShow: () => 120, getFinFiltersOpen: () => false, getChartSel: () => null,
  }).renderFinanzas();
  assert.doesNotMatch(html, /aparte de tu nómina/, 'sin nómina no se dice');
  const hero = html.slice(html.indexOf('fin-hero'), html.indexOf('fin-hero') + 1600);
  assert.equal(count(hero, /(?<!\d)58,60/g), 1, 'en el héroe el bote sale en su tile y no otra vez en la frase');
});

test('v283 interfaz · ayuda ⓘ dentro de pantalla y cabecera de día sin solape', () => {
  const css = src('ios.css');
  assert.match(css, /\.set-info\[open\]\{flex:1 1 100%/, 'la ayuda abierta ocupa su fila y envuelve');
  assert.match(css, /\.day-nav-head h2\{[^}]*overflow:hidden[^}]*text-overflow:ellipsis/,
    'la fecha no se pinta encima de Anterior/Siguiente');
});

test('v283 toast · Deshacer no se puede tocar dos veces e instalar espera visibilidad', () => {
  assert.match(src('toast.js'), /undoBusy|dataset\.busy/, 'guarda de doble toque en Deshacer');
  assert.match(src('app.js'), /document\.hidden/, 'el aviso de instalar no se quema en segundo plano');
});

test('v283 CSV propio · reimportar reconstruye el bote, no un ingreso genérico', async () => {
  const I = await import('../import-csv.js');
  const st = seed();
  const items = [{ include: true, status: 'new', csvType: 'bote', kind: 'ingreso',
    date: '2026-12-06', amountCents: 5500, accountId: 'efectivo', category: 'Bote', note: 'Bote' }];
  I.applyImport(st, items, 'efectivo');
  assert.equal(st.bote.length, 1, 'hay fila de bote');
  assert.equal(st.bote[0].amountCents, 5500);
  assert.equal(st.movements.filter(m => m.link?.type === 'bote').length, 1, 'pata enlazada');
  assert.ok(st.shifts.some(s => s.date === '2026-12-06' && s.type === 'trabajado'), 'día trabajado');
});
