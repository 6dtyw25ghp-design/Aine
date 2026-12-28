// Áine v11 Fase 5: arquitectura y calidad. Comportamiento del modelo y
// de las factories; lo estructural (modulepreload, VERSION, ctx mínimo)
// se comprueba sobre las fuentes porque es el contrato de arranque.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { projectFileExists } from './sources.mjs';

const plano = projectFileExists('app.js');
const imp = name => import(plano ? `../${name}` : `../js/${name}`);
const read = name => readFileSync(new URL(plano ? `../${name}` : `../js/${name}`, import.meta.url), 'utf8');
const M = await imp('model.js');

function seed() {
  const st = M.emptyState();
  st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  return st;
}

test('5.1 dominio en el modelo: isBoteMovement, entra, forecastBote, copyWeek, vacaciones', () => {
  assert.equal(M.isBoteMovement({ boteId: 'b1' }), true);
  assert.equal(M.isBoteMovement({ link: { type: 'bote', id: 'b1' } }), true);
  assert.equal(M.isBoteMovement({ link: { type: 'recurring', id: 'r1' } }), false);
  assert.equal(M.isBoteMovement(null), false);

  const st = seed();
  st.movements = [{ id: 'm1', date: '2026-12-02', kind: 'ingreso', category: 'Nómina',
    accountId: 'banco', amountCents: 145000, note: '', link: null }];
  st.bote = [
    { id: 'b1', date: '2026-12-10', amountCents: 5860, status: 'cobrado', method: 'efectivo' },
    { id: 'b2', date: '2026-12-11', amountCents: 4000, status: 'pendiente', method: 'efectivo' },
  ];
  st.shifts = [{ id: 's1', date: '2026-12-12', type: 'previsto', start: '09:00', end: '17:00' }];
  const entra = M.monthEntraDetail(st, '2026-12');
  assert.equal(entra.ingresosApuntados, 145000);
  assert.equal(entra.boteCobrado, 5860);
  assert.equal(entra.botePendiente, 4000);
  assert.doesNotMatch(entra.text, /aparte de tu nómina/); // v283
  // Previsión: media 90 días (5860 en 1 día no llega al mínimo de 5:
  // cae a la del mes) + 1 previsto restante.
  assert.equal(M.forecastBote(st, '2026-12', '2026-12-11'), 5860 + 4000 + 5860); // v271: + pendiente conocido
  assert.equal(M.forecastBote(st, '2026-11', '2026-12-11'), null);

  const st2 = seed();
  st2.shifts = [
    { id: 'a', date: '2026-12-07', type: 'trabajado', start: '09:00', end: '17:00' },
    { id: 'b', date: '2026-12-08', type: 'libre', start: null, end: null },
  ];
  st2.bote = [{ id: 'bb', date: '2026-12-15', amountCents: 1000, status: 'cobrado' }];
  assert.equal(M.copyWeek(st2, '2026-12-07'), 1); // el 15 tiene bote: no se pisa
  const copied = st2.shifts.find(s => s.date === '2026-12-14');
  assert.equal(copied.type, 'previsto');
  assert.equal(M.copyWeek(st2, '2026-12-07'), 0);

  const st3 = seed();
  st3.bote = [{ id: 'x', date: '2026-12-24', amountCents: 1000, status: 'cobrado' }];
  const plan = M.vacationRangePlan(st3, '2026-12-23', '2026-12-25',
    { mode: 'naturales', holidayName: () => null });
  assert.deepEqual([plan.span, plan.marked, plan.skippedBote, plan.countable], [3, 2, 1, 2]);
  const done = M.markVacationRange(st3, '2026-12-23', '2026-12-25');
  assert.equal(done.marked, 2);
  assert.equal(st3.shifts.filter(s => s.type === 'vacaciones').length, 2);
});

