// v302 · auditoría final v301. Cada caso nació en rojo antes de su arreglo.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import * as M from '../model.js';
import * as I from '../import-csv.js';
import * as Crypto from '../crypto.js';
import { hasData } from '../sync.js';
import * as Build from '../scripts/build.mjs';
import * as Holidays from '../scripts/check-holidays.mjs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const clone = v => JSON.parse(JSON.stringify(v));
const base = () => {
  const st = M.emptyState();
  st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; });
  return st;
};
const worked = (st, date) => st.shifts.push({
  id: 'shift-' + date, date, type: 'trabajado', start: '09:00', end: '17:00',
  shiftMode: 'seguido', start2: null, end2: null, breakMinutes: 0, note: '',
});
const boteState = ({ amount = 5000, note = 'vieja', at = 200, legAmount = amount,
  legAccount = 'efectivo', legId = 'leg-1', date = '2026-12-01' } = {}) => {
  const st = base();
  worked(st, date);
  st.movements.push({ id: legId, date, kind: 'ingreso', amountCents: legAmount,
    accountId: legAccount, category: 'Bote', note: 'Bote',
    link: { type: 'bote', id: 'bote-1' }, updatedAt: at });
  st.bote.push({ id: 'bote-1', date, amountCents: amount, status: 'cobrado',
    note, historical: false, incomeOff: false, method: legAccount === 'efectivo' ? 'efectivo' : 'tarjeta',
    cashCents: legAccount === 'efectivo' ? amount : 0,
    cardCents: legAccount === 'efectivo' ? 0 : amount,
    movementIds: [legId], movementId: legId, updatedAt: at });
  const fields = {};
  for (const k of Object.keys(st.bote[0])) if (k !== 'updatedAt') fields[k] = at;
  st.rowFieldUpdatedAt = { ['bote:' + date]: fields };
  return st;
};

test('A1 · backfill completo determinista aunque el cambio vaya al final', () => {
  const prev = base();
  prev.movements.push({ id: 'm1', date: '2026-12-01', kind: 'gasto',
    amountCents: 1000, accountId: 'banco', category: 'Otros', link: null,
    note: 'antes', updatedAt: 100 });
  const next = clone(prev);
  next.movements[0].note = 'después';
  M.stampStateChanges(prev, next, 200);
  const fields = next.rowFieldUpdatedAt['movements:m1'];
  assert.deepEqual(Object.keys(fields).sort(),
    Object.keys(next.movements[0]).filter(k => k !== 'updatedAt').sort());
  assert.equal(fields.note, 200);
  assert.equal(fields.amountCents, 100);
});

test('A1 · mapa parcial heredado se completa sin fingir edición nueva', () => {
  const prev = base();
  prev.movements.push({ id: 'm1', date: '2026-12-01', kind: 'gasto',
    amountCents: 1000, accountId: 'banco', category: 'Otros', link: null,
    note: 'igual', updatedAt: 100 });
  prev.rowFieldUpdatedAt = { 'movements:m1': { note: 150 } };
  const next = clone(prev);
  M.stampStateChanges(prev, next, 200, { movements: new Set() });
  const fields = next.rowFieldUpdatedAt['movements:m1'];
  assert.equal(fields.note, 150);
  assert.equal(fields.amountCents, 100);
  assert.equal(Object.keys(fields).length,
    Object.keys(next.movements[0]).filter(k => k !== 'updatedAt').length);
});

test('A1 · merge con mapa parcial no usa row.updatedAt: conflicto explícito', () => {
  const local = base(), cloud = base();
  const row = amount => ({ id: 'm1', date: '2026-12-01', kind: 'gasto',
    amountCents: amount, accountId: 'banco', category: 'Otros', link: null,
    note: 'igual' });
  local.movements.push({ ...row(1000), updatedAt: 300 });
  cloud.movements.push({ ...row(2000), updatedAt: 200 });
  local.rowFieldUpdatedAt = { 'movements:m1': { note: 300 } }; // falta amountCents
  const cloudFields = {};
  for (const k of Object.keys(cloud.movements[0])) if (k !== 'updatedAt') cloudFields[k] = 200;
  cloud.rowFieldUpdatedAt = { 'movements:m1': cloudFields };
  const merged = M.mergeStates(local, cloud, 1000, { baseAt: 50 });
  assert.ok(merged.conflicts.some(c => c.c === 'movements' && c.id === 'm1'),
    JSON.stringify(merged.conflicts));
  assert.equal(merged.state.movements[0].amountCents, 1000); // provisional local
});

