// Tanda UI sobre v325: regresiones reproducibles de cabecera/keepalive,
// menú contextual, foco, SW, CSV, validación, toast/Tab, rescate,
// sheet-animating, descanso/inicio=fin y Calendario futuro.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import { captureRenderState } from '../render-restore.js';
import { markInvalid } from '../util.js';
import { createShowRescue } from '../diagnostics.js';
import { createViewCalendario } from '../view-calendario.js';
import { shiftTimeProblem } from '../sheets-dia.js';

const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = src('styles.css');

test('tanda UI · keepalive no pisa tecleados ni la cabecera compacta', () => {
  const active = { id: 'q', value: 'nuevo', closest: () => null };
  const stale = { id: 'q', value: 'viejo', closest: sel => sel === '.nav-keepalive' ? {} : null };
  const app = { contains: () => true, querySelectorAll: () => [active, stale] };
  const snap = captureRenderState({ activeElement: null, app, scrollY: 0 });
  assert.equal(snap.typed.q, 'nuevo');
  // La cabecera que se funde es la de la página activa, no una retenida
  // en keepalive (seguía conectada y el Buscar grande nunca se iba).
  assert.match(src('render-restore.js'),
    /#app > \.page\.active-page header\.top/);
  assert.doesNotMatch(src('render-restore.js'),
    /if \(!headEl\?\.isConnected\) headEl = document\.querySelector\('header\.top'\)/);
});

test('tanda UI · menú contextual desplazable y Cancelar siempre alcanzable', () => {
  assert.match(css, /\.sheet\.context\{[^}]*display:flex[^}]*flex-direction:column[^}]*touch-action:pan-y/);
  assert.match(css, /\.sheet\.context \.context-menu\{[^}]*overflow-y:auto[^}]*min-height:0/);
  assert.match(css, /\.sheet\.context \.context-cancel\{[^}]*flex:none/);
  assert.doesNotMatch(css, /\.sheet\.context\{[^}]*touch-action:none/);
});

test('tanda UI · Buscar→categoría deja el foco en Categorías, no en Buscar', () => {
  const misc = src('sheets-misc.js');
  assert.match(misc, /dataset.go === 'categoria'\) \{ setCatKind[\s\S]{0,800}focus\(\{ preventScroll: true \}\)/);
  // El foco se aplica tras cerrar la hoja: si no, sheetCleanup lo
  // devolvía al botón Buscar al terminar la animación de cierre.
  assert.match(src('sheets.js'), /const afterClose = fn\(\);/);
});

