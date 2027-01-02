import { rx } from './version.mjs';
// Fase 4b (OK de Adri): tests agrupados por función (build-publicacion),
// antes repartidos en archivos por versión. Cada bloque conserva su
// ámbito e imports; nombres y conteo de casos fijados en
// tests/test-manifest.json. No añadir casos aquí sin actualizar el
// manifiesto a propósito.

import { describe as __describe, before as __before, after as __after } from 'node:test';
import __imp1, { test as __imp15 } from 'node:test';
import __imp2 from 'node:assert/strict';
import { existsSync as __imp3, mkdtempSync as __imp4, readdirSync as __imp5, readFileSync as __imp6 } from 'node:fs';
import { tmpdir as __imp7 } from 'node:os';
import { join as __imp8, dirname as __imp9 } from 'node:path';
import { fileURLToPath as __imp10 } from 'node:url';
import { spawnSync as __imp11 } from 'node:child_process';
import __imp12 from 'node:vm';
import { checkHolidays as __imp13 } from '../scripts/check-holidays.mjs';
import { shouldIncludeInAudit as __imp14 } from '../scripts/package-audit.mjs';
import * as __imp21 from '../model.js';
import { emptyState as __imp16, mergeStates as __imp17 } from '../model.js';
import { duplicadosEnEstado as __imp18, informeDuplicados as __imp19 } from '../experimental/bloque-c-propuestas.js';
import { runtimeFiles as __imp20 } from '../scripts/build.mjs';
import { createViewAjustes as __imp22 } from '../view-ajustes.js';

// ── Origen: tests/v173.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v173.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const existsSync = __imp3;
const mkdtempSync = __imp4;
const readdirSync = __imp5;
const readFileSync = __imp6;
const tmpdir = __imp7;
const join = __imp8;
const dirname = __imp9;
const fileURLToPath = __imp10;
// Fase 3 (auditoría v170): estructura, ledger y despliegue.
// 3.1 código muerto fuera de dist, 3.2 propuesta ledger sin ejecutar,
// 3.3 build + pipeline Pages con fallback, 3.4 una sola fuente de
// cambios. Sin tocar cifras, ledger en observación ni producción.

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');

test('v173 · build: dist solo lleva runtime, sin muertos ni tests', async () => {
  const build = await import('../scripts/build.mjs');
  const out = mkdtempSync(join(tmpdir(), 'aine-dist-'));
  const manifest = build.buildDist(root, out);
  const files = readdirSync(out).sort();
  assert.deepEqual(files, [...manifest.files, 'build-manifest.json'].sort());
  for (const dead of ['demo.js', 'design.js', 'views.css', 'forms.css',
    'symbols.js', 'inter.woff2', 'aine.svg', 'alex.webp', 'types.js',
    'ledger-coordinator.js', 'ledger-commit.js', 'tests', 'docs',
    'CHANGELOG.md', 'CAMBIOS.md', 'schema.sql'])
    assert.ok(!files.includes(dead), `${dead} fuera de dist`);
  // v314: con OK de Adri el ledger salió del bundle (Fase 4a).
  for (const keep of ['index.html', 'app.js', 'sw.js', 'styles.css',
    'manifest.webmanifest', 'icon-512.png',
    ])
    assert.ok(files.includes(keep), `${keep} dentro de dist`);
  for (const out of ['ledger-observe.js', 'ledger-queue.js'])
    assert.ok(!files.includes(out), `${out} fuera de dist`);
  // VERSION y huella inyectadas en el sw.js de dist.
  const version = read('constants.js').match(/VERSION = '([^']+)'/)[1];
  assert.equal(manifest.version, version);
  assert.match(manifest.hash, /^[0-9a-f]{16}$/);
  const distSw = readFileSync(join(out, 'sw.js'), 'utf8');
  assert.match(distSw, new RegExp(`const CACHE = '${version}'`));
  const distAssets = [...distSw.match(/const ASSETS = \[([\s\S]*?)\];/)[1]
    .matchAll(/'([^']+)'/g)].map(m => m[1]);
  assert.deepEqual([...distAssets].sort(),
    ['.', ...manifest.files.filter(f => f !== 'sw.js')].sort());
});

test('v173/v227 · pipeline Pages creado por Adri, despliegue tras variable', () => {
  // La integración de GitHub no puede escribir en .github/workflows
  // (403 al crear el árbol): Adri creó .github/workflows/pages.yml
  // él mismo el 2026-12-21 (v227); manda ese y docs/ guarda la copia
  // documentada. Sin la variable, el despliegue se omite.
  const wfPath = existsSync(join(root, '.github/workflows/pages.yml'))
    ? '.github/workflows/pages.yml' : 'docs/pages-workflow.yml';
  const wf = read(wfPath);
  assert.match(wf, /scripts\/build\.mjs/);
  assert.match(wf, /upload-pages-artifact/);
  assert.match(wf, /deploy-pages/);
  // El despliegue solo corre cuando Adri cambie Pages a GitHub
  // Actions y ponga la variable: hasta entonces el modo actual
  // (rama main, raíz) sigue publicando y el workflow solo verifica.
  assert.match(wf, /AINE_PAGES_ACTIONS/);
  assert.match(read('README.md'), /GitHub Actions/);
});

test('v173/v314 · ledger: propuesta documentada, retirado del bundle', () => {
  const doc = read('docs/fase3-ledger-bundle-propuesta.md');
  assert.match(doc, /Necesita OK de Adri/);
  assert.match(doc, /ledger-observe\.js/);
  assert.doesNotMatch(read('index.html'), /modulepreload" href="ledger-observe\.js"/);
  assert.doesNotMatch(read('sw.js'), /'ledger-observe\.js'/);
});

test('v173 · documentación: CHANGELOG manda, CAMBIOS generado', () => {
  assert.match(read('CAMBIOS.md').split('\n').slice(0, 6).join('\n'),
    /generado.*CHANGELOG\.md/i);
  const readme = read('README.md');
  assert.match(readme, /scripts\/build\.mjs/);
  assert.doesNotMatch(readme, /acento silver/);
  assert.doesNotMatch(readme, /cd aine-plano/);
});

});

// ── Origen: tests/v203.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v203.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;
const existsSync = __imp3;
const spawnSync = __imp11;
const vm = __imp12;
const checkHolidays = __imp13;
const shouldIncludeInAudit = __imp14;
// aine-v204 · auditoría B: tsc limpio, vigilante de arranque paciente,
// higiene de scripts, aviso de festivos y clickjacking. Rojo primero.

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const root = new URL('../', import.meta.url).pathname;

// ---------- B1 · tsc y CI ----------
test('v203 B1: storage-adapter tipa tail como Promise<unknown> y CI/README fijan el mismo tsc', () => {
  assert.match(read('storage-adapter.js'), /Promise<unknown>/);
  const ci = existsSync(root + '.github/workflows/ci.yml')
    ? read('.github/workflows/ci.yml') : '';
  const docsCi = existsSync(root + 'docs/ci-workflow.yml')
    ? read('docs/ci-workflow.yml') : '';
  const workflow = ci.includes('typescript@5.9.3') ? ci : docsCi;
  assert.match(workflow, /typescript@5\.9\.3/);
  assert.match(read('README.md'), /typescript@5\.9\.3/);
  // check-cache-version ya lo cubre la suite (v12-fase1) y además va
  // como paso explícito del job de tests.
  assert.match(read('tests/sync-datos.test.mjs'), /checkCacheVersion\(\)/);
  assert.match(workflow, /node tests\/check-cache-version\.mjs/);
});

