// v217 · prompt visual sobre v216, respetando las preferencias de Adri:
// barra WhatsApp sin nombres (30px, trisquel sin fondo), Patrimonio
// total mandando en Hoy y «Puedes gastar» solo en Finanzas. V3/S1 del
// prompt no se aplican: chocarían con esa barra. El resto seguro sí.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import { createUIState, UI_KEYS } from '../ui-state.js';
import { buildSeed } from './seed.mjs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const css = read('ios.css') + '\n' + read('styles.css');

test('v217 S4: calendarWeek agrupa lunes-domingo sin inventar cifras', () => {
  const st = buildSeed(M, '2026-12-20'); // domingo
  st.settings.weeklyContractMinutes = 2400;
  st.shifts.push({ id: 'w-partido', date: '2026-12-14', type: 'trabajado',
    start: '09:00', end: '13:00', start2: '17:00', end2: '21:00',
    shiftMode: 'partido', note: '', auto: false });
  const w = M.calendarWeek(st, '2026-12-20', {
    today: '2026-12-20', holidayName: d => d === '2026-12-25' ? 'Navidad' : null });
  assert.equal(w.weekStart, '2026-12-14');
  assert.equal(w.weekEnd, '2026-12-20');
  assert.equal(w.days.length, 7);
  assert.equal(w.days[0].minutes, 480);
  assert.equal(w.days[5].type, 'trabajado'); // sábado 19, seed
  assert.equal(w.days[6].date, '2026-12-20');
  assert.ok(w.workedMinutes >= 960);
  assert.equal(w.contractMinutes, 2400);
  assert.equal(w.boteCents, 5860);
  assert.ok(w.days.some(d => d.bote?.status === 'pendiente'));
  assert.ok(w.days.some(d => d.payments.some(p => p.status === 'vencido')));
});

test('v217 S4: ui-state admite calWeek y la pref calView nace en Mes', () => {
  assert.ok(UI_KEYS.includes('calWeek'));
  const { ui, setUI } = createUIState({ calWeek: '2026-12-14' });
  setUI({ calWeek: '2026-12-21' });
  assert.equal(ui.calWeek, '2026-12-21');
  const store = read('store.js');
  assert.match(store, /prefs\.calView = prefs\.calView === 'semana' \? 'semana' : 'mes'/);
  assert.match(store, /calView: prefs\.calView === 'semana' \? 'semana' : 'mes'/);
  assert.doesNotMatch(store, /delete prefs\.calView/);
});

