import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri dio el OK a C5 el 2026-12-21 y creó él mismo
// .github/workflows/pages.yml en GitHub (la integración no puede
// escribir workflows). El primer run destapó que el test histórico
// de v210 exigía que ese archivo NO existiera: v227 corrige esa
// expectativa. C5 se activó en v253 (2026-12-23): Adri puso la
// variable AINE_PAGES_ACTIONS=true y Source=GitHub Actions, así
// que Pages despliega solo dist/; sin la variable, deploy se omite.
test('v227/v253 C5: workflow creado por Adri, despliegue tras la variable', () => {
  assert.ok(existsSync(new URL('../.github/workflows/pages.yml',
    import.meta.url)), 'pages.yml existe en .github/workflows/');
  const wf = read('.github/workflows/pages.yml');
  // Configure, upload y deploy solo con la variable de activación.
  assert.equal(
    wf.match(/if: vars\.AINE_PAGES_ACTIONS == 'true'/g).length, 3);
  for (const marca of ['actions/configure-pages@v5',
    'actions/upload-pages-artifact@v4', 'actions/deploy-pages@v4',
    'node scripts/build.mjs dist', 'path: dist',
    "grep -Eq 'cancelled 0'", "grep -Eq 'fail 0'"])
    assert.ok(wf.includes(marca), `pages.yml lleva: ${marca}`);
});

test('v227 C5: docs sincronizada con el workflow real y estado honesto', () => {
  const doc = read('docs/pages-workflow.yml');
  const wf = read('.github/workflows/pages.yml');
  // v251 (P3-29): docs/ lleva el cuerpo PREPARADO (tsc 5.9.3 + job e2e
  // del que depende deploy) pendiente de que Adri lo copie a
  // .github/workflows/pages.yml (403 a la integración): divergen a
  // propósito y no se finge que el real ya cambió.
  assert.match(doc, /needs: \[build, e2e\]/);
  assert.match(doc, /typescript@5\.9\.3/);
  assert.ok(doc.endsWith(wf), 'v304: Adri copió el cuerpo; docs y pages.yml real coinciden');
  assert.match(doc, /Paso manual exacto/);
  assert.match(doc, /workflow creado/i);
  assert.match(doc, /AINE_PAGES_ACTIONS/);
  assert.match(doc, /Rollback/);
  const diseno = read('docs/bloque-c-diseno.md');
  assert.match(diseno, /C5[^\n]*activado[^\n]*aine-v253/i);
  assert.match(diseno, /pages\.yml[^\n]*creado/i);
  assert.match(read('README.md'), /pages\.yml/);
});

test('v227 versión aine-v301', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v306'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v306'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v301$/m);
});
