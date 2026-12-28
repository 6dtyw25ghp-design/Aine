// Fase 3 (auditoría v170, 3.1): grafo de imports desde app.js.
// La lógica y la lista NO_RUNTIME viven en scripts/reachability.mjs
// (v198); aquí solo se fijan los invariantes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NO_RUNTIME, inventoryFiles, reachableRuntime, root }
  from '../scripts/reachability.mjs';
import { execFileSync } from 'node:child_process';

const read = f => readFileSync(join(root, f), 'utf8');

test('reachability: raíz y subcarpetas sin código muerto fuera de la lista', () => {
  const { js, css } = reachableRuntime();
  const unreachable = inventoryFiles()
    .filter(f => !js.has(f) && !css.includes(f));
  // v198: los pendientes de borrado pueden ya no existir; los que
  // queden tienen que ser exactamente la lista que aún existe.
  const expected = Object.keys(NO_RUNTIME)
    .filter(f => existsSync(join(root, f))).sort();
  assert.deepEqual(unreachable, expected,
    'actualiza NO_RUNTIME (y el build) si conectas o borras un módulo');
});

test('reachability: ASSETS y modulepreload salen del grafo, sin muertos', () => {
  const { js, css } = reachableRuntime();
  const sw = read('sw.js');
  const assetsBlock = sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1];
  const assets = [...assetsBlock.matchAll(/'([^']+)'/g)].map(m => m[1]);
  const expected = ['.', 'index.html', ...css,
    ...[...js].filter(f => f !== 'sw.js'),
    'manifest.webmanifest', 'manifest-light.webmanifest', // v303 splash claro
    'icon-192.png', 'icon-512.png',
    'icon-180.png', 'icon-maskable-512.png'].sort();
  assert.deepEqual([...assets].sort(), expected);
  const index = read('index.html');
  const preloads = [...index.matchAll(
    /rel="modulepreload" href="([^"]+)"/g)].map(m => m[1]).sort();
  const modules = [...js]
    .filter(f => !['boot.js', 'theme-boot.js', 'sw.js'].includes(f))
    .sort();
  assert.deepEqual(preloads, modules);
  for (const dead of Object.keys(NO_RUNTIME)) {
    assert.ok(!assets.includes(dead), `${dead} fuera de ASSETS`);
    assert.ok(!preloads.includes(dead), `${dead} fuera de modulepreload`);
  }
});

test('reachability: módulos puros sin side effects al importar', () => {
  // Importar en subproceso con storage que explota: un módulo puro no
  // lee/escribe storage ni DOM al cargarse (sin efectos laterales).
  const pure = ['constants.js', 'holidays.js', 'model.js',
    'migrations.js', 'crypto.js', 'sync.js', 'import-csv.js',
    'home-model.js', 'ledger-queue.js'];
  const code = `
    globalThis.localStorage = {
      getItem() { throw new Error('storage read'); },
      setItem() { throw new Error('storage write'); },
    };
    for (const m of ${JSON.stringify(pure)}) await import('./' + m);
    console.log('pure-ok');`;
  const out = execFileSync(process.execPath,
    ['--input-type=module', '-e', code], { cwd: root, encoding: 'utf8' });
  assert.match(out, /pure-ok/);
});