test('5.5 pendingItems con clave estable y 5.6 overdueOn sin firma por celda', async () => {
  const { createViewHoy } = await imp('view-hoy.js');
  const st = seed();
  st.shifts = [{ id: 's1', date: '2026-12-10', type: 'trabajado', start: '09:00', end: '17:00' }];
  st.recurring = [{ id: 'r1', name: 'Coche', day: 5, amountCents: 32735, kind: 'gasto',
    accountId: 'banco', category: 'Transporte', paidPeriods: {}, createdAt: '2026-01-01' }];
  const hoy = createViewHoy({
    getState: () => st, save: () => true, render: () => {}, toast: () => {},
    openSheet: () => {}, closeSheet: () => {}, field: (l, i) => i,
    header: t => `<h1>${t}</h1>`, holidayName: () => null, vacUsedCount: () => 0,
    today: () => '2026-12-11', fmtSignedEUR: c => M.fmtEUR(c),
    dias: n => `${n} días`, prefs: {}, corrupt: {}, safeGet: () => null,
    syncPill: () => '', setTab: () => {}, setFinMonth: () => {},
    openBoteSheet: () => {}, openDaySheet: () => {}, syncClient: { session: null },
  });
  const items = hoy.pendingItems();
  assert.ok(items.length >= 2);
  for (const it of items) assert.match(it.key, /^[^:]+(?::[^:]+)*:\d{4}-\d{2}-\d{2}(?::.+)?$/);
  assert.equal(new Set(items.map(i => i.key)).size, items.length);
  const html = hoy.renderHoy();
  assert.match(html, /home-coming-row" data-key="/);
  assert.doesNotMatch(html, /data-action="pending" data-i=/);
  // La firma se calcula una vez por pintado: el código ya no serializa
  // recurring/scheduled dentro de overdueOn.
  const src = read('view-hoy.js');
  const body = src.slice(src.indexOf('function overdueOn'), src.indexOf('function pendingItems'));
  assert.doesNotMatch(body, /JSON\.stringify/);
  assert.equal(hoy.overdueOn('2026-12-05').length, 1);
  assert.equal(hoy.overdueOn('2026-12-06').length, 0);
});

test('5.7 toast con kind explícito, sin regex sobre el texto', async () => {
  const toastRoot = { _html: '', firstChild: null,
    set innerHTML(h) { this._html = h;
      this.firstChild = h ? { classList: { add() {} }, addEventListener() {} } : null; },
    get innerHTML() { return this._html; } };
  globalThis.document = { querySelector: s => s === '#toast-root' ? toastRoot : null };
  globalThis.matchMedia = () => ({ matches: true });
  const { createToast } = await imp('toast.js');
  const { toast } = createToast({ getState: () => ({}), setState: () => {},
    save: () => true, render: () => {}, closeSheet: () => {},
    bumpChain: () => {}, vibrate: () => {} });
  toast('Revisa esto, pero es un aviso.', null, { kind: 'info' });
  assert.match(toastRoot.innerHTML, /toast info/);
  toast('Todo bien en apariencia.', null, { kind: 'error' });
  assert.match(toastRoot.innerHTML, /toast error/);
  toast('Sin kind: por defecto ok, nunca adivinado del texto.');
  assert.match(toastRoot.innerHTML, /toast ok/);
  assert.doesNotMatch(read('toast.js'), /Revisa\|Falta/);
});