// ---------- B2/B5 · boot.js con DOM falso ----------
function runBoot({ framed = false, idbData = {}, localData = {} } = {}) {
  const timers = [];
  const listeners = {};
  const appEl = { innerHTML: '', querySelector: () => null };
  const buttons = {};
  const deleted = [];
  let reloads = 0;
  const document = {
    readyState: 'interactive',
    getElementById: id => id === 'app' ? appEl
      : (buttons[id] ||= { onclick: null }),
    createElement: () => ({ click() {}, remove() {} }),
    body: { appendChild() {} },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  const window = {
    addEventListener: (type, fn) => { listeners[type] = fn; },
    caches: {
      keys: async () => ['aine-v202', 'otra-cache'],
      delete: async k => { deleted.push(k); return true; },
    },
  };
  window.self = window;
  window.top = framed ? {} : window;
  const sandbox = {
    window, document,
    navigator: { onLine: true },
    location: { reload: () => { reloads++; } },
    localStorage: {
      getItem: k => localData[k] ?? null, setItem: (k, v) => { localData[k] = v; },
    },
    sessionStorage: {
      getItem: () => null, setItem: () => {},
    },
    caches: window.caches,
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    Blob: class { constructor(parts) { this.parts = parts; } },
    File: class { constructor(parts, name) { this.parts = parts; this.name = name; } },
    URL: { createObjectURL: blob => { sandbox.__blob = blob; return 'blob:x'; },
      revokeObjectURL: () => {} },
    indexedDB: {
      open: () => {
        const req = {};
        queueMicrotask(() => {
          req.result = {
            objectStoreNames: { contains: () => true },
            transaction: () => ({
              objectStore: () => ({
                get: key => {
                  const r = {};
                  queueMicrotask(() => { r.result = idbData[key]; r.onsuccess?.(); });
                  return r;
                },
              }),
            }),
            close() {},
          };
          req.onsuccess?.();
        });
        return req;
      },
    },
  };
  vm.createContext(sandbox);
  vm.runInContext(read('boot.js'), sandbox);
  return { timers, listeners, appEl, buttons, deleted, sandbox,
    reloads: () => reloads, document };
}
const tick = () => new Promise(r => setImmediate(r));

test('v203 B2: red lenta sin error no borra cachés ni recarga; rescate tras load + margen', async () => {
  const b = runBoot();
  assert.ok(b.timers.length >= 1);
  assert.ok(Math.max(...b.timers.map(t => t.ms)) >= 10000,
    'umbral mayor que los 4 s de antes');
  // Vence el primer temporizador sin load: aún no hay rescate.
  for (const t of [...b.timers]) t.fn();
  assert.equal(b.appEl.innerHTML, '');
  assert.deepEqual(b.deleted, []);
  assert.equal(b.reloads(), 0);
  // load + margen: rescate sin tocar cachés (sin señal de fallo).
  b.document.readyState = 'complete';
  b.listeners.load?.();
  for (const t of [...b.timers]) t.fn();
  await tick();
  assert.match(b.appEl.innerHTML, /no ha podido arrancar/);
  assert.deepEqual(b.deleted, []);
  assert.equal(b.reloads(), 0);
});
test('v203 B2: con error real de carga de script sí borra cachés aine-* y recarga una vez', async () => {
  const b = runBoot();
  b.listeners.error?.({ target: { tagName: 'SCRIPT', src: 'app.js' } });
  b.document.readyState = 'complete';
  b.listeners.load?.();
  for (const t of [...b.timers]) t.fn();
  await tick(); await tick();
  assert.deepEqual(b.deleted, ['aine-v202']);
  assert.equal(b.reloads(), 1);
});
test('v203 B2: el rescate exporta lo más reciente de IndexedDB, no solo localStorage', async () => {
  const viejo = JSON.stringify({ movements: [{ id: 1, updatedAt: 1000 }] });
  const nuevo = JSON.stringify({ movements: [{ id: 2, updatedAt: 2000 }] });
  const b = runBoot({
    localData: { 'aine-data-v1': viejo },
    idbData: { 'aine-data-v1': nuevo },
  });
  b.document.readyState = 'complete';
  b.listeners.load?.();
  for (const t of [...b.timers]) t.fn();
  await tick();
  assert.match(b.appEl.innerHTML, /Exportar datos crudos/);
  await b.buttons['boot-export'].onclick();
  await tick(); await tick();
  const blob = b.sandbox.__blob;
  assert.ok(blob, 'se crea el archivo de exportación');
  assert.equal(blob.parts.join(''), nuevo);
});
test('v203 B5: en un iframe ajeno muestra aviso en lugar de la app', () => {
  const b = runBoot({ framed: true });
  assert.match(b.appEl.innerHTML, /marco|iframe|ventana/i);
  assert.equal(b.sandbox.window.__aineFramed, true);
});

// ---------- B3 · higiene ----------
test('v203 B3: build.mjs --help enseña uso y un argumento desconocido sale con 2 sin construir', () => {
  const help = spawnSync(process.execPath, ['scripts/build.mjs', '--help'],
    { cwd: root, encoding: 'utf8' });
  assert.equal(help.status, 0);
  assert.match(help.stdout + help.stderr, /Uso:/);
  const bad = spawnSync(process.execPath, ['scripts/build.mjs', '--no-existe'],
    { cwd: root, encoding: 'utf8' });
  assert.equal(bad.status, 2);
  assert.match(bad.stdout + bad.stderr, /Uso:/);
  assert.match(read('.gitignore'), /^dist\/$/m);
});
test('v203 B3: el paquete de auditoría excluye node_modules y PNG de capturas', () => {
  assert.equal(shouldIncludeInAudit('tests/e2e/node_modules/playwright-core/index.js'), false);
  assert.equal(shouldIncludeInAudit('capturas-auditoria/hoy.png'), false);
  assert.equal(shouldIncludeInAudit('dist/app.js'), false);
  assert.equal(shouldIncludeInAudit('app.js'), true);
  assert.equal(shouldIncludeInAudit('icon-512.png'), true);
  assert.match(read('README.md'), /package-audit/);
});

// ---------- B4 · festivos ----------
test('v203 B4: desde octubre avisa si falta la tabla oficial del año siguiente', () => {
  assert.equal(checkHolidays('2026-12-19').ok, true); // 2027 oficial
  assert.equal(checkHolidays('2027-09-30').ok, true); // aún no es octubre
  const falta = checkHolidays('2027-10-01');
  assert.equal(falta.ok, false);
  assert.equal(falta.year, 2028);
  assert.match(falta.title, /2028/);
  assert.match(falta.body, /HOLIDAYS_OFFICIAL|holidays\.js/);
  const cli = spawnSync(process.execPath,
    ['scripts/check-holidays.mjs', '--date', '2027-10-01'],
    { cwd: root, encoding: 'utf8' });
  assert.equal(cli.status, 3);
  assert.match(cli.stdout, /2028/);
  const ok = spawnSync(process.execPath,
    ['scripts/check-holidays.mjs', '--date', '2026-12-19'],
    { cwd: root, encoding: 'utf8' });
  assert.equal(ok.status, 0);
});
test('v203 B4: workflow mensual de festivos listo (en .github o en docs con instrucciones)', () => {
  const enGithub = existsSync(root + '.github/workflows/holidays.yml')
    ? read('.github/workflows/holidays.yml') : '';
  const enDocs = existsSync(root + 'docs/holidays-workflow.yml')
    ? read('docs/holidays-workflow.yml') : '';
  const wf = enGithub || enDocs;
  assert.match(wf, /cron:/);
  assert.match(wf, /check-holidays/);
  assert.match(wf, /issues: write/);
  if (!enGithub) assert.match(wf, /\.github\/workflows\/holidays\.yml/);
});

});

// ── Origen: tests/v210.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v210.test.mjs', async () => {
const test = __imp15;
const assert = __imp2;
const existsSync = __imp3;
const readdirSync = __imp5;
const readFileSync = __imp6;
const fileURLToPath = __imp10;
const emptyState = __imp16;
const mergeStates = __imp17;
const duplicadosEnEstado = __imp18;
const informeDuplicados = __imp19;
const runtimeFiles = __imp20;
// v210 · Fase 3 (prompt v207): bloque C preparado sin activar, con
// vigencia revisada tras v208/v209. C1 ya estaba activo desde v205.
// En v226 Adri activó C3 tras probarlo en Aine pruebas y aplicarlo en
// producción. C5 estuvo en curso desde v227 y se activó en v253
// (2026-12-23): Adri creó .github/workflows/pages.yml con su OK,
// puso AINE_PAGES_ACTIONS=true y Source=GitHub Actions; Pages
// despliega solo dist/. C2 sigue sin activar y C4 abierto
// por decisión suya. Estos tests fijan ese estado actual sin borrar
// la cobertura histórica de la preparación.

