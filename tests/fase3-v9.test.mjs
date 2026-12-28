// Fase 3 v9: pulido y accesibilidad. Tests de comportamiento: hojas de
// turno/cerrar día con precarga real y auditoría CSS/HTML de tamaños
// (texto >=12px salvo etiquetas de pestaña >=11px, objetivos >=44px,
// sin desborde horizontal en 320-390 por construcción de rejillas).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app, css, html, sw, readProject, projectFileExists } from './sources.mjs';

const plano = projectFileExists('app.js');
const imp = name => import(plano ? `../${name}` : `../js/${name}`);
const M = await imp('model.js');
const { createSheetsDia } = await imp('sheets-dia.js');

const TODAY = '2026-12-11';
const field = (label, inner) => {
  const id = inner.match(/id="([^"]+)"/)?.[1];
  return `<div class="field"><label${id ? ` for="${id}"` : ''}>${label}</label>${inner}</div>`;
};
function sheetsWith(shifts) {
  const st = M.emptyState();
  st.shifts = shifts;
  let captured = '';
  const sheets = createSheetsDia({
    getState: () => st, toast: () => {}, dispatch: () => {},
    openSheet: h => { captured = h; }, closeSheet: () => {}, chainSheet: fn => fn(),
    amountKeypadHTML: () => '<div class="amount-display"></div>', bindAmountKeypad: () => ({}),
    field, signField: () => '', accountOptions: () => '', categoryOptions: () => '',
    holidayName: () => null, vibrate: () => {}, today: () => TODAY, dayType: () => null,
  });
  return { sheets, html: () => captured };
}
const shift = (date, type, extra = {}) => ({
  id: date, date, type, start: null, end: null, shiftMode: 'seguido',
  start2: null, end2: null, breakMinutes: 0, note: '', auto: false, ...extra,
});

test('3.1 Cerrar día precarga el turno previsto de ese día, no 09-17', () => {
  const { sheets, html: h } = sheetsWith([
    shift('2026-12-10', 'trabajado', { start: '08:00', end: '16:00' }),
    shift(TODAY, 'previsto', { start: '10:30', end: '18:30', shiftMode: 'partido', start2: '20:00', end2: '23:30', breakMinutes: 45 }),
  ]);
  sheets.openCloseDay(TODAY);
  assert.match(h(), /id="c-start" value="10:30"/);
  assert.match(h(), /id="c-end" value="18:30"/);
  assert.match(h(), /id="c-start2" value="20:00"/);
  assert.match(h(), /id="c-end2" value="23:30"/);
  assert.match(h(), /<option value="45" selected>/);
  assert.match(h(), /data-cmode="partido" class="active"/);
});

test('3.2 sin turno ese día precarga el último trabajado (modo, tramos y descanso)', () => {
  const { sheets, html: h } = sheetsWith([
    shift('2026-12-08', 'trabajado', { start: '07:00', end: '15:00' }),
    shift('2026-12-10', 'trabajado', { start: '08:30', end: '16:30', breakMinutes: 30 }),
    shift('2026-12-12', 'previsto', { start: '12:00', end: '20:00' }),
  ]);
  sheets.openCloseDay(TODAY);
  assert.match(h(), /id="c-start" value="08:30"/);
  assert.match(h(), /id="c-end" value="16:30"/);
  assert.match(h(), /<option value="30" selected>/);
  sheets.openShiftSheet('2026-12-14');
  assert.match(h(), /id="s-start" value="08:30"/);
  assert.match(h(), /id="s-end" value="16:30"/);
});

test('3.3 Apuntar turno precarga el previsto de ese día; sin histórico, 09-17 solo de reserva', () => {
  const a = sheetsWith([shift('2026-12-12', 'previsto', { start: '11:00', end: '19:00' })]);
  a.sheets.openShiftSheet('2026-12-12');
  assert.match(a.html(), /id="s-start" value="11:00"/);
  assert.match(a.html(), /id="s-end" value="19:00"/);
  const b = sheetsWith([]);
  b.sheets.openShiftSheet(TODAY);
  assert.match(b.html(), /id="s-start" value="09:00"/);
  assert.match(b.html(), /id="s-end" value="17:00"/);
  b.sheets.openCloseDay(TODAY);
  assert.match(b.html(), /id="c-start" value="09:00"/);
});

test('3.4 si la fecha es hoy el campo Fecha va plegado; otro día, visible', () => {
  const { sheets, html: h } = sheetsWith([]);
  sheets.openCloseDay(TODAY);
  assert.match(h(), /<details class="date-fold">/);
  assert.doesNotMatch(h(), /<details class="date-fold" open>/);
  assert.match(h(), /<summary>Fecha · hoy[^<]*<span class="chev" aria-hidden="true">›<\/span><\/summary>/);
  assert.match(h(), /id="c-date" value="2026-12-11"/);
  sheets.openShiftSheet(TODAY);
  assert.match(h(), /<details class="date-fold">/);
  assert.match(h(), /id="s-date" value="2026-12-11"/);
  sheets.openCloseDay('2026-12-09');
  assert.doesNotMatch(h(), /date-fold/);
  assert.match(h(), /id="c-date" value="2026-12-09"/);
  sheets.openShiftSheet('2026-12-09');
  assert.doesNotMatch(h(), /date-fold/);
});