test('5.8 migrateState ligero e importLegacy con alias, mismo resultado', () => {
  const st = seed();
  st.movements = [{ id: 'm1', date: '2026-12-02', kind: 'gasto', category: 'Comida',
    accountId: 'banco', amountCents: 4230, note: 'Mercado', link: null }];
  const viaMigrate = M.migrateState(JSON.parse(JSON.stringify(st)));
  const viaImport = M.importBackup(JSON.stringify(st));
  assert.deepEqual(JSON.parse(JSON.stringify(viaMigrate)),
    JSON.parse(JSON.stringify(viaImport)));
  // Alias heredados (Argent/Muse) siguen entrando por importLegacy.
  const legacy = M.importLegacy(JSON.stringify({ cuentas: [{ id: 1, nombre: 'Banco', tipo: 'banco' }],
    movimientos: [{ id: 9, date: '2026-12-01', amount: 12.5, accountId: 1 }] }));
  assert.equal(legacy.accounts.some(a => a.name === 'Banco'), true);
  assert.equal(legacy.movements.length, 1);
  // normalizeState ya no pasa por JSON.stringify del estado entero.
  const src = read('model.js');
  const norm = src.slice(src.indexOf('export function normalizeStateWithReport'),
    src.indexOf('export function normalizeState('));
  assert.doesNotMatch(norm, /importBackup\(JSON\.stringify/);
});

test('5.3/5.4/5.10/5.11 actions a nivel de módulo, ctx mínimo, preload y VERSION única', () => {
  const app = read('app.js');
  assert.ok(app.split('\n').length <= 840, // v303: early-tap + tick iOS + sonda de plegables
     'app.js debe seguir compacto tras extraer acciones');
  assert.doesNotMatch(app, /const actions = \{/);
  assert.match(app, /console\.warn\(.*[Aa]cción desconocida/);
  // Cada factory recibe solo lo que desestructura (lista explícita en
  // app.js): nada de pasar el appCtx entero a las vistas/hojas.
  assert.doesNotMatch(app, /createViewHoy\(appCtx\)|createSheetsDia\(appCtx\)/);
  assert.match(app, /const pickCtx =/);
  for (const f of ['view-hoy.js', 'view-calendario.js', 'view-finanzas.js',
    'view-ajustes.js', 'sheets-dia.js', 'sheets-dinero.js', 'sheets-misc.js'])
    assert.doesNotMatch(read(f), /@param <class/, f);
  const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const preloads = [...index.matchAll(/rel="modulepreload" href="([^"]+)"/g)]
    .map(m => m[1].replace(/^js\//, ''));
  const modules = readdirSync(new URL(plano ? '../' : '../js/', import.meta.url))
    .filter(f => f.endsWith('.js') && !['boot.js', 'theme-boot.js', 'sw.js', 'ledger-queue-runner.js', 'ledger-batches.js', 'ledger-commit.js', 'ledger-read.js', 'ledger-coordinator.js', 'ledger-auth-lifecycle.js', 'ledger-rehearsal.js', 'ledger-legacy-inventory.js', 'demo.js', 'design.js', 'interactions.js', 'navigation.js', 'overview.js', 'profile.js', 'search.js', 'symbols.js', 'types.js'].includes(f));
  assert.deepEqual(preloads.sort(), modules.sort());
  const constants = read('constants.js');
  const version = constants.match(/export const VERSION = '(aine-v\d+)'/)?.[1];
  assert.ok(version, 'VERSION en constants.js');
  assert.match(readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), new RegExp(`CACHE = '${version}'|VERSION`));
  assert.doesNotMatch(read('view-ajustes.js'), /aine-v\d+/);
  assert.match(read('view-ajustes.js'), /VERSION/);
});

test('5.2 mutaciones de ajustes por dispatch (sin rollback a mano)', () => {
  const app = read('actions.js');
  for (const action of ['theme', 'vibration', 'spend-horizon', 'add-category'])
    assert.match(app, new RegExp(`'${action}':|${action}:`), action);
  assert.doesNotMatch(app, /if \(!save\(\)\) state\.settings\.theme = prev/);
  assert.doesNotMatch(app, /Object\.assign\(state\.settings, prevSettings\)/);
});

test('5.9 E2E fuera del zip y CI opcional presente', () => {
  const root = new URL('../', import.meta.url);
  // En el repo el E2E vive en tests/e2e/; en el zip de la app no va.
  if (existsSync(new URL('tests/e2e/', root)))
    assert.ok(existsSync(new URL('tests/e2e/package.json', root)));
  assert.ok(existsSync(new URL('.github/workflows/ci.yml', root)));
  const ci = readFileSync(new URL('.github/workflows/ci.yml', root), 'utf8');
  assert.match(ci, /node --test/);
});

test('pickCtx: todo nombre pedido existe en appCtx o en LATE_NAMES (nada llega undefined)', () => {
  const app = read('app.js');
  const literal = app.slice(app.indexOf('const appCtx = {'), app.indexOf('\n};', app.indexOf('const appCtx = {')));
  const keys = new Set([...literal.matchAll(/(?:^|[,{]\s*)([A-Za-z_$][\w$]*)\s*(?=[:,}])/gm)].map(m => m[1]));
  const late = app.slice(app.indexOf('const LATE_NAMES'), app.indexOf('];', app.indexOf('const LATE_NAMES')));
  for (const m of late.matchAll(/'([A-Za-z]+)'/g)) keys.add(m[1]);
  const missing = [];
  for (const m of app.matchAll(/pickCtx\(([\s\S]*?)\)\)/g))
    for (const s of m[1].matchAll(/'([^']*)'/g))
      for (const name of s[1].split(' ')) if (name && !keys.has(name)) missing.push(name);
  assert.deepEqual(missing, [], `pickCtx pide nombres que appCtx no tiene: ${missing.join(', ')}`);
});
