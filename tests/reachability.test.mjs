// Fase 3 (auditoría v170, 3.1): grafo de imports desde app.js.
// Todo .js/.css de la raíz o es alcanzable en runtime o está en la
// lista explícita de no-runtime con su motivo. Si aparece código
// muerto nuevo, o uno de la lista se borra/se conecta, el test falla
// y obliga a actualizar la lista: nada muerto entra en silencio.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');

// No-runtime conocidos. Borrarlos del repo exige una aprobación por
// archivo en GitHub; mientras tanto scripts/build.mjs los deja fuera
// de dist/ y esta lista impide que la lista crezca sin darse cuenta.
export const NO_RUNTIME = {
  // UI heredada sin enlazar (3.1): ninguna hoja los enlaza ni app.js
  // los importa; design.js además apunta a assets/alex.webp, que no
  // existe en esa ruta.
  'demo.js': 'ui-heredada', 'design.js': 'ui-heredada',
  'interactions.js': 'ui-heredada', 'navigation.js': 'ui-heredada',
  'overview.js': 'ui-heredada', 'profile.js': 'ui-heredada',
  'search.js': 'ui-heredada', 'symbols.js': 'ui-heredada',
  'views.css': 'ui-heredada', 'forms.css': 'ui-heredada',
  // Ledger experimental apagado (3.2): fuera del runtime, dentro del
  // repo con sus tests y el harness de PostgreSQL en CI. Retirarlo
  // del bundle de observación necesita OK de Adri; no se toca aquí.
  'ledger-auth-lifecycle.js': 'ledger-experimental',
  'ledger-batches.js': 'ledger-experimental',
  'ledger-commit.js': 'ledger-experimental',
  'ledger-coordinator.js': 'ledger-experimental',
  'ledger-legacy-inventory.js': 'ledger-experimental',
  'ledger-queue-runner.js': 'ledger-experimental',
  'ledger-read.js': 'ledger-experimental',
  'ledger-rehearsal.js': 'ledger-experimental',
  // Solo tipos JSDoc para checkJs: sin código en runtime.
  'types.js': 'solo-tipos',
};

export function reachableRuntime() {
  const seen = new Set();
  const stack = ['app.js', 'boot.js', 'theme-boot.js', 'sw.js'];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f) || !existsSync(join(root, f))) continue;
    seen.add(f);
    // Sin comentarios: los import('./types.js') de JSDoc no son runtime.
    const src = read(f).replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');
    for (const m of src.matchAll(
      /(?:from\s+|import\s*\(\s*)['"]\.\/([a-z0-9-]+\.js)['"]/gi))
      stack.push(m[1]);
  }
  const index = read('index.html');
  const css = [...index.matchAll(/rel="stylesheet" href="([^"]+)"/g)]
    .map(m => m[1]);
  return { js: seen, css };
}

test('reachability: raíz sin código muerto fuera de la lista explícita', () => {
  const { js, css } = reachableRuntime();
  const rootFiles = readdirSync(root)
    .filter(f => /\.(js|css)$/.test(f)).sort();
  const unreachable = rootFiles
    .filter(f => !js.has(f) && !css.includes(f));
  assert.deepEqual(unreachable, Object.keys(NO_RUNTIME).sort(),
    'actualiza NO_RUNTIME (y el build) si conectas o borras un módulo');
});

test('reachability: ASSETS y modulepreload salen del grafo, sin muertos', () => {
  const { js, css } = reachableRuntime();
  const sw = read('sw.js');
  const assetsBlock = sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1];
  const assets = [...assetsBlock.matchAll(/'([^']+)'/g)].map(m => m[1]);
  const expected = ['.', 'index.html', ...css,
    ...[...js].filter(f => f !== 'sw.js'),
    'manifest.webmanifest', 'icon-192.png', 'icon-512.png',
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