test('A1 · la poda por tope retira filas enteras, nunca campos sueltos', () => {
  const local = base(), cloud = base();
  const stamps = {};
  stamps['movements:boundary'] = { amountCents: 999999, note: 1 };
  for (let i = 0; i < 50000; i++)
    stamps[`movements:m${i}`] = { amountCents: 100000 + i, note: 100000 + i };
  local.rowFieldUpdatedAt = stamps;
  const merged = M.mergeStates(local, cloud, 1000000);
  const maps = Object.values(merged.state.rowFieldUpdatedAt || {});
  assert.ok(maps.length > 0);
  assert.ok(maps.every(f => Object.keys(f).length === 2),
    'ninguna fila conservada queda parcial');
  assert.ok(maps.reduce((n, f) => n + Object.keys(f).length, 0) <= M.MAX_ROW_FIELD_STAMPS);
});

test('A2 · las patas siguen al ganador del núcleo, no al de la nota', () => {
  const local = boteState({ amount: 5000, note: 'vieja', at: 200, legId: 'leg-local' });
  const cloud = boteState({ amount: 4000, note: 'nueva', at: 200, legId: 'leg-cloud' });
  cloud.bote[0].updatedAt = 300;
  for (const k of Object.keys(cloud.rowFieldUpdatedAt['bote:2026-12-01']))
    cloud.rowFieldUpdatedAt['bote:2026-12-01'][k] = 100; // núcleo viejo
  cloud.rowFieldUpdatedAt['bote:2026-12-01'].note = 300; // solo nota nueva
  const merged = M.mergeStates(local, cloud, 1000, { baseAt: 50 });
  assert.deepEqual(merged.conflicts, []);
  assert.equal(merged.state.bote[0].amountCents, 5000);
  assert.equal(merged.state.bote[0].note, 'nueva');
  const legs = merged.state.movements.filter(m => merged.state.bote[0].movementIds.includes(m.id));
  assert.equal(legs.reduce((s, m) => s + m.amountCents, 0), 5000);
  assert.deepEqual(M.assertInvariants(merged.state), []);
});

test('A2 · patas que no suman: conflicto y el importe no se revierte', () => {
  const local = boteState({ amount: 5000, legAmount: 4000, note: 'vieja', at: 200, legId: 'leg-local' });
  const cloud = boteState({ amount: 4000, note: 'nueva', at: 200, legId: 'leg-cloud' });
  cloud.bote[0].updatedAt = 300;
  for (const k of Object.keys(cloud.rowFieldUpdatedAt['bote:2026-12-01']))
    cloud.rowFieldUpdatedAt['bote:2026-12-01'][k] = 100;
  cloud.rowFieldUpdatedAt['bote:2026-12-01'].note = 300;
  const merged = M.mergeStates(local, cloud, 1000, { baseAt: 50 });
  assert.ok(merged.conflicts.some(c => c.c === 'bote'), JSON.stringify(merged.conflicts));
  assert.equal(merged.state.bote[0].amountCents, 5000);
});

test('M2 · mover bote contra edición en fecha vieja: conflicto sin duplicar', () => {
  const local = boteState({ date: '2026-12-02', amount: 5000, at: 300, legId: 'leg-local' });
  const cloud = boteState({ date: '2026-12-01', amount: 6000, at: 200, legId: 'leg-cloud' });
  const merged = M.mergeStates(local, cloud, 1000, { baseAt: 50 });
  assert.ok(merged.conflicts.some(c => c.c === 'bote'), JSON.stringify(merged.conflicts));
  assert.equal(merged.state.bote.length, 1);
  assert.equal(M.boteInRange(merged.state, '2026-12-01', '2026-12-31').totalCents, 5000);
});

test('M1 · canónico sin Efectivo y con huérfano: no inventa ni remapea', () => {
  const raw = { version: 2, schemaVersion: 2, onboarded: true,
    accounts: [{ id: 'banco', name: 'Banco', type: 'banco', openingCents: 0,
      openingDate: null, openingBaselineCents: 0, confirmed: true }],
    movements: [{ id: 'm1', date: '2026-12-01', kind: 'gasto', amountCents: 100,
      accountId: 'fantasma', category: 'Otros', note: '', link: null }],
    bote: [], shifts: [], recurring: [], scheduled: [], hora: [],
    categories: M.DEFAULT_CATEGORIES, settings: base().settings };
  const st = M.importLegacy(JSON.stringify({ app: 'Áine', version: 2, schemaVersion: 2, data: raw }));
  assert.equal(st.accounts.some(a => a.type === 'efectivo'), false);
  assert.equal(st.movements[0].accountId, 'fantasma');
  assert.ok(M.assertInvariants(st).some(p => /Efectivo|inexistente|desconocida/.test(p)));
});

