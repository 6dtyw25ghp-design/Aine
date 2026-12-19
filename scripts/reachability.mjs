// Grafo de imports desde app.js (Fase 3 auditoría v170; extraído a
// scripts/ en aine-v198 para que v198 lo reuse sin re-ejecutar los
// tests de reachability). Todo .js/.css de la raíz o es alcanzable
// en runtime o está en la lista explícita de no-runtime con su
// motivo. Desde la fase 6 (v198) la lista es el inventario de
// borrados pendientes de aprobación en GitHub (una por archivo) más
// types.js: un archivo de la lista puede ya no existir (borrado
// aprobado) y el test sigue verde; lo que no puede es aparecer
// código muerto nuevo fuera de la lista.
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');

export const NO_RUNTIME = {
  // UI heredada sin enlazar, borrada en local en v198; pendiente de
  // aprobación de borrado en GitHub archivo a archivo.
  'demo.js': 'pendiente-borrado', 'design.js': 'pendiente-borrado',
  'interactions.js': 'pendiente-borrado',
  'navigation.js': 'pendiente-borrado',
  'overview.js': 'pendiente-borrado', 'profile.js': 'pendiente-borrado',
  'search.js': 'pendiente-borrado', 'symbols.js': 'pendiente-borrado',
  'views.css': 'pendiente-borrado', 'forms.css': 'pendiente-borrado',
  // Ledger no activo movido a experimental/ en v198; la copia de la
  // raíz queda pendiente de borrado aprobado. La observación
  // (ledger-observe y compañía) sigue en runtime, en la raíz.
  'ledger-auth-lifecycle.js': 'pendiente-borrado',
  'ledger-batches.js': 'pendiente-borrado',
  'ledger-commit.js': 'pendiente-borrado',
  'ledger-coordinator.js': 'pendiente-borrado',
  'ledger-legacy-inventory.js': 'pendiente-borrado',
  'ledger-queue-runner.js': 'pendiente-borrado',
  'ledger-read.js': 'pendiente-borrado',
  'ledger-rehearsal.js': 'pendiente-borrado',
  // Solo tipos JSDoc para checkJs: sin código en runtime, se queda.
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
