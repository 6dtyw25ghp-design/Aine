import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// El run de Pages de v227 salió rojo en un checkout limpio: los tests
// v219/v222 exigían en .github/workflows/ci.yml la guardia de
// cancelados, tsc 5.9.3, check-cache-version y build, pero ese
// contenido solo vive en local/docs — la integración no puede
// escribir workflows (403) y el ci.yml real sigue siendo el antiguo.
// v228 corrige la expectativa: la guardia se exige donde sí está
// (docs/ci-workflow.yml preparada y pages.yml creado por Adri) y el
// ci.yml real queda como paso manual pendiente, sin bloquear Pages.
test('v228 CI preparada en docs y guardia viva en Pages', () => {
  const docsCi = read('docs/ci-workflow.yml');
  for (const marca of ["grep -Eq 'cancelled 0'", "grep -Eq 'fail 0'",
    'typescript@5.9.3', 'check-cache-version.mjs',
    'node scripts/build.mjs dist'])
    assert.ok(docsCi.includes(marca), `docs/ci-workflow.yml lleva: ${marca}`);
  assert.match(docsCi, /paso manual/i);
  const pages = read('.github/workflows/pages.yml');
  assert.ok(pages.includes("grep -Eq 'cancelled 0'"));
  assert.ok(pages.includes("grep -Eq 'fail 0'"));
  // El ci.yml real existe y corre la suite; su actualización a la
  // versión preparada es manual de Adri y no se finge hecha.
  assert.match(read('.github/workflows/ci.yml'), /node --test/);
});

test('v228 versión aine-v229', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v229'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v229'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v229$/m);
});
