// v251 · Tanda P3 (25-31) de la auditoría externa sobre v246.
// Conductual: conteo real de derivaciones PBKDF2, almacén falso con
// registro de escrituras, vistas pintadas y plan de capturas. Los
// puntos 28-30 son documentos/workflows: se comprueba su contenido
// porque eso es lo entregado, sin fingir comportamiento de app.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

const M = await import('../model.js');
const C = await import('../crypto.js');
const { createStore } = await import('../store.js');
const { createViewHoy } = await import('../view-hoy.js');
const { createViewAjustes } = await import('../view-ajustes.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-22';
const header = (t, o = {}) => `<header>${o.dateLine ? `<p>${o.dateLine}</p>` : ''}<h1>${t}</h1></header>`;
const fmtSignedEUR = (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0);
const dias = n => `${n} ${n === 1 ? 'día' : 'días'}`;

// Cuenta derivaciones PBKDF2 reales parcheando subtle.deriveKey.
async function countingDerivations(fn) {
  const subtle = crypto.subtle;
  const orig = subtle.deriveKey.bind(subtle);
  let n = 0;
  subtle.deriveKey = (...a) => { n++; return orig(...a); };
  try { return { result: await fn(), n }; }
  finally { subtle.deriveKey = orig; }
}
const PASS = 'frase de prueba larga 251';

test('v251 P3-25 · unlockState deriva una vez y reutiliza la sesión si la sal no cambia', async () => {
  const session = await C.createE2ESession(PASS);
  const envelope = await C.encryptWithSession(session, { hola: 1 });
  // Antes: decryptText derivaba y createE2ESession volvía a derivar (2).
  const first = await countingDerivations(() => C.unlockState(envelope, PASS));
  assert.equal(first.n, 1, `derivaciones al desbloquear: ${first.n}`);
  assert.deepEqual(first.result.state, { hola: 1 });
  // Con la sesión viva y misma sal/frase: cero derivaciones, misma sesión.
  const second = await countingDerivations(() =>
    C.unlockState(envelope, PASS, first.result.session));
  assert.equal(second.n, 0, `derivaciones reutilizando sesión: ${second.n}`);
  assert.equal(second.result.session, first.result.session);
  assert.deepEqual(second.result.state, { hola: 1 });
  // Sal distinta (otra sesión): no reutiliza, deriva una y devuelve sesión nueva.
  const other = await C.createE2ESession(PASS);
  const env2 = await C.encryptWithSession(other, { hola: 2 });
  const third = await countingDerivations(() =>
    C.unlockState(env2, PASS, first.result.session));
  assert.equal(third.n, 1);
  assert.notEqual(third.result.session, first.result.session);
  assert.equal(third.result.session.salt, env2.salt);
  // Frase distinta con sesión ajena: no abre y no devuelve la sesión vieja.
  await assert.rejects(() => C.unlockState(envelope, 'otra frase distinta 251',
    first.result.session), /no abre/);
});

test('v251 P3-25 · código de recuperación: tres derivaciones, no cuatro', async () => {
  const envelope = await C.encryptState({ hola: 3 }, PASS, 'codigo-recuperacion-251');
  const { result, n } = await countingDerivations(() =>
    C.unlockState(envelope, 'codigo-recuperacion-251'));
  assert.deepEqual(result.state, { hola: 3 });
  assert.equal(result.passphrase, PASS);
  // Intento como frase (1, falla) + rec (1) + sobre (1); la sesión sale
  // de la clave del sobre, sin la cuarta derivación de antes.
  assert.equal(n, 3, `derivaciones con código: ${n}`);
});

const fakeStorage = () => {
  const map = new Map(); const writes = [];
  return { map, writes,
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: k => map.has(k) ? map.get(k) : null,
    setItem: (k, v) => { writes.push([k, String(v).length]); map.set(k, String(v)); },
    removeItem: k => map.delete(k) };
};

test('v251 P3-26 · storageUsage estima sin llenar localStorage', async () => {
  globalThis.localStorage = fakeStorage();
  localStorage.setItem('aine-data-v1', JSON.stringify(M.emptyState()));
  const hadNavigator = 'navigator' in globalThis;
  const prevNavigator = globalThis.navigator;
  Object.defineProperty(globalThis, 'navigator', { configurable: true,
    value: { storage: { estimate: async () => ({ quota: 20_000_000, usage: 1234 }) } } });
  try {
    const store = createStore({ onLocalChange: () => {}, notify: () => {}, getTab: () => 'hoy' });
    localStorage.writes.length = 0;
    const u = await store.storageUsage();
    const maxWrite = Math.max(0, ...localStorage.writes.map(([, len]) => len));
    assert.ok(maxWrite < 1024, `escritura máxima al estimar: ${maxWrite} caracteres`);
    assert.equal(localStorage.getItem('aine-storage-probe-v1'), null);
    // Heurística documentada: min(5M caracteres, quota/2 UTF-16).
    assert.equal(u.localLimit, 5_000_000);
    assert.equal(u.estimate.quota, 20_000_000);
    // Cuota pequeña manda: 2 MB de origen -> 1M caracteres prácticos.
    globalThis.navigator.storage.estimate = async () => ({ quota: 2_000_000, usage: 0 });
    assert.equal((await store.storageUsage()).localLimit, 1_000_000);
    // Sin estimate: fallback seguro de 5M sin escribir sonda.
    globalThis.navigator.storage.estimate = async () => { throw new Error('no'); };
    localStorage.writes.length = 0;
    assert.equal((await store.storageUsage()).localLimit, 5_000_000);
    assert.ok(Math.max(0, ...localStorage.writes.map(([, l]) => l)) < 1024);
  } finally {
    if (hadNavigator) Object.defineProperty(globalThis, 'navigator',
      { configurable: true, value: prevNavigator });
    else delete globalThis.navigator;
  }
});

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-10-01'; a.openingCents = 100000; });
  return st;
}
const ajustesHtml = ({ lastExport = null, autoRows = [] } = {}) =>
  createViewAjustes({ getState: () => seed(), prefs: {}, header,
    vacMode: () => 'naturales', today: () => TODAY, dias, corrupt: {},
    safeGet: k => k === 'aine-last-export' ? lastExport : null,
    syncStatusText: () => '', syncClient: { session: null },
    localHolidayEntries: () => [], readHistory: () => [], readErrorLog: () => [],
    gesturesOff: () => false,
    autoBackupInfo: () => ({ rows: autoRows, warning: '' }), e2eState: () => 'off',
    ledgerObservationText: () => 'Ledger: observación.', hasLegacyCopy: () => false,
    getSubView: () => null }).renderAjustes();

