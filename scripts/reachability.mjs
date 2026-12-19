// Grafo de imports desde app.js (Fase 3 auditoría v170; extraído a
// scripts/ en aine-v198 para que v198 lo reuse sin re-ejecutar los
// tests de reachability). Todo .js/.css de la raíz o es alcanzable
// en runtime o está en la lista explícita de no-runtime con su
// motivo; lo que no puede es aparecer código muerto nuevo fuera de
// la lista (la fase 6, v198, vació la lista de huérfanos).
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');

export const NO_RUNTIME = {
  // Solo tipos JSDoc para checkJs: sin código en runtime, se queda.
  // La fase 6 (v198) borró del repo los huérfanos, los CSS no
  // cargados y las copias raíz del ledger movido a experimental/;
  // el inventario exacto de los 68 borrados vive en tests/v198.test.mjs.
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
