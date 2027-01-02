import { rx } from './version.mjs';
// Fase 4b (OK de Adri): tests agrupados por función (ledger-experimental),
// antes repartidos en archivos por versión. Cada bloque conserva su
// ámbito e imports; nombres y conteo de casos fijados en
// tests/test-manifest.json. No añadir casos aquí sin actualizar el
// manifiesto a propósito.

import { describe as __describe, before as __before, after as __after } from 'node:test';
import __imp1 from 'node:test';
import __imp2 from 'node:assert/strict';
import { existsSync as __imp3, readdirSync as __imp4, readFileSync as __imp5 } from 'node:fs';
import { join as __imp6, dirname as __imp7 } from 'node:path';
import { fileURLToPath as __imp8 } from 'node:url';
import { reachableRuntime as __imp9, root as __imp10 } from '../scripts/reachability.mjs';

// ── Origen: tests/v198.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v198.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const existsSync = __imp3;
const readdirSync = __imp4;
const readFileSync = __imp5;
const join = __imp6;
const dirname = __imp7;
const fileURLToPath = __imp8;
const reachableRuntime = __imp9;
// Fase 6 (auditoría v192): limpieza del repositorio. Fija el alcance:
// huérfanos y duplicados fuera del runtime y con una sola copia viva
// en tests/, ledger no activo en experimental/ sin importarse desde
// la app, docs del ledger en docs/, CHANGELOG reciente + archivo y
// README corto. Borrar del repo exige una aprobación de GitHub por
// archivo: mientras un borrado esté pendiente el archivo puede seguir
// presente, pero solo si está en este inventario exacto y sin ninguna
// referencia viva; al aprobarse, el test sigue verde sin tocarlo.

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const exists = f => existsSync(join(root, f));

// Inventario exacto de borrados de la fase 6 (68 archivos). Orden de
// intento: CSS no cargados, huérfanos .js, ledger raíz ya movido,
// shims y duplicados. Nada fuera de esta lista puede quedar muerto.
const PENDING_DELETE = [
  'views.css', 'forms.css',
  'demo.js', 'design.js', 'interactions.js', 'navigation.js',
  'overview.js', 'profile.js', 'search.js', 'symbols.js',
  'ledger-auth-lifecycle.js', 'ledger-batches.js', 'ledger-commit.js',
  'ledger-coordinator.js', 'ledger-legacy-inventory.js',
  'ledger-queue-runner.js', 'ledger-read.js', 'ledger-rehearsal.js',
  'auditoria-v54.test.mjs', 'fase0-p0.test.mjs', 'fase1-v9.test.mjs',
  'fase2-v9.test.mjs', 'fase3-v9.test.mjs', 'fase3.test.mjs',
  'fase4-v9.test.mjs', 'fase4.test.mjs', 'fase5.test.mjs',
  'home-model.test.mjs', 'import-csv.test.mjs', 'interaction.test.mjs',
  'merge-orden-claves.test.mjs', 'model.test.mjs', 'modules.test.mjs',
  'sync.test.mjs', 'ui.test.mjs', 'v10.test.mjs', 'v100.test.mjs',
  'v11-fase1.test.mjs', 'v11-fase2.test.mjs', 'v11-fase3.test.mjs',
  'v11-fase4.test.mjs', 'v11-fase5.test.mjs', 'v11-fase6.test.mjs',
  'v11-fase7.test.mjs', 'v12-fase1.test.mjs', 'v12-resto.test.mjs',
  'v74.test.mjs', 'v75.test.mjs', 'v87-ios.test.mjs',
  'v88-ajustes.test.mjs', 'v89.test.mjs', 'v90.test.mjs', 'v94.test.mjs',
  'v95.test.mjs', 'v96.test.mjs', 'v97.test.mjs', 'v98.test.mjs',
  'v99.test.mjs',
  'aine.e2e.mjs', 'bench.mjs', 'capturas.mjs',
  'check-cache-version.mjs', 'contrast.mjs', 'count-tests.mjs',
  'helpers.mjs', 'run.mjs', 'seed.mjs', 'sources.mjs',
];
const ORPHANS = PENDING_DELETE.slice(0, 10);
const LEDGER_MOVED = PENDING_DELETE.slice(10, 18);
const SHIMS = PENDING_DELETE.slice(18, 58);
const DUPS = {
  'aine.e2e.mjs': 'tests/e2e/aine.e2e.mjs',
  'bench.mjs': 'tests/bench.mjs',
  'capturas.mjs': 'tests/e2e/capturas.mjs',
  'check-cache-version.mjs': 'tests/check-cache-version.mjs',
  'contrast.mjs': 'tests/e2e/contrast.mjs',
  'count-tests.mjs': 'tests/count-tests.mjs',
  'helpers.mjs': 'tests/e2e/helpers.mjs',
  'run.mjs': 'tests/e2e/run.mjs',
  'seed.mjs': 'tests/seed.mjs',
  'sources.mjs': 'tests/sources.mjs',
};
const OBSERVE = ['ledger-observe.js', 'ledger-sync-observer.js',
  'ledger-rollout.js', 'ledger-rollout-store.js',
  'ledger-capabilities.js', 'ledger-queue.js'];

