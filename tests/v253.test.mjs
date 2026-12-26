import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runtimeFiles } from '../scripts/build.mjs';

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

test('v253 versión aine-v278', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v278'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v278'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v278$/m);
});
