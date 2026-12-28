import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const M = await import('../model.js');
const { createViewHoy } = await import('../view-hoy.js');

function view(shifts) {
  const st = M.emptyState();
  st.onboarded = true;
  st.shifts = shifts;
  return createViewHoy({
    getState: () => st, save: () => true, render: () => {}, toast: () => {},
    openSheet: () => {}, closeSheet: () => {}, header: t => `<h1>${t}</h1>`,
    holidayName: () => null, today: () => '2026-12-21', prefs: {},
    corrupt: { decisionPending: false }, safeGet: () => null,
    setTab: () => {}, setFinMonth: () => {}, openBoteSheet: () => {},
    openDaySheet: () => {}, syncClient: { session: null },
  });
}

// Adri (2026-12-21): «En el calendario, los días de previsto pon el
// horario» y «día libre también previsto». La celda del previsto
// enseñaba «8 h»; debe enseñar el horario compacto. Un libre futuro
// es un libre previsto (distinto del libre ya pasado), sin tipo nuevo
// en los datos: el tipo sigue siendo «libre» y lo previsto se deriva
// de la fecha, así sync/formato no cambian.
test('v230 previsto: la celda enseña el horario, no las horas', () => {
  const hoy = view([
    { id: 'a', date: '2026-12-22', type: 'previsto', start: '09:00', end: '17:00' },
    { id: 'b', date: '2026-12-23', type: 'previsto', start: '10:30', end: '18:30' },
    { id: 'c', date: '2026-12-24', type: 'previsto', shiftMode: 'partido',
      start: '09:00', end: '13:00', start2: '19:00', end2: '23:00' },
    { id: 'd', date: '2026-12-25', type: 'previsto', start: '19:00', end: '03:00' },
  ]);
  const entero = hoy.dayCell('2026-12-22');
  assert.match(entero, /class="meta schedule">9–17</);
  assert.doesNotMatch(entero, /8 h/);
  assert.match(entero, /turno 09:00 a 17:00/);
  // Con minutos no cabe en una línea a texto grande: inicio y fin
  // apilados, enteros.
  const minutos = hoy.dayCell('2026-12-23');
  assert.match(minutos, /class="meta schedule schedule-2 meta-lines"><span>10:30<\/span><span>–18:30<\/span>/);
  // Partido: un tramo por línea.
  const partido = hoy.dayCell('2026-12-24');
  assert.match(partido, /class="meta schedule schedule-2 meta-lines"><span>9–13<\/span><span>19–23<\/span>/);
  // Cruza medianoche: compacto en una línea.
  assert.match(hoy.dayCell('2026-12-25'), /class="meta schedule">19–3</);
});

test('v230 libre futuro = libre previsto; libre pasado, libre a secas', () => {
  const hoy = view([
    { id: 'a', date: '2026-12-20', type: 'libre', start: null, end: null },
    { id: 'b', date: '2026-12-22', type: 'libre', start: null, end: null },
  ]);
  const pasado = hoy.dayCell('2026-12-20');
  assert.doesNotMatch(pasado, /libre-previsto/);
  assert.match(pasado, /class="meta word">Libre</);
  const futuro = hoy.dayCell('2026-12-22');
  assert.match(futuro, /class="day libre libre-previsto/);
  assert.match(futuro, /class="meta word word-2"><span>Libre<\/span><span>prev\.<\/span>/);
  assert.match(futuro, /aria-label="[^"]*Libre previsto/);
});

test('v230 superficies: semana, hoja del día y editor nombran el libre previsto', () => {
  assert.match(read('view-calendario.js'), /Libre previsto/);
  assert.match(read('sheets-dia.js'), /Libre previsto/);
  const css = read('ios.css') + read('styles.css');
  assert.match(css, /\.day\.libre-previsto/);
  assert.match(css, /\.day \.meta\.schedule/);
});

test('v230 versión aine-v301', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v308'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v308'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v301$/m);
});
