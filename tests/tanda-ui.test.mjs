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

test('tanda UI · controles de hoja a 16px: fecha/hora y movement-sheet sin zoom', () => {
  // Safari hace zoom al enfocar un control con fuente <16px. Las reglas
  // acotadas por vw (4.6vw) bajaban a 14,7px a 320px de ancho aunque la
  // regla base input/select ya era max(16px,1rem): el override ganaba.
  const evalFs = (expr, width, root) => {
    const e = expr.replace(/var\(--fs-base\)/g, 'max(16px,0.941rem)')
      .replace(/([\d.]+)vw/g, (_, n) => String(Number(n) * width / 100))
      .replace(/([\d.]+)rem/g, (_, n) => String(Number(n) * root))
      .replace(/([\d.]+)px/g, '$1');
    return Function('max','min','clamp',`return (${e})`)(Math.max,Math.min,(a,b,c)=>Math.min(c,Math.max(a,b)));
  };
  const rules = [
    /\.movement-sheet \.sheet-row select,\.movement-sheet \.sheet-row input\{font-size:([^;]+);/,
    /\.sheet input\[type="date"\],\.sheet input\[type="time"\]\{[^}]*font-size:([^;]+);/,
    /\.sheet-row select,\.sheet-row input\{[^}]*font-size:([^;]+);/,
  ];
  for (const re of rules) {
    const expr = css.match(re)?.[1];
    assert.ok(expr, `regla no encontrada: ${re}`);
    for (const width of [320, 360, 390, 430])
      for (const root of [14, 16, 23]) {
        const px = evalFs(expr, width, root);
        assert.ok(px >= 16, `${expr} a ${width}px/raíz ${root}: ${px.toFixed(1)}px < 16`);
      }
  }
});

test('tanda UI · contraste: «Hoy» away y filas presionadas cumplen AA', () => {
  const ios = css.split('/* ── Fase 4d · capa iOS')[1].replace(/\/\*[\s\S]*?\*\//g, '');
  const toks = b => Object.fromEntries([...b.matchAll(/(--[a-z0-9-]+):([^;]+);/g)]
    .map(m => [m[1], m[2].trim()]));
  const dark = toks(ios.split(':root{')[1].split('}')[0]);
  const light = { ...dark, ...toks(ios.split('html[data-theme="light"]{')[1].split('}')[0]) };
  for (const T of [dark, light])
    for (const k of Object.keys(T)) {
      const m = T[k].match(/^var\((--[a-z-]+)\)$/);
      if (m) T[k] = T[m[1]];
    }
  const lum = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4)
    .reduce((s, c, i) => s + c * [.2126, .7152, .0722][i], 0);
  const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + .05) / (lo + .05); };
  // «Hoy» cuando estás en otro mes/semana: blanco sobre el fondo de la
  // regla .cal-top .today-btn.away (con --accent eran 2,28:1 en oscuro).
  const awayBg = css.match(/\.cal-top \.today-btn\.away\{background:var\((--[a-z-]+)\)/)?.[1];
  assert.ok(awayBg, 'regla away no encontrada');
  for (const [theme, T] of [['oscuro', dark], ['claro', light]]) {
    assert.ok(ratio('#ffffff', T[awayBg]) >= 4.5,
      `Hoy away en ${theme}: blanco sobre ${awayBg} (${T[awayBg]}) = ${ratio('#ffffff', T[awayBg]).toFixed(2)}:1`);
    // Fila presionada: el detalle --dim y los importes de estado sobre
    // --surface3 bajaban de AA (4,06 y 4,39 en oscuro; 4,32-4,42 en claro).
    assert.ok(T['--pressed-bg'], `--pressed-bg sin definir en ${theme}`);
    for (const fg of ['--dim', '--danger', '--ok', '--accent', '--amber'])
      assert.ok(ratio(T[fg], T['--pressed-bg']) >= 4.5,
        `${fg} sobre --pressed-bg en ${theme}: ${ratio(T[fg], T['--pressed-bg']).toFixed(2)}:1`);
  }
  for (const re of [/\.row:active,\.menu-item:active,\.account-row:active\{background:var\(--pressed-bg\)\}/,
    /button\.early-pressed,\.row\.early-pressed,summary\.early-pressed\{background:var\(--pressed-bg\)\}/,
    /\.pressing\{background:var\(--pressed-bg\)!important/])
    assert.match(css, re);
});
