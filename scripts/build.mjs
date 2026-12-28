// Build de despliegue (Fase 3, 3.3): Node sin dependencias, sin
// bundler ni minificación. Calcula los archivos de runtime desde el
// grafo de imports de app.js (+ boot/theme-boot/sw), las hojas
// enlazadas en index.html, el manifest y los iconos; copia solo eso
// a dist/ e inyecta VERSION y ASSETS en el sw.js de dist con la
// huella del contenido en build-manifest.json.
//
// Desde C5 (2026-12-23) GitHub Pages despliega solo dist/ vía
// Actions; servir la raíz de la rama main sigue funcionando sin
// build y es el rollback, no el modo vigente.
// Código muerto pendiente de borrado, experimental/, tests y docs
// quedan fuera de dist aunque sigan en el repo (v198).
//
// Uso: node scripts/build.mjs [directorio-destino]   (defecto: dist)
import { createHash } from 'node:crypto';
import {
  copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync,
  realpathSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { join, dirname, resolve, sep } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

const read = (root, f) => readFileSync(join(root, f), 'utf8');

export function runtimeFiles(root) {
  const seen = new Set();
  const stack = ['app.js', 'boot.js', 'theme-boot.js', 'sw.js'];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f) || !existsSync(join(root, f))) continue;
    seen.add(f);
    // Sin comentarios: los import('./types.js') de JSDoc no son runtime.
    const src = read(root, f).replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/(^|[^:])\/\/.*$/gm, '$1');
    for (const m of src.matchAll(
      /(?:from\s+|import\s*\(\s*)['"]\.\/([a-z0-9-]+\.js)['"]/gi))
      stack.push(m[1]);
  }
  const index = read(root, 'index.html');
  const css = [...index.matchAll(/rel="stylesheet" href="([^"]+)"/g)]
    .map(m => m[1]);
  const manifest = JSON.parse(read(root, 'manifest.webmanifest'));
  const icons = [...new Set([...(manifest.icons || []),
    ...(manifest.screenshots || [])].map(i => i.src))];
  return [...new Set([
    'index.html', ...css, ...seen, 'manifest.webmanifest', 'manifest-light.webmanifest',
    'icon-180.png', ...icons,
  ])].sort();
}

// v302: guarda contra destino destructivo. buildDist borra el destino
// entero: nunca la raíz del sistema, el home, el repo ni un ancestro
// suyo, ni un directorio existente con contenido que no sea un build
// anterior (sin build-manifest.json).
export function assertSafeBuildDestination(root, out) {
  const canon = p => {
    const abs = resolve(p);
    try { return realpathSync(abs); } catch { return abs; }
  };
  const rootAbs = canon(root), outAbs = canon(out);
  const isAncestor = (a, b) => b === a || b.startsWith(a + sep);
  if (outAbs === sep || outAbs === canon(homedir()) ||
      isAncestor(outAbs, rootAbs))
    throw new Error(`Destino de build peligroso: ${outAbs}`);
  if (existsSync(outAbs)) {
    if (!statSync(outAbs).isDirectory())
      throw new Error(`Destino de build no es un directorio: ${outAbs}`);
    const entries = readdirSync(outAbs);
    if (entries.length && !entries.includes('build-manifest.json'))
      throw new Error(
        `Destino de build con contenido ajeno (sin build-manifest.json): ${outAbs}`);
  }
  return outAbs;
}

export function buildDist(root, out) {
  out = assertSafeBuildDestination(root, out);
  const files = runtimeFiles(root);
  const version = read(root, 'constants.js')
    .match(/VERSION = '([^']+)'/)[1];
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const hash = createHash('sha256');
  for (const f of files) {
    if (f === 'sw.js') continue; // se escribe inyectado, abajo
    copyFileSync(join(root, f), join(out, f));
    hash.update(f + '\0');
    hash.update(readFileSync(join(root, f)));
    hash.update('\0');
  }
  // ASSETS sale del grafo (sin el propio sw.js) y CACHE de VERSION:
  // en dist ya no se mantienen a mano.
  const assets = ['.', ...files.filter(f => f !== 'sw.js')];
  const sw = read(root, 'sw.js')
    .replace(/const CACHE = '[^']+';/, `const CACHE = '${version}';`)
    .replace(/const ASSETS = \[[\s\S]*?\];/,
      'const ASSETS = [\n' +
      assets.map(a => `  '${a}',`).join('\n') + '\n];');
  writeFileSync(join(out, 'sw.js'), sw);
  hash.update('sw.js\0' + sw + '\0');
  const manifest = {
    version, hash: hash.digest('hex').slice(0, 16), files,
  };
  writeFileSync(join(out, 'build-manifest.json'),
    JSON.stringify(manifest, null, 2) + '\n');
  return manifest;
}

// CAMBIOS.md generado desde CHANGELOG.md (3.4): una sola fuente.
// Conserva el formato «# Cambios · aine-vXXX» que ya usa el repo.
export function renderCambios(changelog, maxEntries = 12) {
  const entries = changelog.split(/^## /m).slice(1, maxEntries + 1);
  const out = [
    '<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs' +
      ' --cambios`: no editar a mano. -->',
    '',
  ];
  for (const entry of entries) {
    const [head, ...body] = entry.split('\n');
    const version = head.match(/^(aine-v\d+)/)?.[1] || head.trim();
    out.push(`# Cambios · ${version}`, '');
    const title = head.replace(/^aine-v\d+\s*·\s*/, '').trim();
    if (title) out.push(`## ${title}`, '');
    out.push(body.join('\n').trim(), '');
  }
  return out.join('\n').trim() + '\n';
}

const BUILD_USAGE = [
  'Uso: node scripts/build.mjs [directorio-destino]',
  '     node scripts/build.mjs --cambios',
  '     node scripts/build.mjs --readme-tree',
  'Sin argumentos construye dist/. Argumentos desconocidos: error 2.',
].join('\n');
export function parseBuildArgs(args) {
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h'))
    return { mode: 'help' };
  if (args.length === 1 && args[0] === '--cambios') return { mode: 'cambios' };
  if (args.length === 1 && args[0] === '--readme-tree') return { mode: 'readme-tree' };
  if (args.length === 0) return { mode: 'build', out: null };
  if (args.length === 1 && !args[0].startsWith('-'))
    return { mode: 'build', out: args[0] };
  return { mode: 'error' };
}
if (process.argv[1] &&
    process.argv[1].endsWith('scripts/build.mjs')) {
  const root = join(dirname(fileURLToPath(import.meta.url)), '..');
  const parsed = parseBuildArgs(process.argv.slice(2));
  if (parsed.mode === 'help') {
    console.log(BUILD_USAGE);
  } else if (parsed.mode === 'error') {
    console.error(BUILD_USAGE);
    process.exit(2);
  } else if (parsed.mode === 'cambios') {
    writeFileSync(join(root, 'CAMBIOS.md'),
      renderCambios(read(root, 'CHANGELOG.md')));
    console.log('CAMBIOS.md regenerado desde CHANGELOG.md');
  } else if (parsed.mode === 'readme-tree') {
    console.log(runtimeFiles(root).map(f => `- \`${f}\``).join('\n'));
  } else {
    const out = parsed.out || join(root, 'dist');
    const m = buildDist(root, out);
    console.log(`dist: ${m.files.length} archivos, ${m.version}, ` +
      `huella ${m.hash}`);
  }
}