test('M1 · legacy repara, pero lo reporta para avisar antes de aplicar', () => {
  const st = M.importLegacy(JSON.stringify({
    cuentas: [{ id: 'banco', nombre: 'Banco', tipo: 'banco' }],
    movimientos: [{ id: 'm1', fecha: '2026-12-01', tipo: 'gasto', importe: '1,00',
      account_id: 'fantasma', categoria: 'Otros', nota: '' }],
  }));
  assert.ok(st.accounts.some(a => a.type === 'efectivo'));
  assert.ok(st.accounts.some(a => a.id === st.movements[0].accountId));
  assert.ok(st.normalizeReport.repaired.length >= 2, JSON.stringify(st.normalizeReport));
  assert.match(read('sheets-misc.js'), /report\.repaired|repaired/);
});

test('M3 · hasData: freeDaysTarget y settings exhaustivo salvo locales', () => {
  const a = M.emptyState(); a.settings.freeDaysTarget = 95;
  assert.equal(hasData(a), true);
  const b = M.emptyState(); b.settings.unaClaveNueva = 123;
  assert.equal(hasData(b), true);
  const c = M.emptyState(); c.settings.theme = 'light';
  assert.equal(hasData(c), false);
});

test('M4 · CSV bote conserva cuenta exacta y reparto por patas', () => {
  const st = base();
  st.accounts.push(
    { id: 'caja', name: 'Caja', type: 'efectivo', openingCents: 0, openingDate: null, openingBaselineCents: 0, confirmed: true },
    { id: 'visa', name: 'Visa', type: 'tarjeta', openingCents: 0, openingDate: null, openingBaselineCents: 0, confirmed: true });
  const items = [
    { date: '2026-12-01', kind: 'ingreso', amountCents: 3000, note: 'Bote', category: 'Bote', include: true, status: 'new', csvType: 'bote', accountId: 'caja' },
    { date: '2026-12-01', kind: 'ingreso', amountCents: 2000, note: 'Bote', category: 'Bote', include: true, status: 'new', csvType: 'bote', accountId: 'visa' },
  ];
  I.applyImport(st, items, 'banco');
  const legs = st.movements.filter(m => m.link?.type === 'bote');
  assert.deepEqual(legs.map(m => [m.accountId, m.amountCents]).sort(),
    [['caja', 3000], ['visa', 2000]]);
  assert.equal(st.bote[0].cashCents, 3000);
  assert.equal(st.bote[0].cardCents, 2000);
});

test('M4 · CSV de bote exporta patas/cuentas y se reimporta igual', () => {
  const src = base();
  src.accounts.push({ id: 'caja', name: 'Caja', type: 'efectivo', openingCents: 0,
    openingDate: null, openingBaselineCents: 0, confirmed: true });
  worked(src, '2026-12-01');
  src.movements.push({ id: 'l1', date: '2026-12-01', kind: 'ingreso', amountCents: 3000,
    accountId: 'caja', category: 'Bote', note: 'Bote', link: { type: 'bote', id: 'b1' } },
  { id: 'l2', date: '2026-12-01', kind: 'ingreso', amountCents: 2000,
    accountId: 'banco', category: 'Bote', note: 'Bote', link: { type: 'bote', id: 'b1' } });
  src.bote.push({ id: 'b1', date: '2026-12-01', amountCents: 5000, status: 'cobrado',
    note: 'turno', method: 'mixto', cashCents: 3000, cardCents: 2000,
    movementIds: ['l1', 'l2'], movementId: 'l1' });
  const csv = M.boteCSV(src);
  assert.match(csv, /Caja/);
  const rows = I.parseCsv(csv);
  const { mapping } = I.guessMapping(rows);
  const dst = base();
  dst.accounts.push({ id: 'caja', name: 'Caja', type: 'efectivo', openingCents: 0,
    openingDate: null, openingBaselineCents: 0, confirmed: true });
  const prepared = I.prepareImport(rows, mapping, dst, 'banco');
  I.applyImport(dst, prepared.items, 'banco');
  assert.deepEqual(dst.movements.filter(m => m.link?.type === 'bote')
    .map(m => [m.accountId, m.amountCents]).sort(), [['banco', 2000], ['caja', 3000]]);
});