test('tanda UI · aviso SW no tira lo tecleado en una hoja', () => {
  const app = src('app.js');
  const swBlock = app.slice(app.indexOf("if (!framed && 'serviceWorker' in navigator)"));
  assert.match(swBlock, /sheet:not\(\.closing\)/);
  assert.match(swBlock, /pendingSwWorker|swWorkerPendiente/);
  // Ni ofrecer ni recargar con hoja abierta.
  assert.match(swBlock, /const offerUpdate = worker => \{[\s\S]{0,200}sheetOpenForSw\(\)/);
  assert.match(swBlock, /controllerchange[\s\S]{0,300}sheetOpenForSw\(\)/);
});

test('tanda UI · selects CSV a 16px: Safari no hace zoom al enfocar', () => {
  for (const sel of ['csv-cat', 'csv-pay']) {
    const rule = css.match(new RegExp(`\\.${sel}\\{[^}]*\\}`))?.[0] || '';
    assert.match(rule, /font-size:(max\(16px|var\(--fs-base\))/, `${sel}: ${rule}`);
    assert.doesNotMatch(rule, /--fs-sm/);
  }
});

test('tanda UI · validación marca aria-invalid, abre el plegable y enfoca', () => {
  const details = { open: false };
  const listeners = {};
  const el = {
    attrs: {}, focused: false,
    setAttribute(k, v) { this.attrs[k] = v; },
    removeAttribute(k) { delete this.attrs[k]; },
    closest: sel => sel === 'details' ? details : null,
    addEventListener(ev, fn) { listeners[ev] = fn; },
    focus() { this.focused = true; },
  };
  markInvalid(el);
  assert.equal(el.attrs['aria-invalid'], 'true');
  assert.equal(details.open, true);
  assert.equal(el.focused, true);
  listeners.input?.();
  assert.equal(el.attrs['aria-invalid'], undefined);
  // Usado en las validaciones de día y en auth, no solo definido.
  assert.match(src('sheets-dia.js'), /markInvalid\(/);
  assert.match(src('sync-ui.js'), /markInvalid\(/);
  assert.match(css, /\[aria-invalid="true"\]/);
});

test('tanda UI · toast alcanzable con Tab habiendo hoja', () => {
  assert.match(src('app.js'), /#toast-root button/);
  assert.match(src('sheets.js'), /#toast-root button/);
  // Al caducar con el foco dentro, el foco no cae al body.
  assert.match(src('toast.js'), /node\.contains\?\.\(document\.activeElement\)/);
});

test('tanda UI · rescate sin cerrojo permanente', () => {
  const buttons = {};
  const appEl = {
    innerHTML: '',
    querySelector: sel => buttons[sel] ||= {},
  };
  globalThis.document = { querySelector: sel => sel === '#app' ? appEl : null };
  try {
    const showRescue = createShowRescue({
      exportRawText: () => {}, safeGet: () => '', STORE_KEY: 'a',
      LEGACY_STORE_KEY: 'b', corrupt: {}, today: () => '2026-12-29',
    });
    showRescue(new Error('uno'));
    assert.match(appEl.innerHTML, /data-rescue/);
    // La app se recupera y repinta: el rescate ya no está en el DOM.
    appEl.innerHTML = '<div class="page active-page">Hoy</div>';
    showRescue(new Error('dos'));
    assert.match(appEl.innerHTML, /data-rescue/);
    assert.match(appEl.innerHTML, /dos/);
  } finally { delete globalThis.document; }
  // Y un render bueno retira el rescate que quedara junto a la página.
  assert.match(src('app.js'), /\[data-rescue\][\s\S]{0,80}remove\(\)/);
});

test('tanda UI · sheet-animating sin carrera entre hojas', () => {
  const sheets = src('sheets.js');
  assert.match(sheets, /animatingFor/);
  assert.match(sheets, /clearAnimating\(sheetEl\)/);
  // El onfinish del arrastre no cierra la hoja siguiente.
  assert.match(sheets, /anim\.onfinish = \(\) => \{ if \(.*sheetEl.*isConnected.*closeSheet/);
  // El foco inicial tardío no roba el de la hoja encadenada.
  assert.match(sheets, /sheetEl\.isConnected && sheetEl\.contains\(document\.activeElement\)|isCurrentSheet\(sheetEl\)/);
});

test('tanda UI · descanso mayor que el turno e inicio=fin no guardan', () => {
  assert.equal(shiftTimeProblem({ start: '09:00', end: '09:00', breakMinutes: 0 }), 'equal');
  assert.equal(shiftTimeProblem({ start: '09:00', end: '17:00', breakMinutes: 481 }), 'break');
  assert.equal(shiftTimeProblem({ start: '09:00', end: '17:00', breakMinutes: 480 }), null);
  assert.equal(shiftTimeProblem({ start: '22:00', end: '06:00', breakMinutes: 120 }), null);
  assert.equal(shiftTimeProblem({ start: '09:00', end: '13:00', shiftMode: 'partido',
    start2: '17:00', end2: '17:00', breakMinutes: 0 }), 'equal');
  assert.equal(shiftTimeProblem({ start: '', end: '', breakMinutes: 0 }), null);
  // Cerrar el día también valida (antes solo Turno, y con inicio=fin=24h).
  const dia = src('sheets-dia.js');
  assert.ok((dia.match(/shiftTimeProblem\(/g) || []).length >= 3);
});

test('tanda UI · Calendario futuro etiqueta mes, cifras y contrato', () => {
  const st = M.emptyState(); st.onboarded = true;
  st.settings.weeklyContractMinutes = 2400;
  st.shifts = [
    { id: 's1', date: '2027-01-04', type: 'libre' },
    { id: 's2', date: '2027-01-05', type: 'previsto', start: '09:00', end: '17:00' },
  ];
  const ctx = {
    getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
    field: (l, c) => `<label>${l}${c}</label>`,
    header: t => `<header class="top"><h1>${t}</h1></header>`,
    holidaysForYear: () => [], vacMode: () => 'naturales', vacUsedCount: () => 0,
    today: () => '2026-12-29', clampPeriod: p => p,
    dias: n => `${n} ${n === 1 ? 'día' : 'días'}`,
    getCalMonth: () => '2027-01', setCalMonth: () => {}, getHoraShow: () => 12,
    getChartSel: () => null, setMonthSlide: () => {},
    shiftPeriod: (p, d) => M.addPeriods(p, d),
    dayCell: d => `<span>${d}</span>`, getSubView: () => null,
    prefs: { calView: 'mes' }, holidayName: () => null, getCalWeek: () => '',
  };
  const month = createViewCalendario(ctx).renderCalendario();
  const cifras = month.slice(month.indexOf('El mes en cifras'));
  assert.match(cifras, /Mes futuro|aún no ha llegado/);
  assert.match(cifras, /previsto/);
  assert.doesNotMatch(cifras, /sin bote apuntado/);
  const week = createViewCalendario({ ...ctx, prefs: { calView: 'semana' },
    getCalWeek: () => '2027-01-04' }).renderCalendario();
  assert.match(week, /Semana futura/);
  assert.doesNotMatch(week, /Horas trabajadas <strong>0/);
});