test('v217 V1: a ≤260px las filas y tiles envuelven, no parten ni cortan', () => {
  assert.match(css, /@media \(max-width:260px\)/);
  assert.match(css, /\.pay-unified\{grid-template-columns:30px minmax\(0,1fr\) 36px;grid-template-areas:\"ico title more\" \"detail detail detail\"/); // detalle a ancho completo: nada de letra a letra
  assert.doesNotMatch(css, /\.home-tile/); // v220: tarjeta bajo Mi dinero fuera
  assert.match(css, /\.pay-unified \.title\{overflow-wrap:normal;hyphens:none\}/);
});

test('v217 V2: hoja de movimiento compacta, coma alcanzable sobre el botón', () => {
  assert.match(css, /\.movement-sheet \.keypad button\{min-height:44px;height:44px/);
  assert.match(css, /\.movement-sheet \.sheet-row\{min-height:44px/);
  const dinero = read('sheets-dinero.js');
  assert.match(dinero, /className: 'movement-sheet'/);
  // v250 P2-13: un solo guardar, el de abajo (antes también arriba).
  assert.doesNotMatch(dinero, /topSave/);
  assert.match(dinero, /nav: 'cancel', detent: 'tall', className: 'movement-sheet'/);
});

test('v217 V4: leyenda y marcadores con forma, no solo color', () => {
  // v250 P2-18: solo lo presente en el mes, en rejilla alineada.
  assert.match(css, /\.legend\{display:grid;grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
  for (const shape of ['dot-trab', 'dot-libre', 'dot-vac', 'dot-baja', 'dot-festivo', 'dot-prev'])
    assert.match(css, new RegExp(`\\.legend \\.dot\\.${shape}\\{`));
  assert.match(css, /clip-path:polygon\(50% 0,100% 50%,50% 100%,0 50%\)/); // rombo festivo
  const cal = read('view-calendario.js');
  assert.match(cal, /class="legend legend-\$\{[^}]+\}" aria-label="Leyenda del calendario"/); // v250 P2-18
});

test('v217 V5/V6: Entra/Sale con signo y color simétricos; previsión en negrita', () => {
  const fin = read('view-finanzas.js');
  assert.match(fin, /fin-flow entra[\s\S]*?fvalue pos/);
  assert.match(fin, /fin-tile-label[\s\S]*?fin-tile-value neg/); // v258 tiles
  assert.match(fin, /<strong class="forecast-amount">\$\{M\.fmtEUR\(forecastBote\)\}<\/strong>/);
  assert.match(css, /\.fin-flow\.sale \.fvalue\{color:var\(--danger\)\}/);
  assert.doesNotMatch(css, /\.neg\{color:var\(--text\)\}/);
});

test('v217 V7: iconos propios y contraste de more-btn/Apuntar/Transferencia', () => {
  const util = read('util.js');
  assert.match(util, /palette:/);
  assert.match(util, /vibrate:/);
  const ajustes = read('view-ajustes.js');
  assert.match(ajustes, /indexRow\('apariencia', 'palette'/);
  assert.match(ajustes, /switchRow\('vibrate'/);
  assert.doesNotMatch(ajustes, /'bolt', 'orange', 'Apariencia'/);
  assert.match(css, /\.more-btn\{color:var\(--text\)/);
  assert.match(css, /\.pay-btn\{[^}]*background:var\(--pay-btn-bg\)/);
  assert.match(css, /\.quick-actions button\{[^}]*white-space:normal/);
});

test('v217 S2: Añadir agrupa Dinero y Trabajo, data-menu intactos', () => {
  const misc = read('sheets-misc.js');
  assert.match(misc, /menu-context">Dinero</);
  assert.match(misc, /menu-context secondary">Trabajo</);
  assert.doesNotMatch(misc, /Lo frecuente|También puedes/);
  // v261: rejilla + héroe + filas pequeñas; acciones intactas.
  for (const k of ['gasto', 'ingreso', 'transfer', 'bote', 'shift', 'hora', 'close-day'])
    assert.match(misc, new RegExp(`(tile|small)\\('${k}'|data-menu="${k}"`));
});

test('v217 S3: Cerrar el día elevado como tarjeta y vencidos plegables en Finanzas', () => {
  const hoy = read('view-hoy.js');
  assert.match(hoy, /work-elevated-note|Tu turno acabó a las/);
  assert.match(hoy, /cerrado ✓|Día cerrado/);
  assert.match(css, /\.work-strip\.elevated\{[^}]*border-color:var\(--accent\)/);
  const fin = read('view-finanzas.js');
  assert.match(fin, /<details class="fold overdue-fold">/);
  assert.match(fin, /vencidosTotal/); assert.match(fin, /fold-count/);
});

test('v217 S5: tarjeta de estado en Ajustes y Cuenta/Datos justo debajo', () => {
  const ajustes = read('view-ajustes.js');
  assert.match(ajustes, /settings-status/);
  assert.match(ajustes, /Última copia/);
  const iStatus = ajustes.indexOf('settings-status');
  const iCuenta = ajustes.indexOf("indexRow('cuenta'");
  const iDatos = ajustes.indexOf("indexRow('datos'");
  const iDinero = ajustes.indexOf("indexRow('dinero'");
  assert.ok(iStatus > -1 && iStatus < iCuenta && iCuenta < iDatos && iDatos < iDinero,
    'estado, Cuenta, Datos y luego el resto');
});

test('v217 S4 UI: selector Mes|Semana, navegación y filas que abren el día', () => {
  const cal = read('view-calendario.js');
  assert.match(cal, /data-action="cal-view" data-v="mes"/);
  assert.match(cal, /data-action="cal-view" data-v="semana"/);
  assert.match(cal, /data-action="cal-week" data-d="-7"/);
  assert.match(cal, /data-action="cal-week" data-d="7"/);
  assert.match(cal, /data-action="cal-week-today"/);
  assert.match(cal, /week-day-row/);
  assert.match(cal, /calendarWeek\(getState\(\)/);
  const actions = read('actions.js');
  assert.match(actions, /'cal-view':/);
  assert.match(actions, /'cal-week':/);
  assert.match(actions, /'cal-week-today':/);
});

test('v217 guardas Adri: barra sin nombres, Patrimonio en Hoy, trisquel sin fondo', () => {
  const hoy = read('view-hoy.js');
  assert.match(hoy, /Mi dinero/); // v220
  assert.doesNotMatch(hoy, /spend-kicker">Puedes gastar/);
  assert.match(css, /background-color:rgba\(15,15,15,\.48\)/ /* v233: reposo más opaco, antes .78 */);
  assert.match(read('constants.js'), /aine-v263/);
});