test('B2 · CSV: paréntesis con signo contradictorio es null', () => {
  for (const raw of ['(-12,50)', '(+12,50)', '-(12,50)', '+(12,50)', '(12,50)-', '--12,50', '+-12,50'])
    assert.equal(I.parseAmountCents(raw), null, raw);
  assert.equal(I.parseAmountCents('(12,50)'), -1250);
  assert.equal(I.parseAmountCents('12,50-'), -1250);
});

test('B1 · maxStamp considera todas las marcas', () => {
  const src = read('store.js');
  const body = src.slice(src.indexOf('const maxStamp'), src.indexOf('const initAutoBackups'));
  for (const token of ['rowFieldUpdatedAt', 'categoryRenames', 'onboardedUpdatedAt'])
    assert.match(body, new RegExp(token), token);
});

test('A3/B3 · recovery se parsea antes de limpiar y el iframe no tiene efectos', () => {
  const app = read('app.js');
  const tail = app.slice(app.indexOf('// Enlace de recuperación'));
  assert.ok(tail.indexOf('new URLSearchParams') < tail.indexOf('history.replaceState'));
  assert.match(tail, /type === 'recovery'|get\('type'\) === 'recovery'/);
  assert.match(tail, /signup|confirm/);
  assert.match(app, /if \(!framed\) \{?[^}]*navigator\.storage/s);
  assert.match(app, /if \(!framed\) addEventListener\('online'/);
  assert.match(app, /if \(!framed\) addEventListener\('storage'/);
  assert.doesNotMatch(tail, /if \(location\.hash\.includes\('access_token='\)\) \{\s*\/\/ Confirmación/);
});

test('A4 · verificador de frase y recuperación de frase con código', async () => {
  assert.equal(typeof Crypto.createPassphraseVerifier, 'function');
  assert.equal(typeof Crypto.verifyPassphraseVerifier, 'function');
  assert.equal(typeof Crypto.recoverPassphraseFromRec, 'function');
  const pass = 'frase correcta de prueba';
  const verifier = await Crypto.createPassphraseVerifier(pass);
  assert.equal(await Crypto.verifyPassphraseVerifier(verifier, pass), true);
  assert.equal(await Crypto.verifyPassphraseVerifier(verifier, 'frase errónea de prueba'), false);
  const envelope = await Crypto.encryptState(base(), pass, 'ABCD-EFGH-IJKL-MNOP-QRST-UVWX');
  assert.equal(await Crypto.recoverPassphraseFromRec(envelope.rec, 'ABCD-EFGH-IJKL-MNOP-QRST-UVWX'), pass);
  await assert.rejects(() => Crypto.recoverPassphraseFromRec(envelope.rec, 'ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ-ZZZZ'));
  const ui = read('sync-ui.js');
  assert.match(ui, /pendingE2EVerifier/);
  assert.match(ui, /provePendingPassphrase|demostrar.*frase|verifyPassphraseVerifier/);
});

test('UI1 · cerrar el swipe anterior usa el cierre accesible completo', () => {
  const src = read('gestures.js');
  assert.match(src, /const setSwipeOpen|function setSwipeOpen/);
  assert.match(src, /setSwipeOpen\(openSwipeWrap, false\)/);
});

test('UI2 · accesibilidad inmediata, binds pesados diferidos', () => {
  const app = read('app.js');
  const immediate = app.slice(app.indexOf('const deferPostRender'), app.indexOf('// Segmentados'));
  assert.match(immediate, /prepareAccessibility|labelGroups\(pageAtRender\)/);
  assert.match(immediate, /aria-pressed/);
  assert.match(immediate, /restoreFocus/);
  assert.doesNotMatch(app.slice(app.indexOf('deferPostRender(() => {', app.indexOf('// Segmentados'))),
    /labelGroups|aria-pressed/);
});

test('UI3 · firma keep-alive Hoy/Ajustes con copia y elevación', () => {
  const src = read('nav-cache.js') + read('app.js');
  for (const token of ['lastExport', 'backupRemindAt', 'workElevation'])
    assert.match(src, new RegExp(token), token);
});

test('UI4/UI7 · toast: un live region, repone Deshacer e inert con hoja', () => {
  assert.doesNotMatch(read('index.html'), /id="toast-root"[^>]*aria-live/);
  const toast = read('toast.js');
  assert.match(toast, /keepUndo[\s\S]{0,300}showUndo\(\)/);
  const sheets = read('sheets.js');
  assert.match(sheets, /toast-root/);
  assert.match(sheets, /modalSafeUndo|deshacer seguro/i);
});

test('UI5 · celda: mínimo 12, sin cortar, líneas y crecimiento', () => {
  const css = read('ios.css');
  assert.doesNotMatch(css, /\.day \.meta\.amt\.amt-long\{font-size:min\(12px/);
  assert.doesNotMatch(css, /\.day \.meta\.schedule-long\{font-size:min\(10px/);
  assert.doesNotMatch(css, /\.cal \.day \.meta\.schedule-2\{font-size:min\(var\(--fs-xs\),19cqw\)/);
  assert.match(css, /\.day[^{]*\{[^}]*min-height:/s);
  assert.match(read('view-hoy.js'), /scheduleLines|amt-lines|meta-lines/);
});

test('UI6 · Mi dinero se anuncia una sola vez', () => {
  const src = read('view-hoy.js');
  const hero = src.slice(src.indexOf('function heroHtml'), src.indexOf('// Sin redundancia'));
  assert.equal((hero.match(/aria-label="\$\{esc\(aria\)\}/g) || []).length, 1);
  assert.doesNotMatch(hero, /<section[^>]*aria-label="\$\{aria\}"/);
});

test('UI8 · fold cerrando queda inert', () => {
  assert.match(read('util.js'), /wrap\.inert\s*=\s*!opening|wrap\.inert\s*=\s*true/);
});

test('Código · build guarda destino destructivo', () => {
  assert.equal(typeof Build.assertSafeBuildDestination, 'function');
  const root = new URL('../', import.meta.url).pathname.replace(/\/$/, '');
  for (const bad of ['/', root, root + '/..', process.env.HOME])
    assert.throws(() => Build.assertSafeBuildDestination(root, bad), /destino|build/i, bad);
  assert.doesNotThrow(() => Build.assertSafeBuildDestination(root, root + '/dist'));
});

test('Código · CAMBIOS es exactamente lo generado desde CHANGELOG', () => {
  assert.equal(read('CAMBIOS.md'), Build.renderCambios(read('CHANGELOG.md')));
});

test('Código · cache --write actualiza ambos registros', () => {
  const src = read('tests/check-cache-version.mjs');
  assert.match(src, /cache-version\.json/);
  assert.match(src, /join\(root, 'cache-version\.json'\)/);
  assert.equal(read('cache-version.json'), read('tests/cache-version.json'));
});

test('Código · check-holidays fecha real y argumentos estrictos', () => {
  assert.equal(Holidays.checkHolidays('2026-02-31').ok, false);
  assert.equal(typeof Holidays.parseCheckHolidaysArgs, 'function');
  assert.deepEqual(Holidays.parseCheckHolidaysArgs(['--date', '2026-12-28']), { date: '2026-12-28' });
  assert.throws(() => Holidays.parseCheckHolidaysArgs(['--bogus']), /Uso|argumento/i);
  assert.throws(() => Holidays.parseCheckHolidaysArgs(['--date']), /Uso|fecha/i);
  assert.doesNotMatch(read('scripts/check-holidays.mjs'), /toISOString\(\)\.slice\(0, 10\)/);
});

test('Código · E2E espera por condición con mensaje observado', () => {
  const helpers = read('tests/e2e/helpers.mjs');
  assert.match(helpers, /waitForObserved/);
  assert.match(helpers, /observado|observed/i);
});

test('Código · regresión del modelo sigue la semántica vigente', () => {
  const out = execFileSync(process.execPath, ['regresion-modelo.mjs'],
    { cwd: new URL('../', import.meta.url), encoding: 'utf8' });
  assert.match(out, /OK:/);
  assert.doesNotMatch(read('regresion-modelo.mjs'), /PROPUESTOS|propuestos/);
});

test('Código · import graph cubre subcarpetas y módulos sin side effects', () => {
  const src = read('scripts/reachability.mjs');
  assert.match(src, /subcarpeta|recursive|readdirSync\([^)]*recursive/);
  assert.match(read('tests/reachability.test.mjs'), /side effect|sin efectos|import\(/i);
});