const root = fileURLToPath(new URL('../', import.meta.url));
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('v210 C2: el informe distingue duplicados distintos de idénticos', () => {
  const st = emptyState();
  // Distintos: mismo id, importe y marca diferentes. Hoy mergeStates
  // se queda con el ÚLTIMO del array aunque su marca sea más vieja.
  st.movements = [
    { id: 'm1', amountCents: 100, updatedAt: 2000 },
    { id: 'm1', amountCents: 999, updatedAt: 1000 },
    { id: 'm2', amountCents: 100, updatedAt: 2000 },
    { id: 'm2', amountCents: 100, updatedAt: 2000 },
  ];
  assert.deepEqual(duplicadosEnEstado(st), [
    { c: 'movements', id: 'm1', n: 2, distintos: true,
      sinClave: false, sobrevive: 1 },
    { c: 'movements', id: 'm2', n: 2, distintos: false,
      sinClave: false, sobrevive: 3 },
  ]);
});

test('v210 C2: filas sin clave también colapsan y se informan', () => {
  const st = emptyState();
  // Sin id entran en el Map de mergeStates bajo la clave '' y solo
  // sobrevive la última: el informe de v204 las saltaba.
  st.movements = [
    { amountCents: 100 }, { id: null, amountCents: 200 },
    { id: 'm1', amountCents: 300 },
  ];
  st.bote = [
    { id: 'b1', date: '2026-12-01', amountCents: 5000 },
    { id: 'b2', date: '2026-12-01', amountCents: 5000 },
  ];
  // Id numérico y en texto son la misma clave en mergeStates.
  st.recurring = [{ id: 7 }, { id: '7' }];
  assert.deepEqual(duplicadosEnEstado(st), [
    { c: 'movements', id: '', n: 2, distintos: true,
      sinClave: true, sobrevive: 1 },
    { c: 'bote', id: '2026-12-01', n: 2, distintos: true,
      sinClave: false, sobrevive: 1 },
    { c: 'recurring', id: '7', n: 2, distintos: false,
      sinClave: false, sobrevive: 1 },
  ]);
  assert.deepEqual(informeDuplicados(emptyState(), st).local, []);
  assert.equal(informeDuplicados(emptyState(), st).cloud.length, 3);
});