test('v198 · 1-2: huérfanos sin enlazar ni importar; solo pendientes', () => {
  const { js, css } = reachableRuntime();
  const index = read('index.html');
  const sw = read('sw.js');
  for (const dead of ORPHANS) {
    assert.ok(!js.has(dead) && !css.includes(dead), `${dead} fuera del grafo`);
    assert.ok(!index.includes(dead), `${dead} fuera de index.html`);
    assert.ok(!sw.includes(`'${dead}'`), `${dead} fuera de ASSETS`);
  }
  // Ningún módulo de runtime importa un huérfano ni experimental/.
  for (const f of js) {
    const src = read(f);
    for (const dead of [...ORPHANS, ...LEDGER_MOVED])
      assert.ok(!src.includes(`'./${dead}'`), `${f} no importa ${dead}`);
    assert.ok(!src.includes('experimental/'), `${f} no importa experimental/`);
  }
});

test('v198 · 2: ledger no activo en experimental/, sin activar', () => {
  for (const f of LEDGER_MOVED) {
    assert.ok(exists(`experimental/${f}`), `experimental/${f} existe`);
    // Sus imports relativos resuelven dentro de experimental/ o a la
    // raíz (ledger-rollout.js, que sigue en observación).
    for (const m of read(`experimental/${f}`)
      .matchAll(/from\s+'(\.[^']+)'/g)) {
      const target = m[1].startsWith('../')
        ? m[1].slice(3) : `experimental/${m[1].slice(2)}`;
      assert.ok(exists(target), `${f} -> ${m[1]} resuelve`);
    }
    // El test que lo cubre importa la copia de experimental/.
    const name = f.replace(/\.js$/, '');
    assert.ok(read(`tests/${name}.test.mjs`)
      .includes(`'../experimental/${f}'`), `tests/${name} importa experimental/`);
  }
  assert.ok(exists('experimental/README.md'), 'experimental/README.md');
  // v314: la observación también vive en experimental/, fuera del bundle.
  const index = read('index.html');
  const sw = read('sw.js');
  for (const f of OBSERVE) {
    assert.ok(!exists(f), `${f} fuera de raíz`);
    assert.ok(exists(`experimental/${f}`), `experimental/${f} existe`);
    assert.ok(!index.includes(`modulepreload" href="${f}"`), `${f} sin precarga`);
    assert.ok(!sw.includes(`'${f}'`), `${f} fuera de ASSETS`);
  }
  // El E2E que ejercita el commit apunta a experimental/.
  assert.ok(read('tests/e2e/aine.e2e.mjs')
    .includes("import('/experimental/ledger-commit.js')"));
  // checkJs sigue cubriendo experimental/.
  assert.ok(read('jsconfig.json').includes('experimental/*.js'));
});

test('v198 · 3: shims y duplicados, una sola copia viva en tests/', () => {
  const rootTests = readdirSync(root).filter(f => f.endsWith('.test.mjs'));
  for (const f of rootTests) {
    assert.ok(SHIMS.includes(f), `${f} no es un shim nuevo`);
    assert.equal(read(f).trim(),
      `import './tests/${f}'; // shim: única copia en tests/`, f);
    assert.ok(exists(`tests/${f}`), `tests/${f} es la copia viva`);
  }
  for (const [dup, live] of Object.entries(DUPS))
    assert.ok(exists(live), `${live} es la copia viva de ${dup}`);
  const rootMjs = readdirSync(root).filter(f => f.endsWith('.mjs'));
  for (const f of rootMjs)
    assert.ok(PENDING_DELETE.includes(f) || f === 'regresion-modelo.mjs',
      `${f}: .mjs de raíz fuera del inventario`);
});

