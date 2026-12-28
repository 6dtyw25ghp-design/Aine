// Versión de caché atada al contenido (v12 Fase 1.8): si cambia algún
// asset servido y la VERSION no sube respecto a la registrada, falla.
// Al subir versión: node tests/check-cache-version.mjs --write
// (registra versión + hash nuevos). Solo tests: fuera de ASSETS y del
// zip de la app no, tests/ viaja en el paquete como siempre.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const plano = existsSync(join(root, 'app.js'));
const assetPath = a => plano || a.includes('/') ||
    ['sw.js', 'boot.js', 'theme-boot.js', 'index.html'].includes(a)
  ? join(root, a)
  : join(root, a.endsWith('.js') ? 'js/' + a
    : a === 'styles.css' ? 'css/styles.css' : a);

export function contentHash() {
  const sw = readFileSync(assetPath('sw.js'), 'utf8');
  const assets = [...sw.matchAll(/'([a-z0-9._/-]+)'/gi)].map(m => m[1])
    .filter(a => /\.(js|css|html|webmanifest|png)$/.test(a));
  const h = createHash('sha256');
  for (const a of [...new Set(assets)].sort((x, y) => x.split('/').pop().localeCompare(y.split('/').pop()))) {
    // La propia versión dentro de sw.js/constants.js no cuenta: si no,
    // subir la versión cambiaría el hash y el registro nunca cuadraría.
    const text = readFileSync(assetPath(a), 'utf8')
      .replace(/aine-v\d+/g, 'aine-vN').replace(/(?:js|css|icons)\//g, '');
    h.update(a.split('/').pop() + '\0' + text + '\0'); // mismo hash en plano y con carpetas
  }
  return h.digest('hex').slice(0, 16);
}
export function currentVersion() {
  const src = readFileSync(assetPath('constants.js'), 'utf8');
  return src.match(/VERSION = '(aine-v\d+)'/)?.[1] || '';
}
const registryPath = join(dirname(fileURLToPath(import.meta.url)),
  'cache-version.json');
// v302: dos registros (raíz y tests/) siempre idénticos; --write
// actualiza ambos y la comprobación exige que coincidan.
const rootRegistryPath = join(root, 'cache-version.json');
export function checkCacheVersion() {
  const version = currentVersion(), hash = contentHash();
  let reg = null, rootReg = null;
  try { reg = JSON.parse(readFileSync(registryPath, 'utf8')); } catch { /* sin registro */ }
  try { rootReg = JSON.parse(readFileSync(rootRegistryPath, 'utf8')); } catch { /* sin registro */ }
  if (reg && rootReg && JSON.stringify(reg) !== JSON.stringify(rootReg))
    return { ok: false, version, hash,
      message: 'Los registros cache-version.json de raíz y tests/ difieren: ejecuta node tests/check-cache-version.mjs --write' };
  if (!reg) return { ok: false, version, hash,
    message: 'Sin registro de versión: ejecuta node tests/check-cache-version.mjs --write' };
  if (reg.hash === hash) return { ok: reg.version === version, version, hash,
    message: reg.version === version ? 'ok'
      : `Contenido igual pero VERSION ${version} ≠ registrada ${reg.version}` };
  if (reg.version === version) return { ok: false, version, hash,
    message: `El contenido cambió sin subir la versión (${version}; hash ${hash}): sube VERSION/CACHE y ejecuta --write` };
  return { ok: false, version, hash,
    message: `Versión subida a ${version} sin registrar (hash ${hash}): ejecuta node tests/check-cache-version.mjs --write` };
}
if (process.argv[1] && process.argv[1].endsWith('check-cache-version.mjs')) {
  if (process.argv.includes('--write')) {
    const reg = { version: currentVersion(), hash: contentHash() };
    writeFileSync(registryPath, JSON.stringify(reg, null, 2) + '\n');
    writeFileSync(rootRegistryPath, JSON.stringify(reg, null, 2) + '\n');
    console.log('Registrado', reg);
  } else {
    const r = checkCacheVersion();
    console.log(r.message, r);
    process.exit(r.ok ? 0 : 1);
  }
}
