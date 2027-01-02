import { rx } from './version.mjs';
// Fase 4b (OK de Adri): tests agrupados por función (ajustes-accesibilidad),
// antes repartidos en archivos por versión. Cada bloque conserva su
// ámbito e imports; nombres y conteo de casos fijados en
// tests/test-manifest.json. No añadir casos aquí sin actualizar el
// manifiesto a propósito.

import { describe as __describe, before as __before, after as __after } from 'node:test';
import __imp8, { test as __imp1 } from 'node:test';
import __imp2 from 'node:assert/strict';
import { readFileSync as __imp3 } from 'node:fs';
import * as __imp4 from '../model.js';
import { createViewAjustes as __imp5 } from '../view-ajustes.js';
import { createViewFinanzas as __imp6 } from '../view-finanzas.js';
import { createViewHoy as __imp7 } from '../view-hoy.js';
import { join as __imp9, dirname as __imp10 } from 'node:path';
import { fileURLToPath as __imp11 } from 'node:url';
import __imp12 from 'node:vm';
import { css as __imp13, projectFileExists as __imp14 } from './sources.mjs';

// ── Origen: tests/v194.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v194.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const M = __imp4;
const createViewAjustes = __imp5;
const createViewFinanzas = __imp6;
const createViewHoy = __imp7;
// Fase 2 de la auditoría v192 (aine-v194): accesibilidad.
// Comportamiento donde se puede pintar la vista real; CSS solo para lo
// que no tiene superficie pintable sin DOM (la medida real a 320 y el
// contraste sobre lo pintado viven en tests/e2e).
const withFolds = v => v.renderFinanzas() + (v.renderInformes?.() || '') + ['ingresos-mes','mes-a-mes','chart','categorias'].map(k => v.renderFinanzasFold(k)).join(''); // v293: plegables perezosos, como al abrirlos

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
const styles = read('styles.css');
const TODAY = '2026-12-11';
const header = (title, opts = {}) =>
  `<header><p>${opts.dateLine || ''}</p><h1>${title}</h1></header>`;
function seed() {
  const st = M.emptyState();
  st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; });
  return st;
}
const base = st => ({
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
});
const finanzasHtml = st => withFolds(createViewFinanzas({ ...base(st),
  categorySummaryRows: () => [], freqLabel: () => '',
  fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
  monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: inner => inner, getFinShow: () => 120,
  getFinFiltersOpen: () => false }));
// v195: índice + subpantallas con segmentados (Dinero/Turnos/Apariencia).
const ajustesHtml = st => ['dinero', 'turnos', 'apariencia']
  .map(sub => createViewAjustes({ ...base(st), getSubView: () => sub }).renderAjustes()).join('');
const count = (html, needle) => html.split(needle).length - 1;
const headings = html => [...html.matchAll(/<h([1-6])[^>]*>([^<]*)/g)]
  .map(m => [Number(m[1]), m[2].trim()]);

