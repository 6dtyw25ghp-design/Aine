// Fase 3 (auditoría v170): estructura, ledger y despliegue.
// 3.1 código muerto fuera de dist, 3.2 propuesta ledger sin ejecutar,
// 3.3 build + pipeline Pages con fallback, 3.4 una sola fuente de
// cambios. Sin tocar cifras, ledger en observación ni producción.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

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
    'ios.css', 'manifest.webmanifest', 'icon-512.png',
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