test('v251 P3-27 · la copia automática no cuenta como exportada en Ajustes', () => {
  const recentAuto = [{ at: new Date().toISOString() }];
  const never = ajustesHtml({ autoRows: recentAuto });
  assert.match(never, /Última copia exportada/);
  assert.match(never, /Nunca exportada en este aparato/);
  const old = String(Date.now() - 90 * 864e5);
  const stale = ajustesHtml({ lastExport: old, autoRows: recentAuto });
  assert.match(stale, /conviene exportar una nueva/);
  assert.doesNotMatch(src('view-ajustes.js'), /autoAt/);
});

test('v251 P3-28 · PRUEBAS-MANUALES fiel al estado actual', () => {
  const doc = src('PRUEBAS-MANUALES.md');
  assert.doesNotMatch(doc, /perfil de ejemplo/i);
  assert.doesNotMatch(doc, /configuración de nube continúa vacía/i);
  assert.match(doc, /producción/);
  assert.match(doc, /adopta la última|la última guardada manda|manda la última/);
  assert.match(doc, /VoiceOver/);
  assert.match(doc, /WebKit/);
  assert.match(doc, /aine-v314/); // v272: manuales al día
});

test('v251 P3-29 · TypeScript unificado y despliegue tras E2E en docs/', () => {
  const ci = src('docs/ci-workflow.yml');
  const pages = src('docs/pages-workflow.yml');
  const readme = src('README.md');
  for (const [name, text] of [['ci', ci], ['pages', pages], ['readme', readme]]) {
    assert.doesNotMatch(text, /typescript@5\.6\.3|typescript@6\./, name);
  }
  assert.match(ci, /typescript@5\.9\.3/);
  assert.match(pages, /typescript@5\.9\.3/);
  assert.match(readme, /typescript@5\.9\.3/);
  // El despliegue (deploy) depende también del job E2E, no solo de build.
  assert.match(pages, /e2e:/);
  assert.match(pages, /needs:\s*\[build, e2e\]/);
  assert.match(readme, /\.github\/workflows\/ci\.yml/);
  assert.match(readme, /\.github\/workflows\/pages\.yml/);
});

