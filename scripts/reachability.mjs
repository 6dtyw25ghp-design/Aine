// Grafo de imports desde app.js (Fase 3 auditoría v170; extraído a
// scripts/ en aine-v198). v302: recursivo y con subcarpetas — sigue
// imports relativos ./ y ../ a cualquier profundidad, y el inventario
// de código (inventoryFiles) recorre subcarpetas excluyendo
// node_modules/dist/tests/scripts/experimental/docs. Todo .js/.css
// del inventario o es alcanzable en runtime o está en NO_RUNTIME.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');

export const NO_RUNTIME = {
  // Solo tipos JSDoc para checkJs: sin código en runtime, se queda.
  'types.js': 'solo-tipos',
  // v317 Fase 4d: stub vacío tras unir el CSS en styles.css.
  'ios.css': 'stub-4d-pendiente-borrado',
};

const EXCLUDED_DIRS = new Set(['node_modules', 'dist', 'tests',
  'scripts', 'experimental', 'docs', '.git']);
export function inventoryFiles() {
  return readdirSync(root, { recursive: true })
    .map(f => String(f).split('\\').join('/'))
    .filter(f => /\.(js|css)$/.test(f))
    .filter(f => !f.split('/').some(part => EXCLUDED_DIRS.has(part)))
    .sort();
}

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
      /(?:from\s+|import\s*\(\s*)['"](\.{1,2}\/[^'"]+\.js)['"]/gi)) {
      const resolved = posix.normalize(posix.join(posix.dirname(f), m[1]));
      if (!resolved.startsWith('../')) stack.push(resolved);
    }
  }
  const index = read('index.html');
  const css = [...index.matchAll(/rel="stylesheet" href="([^"]+)"/g)]
    .map(m => m[1]);
  return { js: seen, css };
}