test('v198 · 4: docs del ledger en docs/, CHANGELOG archivado, README corto', () => {
  const rootMd = readdirSync(root).filter(f => f.endsWith('.md'));
  for (const f of rootMd)
    assert.ok(!/ledger|tombstone/.test(f), `${f}: doc ledger fuera de docs/`);
  const docs = readdirSync(join(root, 'docs'));
  assert.ok(docs.filter(f => /ledger|tombstone/.test(f)).length >= 10,
    'docs/ guarda el diseño del ledger');
  const changelog = read('CHANGELOG.md');
  const entries = changelog.match(/^## aine-v\d+/gm) || [];
  assert.match(read('CHANGELOG-archive.md'), /^## aine-v198 /m); // v206: archivada al entrar v206 (≤8 entradas)
  assert.ok(entries.length <= 8,
    `CHANGELOG.md solo reciente (${entries.length} entradas)`);
  const archive = read('CHANGELOG-archive.md');
  assert.match(archive, /^## aine-v192 /m, 'v192 y anteriores archivadas');
  assert.match(archive, /aine-v60/, 'el archivo histórico anterior se conserva');
  const readme = read('README.md');
  assert.ok(readme.split('\n').length <= 151,
    `README ≤150 líneas (${readme.split('\n').length - 1})`);
  for (const needle of ['SUPABASE.md', 'GitHub Actions',
    'node --test tests/*.test.mjs', 'tests/e2e', '## Privacidad',
    'scripts/build.mjs', 'experimental/', 'CHANGELOG-archive.md'])
    assert.ok(readme.includes(needle), `README enlaza ${needle}`);
});

test('v198 · versión y caché aine-v198', () => {
  assert.match(read('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(read('sw.js'), rx(/const CACHE = '__V__'/));
  assert.match(read('CAMBIOS.md'), rx(/^# Cambios · __V__$/m));
});

});

// ── Origen: tests/v314.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v314.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const existsSync = __imp3;
const readFileSync = __imp5;
const join = __imp6;
const reachableRuntime = __imp9;
const root = __imp10;
// Fase 4a (OK de Adri): el ledger en observación sale del runtime.
// Los seis módulos viven en experimental/; ningún módulo de la app,
// ASSETS, modulepreload ni dist puede volver a incluir un ledger-*
// sin una decisión expresa nueva. No se borran datos locales
// huérfanos ni se toca el adaptador RPC de sync.js / crypto.js.

const read = f => readFileSync(join(root, f), 'utf8');
const MOVED = ['ledger-capabilities.js', 'ledger-observe.js',
  'ledger-queue.js', 'ledger-rollout.js', 'ledger-rollout-store.js',
  'ledger-sync-observer.js'];

test('v314: los seis módulos ledger viven en experimental, no en raíz', () => {
  for (const f of MOVED) {
    assert.equal(existsSync(join(root, f)), false, `${f} fuera de raíz`);
    assert.equal(existsSync(join(root, 'experimental', f)), true,
      `${f} en experimental/`);
  }
});

test('v314: ningún ledger-* es alcanzable en runtime ni va en el bundle', () => {
  const { js } = reachableRuntime();
  for (const f of js)
    assert.ok(!/(^|\/)ledger-[^/]+\.js$/.test(f), `${f} fuera del grafo`);
  const assets = read('sw.js').match(/const ASSETS = \[([\s\S]*?)\];/)[1];
  const preloads = read('index.html');
  for (const f of MOVED) {
    assert.ok(!assets.includes(`'${f}'`), `${f} fuera de ASSETS`);
    assert.ok(!preloads.includes(`href="${f}"`), `${f} fuera de preload`);
    assert.equal(existsSync(join(root, 'dist', f)), false, `${f} fuera de dist`);
  }
});

test('v314: sync-ui/app/ajustes sin observación ni fila de diagnóstico', () => {
  for (const f of ['sync-ui.js', 'app.js', 'view-ajustes.js', 'types.js']) {
    assert.doesNotMatch(read(f), /ledgerObservation|observeLedger|ledger-observe|ledger-queue/,
      `${f} sin observación ledger`);
  }
  assert.doesNotMatch(read('view-ajustes.js'), /Sincronización ledger/);
});

test('v314: adaptador RPC y cifrado de lotes intactos (no es 4a)', () => {
  assert.match(read('sync.js'), /aine_sync_capabilities/);
  assert.match(read('crypto.js'), /aine-ledger-batch-v1|ledger/i);
});

});