test('v251 P3-30 · propuesta ledger-runtime con bytes, vuelta atrás y pérdida', () => {
  assert.ok(existsSync(new URL('../docs/ledger-runtime-propuesta.md', import.meta.url)));
  const doc = src('docs/ledger-runtime-propuesta.md');
  assert.match(doc, /ledger-observe\.js/);
  assert.match(doc, /bytes/);
  assert.match(doc, /[Vv]olver|rollback/);
  assert.match(doc, /observación/);
  assert.match(doc, /OK de Adri|pendiente de.*OK/);
  // v314: retirado con OK de Adri (Fase 4a): fuera de ASSETS.
  assert.doesNotMatch(src('sw.js'), /ledger-observe\.js/);
});

test('v251 P3-31 · capturas parametrizadas: parseo y plan sin navegador', async () => {
  const mod = await import('./e2e/capturas-version.mjs');
  const opts = mod.parseCapturasArgs(['--version', 'v251', '--out', '/tmp/x',
    '--widths', '320,390', '--themes', 'dark', '--tabs', 'hoy,ajustes', '--font', '23']);
  assert.equal(opts.version, 'v251');
  assert.deepEqual(opts.widths, [320, 390]);
  assert.deepEqual(opts.tabs, ['hoy', 'ajustes']);
  assert.equal(opts.fontPx, 23);
  const plan = mod.planCapturas(opts);
  assert.equal(plan.length, 4);
  assert.ok(plan.every(p => p.path.startsWith('/tmp/x/') && p.path.endsWith('.png')));
  assert.throws(() => mod.parseCapturasArgs(['--tabs', 'nope']), /pestaña/);
  assert.match(src('README.md'), /capturas-version\.mjs/);
});

// --- P3-31 lote convertido de [texto] a comportamiento (ui/fase4) ---
const hoyHtml = st => createViewHoy({ getState: () => st, save: () => true,
  render: () => {}, toast: () => {}, openSheet: () => {}, closeSheet: () => {},
  header, holidayName: () => null, today: () => TODAY, fmtSignedEUR, prefs: {},
  corrupt: {}, safeGet: () => String(Date.now()), setTab: () => {},
  setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
  syncClient: { session: null }, swipeRow: i => i,
  syncAlertState: () => ({}) }).renderHoy();

test('v251 P3-31 convertido · sin onboarding, bienvenida sin panel en ceros', () => {
  const st = M.emptyState(); st.onboarded = false;
  const html = hoyHtml(st);
  assert.match(html, /Bienvenido a Áine/);
  assert.match(html, /Fijar mi dinero/);
  assert.doesNotMatch(html, /Mi dinero/);
});

test('v251 P3-31 convertido · nombre Áine en manifest y título', () => {
  const manifest = JSON.parse(src('manifest.webmanifest'));
  assert.equal(manifest.name, 'Áine');
  assert.equal(manifest.short_name, 'Áine');
  assert.match(src('index.html'), /<title>Áine<\/title>/);
});

test('v251 P3-31 convertido · cero sin signo en importes', () => {
  assert.equal(fmtSignedEUR(0, '−'), M.fmtEUR(0));
  assert.doesNotMatch(M.fmtEUR(0), /[−-]/);
  assert.match(fmtSignedEUR(-150, '−'), /−/);
});

test('v251 P3-31 convertido · Hoy: bote pendiente y Puedes gastar sin tarjeta vieja', () => {
  const st = seed();
  st.bote.push({ id: 'b1', date: TODAY, amountCents: 5000, status: 'pendiente',
    method: 'efectivo', cashCents: null, note: '', movementId: null, movementIds: [] });
  const html = hoyHtml(st);
  assert.match(html, /Puedes gastar/);
  assert.doesNotMatch(html, /Cierre previsto|Cómo se calcula|today-pending-bote/);
});