test('v194 · 1: mínimo 12px (medida real en E2E v194 a 320)', () => {
  // v196 (fase 4): las regex CSS se sustituyen por el escenario E2E
  // «v194 a 320: mínimo 12px y objetivos táctiles ≥44», que mide
  // fontSize computado de celdas, etiquetas y «media €/día».
  const html = finanzasHtml(seed());
  assert.match(html, /bar-col|fin-chart/, 'gráfico anual pintado');
});
test('v194 · 1: un solo dato por celda; el resto va en el aria-label y la hoja de día', () => {
  const st = seed();
  st.shifts = [{ id: 's1', date: '2026-12-10', type: 'trabajado', start: '09:00', end: '17:00' },
    { id: 's2', date: '2026-12-12', type: 'libre' }];
  M.upsertBote(st, { date: '2026-12-10', amountCents: 5860, status: 'cobrado', method: 'efectivo' });
  const view = createViewHoy({ ...base(st), save: () => true, toast: () => {},
    setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {},
    openDaySheet: () => {}, swipeRow: inner => inner, syncAlertState: () => ({}) });
  const worked = view.dayCell('2026-12-10');
  assert.equal(count(worked, 'class="meta'), 1, worked);
  assert.match(worked, /58,6\u00A0€/); // v223: compacto de celda, no «58,60€» cortado
  assert.doesNotMatch(worked, />8 h</);
  assert.match(worked, /aria-label="[^"]*turno 09:00 a 17:00[^"]*bote 58,60/);
  const libre = view.dayCell('2026-12-12');
  assert.equal(count(libre, 'class="meta'), 1, libre);
  assert.match(libre, />Libre</);
});

test('v194 · 2: objetivos táctiles ≥44 (medida real en E2E v194 a 320)', () => {
  // v196: segmentados, celdas, tira semanal y zona táctil de barras se
  // miden en Chromium en el escenario E2E citado; aquí su presencia.
  const html = ajustesHtml(seed());
  assert.match(html, /segmented/, 'segmentados pintados en Ajustes');
});
test('v194 · 3: blanco sobre el azul de botón ≥4,5:1 también en oscuro', () => {
  const lum = hex => { const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const f = v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
    return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
  const ratioWhite = hex => 1.05 / (lum(hex) + .05);
  for (const [theme, block] of [['oscuro', ios.match(/:root\{[^}]*\}/)[0]],
      ['claro', ios.match(/html\[data-theme="light"\]\{[^}]*\}/)[0]]]) {
    const fill = block.match(/--ios-fill:(#[0-9a-f]{6})/i)[1];
    assert.ok(ratioWhite(fill) >= 4.5,
      `blanco sobre --ios-fill ${fill} en ${theme}: ${ratioWhite(fill).toFixed(2)}:1`);
  }
  // El medidor E2E ya no exime el blanco sobre #0a84ff.
  assert.doesNotMatch(read('tests/e2e/contrast.mjs'), /0a84ff/);
});

test('v194 · 4: jerarquía de encabezados sin saltos y un único «Dinero»', () => {
  const fin = headings(finanzasHtml(seed()));
  assert.equal(fin[0][0], 1, JSON.stringify(fin));
  for (let i = 1; i < fin.length; i++)
    assert.ok(fin[i][0] <= fin[i - 1][0] + 1,
      `salto H${fin[i - 1][0]}→H${fin[i][0]} en «${fin[i][1]}»`);
  assert.doesNotMatch(finanzasHtml(seed()), /<h3>/);
  const aj = ajustesHtml(seed());
  assert.equal(count(aj, '<h2>Dinero</h2>'), 1, 'un solo grupo Dinero');
  // El grupo fusionado conserva enlaces y ajustes, en su sitio de siempre.
  for (const t of ['Cuentas', 'Presupuestos', 'Categorías', 'Salario (opcional)',
    '«Puedes gastar» mira hasta', 'El bote cuenta como ingreso'])
    assert.ok(aj.includes(t), `falta «${t}» en Ajustes`);
  assert.ok(aj.indexOf('<h2>Dinero</h2>') < aj.indexOf('<h2>Turnos y bote</h2>'));
});

test('v194 · 5: segmentados de Ajustes y Finanzas exponen su estado', () => {
  for (const [name, html] of [['Ajustes', ajustesHtml(seed())],
      ['Finanzas', finanzasHtml(seed())]]) {
    const segs = [...html.matchAll(/<div class="segmented[^"]*"[^>]*>([\s\S]*?)<\/div>/g)];
    assert.ok(segs.length, `${name}: hay segmentados`);
    for (const [whole, inner] of segs) {
      assert.match(whole, /role="group" aria-label="[^"]+"/, `${name}: grupo con nombre`);
      for (const btn of inner.matchAll(/<button[^>]*>/g)) {
        const active = /class="[^"]*active/.test(btn[0]);
        assert.match(btn[0], new RegExp(`aria-pressed="${active}"`),
          `${name}: ${btn[0]}`);
      }
    }
  }
});

test('v194 · 6: hay test e2e de nombres accesibles en elementos visibles', () => {
  const e2e = read('tests/e2e/aine.e2e.mjs');
  assert.match(e2e, /v194 nombres accesibles/);
  assert.match(e2e, /checkVisibility/);
});

test('v194 · versión aine-v194 en constants y sw', () => {
  // v195 (fase 3) sustituye a la v194 de la fase 2.
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v288.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v288.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
// v288 · degradado superior tras reinstalar el icono (Adri, iOS
// 27.2.1: sigue desde el icono, no en Safari). La banda #top-edge
// dependía de una sola marca html[data-standalone=1] puesta una
// vez en theme-boot dentro de un try/catch sin fallback: si esa
// marca no entra, la banda mide 0 y WebKit pinta su blur de borde
// (hit-test en el centro a 4px sin elemento fijo opaco que
// califique). Arreglo por causa: banda siempre pintada, también
// en Safari, sobre el padding vacío (contenido a safe+22, banda
// mínima 18px), color literal opaco por tema, compacta del color
// literal de la página y diagnóstico del borde en Ajustes.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v288 borde · banda siempre pintada, sin gate standalone', () => {
  const ios = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const band = ios.match(/(?:^|\n)#top-edge\{([^}]*)\}/);
  assert.ok(band, 'banda incondicional presente');
  assert.match(band[1],
    /display:block;position:fixed;top:0;left:0;right:0/,
    'fija, a todo ancho, pegada al borde superior');
  assert.match(band[1], /height:max\(env\(safe-area-inset-top\),18px\)/,
    'alto = área segura, mínimo 18px (holgado sobre el umbral >10px)');
  assert.match(band[1], /background:#000(?:;|$)/,
    'fondo literal opaco oscuro, no var(--bg)');
  assert.match(band[1], /z-index:47/, 'bajo la compacta (48) y las hojas');
  assert.match(band[1], /pointer-events:auto/);
  assert.match(band[1], /visibility:visible/);
  assert.match(band[1], /opacity:1(?:;|$)/);
  assert.match(band[1], /transform:none/);
  assert.doesNotMatch(band[1], /gradient|backdrop-filter/,
    'sin degradado ni blur propios');
  assert.doesNotMatch(ios, /html\[data-standalone="1"\] #top-edge/,
    'sin gate frágil de una sola marca');
  assert.doesNotMatch(ios, /#top-edge\{height:0/,
    'la banda ya no mide 0 sin marca');
  const light = ios.match(/html\[data-theme="light"\] #top-edge\{([^}]*)\}/);
  assert.ok(light, 'banda en claro');
  assert.match(light[1], /background:#f2f2f7/,
    'fondo literal opaco claro, el de la página');
  // No tapa contenido: el contenido empieza a safe+22 y la banda
  // mínima es 18 (con safe-area real cubre solo esa franja).
  assert.match(ios, /#app\{[^}]*padding:calc\(env\(safe-area-inset-top\) \+ 22px\)/,
    'contenido a safe+22, por debajo de la banda');
});

test('v288 borde · compacta del color literal de la página', () => {
  const ios = src('styles.css').split('/* ── Fase 4d · capa iOS')[1], css = src('styles.css');
  assert.match(ios, /#compact-bar\{background:#000;border-bottom-color:var\(--hairline\);/,
    'compacta oscura = fondo de página, con su hairline');
  assert.match(ios,
    /html\[data-theme="light"\] #compact-bar\{background:#f2f2f7\}/,
    'compacta clara = fondo de página');
  assert.doesNotMatch(ios, /--bar-bg|#compact-bar\{background:var\(--bar-bg\)/,
    'fuera el rgb(28,28,30) distinto de la página');
  for (const m of ios.matchAll(/#compact-bar[^{]*\{([^}]*)\}/g))
    assert.doesNotMatch(m[1], /backdrop-filter|box-shadow|gradient/,
      'compacta sin blur, sombra ni degradado');
  // Animación y reposo intactos en la hoja base.
  assert.match(css, /#compact-bar\{[^}]*transform:translate3d\(0,-120%,0\)[^}]*visibility:hidden/,
    'oculta en reposo como antes');
  assert.match(css, /body\.scrolled #compact-bar\{transform:none;pointer-events:auto;visibility:visible/,
    'entra al scroll como antes');
});

test('v288 borde · re-marca standalone en app.js además de theme-boot', () => {
  const app = src('chrome.js'), boot = src('theme-boot.js');
  const applyTheme = app;
  assert.match(applyTheme, /dataset\.standalone = '1'/,
    'chrome.js re-marca en cada render (applyTheme)');
  assert.match(applyTheme, /navigator\)\.standalone/,
    'por navigator.standalone');
  assert.match(applyTheme, /matchMedia\('\(display-mode: standalone\)'\)/,
    'y por display-mode');
  assert.match(boot, /dataset\.standalone = '1'/,
    'theme-boot sigue marcando antes del primer pintado');
});

test('v288 diagnóstico · borde superior en el grupo Diagnóstico', () => {
  const ajustes = src('view-ajustes.js');
  const diag = ajustes.slice(ajustes.indexOf("group('Diagnóstico'"));
  assert.match(diag, /\$\{edgeRow\}/, 'la fila del borde va en el grupo Diagnóstico');
  assert.match(ajustes, /'Borde superior'/, 'fila de diagnóstico del borde');
  for (const label of ['versión', 'data-standalone', 'navigator.standalone',
    'display-mode standalone', 'safe-area-inset-top',
    'apple-mobile-web-app-status-bar-style', '#top-edge',
    'elementFromPoint', 'innerHeight'])
    assert.ok(ajustes.includes(label), `diagnóstico incluye ${label}`);
  assert.match(ajustes, /env\(safe-area-inset-top\)/,
    'safe-area medido con sonda env()');
  assert.match(ajustes, /elementFromPoint\(window\.innerWidth \/ 2, 4\)/,
    'hit-test en el centro a 4px, como WebKit');
  assert.match(ajustes, /getBoundingClientRect\(\)/,
    'rect real de la banda');
  assert.match(ajustes, /getComputedStyle\(band\)\.backgroundColor/,
    'fondo computado de la banda');
});

test('v288 versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v293.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v293.test.mjs', async () => {
const test = __imp8;
const assert = __imp2;
const readFileSync = __imp3;
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('v293: diagnóstico de fluidez resume frames sin datos personales', async () => {
  const { summarizeFrames, createPerfLog, perfRowsText } = await import('../perf.js');
  assert.deepEqual(summarizeFrames([0, 16, 50, 67, 120]),
    { frames: 5, gt16: 3, gt25: 2, gt34: 1, worstMs: 53, hz: 29 });
  const mem = new Map();
  const log = createPerfLog({ storage: {
    getItem: k => mem.get(k) || null, setItem: (k, v) => mem.set(k, v),
    removeItem: k => mem.delete(k) }, version: 'aine-v301' });
  log.record({ route: 'push:turnos € 1.234,56 correo@ejemplo.es', tapToFirstMs: 42.4,
    frames: 40, gt16: 3, gt34: 1, worstMs: 51.2 });
  const rows = log.read();
  assert.equal(rows.length, 1);
  assert.equal(rows[0].route, 'interaccion');
  assert.doesNotMatch(JSON.stringify(rows), /€|correo|1234/);
  log.record({ route: 'push:turnos', tapToFirstMs: 42, frames: 40, gt16: 3, gt34: 1, worstMs: 51 });
  assert.match(perfRowsText(log.read()), /push:turnos · primer frame 42 ms/);
});

test('v293: Ajustes índice no construye todas las subpantallas', () => {
  const src = read('view-ajustes.js');
  assert.match(src, /const sub = getSubView/);
  assert.ok(src.indexOf('const sub = getSubView') < src.indexOf('const cuenta ='),
    'la subvista manda antes de construir secciones');
  assert.match(src, /if \(sub === 'avanzado'\) return/);
});

test('v293: Finanzas abre con 30 filas y amplía de 60 en 60', () => {
  assert.match(read('ui-state.js'), /finShow: 30/);
  assert.match(read('actions.js'), /nav\.finShow \+= 60/);
  assert.doesNotMatch(read('actions.js'), /nav\.finShow = 120/);
});

test('v293: render de sync se difiere durante animación y compacto no usa variables por frame', () => {
  assert.match(read('app.js'), /renderForSync/);
  assert.doesNotMatch(read('render-restore.js'), /setProperty\('--compact-p'|setProperty\('--large-p'/);
});

test('v293: versión', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
});

test('v293: vistas retenidas y plegables pesados perezosos', () => {
  const app = read('app.js'), nav = read('nav-cache.js');
  assert.match(app, /createNavCache/);
  assert.match(nav, /schedulePrewarm/);
  assert.match(nav, /invalidateIfDirty/);
  assert.match(read('perf.js'), /installFrameProbe/);
  assert.match(read('view-finanzas.js'), /data-lazy-fin="categorias"/);
  assert.match(read('view-finanzas.js'), /fin-chart-card/);
  assert.match(read('view-calendario.js'), /data-lazy-year/);
});

});

// ── Origen: tests/v309.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v309.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const join = __imp9;
const dirname = __imp10;
const fileURLToPath = __imp11;
const vm = __imp12;
// v309 · Calendario siempre con relleno (Adri): fuera la opción Puntos.

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const M = await import('../model.js');
const { createViewAjustes } = await import('../view-ajustes.js');

function arranque(prefs) {
  const html = { dataset: {} };
  const meta = { content: '' };
  vm.runInNewContext(read('theme-boot.js'), {
    localStorage: { getItem: k => k === 'aine-prefs-v1' ? prefs : null, setItem() {} },
    matchMedia: () => ({ matches: true }),
    navigator: {},
    document: { documentElement: html, querySelector: () => meta },
  });
  return html.dataset.cal;
}

test('v309 · sin preferencia, con «puntos» guardado o dañada, el calendario arranca con relleno', () => {
  for (const prefs of [null, JSON.stringify({ calStyle: 'puntos' }),
    JSON.stringify({ calStyle: 'relleno' }), JSON.stringify({ calStyle: 'otra' }), '{roto'])
    assert.equal(arranque(prefs), 'relleno', String(prefs));
});

test('v309 · Ajustes ya no ofrece Puntos/Relleno ni queda acción para cambiarlo', () => {
  const ctx = { getState: () => { const s = M.emptyState(); s.onboarded = true; return s; },
    prefs: { calStyle: 'puntos' }, header: t => `<h1>${t}</h1>`, field: (l, i) => i,
    holidayName: () => null, holidaysForYear: () => [], holidayYearsLoaded: () => [2026],
    vacMode: () => 'naturales', vacUsedCount: () => 0, today: () => '2026-12-28',
    clampPeriod: p => p, dias: n => `${n} días`, corrupt: {}, safeGet: () => String(Date.now()),
    syncPill: () => '', syncStatusText: () => 'Al día', syncClient: { session: null },
    getCatKind: () => 'gasto', readHistory: () => [], localHolidayEntries: () => [],
    e2eState: () => 'off', getSubView: () => 'apariencia' };
  const html = createViewAjustes(ctx).renderAjustes();
  assert.doesNotMatch(html, /data-action="cal-style"|>Puntos<|>Relleno</);
  assert.doesNotMatch(read('actions.js'), /'cal-style'/);
});

test('[texto] v309 · la migración es solo preferencia local: store/chrome fuerzan relleno y model no lo sincroniza', () => {
  assert.match(read('store.js'), /prefs\.calStyle = 'relleno'/);
  assert.match(read('store.js'), /calStyle: 'relleno'/);
  assert.match(read('chrome.js'), /dataset\.cal = 'relleno'/);
  assert.doesNotMatch(read('model.js'), /calStyle/);
});

test('[texto] v309 · relleno conserva finde marcado sin atenuar y formas de leyenda/celda', () => {
  const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(ios, /html\[data-cal="relleno"\] #app \.day\.weekend:not\(\.today\)\{box-shadow:inset 0 0 0 1px var\(--hairline\)\}/);
  for (const shape of ['mark-libre', 'mark-vacaciones', 'mark-baja', 'mark-festivo', 'mark-trabajado', 'mark-previsto'])
    assert.match(ios, new RegExp(`\\.${shape}\\{`));
  assert.match(read('view-calendario.js'), /mark-legend-/);
});

});

// ── Origen: tests/v74.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v74.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const css = __imp13;
const projectFileExists = __imp14;
// v74 (Apple Balanced, fases 1-3): sistema de tokens, contraste AA y
// Ajustes. Comportamiento real donde se puede (vista pintada, cálculo
// de contraste sobre los valores efectivos); lo que solo lee fuentes
// lleva el prefijo [texto] para que el conteo no lo cuente como cobertura.
const plano = projectFileExists('app.js');
const imp = n => import(plano ? `../${n}` : `../js/${n}`);
const M = await imp('model.js');
const { createViewAjustes } = await imp('view-ajustes.js');

// ---------- 1 · tokens ----------
test('1.1 ninguna variable con nombre hash: todas con nombre de uso', () => {
  assert.doesNotMatch(css, /--(?:c|fsx)-[0-9a-f]{6}\b/);
  assert.doesNotMatch(css, /--radius-[0-9a-f]{6}\b/);
});

test('1.2 toda variable usada está definida (salvo --i, índice inline de animación)', () => {
  const defined = new Set([...css.matchAll(/(--[a-z0-9-]+)\s*:/g)].map(m => m[1]));
  const used = new Set([...css.matchAll(/var\((--[a-z0-9-]+)/g)].map(m => m[1]));
  const missing = [...used].filter(u => !defined.has(u) && u !== '--i');
  assert.deepEqual(missing, []);
});

test('1.3 ninguna variable definida queda sin usar (sin tokens muertos)', () => {
  const root = css.slice(css.indexOf(':root{'), css.indexOf('html[data-theme="light"]{'));
  const names = [...root.matchAll(/(--(?:c|fs|radius|previsto|today|tabbar|scrim|toast|sheet|overdue|tab-idle|white|ink|bar|seg|switch|legend|mini|add|highlight)[a-z0-9-]*)\s*:/g)]
    .map(m => m[1]);
  // Los de la escala pública (--fs-xs, --radius-md…) pueden usarse solo desde JS/inline.
  const dead = names.filter(n => !css.includes(`var(${n})`) &&
    !/^--(?:fs|radius)-(?:xs|sm|md|lg|base|body|xl|2xl|3xl|display)$/.test(n) && n !== '--radius-pill');
  assert.deepEqual(dead, []);
});

// ---------- 2 · contraste AA de los pares de tokens (valores efectivos) ----------
const toks = b => Object.fromEntries([...b.matchAll(/(--[a-z0-9-]+):([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const afterRoot = css.split(':root{')[1];
const DARK = toks(afterRoot.split('html[data-theme="light"]{')[0]);
const LIGHT = { ...DARK, ...toks(afterRoot.split('html[data-theme="light"]{')[1].split('}')[0]) };
const rgba = v => {
  if (v.startsWith('#')) { let h = v.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join('');
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).concat(1); }
  const p = v.match(/rgba?\(([^)]+)\)/)[1].split(',').map(Number); return [p[0], p[1], p[2], p[3] ?? 1];
};
const over = (t, b) => [0, 1, 2].map(i => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };

for (const [theme, T] of [['oscuro', DARK], ['claro', LIGHT]]) {
  test(`2.1 contraste AA (≥4,5:1) del texto sobre fondo y superficies en ${theme}`, () => {
    for (const fg of ['--text', '--dim', '--silver'])
      for (const bg of ['--bg', '--surface', '--surface2']) {
        const b = rgba(T[bg]), r = ratio(over(rgba(T[fg]), b), b);
        assert.ok(r >= 4.5, `${fg} sobre ${bg} en ${theme}: ${r.toFixed(2)}:1`);
      }
  });
  test(`2.2 contraste AA de los estados (peligro, ok, aviso) sobre su fondo en ${theme}`, () => {
    const surface = rgba(T['--surface']);
    for (const [fg, bg] of [['--danger', '--danger-bg'], ['--ok', '--ok-bg'], ['--amber', '--amber-bg']]) {
      const b = over(rgba(T[bg]), surface), r = ratio(rgba(T[fg]), b);
      assert.ok(r >= 4.5, `${fg} sobre ${bg} en ${theme}: ${r.toFixed(2)}:1`);
    }
  });
  test(`2.3 contraste AA del texto sobre el color de acento (botón principal) en ${theme}`, () => {
    const r = ratio(rgba(T['--on-accent']), rgba(T['--accent']));
    assert.ok(r >= 4.5, `${r.toFixed(2)}:1`);
  });
}

test('[texto] 2.4 sin opacidad que rebaje por debajo de AA el texto secundario en claro', () => {
  assert.doesNotMatch(css, /\.menu-context\.secondary\{[^}]*opacity/);
  assert.doesNotMatch(css, /\.month-nav \.title \.chev\{[^}]*opacity/);
});

// ---------- 3 · Ajustes ----------
const header = (t) => `<header><h1>${t}</h1></header>`;
const field = (l, i) => `<div class="field"><label>${l}</label>${i}</div>`;
const ctx = (st, session, e2e) => ({ getState: () => st, save: () => true, render: () => {}, toast: () => {},
  openSheet: () => {}, closeSheet: () => {}, field, header, holidayName: () => null,
  holidaysForYear: () => [], holidayYearsLoaded: () => [2026], vacMode: () => 'naturales',
  vacUsedCount: () => 0, today: () => '2026-12-11', clampPeriod: p => p,
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`, prefs: {}, corrupt: {},
  safeGet: () => String(Date.now()), syncPill: () => '', syncStatusText: () => 'Al día',
  syncClient: { session }, getCatKind: () => 'gasto', readHistory: () => [], localHolidayEntries: () => [],
  e2eState: () => e2e, getSubView: () => 'cuenta' }); // v195: subpantalla Cuenta
const st = () => { const s = M.emptyState(); s.onboarded = true; return s; };
const session = { user: { email: 'ana@example.com' } };

test('3.1 Ajustes con cuenta: acciones destructivas plegadas en «Opciones avanzadas», todas presentes', () => {
  const html = createViewAjustes(ctx(st(), session, 'off')).renderAjustes();
  assert.doesNotMatch(html, /\bundefined\b|\bNaN\b/);
  const a = html.indexOf('<details class="privacy-fold adv-fold">');
  assert.ok(a > 0, 'hay bloque avanzado');
  const adv = html.slice(a, html.indexOf('</details>', a));
  for (const act of ['sync-delete-cloud', 'sync-delete-account']) {
    assert.ok(adv.includes(`data-action="${act}"`), `${act} dentro de avanzadas`);
    assert.match(adv, new RegExp(`class="set-row set-action danger" data-action="${act}"`));
  }
  // lo habitual sigue a la vista, fuera del plegable
  for (const act of ['sync-now', 'sync-logout', 'sync-e2e'])
    assert.ok(html.includes(`data-action="${act}"`) && !adv.includes(`data-action="${act}"`), act);
});

test('3.2 Ajustes con cuenta: el estado del cifrado es visible, no está plegado', () => {
  const sin = createViewAjustes(ctx(st(), session, 'off')).renderAjustes();
  const a = sin.indexOf('<details class="privacy-fold adv-fold">');
  const i = sin.indexOf('<strong>Sin cifrar:</strong>'); // v195: detalle de una línea
  assert.ok(i > 0 && i < a, 'aviso de «sin cifrado» antes del plegable');
  const con = createViewAjustes(ctx(st(), session, 'on')).renderAjustes();
  assert.match(con, /<strong>Activado:<\/strong> la nube va cifrada/);
  assert.doesNotMatch(con, /Sin cifrar:/);
});

test('3.3 Ajustes sin cuenta: sin plegable avanzado y sin acciones de borrado de nube', () => {
  const html = createViewAjustes(ctx(st(), null, 'off')).renderAjustes();
  assert.doesNotMatch(html, /adv-fold|sync-delete-cloud|sync-delete-account/);
  assert.match(html, /data-action="sync-login"/);
  assert.match(html, /data-action="sync-signup"/);
});

});

// ── Origen: tests/v88-ajustes.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v88-ajustes.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
const join = __imp9;
const dirname = __imp10;
const fileURLToPath = __imp11;
const M = __imp4;
const createViewAjustes = __imp5;
// v88 · Ajustes rediseñado como lista agrupada. El binding de eventos está en
// actions.js (por data-action e id): si alguno se pierde, el ajuste deja de
// funcionar sin que nada falle. Estas listas son las de v86.

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const ios = read('styles.css').split('/* ── Fase 4d · capa iOS')[1], css = read('styles.css'), actions = read('actions.js');

globalThis.navigator ??= {};
if (!('vibrate' in globalThis.navigator)) globalThis.navigator.vibrate = () => {};

const mk = ({ session = null, e2e = 'off', corrupt = {}, st = M.emptyState(), more = {} } = {}) => ({
  getState: () => st, header: t => `<header><h1>${t}</h1></header>`, holidayYearsLoaded: () => [2026],
  vacMode: () => 'naturales', today: () => '2026-12-11', dias: n => `${n} ${n === 1 ? 'día' : 'días'}`,
  corrupt, safeGet: () => String(Date.now() - 40 * 864e5),
  syncStatusText: () => 'Al día', syncClient: { session },
  localHolidayEntries: () => [['2026-12-25', 'Fiesta <b>x</b>']],
  readHistory: () => [{ at: '2026-12-11T10:00:00', label: 'Bote <i>apuntado</i>' }],
  readErrorLog: () => [{ message: 'fallo <u>x</u>', at: '2026-12-11T10:00:00', version: 'v' }],
  gesturesOff: () => false, e2eState: () => e2e,
  autoBackupInfo: () => ({ rows: [{ at: Date.parse('2026-12-10T10:00:00') }, { at: 0 }, { at: 1 }], warning: 'aviso <i>' }),
  ...more,
});
const stFull = () => { const s = M.emptyState(); Object.assign(s.settings, { spendHorizon: 'payday', nextPayDate: '2027-01-15',
  salaryCents: 123456, weeklyContractMinutes: 2400, municipality: 'Xàtiva "x" <b>' }); return s; };
// v195: Ajustes es índice con subpantallas push; el conjunto de
// acciones/ids se comprueba sobre índice + todas las subpantallas.
const render = o => [null, 'dinero', 'turnos', 'apariencia', 'datos', 'cuenta', 'avanzado']
  .map(sub => createViewAjustes({ ...mk(o), getSubView: () => sub }).renderAjustes()).join('');
const ESCENARIOS = {
  'con sesión': () => render({ session: { user: { email: 'ana@e.com' } }, st: stFull(), corrupt: { raw: '{' } }),
  'sin sesión': () => render({ st: stFull() }),
  // estados vacíos: sin festivos, errores, historial ni copias automáticas
  'vacío': () => render({ more: { localHolidayEntries: () => [], readHistory: () => [], readErrorLog: () => [],
    autoBackupInfo: () => ({ rows: [], warning: '' }) } }),
};

// data-action que el binding de actions.js/app.js espera encontrar en Ajustes.
const ACCIONES_SESION = ['sync-now', 'sync-logout', 'sync-e2e', 'sync-delete-cloud', 'sync-delete-account'];
const ACCIONES_SIEMPRE = ['export', 'import', 'export-csv-movements', 'export-csv-bote', 'restore-auto', 'restore-auto-prev',
  'restore-auto-prev2', 'holiday-region', 'add-local-holiday', 'del-local-holiday', 'spend-horizon', 'bote-income',
  'theme', 'vibration', 'gestures-toggle', 'export-error-log', 'clear-error-log', 'history-clear'];
const IDS = ['set-work', 'set-vac', 'set-weekly-contract', 'set-day-cutoff', 'set-salary', 'set-next-pay',
  'lh-date', 'lh-name', 'storage-usage'];

test('v88 · Ajustes conserva todos los data-action e ids que espera el binding', () => {
  const con = ESCENARIOS['con sesión'](), sin = ESCENARIOS['sin sesión']();
  for (const a of [...ACCIONES_SESION, ...ACCIONES_SIEMPRE, 'export-corrupt', 'corrupt-accept'])
    assert.ok(con.includes(`data-action="${a}"`), `con sesión: falta ${a}`);
  for (const a of ['sync-login', 'sync-signup']) assert.ok(sin.includes(`data-action="${a}"`), `sin sesión: falta ${a}`);
  for (const id of IDS) assert.ok(con.includes(`id="${id}"`), `falta id ${id}`);
  // y cada uno de esos data-action/id sigue siendo cosa de actions.js o app.js
  const fuentes = actions + read('app.js') + read('sync-ui.js');
  for (const a of [...ACCIONES_SESION, ...ACCIONES_SIEMPRE, 'sync-login', 'sync-signup', 'export-corrupt', 'corrupt-accept'])
    assert.ok(fuentes.includes(`'${a}'`) || fuentes.includes(`"${a}"`) || fuentes.includes(`${a}:`), `nadie maneja ${a}`);
  for (const id of IDS.filter(i => i.startsWith('set-')))
    assert.ok(actions.includes(`'${id}'`), `actions.js no escucha #${id}`);
});

for (const [nombre, f] of Object.entries(ESCENARIOS)) {
  test(`v88 · Ajustes (${nombre}): sin undefined/NaN, sin style en línea y con el texto de usuario escapado`, () => {
    const html = f();
    assert.doesNotMatch(html, /\bundefined\b|\bNaN\b/);
    assert.doesNotMatch(html, /\sstyle=/);
    for (const crudo of ['<b>x</b>', '<i>apuntado</i>', '<u>x</u>', 'aviso <i>', 'Xàtiva "x" <b>'])
      assert.ok(!html.includes(crudo), `sin escapar: ${crudo}`);
  });
  test(`v88 · Ajustes (${nombre}): accesibilidad de campos, interruptores y grupos`, () => {
    const html = f();
    for (const m of html.matchAll(/<label class="set-row" for="([^"]+)"/g))
      assert.ok(html.includes(`id="${m[1]}"`), `label for huérfano: ${m[1]}`);
    for (const m of html.matchAll(/<button class="switch[^"]*"[^>]*>/g))
      assert.match(m[0], /role="switch"[^>]*aria-label="[^"]+"[^>]*aria-checked="(true|false)"|aria-label="[^"]+"[^>]*role="switch"/, m[0]);
    // todo icono se dibuja (icon() devuelve un svg vacío si el nombre no existe)
    assert.doesNotMatch(html, /focusable="false"><\/svg>/);
    // cada <h2> es título de grupo, fuera de la tarjeta
    const h2 = [...html.matchAll(/<h2>/g)].length, grupos = [...html.matchAll(/<section class="set-group"><h2>/g)].length;
    assert.equal(h2, grupos);
    assert.doesNotMatch(html, /class="card settings-card"/);
    // los botones de texto (solo texto) llevan role implícito de botón con etiqueta visible
    for (const m of html.matchAll(/<button class="set-row set-action[^"]*" data-action="[^"]+">([^<]*)<\/button>/g))
      assert.ok(m[1].trim().length > 2, 'acción sin texto');
  });
}

test('v88 · Ajustes: los campos cumplen lo que iOS exige (≥16 px sin zoom, objetivo de 44 px)', () => {
  assert.match(css, /--fs-base:max\(16px/);
  const input = ios.match(/\.set-input\{([^}]*)\}/)[1];
  assert.match(input, /font-size:var\(--fs-base\)/, 'por debajo de 16 px iOS hace zoom al enfocar');
  assert.match(input, /min-height:44px/);
  assert.match(ios, /\.set-row\{[^}]*min-height:52px/); // v197: primera .set-row ya no es la de Ajustes
  assert.match(ios, /\.set-input:focus-visible\{[^}]*outline:/);
  assert.match(ios, /\.set-input::placeholder\{[^}]*opacity:1/);
});

test('v88 · Ajustes: a 320 px el campo numérico conserva sitio', () => {
  const m = ios.match(/@media \(max-width:340px\)\{\s*\.set-row[\s\S]*?\n\}/);
  assert.ok(m, 'falta el bloque de 320 px de Ajustes');
  assert.match(m[0], /\.set-input\{flex-basis:4\.5rem\}/);
  // con el marcador visible («Ninguno», «Sin fijar») el campo necesita sitio: a 320 px se veía «Ningu»
  assert.match(m[0], /\.set-input:placeholder-shown\{flex-basis:6rem\}/);
  assert.match(m[0], /\.set-input\.wide:placeholder-shown\{flex-basis:9rem\}/);
});

test('v88 · Ajustes: el CSS que exigen los tests de v9 sigue en styles.css (formulario de festivos)', () => {
  assert.match(css, /\.holiday-form[^{]*\{[^}]*display:grid/);
  assert.match(css, /\.holiday-form input\{[^}]*min-width:0/);
});

test('v88 · Ajustes: ningún hex crudo de color de sistema y los iconos nuevos existen', () => {
  const nuevo = ios.slice(ios.indexOf('/* v88 · Ajustes'))
    // v288: excepción estrecha, color literal de página en la
    // banda #top-edge y la compacta; ningún otro hex.
    .replace(/(html\[data-theme="light"\] )?#(top-edge|compact-bar)\{[^}]*\}/g, '');
  assert.doesNotMatch(nuevo, /#[0-9a-fA-F]{3,8}\b/, 'usa tokens, no hex');
  const util = read('util.js');
  for (const n of ['user', 'cloud', 'lock', 'pulse', 'download', 'upload', 'coins', 'bolt', 'sliders', 'trash'])
    assert.match(util, new RegExp(`\\n  ${n}: '`), `icono ${n}`);
});

});

__imp1('v318 · toast de error/Deshacer no inert tras hoja y foco no cae en keepalive', async () => {
  const fs = await import('node:fs');
  const toast = fs.readFileSync(new URL('../toast.js', import.meta.url), 'utf8');
  __imp2.doesNotMatch(toast, /root\.inert = !!document\.body/);
  const rr = fs.readFileSync(new URL('../render-restore.js', import.meta.url), 'utf8');
  __imp2.match(rr, /active-page/);
  __imp2.match(rr, /nav-keepalive/);
});

__imp1('v320 · texto grande: fuente navegador, tokens y título día sin elipsis', async () => {
  const fs = await import('node:fs');
  const css = fs.readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  __imp2.match(css, /html\{[^}]*font-size:100%/);
  __imp2.doesNotMatch(css, /--fs-(note|row|list-amount):\d+px/);
  __imp2.match(css, /\.sheet-head\.day-nav-head h2\{[^}]*4vw/);
  __imp2.match(css, /\.day-nav-head \.sheet-nav-btn\{font-size:max\(12px,min\(\.9375rem,4vw\)\)/);
});