test('v210 C2 sin activar: mergeStates sigue colapsando sin conflicto', () => {
  // Pin del comportamiento vigente: si algún día se activa C2 con el
  // OK de Adri, este test debe ponerse rojo y actualizarse a propósito.
  const local = emptyState();
  local.movements = [
    { id: 'm1', date: '2026-12-01', amountCents: 100,
      accountId: 'banco', category: 'Comida', title: 'A',
      updatedAt: 2000 },
    { id: 'm1', date: '2026-12-01', amountCents: 999,
      accountId: 'banco', category: 'Comida', title: 'A',
      updatedAt: 1000 },
  ];
  const r = mergeStates(local, emptyState(), 5000);
  assert.equal(r.conflicts.length, 0);
  assert.equal(r.state.movements.length, 1);
  assert.equal(r.state.movements[0].amountCents, 999); // gana el último
  // Ningún módulo de runtime importa la propuesta ni experimental/.
  for (const f of readdirSync(root).filter(f => f.endsWith('.js')))
    assert.ok(!/bloque-c|from\s+['"]\.\/experimental\//.test(read(f)),
      `${f} no importa la propuesta del bloque C`);
  assert.ok(!read('index.html').includes('experimental'));
  assert.ok(!read('sw.js').includes('experimental'));
});

test('v210/v226 C3 activado: schema.sql endurecido, migración y rollback listos', () => {
  const schema = read('schema.sql');
  assert.ok(schema.includes('force row level security'));
  assert.ok(schema.includes('aine_data_data_object'));
  assert.ok(/revoke all on table public\.aine_data from public, anon/.test(schema));
  assert.ok(!/grant[^;]*to (anon|public)/i.test(schema));
  const mig = read('docs/bloque-c-migracion.sql');
  for (const marca of ['begin;', 'commit;',
    'force row level security',
    'revoke all on table public.aine_data from public, anon',
    "jsonb_typeof(data) = 'object'", "set search_path = ''",
    'lock_timeout', 'APLICADO el 2026-12-21'])
    assert.ok(mig.includes(marca), `migración lleva: ${marca}`);
  // La migración no toca el registro ni los grants de authenticated.
  assert.ok(!/grant[^;]*to (anon|public)/i.test(mig));
  assert.ok(!/disable_signup|auth\.users/.test(mig));
  const rollback = read('docs/bloque-c-migracion-rollback.sql');
  for (const marca of ['begin;', 'commit;',
    'no force row level security',
    'drop constraint if exists aine_data_data_object',
    'NO ejecutado'])
    assert.ok(rollback.includes(marca), `rollback lleva: ${marca}`);
  // El rollback no re-concede nada a anon/public: volver atrás no
  // debe dejar la tabla más abierta que antes de C3.
  assert.ok(!/grant[^;]*to (anon|public)/i.test(rollback));
});

test('v210/v253 C5 activado: workflow creado, Pages solo dist/ y dist/ limpio', () => {
  // v227: Adri creó pages.yml en GitHub con su OK (la integración no
  // puede escribir workflows). v253: variable puesta y Source en
  // GitHub Actions (2026-12-23); Pages despliega solo dist/.
  assert.ok(existsSync(new URL('../.github/workflows/pages.yml',
    import.meta.url)), 'el workflow de Pages ya existe');
  assert.deepEqual(
    readdirSync(new URL('../.github/workflows/', import.meta.url))
      .sort(), ['ci.yml', 'pages.yml']);
  const files = runtimeFiles(root);
  for (const fuera of ['schema.sql', 'SUPABASE.md', 'CHANGELOG.md',
    'README.md'])
    assert.ok(!files.includes(fuera), `${fuera} fuera de dist/`);
  assert.ok(files.every(f => !/^(tests|docs|experimental)\//.test(f)),
    'dist/ sin tests/, docs/ ni experimental/');
  for (const dentro of ['index.html', 'sw.js', 'app.js', 'model.js',
    'styles.css', 'manifest.webmanifest', 'icon-180.png',
    'icon-192.png', 'icon-512.png'])
    assert.ok(files.includes(dentro), `${dentro} dentro de dist/`);
  const wf = read('docs/pages-workflow.yml');
  // Despliegue cerrado: configure, upload y deploy solo con la variable.
  assert.equal(wf.match(/vars\.AINE_PAGES_ACTIONS == 'true'/g).length, 3);
  assert.ok(wf.includes('node scripts/build.mjs dist'));
  // Pasos manuales exactos y en orden seguro en la cabecera.
  const pasos = ['.github/workflows/pages.yml', 'AINE_PAGES_ACTIONS',
    'GitHub Actions', 'Verificar', 'Rollback'];
  const posiciones = pasos.map(p => wf.indexOf(p));
  assert.ok(posiciones.every(p => p >= 0),
    `cabecera del workflow con pasos: ${pasos.join(', ')}`);
  assert.deepEqual([...posiciones].sort((a, b) => a - b), posiciones,
    'los pasos de activación van en orden');
});

test('v210/v226: diseño vigente, C3 activado y OK por punto restante', () => {
  const diseno = read('docs/bloque-c-diseno.md');
  for (const marca of ['preparados sin activar nada en v204', 'C1 activado en aine-v205',
    'no se rehace', 'OK explícito de Adri por punto',
    'normalizeState(cloud.data)', 'Aine pruebas',
    'bloque-c-migracion-rollback.sql', 'C3 activado en aine-v226'])
    assert.ok(diseno.includes(marca), `diseño lleva: ${marca}`);
  // CSP estricta intacta, sin unsafe-inline.
  assert.ok(!read('index.html').includes('unsafe-inline'));
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v221.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v221.test.mjs', async () => {
const test = __imp15;
const assert = __imp2;
const readFileSync = __imp6;
// v221 · A petición de Adri (2026-12-21): «Los números de los días
// del finde semana ponlos igual que el resto». Fuera el atenuado del
// numeral de sábado/domingo en el calendario (Mes y Semana; la tira
// de «Tu semana» en Hoy usa la misma clase .day.weekend). El resto de
// marcas del finde (borde en modo relleno, marcadores con forma) no
// cambia: solo el color del número deja de ser distinto.

const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = () => src('styles.css').split('/* ── Fase 4d · capa iOS')[1] + '\n' + src('styles.css');

test('v221 · el número del finde no va atenuado en Mes ni en Semana', () => {
  const all = css();
  // Ninguna regla pinta el numeral/fecha del finde con otro color.
  assert.doesNotMatch(all, /\.day\.weekend[^{]*\.num\s*\{[^}]*color/);
  assert.doesNotMatch(all, /\.week-day-row\.weekend[^{]*\.week-day-date\s*\{[^}]*color/);
  // La marca de finde en modo relleno (borde de celda) se conserva:
  // Adri pidió el número igual, no quitar la distinción de la celda.
  assert.match(all, /data-cal="relleno"\] #app \.day\.weekend:not\(\.today\)\{box-shadow/);
});

test('v221 · versión y caché aine-v230', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v227.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v227.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const existsSync = __imp3;
const readFileSync = __imp6;

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri dio el OK a C5 el 2026-12-21 y creó él mismo
// .github/workflows/pages.yml en GitHub (la integración no puede
// escribir workflows). El primer run destapó que el test histórico
// de v210 exigía que ese archivo NO existiera: v227 corrige esa
// expectativa. C5 se activó en v253 (2026-12-23): Adri puso la
// variable AINE_PAGES_ACTIONS=true y Source=GitHub Actions, así
// que Pages despliega solo dist/; sin la variable, deploy se omite.
test('v227/v253 C5: workflow creado por Adri, despliegue tras la variable', () => {
  assert.ok(existsSync(new URL('../.github/workflows/pages.yml',
    import.meta.url)), 'pages.yml existe en .github/workflows/');
  const wf = read('.github/workflows/pages.yml');
  // Configure, upload y deploy solo con la variable de activación.
  assert.equal(
    wf.match(/if: vars\.AINE_PAGES_ACTIONS == 'true'/g).length, 3);
  for (const marca of ['actions/configure-pages@v5',
    'actions/upload-pages-artifact@v4', 'actions/deploy-pages@v4',
    'node scripts/build.mjs dist', 'path: dist',
    "grep -Eq 'cancelled 0'", "grep -Eq 'fail 0'"])
    assert.ok(wf.includes(marca), `pages.yml lleva: ${marca}`);
});

test('v227 C5: docs sincronizada con el workflow real y estado honesto', () => {
  const doc = read('docs/pages-workflow.yml');
  const wf = read('.github/workflows/pages.yml');
  // v251 (P3-29): docs/ lleva el cuerpo PREPARADO (tsc 5.9.3 + job e2e
  // del que depende deploy) pendiente de que Adri lo copie a
  // .github/workflows/pages.yml (403 a la integración): divergen a
  // propósito y no se finge que el real ya cambió.
  assert.match(doc, /needs: \[build, e2e\]/);
  assert.match(doc, /typescript@5\.9\.3/);
  assert.ok(doc.endsWith(wf), 'v304: Adri copió el cuerpo; docs y pages.yml real coinciden');
  assert.match(doc, /Paso manual exacto/);
  assert.match(doc, /workflow creado/i);
  assert.match(doc, /AINE_PAGES_ACTIONS/);
  assert.match(doc, /Rollback/);
  const diseno = read('docs/bloque-c-diseno.md');
  assert.match(diseno, /C5[^\n]*activado[^\n]*aine-v253/i);
  assert.match(diseno, /pages\.yml[^\n]*creado/i);
  assert.match(read('README.md'), /pages\.yml/);
});

test('v227 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v228.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v228.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// El run de Pages de v227 salió rojo en un checkout limpio: los tests
// v219/v222 exigían en .github/workflows/ci.yml la guardia de
// cancelados, tsc 5.9.3, check-cache-version y build, pero ese
// contenido solo vive en local/docs — la integración no puede
// escribir workflows (403) y el ci.yml real sigue siendo el antiguo.
// v228 corrige la expectativa: la guardia se exige donde sí está
// (docs/ci-workflow.yml preparada y pages.yml creado por Adri) y el
// ci.yml real queda como paso manual pendiente, sin bloquear Pages.
test('v228 CI preparada en docs y guardia viva en Pages', () => {
  const docsCi = read('docs/ci-workflow.yml');
  for (const marca of ["grep -Eq 'cancelled 0'", "grep -Eq 'fail 0'",
    'typescript@5.9.3', 'check-cache-version.mjs',
    'node scripts/build.mjs dist'])
    assert.ok(docsCi.includes(marca), `docs/ci-workflow.yml lleva: ${marca}`);
  assert.match(docsCi, /paso manual/i);
  const pages = read('.github/workflows/pages.yml');
  assert.ok(pages.includes("grep -Eq 'cancelled 0'"));
  assert.ok(pages.includes("grep -Eq 'fail 0'"));
  // El ci.yml real existe y corre la suite; su actualización a la
  // versión preparada es manual de Adri y no se finge hecha.
  assert.match(read('.github/workflows/ci.yml'), /node --test/);
});

test('v228 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v229.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v229.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Captura de Adri (2026-12-21, texto grande): los chips de «Tipo»
// salían enormes y desiguales (4 + 2 según el largo de la palabra,
// con el padding asimétrico de los chips de categoría). Deben ser
// una rejilla 3×2 de celdas iguales, con la letra acotada por ancho
// de pantalla para que «Vacaciones» quepa sin recorte a 320-430.
test('v229 Tipo: rejilla 3×2 uniforme con letra acotada por ancho', () => {
  const css = read('styles.css');
  assert.match(css, /#s-types\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\);grid-auto-rows:1fr;gap:8px\}/);
  assert.match(css, /#s-types \.chip\{width:100%;min-width:0;min-height:48px;padding:0 6px;justify-content:center;white-space:nowrap;font-size:clamp\(12px,4\.1vw,17px\)\}/);
});

test('v229 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v241.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v241.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri (2026-12-22, captura): «Calendario se corta cuando está
// seleccionado». La etiqueta activa va en semibold y «Calendario»
// a 12px con letter-spacing supera el ancho de su pestaña
// (~74px a 402, ~71,6 a 390) en Safari; el overflow:hidden de
// .tab la recorta por ambos lados. La etiqueta debe acotarse por
// ancho de pantalla con margen, sin letter-spacing que la ensanche.
test('v241 etiqueta acotada, sustituida en v242 por sin nombres', () => {
  // v242 (Adri, barra YouTube sin nombres): ya no hay etiqueta que
  // se corte; el nombre queda en aria-label.
  const css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1], g = read('gestures.js');
  assert.doesNotMatch(css, /#tabbar \.tab-label\{/);
  assert.doesNotMatch(g, /class="tab-label"/);
  assert.match(g, /Pulsación larga: bote de hoy/); // v261: Añadir lo anuncia
});

test('v241 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v253.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v253.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;
const runtimeFiles = __imp20;

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const root = new URL('..', import.meta.url).pathname;

// v253 · C5 activado por Adri el 2026-12-23: variable
// AINE_PAGES_ACTIONS=true creada y Settings → Pages → Source cambiado
// a «GitHub Actions» en la misma sentada en que dejó Supabase
// Authentication → URL Configuration con Site URL correcta y la misma
// URL añadida a Redirect URLs. Esta versión documenta el estado real:
// Pages despliega solo dist/ vía Actions; tests/, docs/ y
// experimental/ dejan de servirse (404 buscado). El workflow real
// sigue siendo el anterior (sin job e2e ni tsc 5.9.3): copiar los
// cuerpos preparados de docs/ sigue siendo paso manual (403).
test('v253 C5 activado: docs dicen despliegue solo dist/ vía Actions', () => {
  const readme = read('README.md');
  assert.match(readme, /C5 activado/);
  assert.match(readme, /Source: «GitHub Actions»/);
  assert.doesNotMatch(readme, /aún no despliega/);
  const diseno = read('docs/bloque-c-diseno.md');
  assert.match(diseno, /C5 activado en aine-v253/);
  assert.doesNotMatch(diseno, /C5 en curso/);
  const wfDoc = read('docs/pages-workflow.yml');
  assert.match(wfDoc, /Estado: C5 activado/);
  assert.doesNotMatch(wfDoc, /Estado: C5 en curso/);
  // El workflow real sigue cerrado tras la variable: sin ella no
  // despliega, y el rollback documentado sigue valiendo.
  const wf = read('.github/workflows/pages.yml');
  assert.equal(
    wf.match(/if: vars\.AINE_PAGES_ACTIONS == 'true'/g).length, 3);
  assert.match(wfDoc, /Rollback/);
});

test('v253 dist/ sin tests, docs ni experimental; runtime entero dentro', () => {
  const files = runtimeFiles(root);
  assert.ok(files.every(f => !/^(tests|docs|experimental)\//.test(f)),
    'dist/ sin tests/, docs/ ni experimental/');
  for (const dentro of ['index.html', 'sw.js', 'app.js', 'sync.js',
    'sync-ui.js', 'constants.js', 'manifest.webmanifest'])
    assert.ok(files.includes(dentro), `${dentro} dentro de dist/`);
});

test('v253 Supabase URL Configuration documentada como hecha', () => {
  const supa = read('SUPABASE.md');
  assert.match(supa, /2026-12-23/);
  assert.match(supa, /Redirect URLs/);
});

test('v253 versión aine-v301', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v262.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v262.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;
// v262 (Adri «Rediseña y arregla todo», punto 1): los 2 E2E rojos
// preexistentes v75 por la causa, sin debilitar expectativas.
// - Finanzas 320: el escenario dependía de la fecha (el coche del día 5
//   creado hace 20 días no siempre está vencido); siembra su segundo
//   pago accionable y exige ≥2 filas igual que antes.
// - Hoy «Lo que viene» alto 112: fila compacta (menos aire vertical,
//   importe y detalle en una línea) manteniendo Apuntar ≥44.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v262-1 · E2E v75 Finanzas siembra dos accionables sin depender de la fecha', () => {
  const e2e = src('tests/e2e/aine.e2e.mjs');
  const i = e2e.indexOf("v75 Finanzas: filas de pago");
  const block = e2e.slice(i, i + 2600);
  assert.match(block, /seed-v75-vencido/);
  assert.match(block, /filas\.length >= 2/);
});

test('v262-2 · fila Lo que viene compacta, Apuntar sigue ≥44', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const block = css.slice(css.indexOf('v262'));
  assert.match(block, /#app \.home-coming-row\{[^}]*padding-block:6px/);
  assert.match(block, /#app \.home-coming-row \.detail\{[^}]*line-height:1\.18/); // v268 envuelve sin recorte
  assert.doesNotMatch(block, /\.pay-btn\{[^}]*height:(3\d|4[0-3])px/);
});

test('v262-3 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v263.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v263.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;
const M = __imp21;
const createViewAjustes = __imp22;
// v263 (Adri «Rediseña y arregla todo», punto 2): Ajustes índice iOS
// limpio — estado sync/copia arriba y tocable, grupos claros, push
// conservadas, todo ajuste accesible una vez, versión al pie.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const html = () => createViewAjustes({
  getState: () => M.emptyState(), holidayYearsLoaded: () => [2026],
  prefs: {}, header: t => `<header><h1>${t}</h1></header>`, vacMode: () => 'naturales',
  today: () => '2026-12-26', dias: n => `${n} días`, corrupt: {},
  safeGet: () => null, syncStatusText: () => 'Sincronizado',
  syncClient: { session: null }, localHolidayEntries: () => [],
  readHistory: () => [], readErrorLog: () => [], gesturesOff: () => false,
  autoBackupInfo: () => ({ rows: [], warning: '' }), e2eState: () => 'off',
  ledgerObservationText: () => '', hasLegacyCopy: () => false,
  getSubView: () => null,
}).renderAjustes();

test('v263-1 · índice agrupado con estado arriba y versión al pie', () => {
  const h = html();
  const marks = ['settings-status', 'Cuenta', 'Tu dinero y tu trabajo', 'La app', 'ajustes-version'];
  const at = marks.map(m => h.indexOf(m));
  assert.ok(at.every(i => i >= 0), `faltan: ${marks.filter((_, i) => at[i] < 0)}`);
  assert.deepEqual(at, [...at].sort((a, b) => a - b));
  assert.match(h, rx(/ajustes-version[^>]*>Áine · versión \d+</));
});

test('v263-2 · estado tocable y las seis subpáginas una sola vez', () => {
  const h = html();
  for (const v of ['cuenta', 'datos', 'dinero', 'turnos', 'apariencia', 'avanzado'])
    assert.equal((h.match(new RegExp(`data-action="push-view" data-v="${v}"`, 'g')) || []).length,
      v === 'cuenta' || v === 'datos' ? 2 : 1, v); // estado + índice
  assert.match(h, /settings-status-row[^>]*data-action="push-view" data-v="cuenta"/);
  assert.match(h, /settings-status-row[^>]*data-action="push-view" data-v="datos"/);
});

test('v263-3 · versión aine-v330', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v269.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v269.test.mjs', async () => {
const test = __imp15;
const assert = __imp2;
const readFileSync = __imp6;
// v269 · Despliegue Pages parado en v260: los pushes v262–v268 no
// incluyeron gestures.js, home-model.js, sheets-misc.js,
// view-ajustes.js ni view-finanzas.js, así que en main los tests
// v261/v263 esperaban un código que no estaba y el job build de
// Pages fallaba en el paso de tests (deploy omitido). Este test
// fija el comportamiento que faltaba en el remoto y la versión.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const { homeModel } = await import('../home-model.js');
const M = await import('../model.js');

test('v269-1 · home-model: secciones Hoy con franja del día y Tu semana', () => {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; });
  const m = homeModel(st, new Date(2026, 11, 26, 10, 0), {});
  assert.deepEqual(m.sections.filter(s => s !== 'alert' && s !== 'soft'),
    ['header', 'hero', 'workday', 'month', 'week', 'coming']);
});

test('v269-2 · los módulos que faltaban en main llevan su cambio', () => {
  assert.match(src('gestures.js'), /openBoteToday/);
  assert.match(src('sheets-misc.js'), /add-hero/);
  assert.match(src('view-ajustes.js'), /indexGroup\('Cuenta'/);
  assert.doesNotMatch(src('view-finanzas.js'), /section-title">Trabajo y descanso/);
});

test('v269-3 · versión aine-v301 en constants y service worker', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v272.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v272.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;
// v272: revisión exhaustiva, tanda documentación — manuales y README
// honestos y al día con lo que la app hace hoy.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v272-1 · PRUEBAS-MANUALES al día: versión, Hoy, bote pendiente trabajado', () => {
  const p = src('PRUEBAS-MANUALES.md');
  assert.match(p, rx(/estado __V__/));
  assert.doesNotMatch(p, /bajo Banco, «Puedes gastar»/);
  assert.match(p, /«Puedes gastar»\s+como cifra héroe/);
  assert.doesNotMatch(p, /ni el día como trabajado hasta apuntar el cobrado/);
  assert.match(p, /día con bote.*trabajado/s);
  assert.match(p, /95/);
  assert.match(p, /49 días\s+naturales/);
  assert.match(p, /pulsación larga/);
  assert.match(p, /Resumen del año/);
  assert.doesNotMatch(p, /a aine-v253 esto sigue pendiente/);
});

test('v272-2 · README: dist servido, build propio, IndexedDB, aviso copia', () => {
  const r = src('README.md');
  assert.doesNotMatch(r, /Raíz: la app servida tal cual/);
  assert.match(r, /Pages sirve solo `dist\/`/);
  assert.doesNotMatch(r, /grafo de imports \(`scripts\/reachability\.mjs`\)/);
  assert.match(r, /sin cuenta.*IndexedDB/s);
  assert.match(r, /con sesión de sincronización.*no avisa/s);
});

test('v272-3 · workflow CI preparado sin comentario caducado de Pages', () => {
  const w = src('docs/ci-workflow.yml');
  assert.doesNotMatch(w, /Pages sigue desde main hasta que Adri active Actions/);
  assert.match(w, /Pages ya\s+# despliega `dist\/` desde Actions/);
});

test('v272-4 · RESULTADOS marcado histórico, no estado actual', () => {
  const r = src('RESULTADOS.md');
  assert.match(r, /^# RESULTADOS · aine-v237 \(histórico\)$/m);
  assert.match(r, /No es el estado actual/);
});

test('v272-5 · versión aine-v330', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

test('v272-6 · E2E rojos de v270 corregidos por causa', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  // Importe protagonista a 390 (56px) sin dejar de acotar por ancho.
  assert.match(css, /--fs-movement-amount:max\(12px,min\(56px,14\.4vw\)\)/);
  // El pie de guardar va fuera del scroll: sin relleno fantasma de 84px
  // la hoja entra entera a 375x667 con Fecha/Nota visibles.
  assert.match(css, /\.sheet\.movement-sheet:has\(> \.sheet-foot\) \.sheet-scroll\{padding-bottom:8px\}/);
  // Cristal apagado durante el plegable (v270): el E2E lo espera así.
  const e2e = src('tests/e2e/aine.e2e.mjs');
  assert.match(e2e, /blur\\\(18px\\\)/); // v276 regex escapada
  assert.match(css, /@media \(max-height:740px\)\{[\s\S]*\.movement-sheet \.quick-amounts\{grid-template-columns:repeat\(6,minmax\(0,1fr\)\)/);
});

});

// ── Origen: tests/v274.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v274.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;
const existsSync = __imp3;
// v274: revisión exhaustiva, tanda UI/accesibilidad y código/docs.
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v274-1 · setup paso 1: Atrás oculto no reserva espacio', () => {
  const hoy = src('view-hoy.js');
  assert.doesNotMatch(hoy, /su-back.*visibility/);
  assert.match(hoy, /\$\('#su-back', sheet\)\.hidden = step === 0/);
  assert.match(src('styles.css'), /#su-back\[hidden\]\{display:none\}/);
});

test('v274-2 · bienvenida compacta a texto grande (320 root28)', () => {
  const css = src('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(css, /\.welcome\{[^}]*padding:clamp\(20px,6dvh,56px\) 24px 24px/);
  assert.match(css, /\.welcome-logo\{width:min\(96px,24vw\);height:min\(96px,24vw\)/);
  assert.match(css, /\.welcome h1\{font-size:max\(12px,min\(2rem,11vw\)\)/);
  assert.match(css, /\.welcome-text\{font-size:max\(12px,min\(1\.0625rem,5\.3vw\)\)/);
  assert.match(css, /\.welcome \.btn\{font-size:max\(12px,min\(var\(--fs-base\),5\.3vw\)\)\}/);
  assert.match(css, /\.welcome-legal\{font-size:max\(12px,min\(0\.75rem,3\.8vw\)\)/);
});

test('v274-3 · chips Repetir esta semana ≥44 de ancho', () => {
  const css = src('styles.css');
  assert.match(css, /#s-repeat-days\{display:grid;grid-template-columns:repeat\(auto-fit,minmax\(44px,1fr\)\);gap:4px\}/);
  assert.match(css, /#s-repeat-days \.chip\{min-width:44px;min-height:44px/);
});

test('v274-4 · título barra compacta ≥44×44', () => {
  assert.match(src('styles.css'),
    /#compact-bar \.cb-title\{[^}]*min-width:44px;min-height:44px/);
});

test('v274-5 · meses gráfico Finanzas: zona ≥44 y centro más cercano', () => {
  assert.match(src('styles.css').split('/* ── Fase 4d · capa iOS')[1], /\.fin-chart-col button::after\{[^}]*inset:0 -11px/);
  const actions = src('actions.js');
  assert.match(actions, /'fin-chart-month': \(el, e\) => \{/);
  assert.match(actions, /closest\('\.fin-chart-bars'\)/);
});

test('v274-6 · setup anuncia el paso y mueve el foco', () => {
  const hoy = src('view-hoy.js');
  assert.match(hoy, /id="su-live" aria-live="polite"/);
  assert.match(hoy, /\$\('#su-live', sheet\)\.textContent = `Paso \$\{step \+ 1\} de 3`/);
  assert.match(hoy, /setup-step" tabindex="-1"/);
  assert.match(hoy, /if \(focusStep\) \$\('\.setup-step', sheet\)\?\.focus\?\.\(\)/);
});

test('v274-7 · package.json raíz honesto, no duplicado del E2E', () => {
  const pkg = JSON.parse(src('package.json'));
  assert.equal(pkg.name, 'aine');
  assert.equal(pkg.type, 'module');
  assert.match(pkg.scripts.test, /node --test tests\/\*\.test\.mjs/);
  assert.doesNotMatch(JSON.stringify(pkg.scripts), /run\.mjs/);
  const e2e = JSON.parse(src('tests/e2e/package.json'));
  assert.equal(e2e.name, 'aine-e2e');
  assert.ok(existsSync(new URL('../tests/e2e/run.mjs', import.meta.url)));
});

test('v274-8 · SUPABASE.md alineado con registro público abierto', () => {
  const s = src('SUPABASE.md');
  const sec = s.slice(s.indexOf('## Endurecimiento'), s.indexOf('## Tamaño'));
  assert.match(sec, /registro público queda abierto por decisión de Adri/);
  assert.doesNotMatch(sec, /\*\*Desactivar el alta abierta\*\*/);
});

test('v274-9 · workflows preparados: suelo de tests y tsc al día', () => {
  for (const f of ['docs/pages-workflow.yml', 'docs/ci-workflow.yml']) {
    const w = src(f);
    assert.match(w, /n>=1136/, f); // suite v274: 1110 + 11
    assert.match(w, /typescript@5\.9\.3/, f);
  }
});

test('v274-10 · E2E puede servir dist/ por entorno', () => {
  const h = src('tests/e2e/helpers.mjs');
  assert.match(h, /AINE_E2E_ROOT/);
  assert.match(h, /serveRoot/);
  assert.match(src('README.md'), /AINE_E2E_ROOT=dist/);
});

test('v274-11 · versión aine-v301', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v291.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v291.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('v291: sin subvista no queda handler de borde obsoleto', () => {
  const app = read('app.js');
  assert.match(app, /else bindEdgeBack\(app, null\)/);
});

test('v291: compacta en subpantalla lleva atrás y título', () => {
  const app = read('app.js');
  assert.match(app, /cb-back/);
  assert.match(app, /data-action="pop-view"/);
});

test('v291: arrastre de hoja decide por proyección y sin salto de enganche', () => {
  const s = read('sheets.js');
  assert.match(s, /dy \+ vel \* 160/);
  assert.match(s, /my - 8/);
});

test('v291: cambiar de día desliza en su dirección; scrim encadenado fijo', () => {
  const s = read('sheets.js'), css = read('styles.css') + read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  assert.match(s, /day-swap-\$\{slide/);
  assert.match(css, /@keyframes day-in-next/);
  assert.match(s, /chained \? ' static'/);
});

test('v291: versión', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v295.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v295.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');

test('v295: sonda coherente pointerdown→handler→DOM→paint y descarta filas viejas', async () => {
  const { createFrameProbe, createPerfLog, perfRowsText, PERF_LOG_KEY } = await import('../perf.js');
  assert.equal(PERF_LOG_KEY, 'aine-perf-log-v3'); // v303 schema 3
  let t = 100; const queue = []; const rows = [];
  const probe = createFrameProbe({ record: r => rows.push(r), now: () => t,
    raf: cb => { queue.push(cb); return queue.length; }, cancelRaf: () => {}, durationMs: 60 });
  probe.begin('pestana:hoy', { origin: 'puntero' });
  t = 112; probe.handler();
  t = 120; probe.dom({ cache: 'hit', nodes: 207 });
  // rAF timestamps are frame-start times and may predate handler work;
  // execution time is the coherent clock for every component.
  for (const at of [121, 138, 155, 172]) { t = at; queue.shift()(at - 30); }
  assert.equal(rows.length, 1);
  assert.equal(rows[0].schema, 3); // v303
  assert.equal(rows[0].downToHandlerMs, 12);
  assert.equal(rows[0].handlerToDomMs, 8);
  assert.equal(rows[0].domToPaintMs, 5); // v303: 1.er frame con el DOM (ts 125)
  assert.equal(rows[0].tapToFirstMs, 25); // v303
  assert.equal(rows[0].cache, 'hit');
  assert.equal(rows[0].nodes, 207);
  const mem = new Map([[PERF_LOG_KEY, JSON.stringify([
    { route: 'pestana:hoy', tapToFirstMs: 104 },
  ])]]);
  const log = createPerfLog({ storage: { getItem: k => mem.get(k) || null,
    setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) }, version: 'aine-v330' });
  assert.deepEqual(log.read(), []);
  log.record(rows[0]);
  assert.match(perfRowsText(log.read()), /cache hit · nodos 207 · dedo en pantalla — · dedo→handler 12 ms · handler→DOM 8 ms · DOM→paint 5 ms · handler→paint 13 ms/);
});

test('v295: prewarm no se reinicia en cada render y marca paint/caché', () => {
  const nav = read('nav-cache.js'), app = read('app.js'), perf = read('perf.js');
  assert.match(nav, /if \(timer\) return;/);
  assert.match(nav, /dataset\.painted/);
  assert.match(nav, /requestAnimationFrame\(\(\) => requestAnimationFrame/);
  assert.match(app, /frameProbe\.dom\(\{ cache:/);
  assert.match(perf, /origin/);
  assert.doesNotMatch(perf, /e\.timeStamp \|\| performance\.now\(\)/);
});

test('v295: versión', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v296.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v296.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;
const read = f => readFileSync(new URL('../'+f, import.meta.url), 'utf8');

test('v298 iOS motion tokens (sustituye Pixel v296)', () => {
  const motion = read('motion.js');
  assert.match(motion, /nav: 'cubic-bezier\(0\.32, 0\.72, 0, 1\)'/);
  assert.doesNotMatch(motion, /emphasized|sharedAxis|fadeThrough|containerTransform|predictiveBack|ripple/);
  assert.match(read('gestures.js'), /NAV_MS = 350/);
});
test('v296 keep-alive in app, no shadow warm pages', () => {
  const nav = read('nav-cache.js');
  assert.doesNotMatch(nav, /attachShadow/);
  assert.match(nav, /keepalive|visibility.*hidden|inert/);
  assert.match(nav, /prefetch|deadline/);
  assert.match(read('app.js'), /active-page|keepalive/);
});

test('v296 folds composite only and lazy premounted', () => {
  const util = read('util.js');
  assert.doesNotMatch(util, /animate\(\s*\[\{ height:/);
  assert.match(util, /clipPath|clip-path/);
  assert.match(read('nav-cache.js'), /fillLazyFold/);
});

test('v296 dispatch persist false has no snapshot', async () => {
  const { createDispatch } = await import('../dispatch.js');
  let snaps = 0, rendered = 0;
  const { dispatch } = createDispatch({ withUndo:()=>true, save:()=>true,
    render:()=>rendered++, toast:()=>{}, snapshot:()=>{snaps++; return '{}';}, setState:()=>{} });
  dispatch({ undo:false, persist:false, mutate:()=>{} });
  assert.equal(snaps, 0); assert.equal(rendered, 1);
});

test('v296 workElevation pure without homeModel in add menu', async () => {
  const hm = await import('../home-model.js');
  assert.equal(typeof hm.workElevation, 'function');
  assert.doesNotMatch(read('sheets-misc.js'), /homeModel\(/);
});

});

// ── Origen: tests/v297.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v297.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('v297 fold cierre sin salto y FLIP ancestros',()=>{const u=read('util.js');
 assert.match(u,/det\.style\.height/); assert.match(u,/ancestors|ancestros/); assert.match(u,/getComputedStyle\(wrap\)\.clipPath/);});
test('v297 keepalive misma caja y época validada al usar',()=>{const n=read('nav-cache.js'),c=read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
 assert.match(c,/\.nav-keepalive\{position:absolute/); assert.doesNotMatch(n,/schedulePrewarm\(40\)/); assert.match(n,/dataset\.epoch !== String\(epoch\)/);});
test('v297 push saliente vuelve a keepalive',()=>{assert.match(read('app.js'),/onDone:.*navCache\.put/); assert.match(read('gestures.js'),/opts\.onDone/);});
test('v298 atrás iOS 1:1 sin predictive Pixel',()=>{const g=read('gestures.js'); assert.match(g,/NAV_PARALLAX = 0\.30/); assert.doesNotMatch(g,/width \/ 20 - 8/);});
test('v297 versión',()=>{assert.match(read('constants.js'),rx(/__V__/));assert.match(read('sw.js'),rx(/__V__/));});

});

// ── Origen: tests/v303.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v303.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const existsSync = __imp3;
const readFileSync = __imp6;
const readdirSync = __imp5;
const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
const exists = f => existsSync(new URL(`../${f}`, import.meta.url));

test('v303 sonda schema 3: dwell y segmentos separados, sin ceros fabricados', async () => {
  const { createFrameProbe, createPerfLog, perfRowsText, PERF_LOG_KEY } = await import('../perf.js');
  assert.equal(PERF_LOG_KEY, 'aine-perf-log-v3');
  let t = 100; const queue = []; const rows = [];
  const probe = createFrameProbe({ record: r => rows.push(r), now: () => t,
    raf: cb => { queue.push(cb); return queue.length; }, cancelRaf: () => {}, durationMs: 80 });
  probe.begin('pestana:calendario', { origin: 'puntero' }); // pointerdown t=100
  t = 102; probe.handler();                                  // handler t=102
  t = 108; probe.dom({ cache: 'hit', nodes: 392 });          // DOM t=108
  t = 180; probe.up();                                       // dedo sube t=180 (dwell 80)
  for (const at of [110, 124, 141, 190]) { t = at; queue.shift()(at); }
  assert.equal(rows.length, 1);
  const r = rows[0];
  assert.equal(r.schema, 3);
  assert.equal(r.dwellMs, 80);
  assert.equal(r.downToHandlerMs, 2);
  assert.equal(r.handlerToDomMs, 6);
  assert.equal(r.domToPaintMs, 2);       // paint = 1.er frame con el DOM (110)
  assert.equal(r.handlerToPaintMs, 8);
  assert.equal(r.tapToFirstMs, 10);
  // Sin pointerup (teclado/programa): dwell null, nunca 0 fabricado.
  const rows2 = []; let t2 = 0; const q2 = [];
  const p2 = createFrameProbe({ record: r => rows2.push(r), now: () => t2,
    raf: cb => { q2.push(cb); return q2.length; }, cancelRaf: () => {}, durationMs: 50 });
  p2.begin('plegable', { origin: 'teclado' });
  t2 = 3; p2.handler();
  t2 = 9; p2.dom({ cache: 'na', nodes: 40 });
  for (const at of [12, 28, 60]) { t2 = at; q2.shift()(at); }
  assert.equal(rows2[0].dwellMs, null);
  assert.equal(rows2[0].tapToFirstMs, 12);
  assert.match(perfRowsText(rows2), /dedo en pantalla —/);
  assert.match(perfRowsText(rows), /dedo en pantalla 80 ms/);
  assert.match(perfRowsText(rows), /handler→paint 8 ms/);
  // Filas schema 2 descartadas aunque vivan en la clave nueva.
  const mem = new Map([[PERF_LOG_KEY, JSON.stringify([
    { schema: 2, route: 'pestana:hoy', tapToFirstMs: 173 },
    { route: 'plegable', tapToFirstMs: 0 },
  ])]]);
  const log = createPerfLog({ storage: { getItem: k => mem.get(k) || null,
    setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) }, version: 'aine-v330' });
  assert.deepEqual(log.read(), []);
  log.record(r);
  assert.equal(log.read()[0].schema, 3);
  assert.equal(log.read()[0].dwellMs, 80);
});

test('v303 plegable: primer frame real (handler y DOM marcados al togglear)', () => {
  const util = read('util.js'), perf = read('perf.js');
  // animateFolds avisa activación y DOM listo; la sonda ya no espera al click.
  assert.match(util, /onActivate/);
  assert.match(util, /onDomReady/);
  assert.match(perf, /plegable/);
  assert.doesNotMatch(perf, /paintAt \?\? probe\.domAt \?\? probe\.handlerAt/);
});

test('v303 early-tap: solo acciones seguras idempotentes, sin guardar/borrar/switch', async () => {
  const { EARLY_ACTIONS, isEarlyAction } = await import('../early-tap.js');
  for (const a of ['push-view', 'pop-view', 'goto', 'search', 'cal-view',
    'theme', 'fin-cat-kind', 'month', 'fin-month', 'today'])
    assert.equal(isEarlyAction(a), true, a);
  for (const a of ['vibration', 'gestures-toggle', 'bote-income', 'spend-horizon',
    'delete-movement', 'delete-payment', 'unpay', 'skip-payment', 'pay',
    'sync-now', 'export', 'add-category', 'del-category', 'copy-week', 'pending'])
    assert.equal(isEarlyAction(a), false, a);
  assert.ok(EARLY_ACTIONS.size >= 10);
});

test('v303 early-tap: pointerdown actúa, arrastre cancela/revierte, sin doble click', async () => {
  const { installEarlyTap } = await import('../early-tap.js');
  const listeners = {};
  const doc = { addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn); } };
  const fire = (type, e) => (listeners[type] || []).forEach(fn => fn(e));
  let activated = 0, reverted = 0;
  const el = { dataset: { action: 'push-view', v: 'datos' }, disabled: false,
    classList: { add() {}, remove() {} },
    closest: sel => sel.includes('data-action') ? el : null,
    hasAttribute: () => false };
  installEarlyTap(doc, { activate: () => { activated++; return () => { reverted++; }; },
    onPress: () => {} });
  const ev = (x, y, extra = {}) => ({ target: el, pointerId: 1, pointerType: 'touch',
    isPrimary: true, button: 0, clientX: x, clientY: y, detail: 1,
    preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {}, ...extra });
  fire('pointerdown', ev(100, 100));
  assert.equal(activated, 1, 'actúa al apoyar, sin esperar al click');
  fire('pointermove', ev(100, 140)); // arrastra/scroll: cancela
  assert.equal(reverted, 1);
  fire('pointerup', ev(100, 140)); // v328: al soltar se arma el escudo
  let prevented = false;
  fire('click', ev(100, 140, { preventDefault: () => { prevented = true; } }));
  assert.equal(prevented, true, 'click fantasma suprimido');
  assert.equal(activated, 1, 'sin doble activación');
  // Teclado/VoiceOver: click detail 0 sin pointerdown previo no se suprime.
  let preventedKb = false;
  fire('click', ev(0, 0, { detail: 0, preventDefault: () => { preventedKb = true; } }));
  assert.equal(preventedKb, false);
});

test('v303 barra: tap cambia al apoyar, drag cambia/cancela, Añadir long-press intacto', () => {
  const g = read('gestures.js');
  assert.match(g, /earlySelected|al apoyar/);
  assert.match(g, /originTab/);
  // El menú de Añadir no se abre en pointerdown: solo feedback + timer largo.
  const down = g.slice(g.indexOf('bar.onpointerdown'), g.indexOf('bar.onpointermove'));
  assert.doesNotMatch(down, /openAddMenu\(\)/);
  assert.match(down, /add-pressing/);
  assert.match(g, /longTimer = setTimeout/);
});

test('v303 keep-alive rasterizado: visible casi transparente, inert, misma geometría', () => {
  const css = read('styles.css').split('/* ── Fase 4d · capa iOS')[1];
  const block = css.slice(css.indexOf('.nav-keepalive{'));
  assert.doesNotMatch(block.slice(0, 600), /visibility:hidden/);
  assert.match(block.slice(0, 600), /opacity:\.01|opacity:0\.01/);
  assert.match(block.slice(0, 600), /pointer-events:none/);
  const nav = read('nav-cache.js');
  assert.match(nav, /inert = true/);
  assert.match(nav, /aria-hidden/);
  // Memoria acotada: tope de páginas retenidas explícito.
  assert.match(nav, /MAX_KEEPALIVE|cache\.size > \d+/);
});

test('v303 render navegación: sin trabajo síncrono redundante en caché', () => {
  const app = read('app.js'), nav = read('nav-cache.js');
  // Página cacheada preparada: no re-etiquetar ni re-aria en el tap.
  assert.match(app, /cachedPage && .*prepared|prepared.*cachedPage/);
  // take() en una sola pasada y strip de ids diferido fuera del tap.
  assert.match(nav, /data-ka-id.*data-sync-text|data-sync-text.*data-ka-id/s);
});

test('v303 decisiones Adri: 95 aparte de vacaciones, texto explícito', async () => {
  const M = await import('../model.js');
  const st = M.emptyState();
  st.settings.vacationDays = 49;
  for (let i = 1; i <= 10; i++)
    st.shifts.push({ id: 'l' + i, date: `2026-01-${String(i).padStart(2, '0')}`, type: 'libre' });
  for (let i = 1; i <= 5; i++)
    st.shifts.push({ id: 'v' + i, date: `2026-02-0${i}`, type: 'vacaciones' });
  const w = M.workYearSummary(st, 2026, '2026-12-28');
  assert.equal(w.free.target, 95);
  assert.equal(w.free.total, 10, 'vacaciones no suman a los 95');
  assert.equal(w.vacation.total, 5);
  assert.equal(w.vacation.target, 49);
  assert.match(read('view-calendario.js'), /aparte de (las )?vacaciones/);
});

test('v303 decisiones Adri: bote pendiente antiguo visible en Cerrar el día', () => {
  const dia = read('sheets-dia.js');
  assert.match(dia, /pendientesAnteriores|bote pendiente.*anterior|pendiente de cobrar.*desde/i);
});

test('v303 decisiones Adri: vibración al tocar con ajuste para apagar', () => {
  const app = read('app.js'), ajustes = read('view-ajustes.js');
  // Tick iOS sin navigator.vibrate: switch del sistema; ajuste siempre visible.
  assert.match(app, /switch/);
  assert.doesNotMatch(ajustes, /'vibrate' in navigator \? switchRow\('vibrate'/);
  assert.match(ajustes, /switchRow\('vibrate'/);
});

test('v303 decisiones Adri: splash claro (manifest claro según tema)', () => {
  assert.equal(exists('manifest-light.webmanifest'), true);
  const light = JSON.parse(read('manifest-light.webmanifest'));
  assert.equal(light.background_color.toLowerCase(), '#f2f2f7');
  assert.equal(light.theme_color.toLowerCase(), '#f2f2f7');
  assert.match(read('theme-boot.js'), /manifest-light/);
  assert.match(read('scripts/build.mjs'), /manifest-light/);
  assert.match(read('sw.js'), /manifest-light\.webmanifest/);
});

test('v303 punto 8: scripts/capturas antiguos fuera, runtime/tests vivos intactos', () => {
  const e2e = readdirSync(new URL('../tests/e2e/', import.meta.url));
  assert.deepEqual(e2e.filter(f => /^capturas-v\d+\.mjs$/.test(f)), []);
  assert.equal(exists('capturas-auditoria'), false);
  assert.equal(exists('tests/e2e/perfil-v293.mjs'), false);
  assert.equal(exists('tests/e2e/snapshot-v197.mjs'), false);
  // Lo vivo se queda:
  for (const f of ['tests/e2e/capturas-version.mjs', 'tests/e2e/capturas.mjs',
    'tests/e2e/contrast.mjs', 'tests/e2e/aine.e2e.mjs', 'scripts/build.mjs',
    'screenshot-hoy.svg', 'screenshot-calendario.svg'])
    assert.equal(exists(f), true, f);
});

test('v303 versión y registros', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
  assert.match(read('index.html'), /early-tap\.js/);
  assert.match(read('sw.js'), /'early-tap\.js'/);
});

test('v303 gráfico: pointerdown (detail 0 con clientX) elige por centro, teclado no', () => {
  const act = read('actions.js');
  assert.doesNotMatch(act, /e\?\.detail && e\.clientX/);
  assert.match(act, /e\?\.clientX/);
  // Keep-alive rasterizado no contamina el texto «visible» del E2E:
  // appText se acota a la página activa.
  assert.match(read('tests/e2e/helpers.mjs'), /active-page/);
});

});

// ── Origen: tests/v310.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v310.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp6;
// v310 · CAS rollout en WebKit: localStorage obsoleto tras el lock.

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v310 · versión aine-v330', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/CACHE = '__V__'/));
});

test('v310 · transition espera asentamiento dentro del lock antes de leer', () => {
  const src = read('experimental/ledger-rollout-store.js');
  assert.match(src, /settleMs[\s\S]*?: 300;/);
  const lockAt = src.indexOf('locks.request');
  const settleAt = src.indexOf('setTimeout(resolve, settleMs)');
  const readAt = src.indexOf('const stored = read(account);', lockAt);
  assert.ok(lockAt >= 0 && settleAt > lockAt && readAt > settleAt,
    'la espera va con el lock tomado y antes de leer la revisión');
});

});