test('v251 P3-31 convertido · teclado de importe con aria-live', async () => {
  const { createAmountKeypad } = await import('../keypad.js');
  const kp = createAmountKeypad({ getState: () => seed(), vibrate: () => {} });
  const html = kp.amountKeypadHTML('m', { label: 'Importe' });
  assert.match(html, /aria-live="polite"/);
  assert.match(html, /quick-amounts/);
  assert.match(html, /data-key="7"/);
});

test('v251 P3-31 convertido · iconos SVG reales sin glifos de texto', async () => {
  const { ICON_PATHS, icon } = await import('../util.js');
  for (const n of ['home', 'calendar', 'wallet', 'sliders', 'trisquel'])
    assert.ok(ICON_PATHS[n], n);
  assert.match(icon('home'), /<svg class="svg-ico"/);
  assert.doesNotMatch(Object.values(ICON_PATHS).join(''), /[⌂▦▤⚙]/);
});

test('v251 P3-31 convertido · cuenta Tarjeta/Otra y borrado seguro en el modelo', () => {
  assert.equal(M.ACCOUNT_TYPES.tarjeta, 'Tarjeta');
  assert.equal(M.ACCOUNT_TYPES.otra, 'Otra');
  const st = seed();
  const extra = { id: 'acc-x', name: 'Tarjeta X', type: 'tarjeta',
    openingCents: 0, openingDate: '2026-10-01', confirmed: true };
  st.accounts.push(extra);
  assert.equal(M.accountDeleteBlocker(st, 'acc-x'), null);
  st.movements.push({ id: 'm1', date: TODAY, amountCents: -100,
    accountId: 'acc-x', category: 'Comida', note: '', kind: 'gasto' });
  assert.ok(M.accountDeleteBlocker(st, 'acc-x'), 'con movimientos no se borra');
  assert.throws(() => M.deleteAccount(st, 'acc-x'));
  st.movements = st.movements.filter(m => m.id !== 'm1');
  M.deleteAccount(st, 'acc-x');
  assert.ok(!st.accounts.some(a => a.id === 'acc-x'));
});

test('v251 P3-31 convertido · media de bote en Hoy desde 2 días', () => {
  const st = seed();
  const bote = (id, date, cents) => ({ id, date, amountCents: cents,
    status: 'cobrado', method: 'efectivo', cashCents: null, note: '',
    movementId: null, movementIds: [] });
  st.bote.push(bote('b1', '2026-12-20', 4000), bote('b2', '2026-12-21', 6000));
  const html = hoyHtml(st);
  assert.match(html, /home-month/);
  assert.match(html, /Media por día con bote[\s\S]*?50,00/);
});

test('v251 P3-31 convertido · Calendario Mes con selector y etiqueta de día', async () => {
  const { createViewCalendario } = await import('../view-calendario.js');
  const st = seed();
  st.shifts.push({ id: 's1', date: TODAY, type: 'trabajado', start: '09:00', end: '17:00' });
  const hoyApi = createViewHoy({ getState: () => st, save: () => true,
    render: () => {}, toast: () => {}, openSheet: () => {}, closeSheet: () => {},
    header, holidayName: () => null, today: () => TODAY, fmtSignedEUR, prefs: {},
    corrupt: {}, safeGet: () => String(Date.now()), setTab: () => {},
    setFinMonth: () => {}, openBoteSheet: () => {}, openDaySheet: () => {},
    syncClient: { session: null }, swipeRow: i => i, syncAlertState: () => ({}) });
  const html = createViewCalendario({ getState: () => st, render: () => {},
    openSheet: () => {}, closeSheet: () => {},
    field: (l, c) => `<label>${l}${c}</label>`, header,
    holidaysForYear: () => [], vacMode: () => 'naturales',
    vacUsedCount: () => 0, today: () => TODAY, clampPeriod: p => p, dias,
    getCalMonth: () => '2026-12', setCalMonth: () => {}, getHoraShow: () => 12,
    getChartSel: () => null, setMonthSlide: () => {}, shiftPeriod: (p, d) => M.addPeriods(p, d),
    dayCell: hoyApi.dayCell, getSubView: () => null, prefs: { calView: 'mes' },
    holidayName: () => null, getCalWeek: () => '' }).renderCalendario();
  assert.match(html, /Vista del calendario/);
  assert.match(html, /cal-grid/);
  assert.match(html, /aria-label="[^"]*Trabajado/);
});
