// v88 · Ajustes rediseñado como lista agrupada. El binding de eventos está en
// actions.js (por data-action e id): si alguno se pierde, el ajuste deja de
// funcionar sin que nada falle. Estas listas son las de v86.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as M from '../model.js';
import { createViewAjustes } from '../view-ajustes.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const ios = read('ios.css'), css = read('styles.css'), actions = read('actions.js');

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