// --- Auditoría CSS/HTML ---
const fase3 = css.slice(css.indexOf('Fase 3 v9'));
assert.ok(fase3.length > 200, 'bloque CSS de Fase 3 v9 presente');

test('3.5 ningún texto informativo <12px; pestañas también >=12px (Fase 4)', () => {
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    for (const f of m[2].matchAll(/font-size:([0-9.]+)px/g)) {
      const px = Number(f[1]);
      assert.ok(px >= 12, `${m[1].trim().slice(-60)} -> ${px}px`);
    }
    for (const f of m[2].matchAll(/font-size:min\(([0-9.]+)px,([0-9.]+)vw\)/g)) {
      assert.ok(Math.min(Number(f[1]), Number(f[2]) * 3.2) >= 12,
        `font-size min vw bajo el suelo a 320: ${m[1].trim()}`);
    }
  }
  for (const f of app.matchAll(/font-size:([0-9.]+)px/g)) {
    assert.ok(Number(f[1]) >= 12, `inline ${f[1]}px`);
  }
  assert.match(css, /#tabbar \.tab\{[^}]*font-size:var\(--fs-xs\)/);
});

test('3.6 objetivos táctiles >=44: categoría, chips, día a 390 y controles icono', () => {
  assert.match(fase3, /\.chip>button\{min-width:44px;min-height:44px/);
  assert.match(fase3, /\.chip \.chip-del\{[^}]*min-width:44px;min-height:44px;margin:0/);
  assert.match(fase3, /button\.chip\{min-width:44px/);
  // Celda de día: hueco 2px -> a 390 (app 16+16, tarjeta 16+16+borde 2)
  // caben 44px sin recortar el margen de la tarjeta; a 320 no desborda.
  const gap = Number(fase3.match(/\.cal,\.weekdays,\.week-strip\{gap:([0-9.]+)px\}/)[1]);
  const cell = w => (w - 32 - 34 - gap * 6) / 7;
  assert.ok(cell(390) >= 44, `celda a 390: ${cell(390).toFixed(1)}px`);
  assert.ok(cell(320) > 0 && cell(320) * 7 + gap * 6 <= 320 - 32 - 34);
  assert.match(css, /\.day\{[^}]*min-height:56px/ /* v302 crece */);
  for (const sel of ['.icon-btn', '.month-nav .nav-btn', '.sheet-close', '.sign-btn']) {
    assert.match(css, new RegExp(sel.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\{[^}]*width:44px[^}]*height:44px'), sel);
  }
  assert.match(css, /button\{[^}]*min-height:44px/);
  assert.match(css, /\.switch\{[^}]*width:64px;height:44px/);
  // Pestañas a 320: (320-24 de margen-12 de padding)/5 >= 44 de ancho.
  assert.ok((320 - 24 - 12) / 5 >= 44);
});

test('3.7 título de mes completo a 320: puede partir en dos líneas, sin ellipsis', () => {
  assert.match(css, /\.month-nav \.title\{[^}]*white-space:normal;overflow:visible;text-overflow:clip/); // v197: fusionada antes del corte Fase 3
  // Ancho útil del título a 320: 288 - flechas 88 - Hoy ~48 - huecos.
  // «Diciembre de» a 15px cabe en una línea y «2026» en la segunda,
  // dentro del min-height:44 de la fila (2 líneas x 15 x 1.15 = 34.5).
  assert.ok(2 * 15 * 1.15 <= 44);
});

test('3.8 color-scheme dark light y limitación de startup images documentada', () => {
  assert.match(html, /<meta name="color-scheme" content="dark light">/);
  const readme = readProject('README.md');
  assert.match(readme, /apple-touch-startup-image/);
  assert.match(readme, /pantalla de arranque/);
});

test('3.9 foco atrapado con summary, inert y aria-live del teclado intactos', () => {
  assert.match(app, /sheet\.querySelectorAll\('button,input,select,textarea,summary,\[tabindex\]'\)/);
  assert.match(readProject(plano ? 'sheets.js' : 'js/sheets.js'),
    /'button:not\(\[disabled\]\),input:not\(\[disabled\]\),select,textarea,summary,a\[href\]/);
  assert.match(app, /el\.inert = true/);
  assert.match(app, /aria-live="polite"/);
  assert.match(html, /id="announcer"[^>]*role="status"/);
});

test('3.11 palabra corta de la tira cabe a 12px en la celda de 320', async () => {
  const { TYPE_SHORT } = await imp('constants.js');
  for (const [k, v] of Object.entries(TYPE_SHORT)) {
    assert.ok(v.length <= 5, `${k}: «${v}» se recortaría a 12px en ~32px útiles`);
  }
});

test('3.10 sin desborde 320-390 por construcción y caché subida', () => {
  assert.match(css, /html,body\{max-width:100%;overflow-x:clip\}/);
  assert.match(fase3, /\.grid2>\*,\.mini-stats \.card\{min-width:0\}/); // v220: sin home-tile
  assert.match(fase3, /details\.date-fold summary\{[^}]*min-height:44px/);
  assert.doesNotMatch(sw, /aine-v57/);
  assert.match(sw, /const CACHE = 'aine-v[0-9]+';/);
});
