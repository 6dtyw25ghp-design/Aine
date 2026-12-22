import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

// Adri dio el OK a C5 el 2026-12-21 y creó él mismo
// .github/workflows/pages.yml en GitHub (la integración no puede
// escribir workflows). El primer run destapó que el test histórico
// de v210 exigía que ese archivo NO existiera: v227 corrige esa
// expectativa. C5 aún no despliega: faltan la variable
// AINE_PAGES_ACTIONS=true y Source=GitHub Actions, así que Pages
// sigue sirviendo la raíz de main y el job deploy se omite.
test('v227 C5: workflow creado por Adri, despliegue aún cerrado', () => {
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
  // La copia de docs/ (con cabecera de pasos) lleva el mismo cuerpo
  // que el workflow creado: si divergen, este test se pone rojo.
  assert.ok(doc.endsWith(wf), 'docs/pages-workflow.yml = cabecera + pages.yml');
  assert.match(doc, /workflow creado/i);
  assert.match(doc, /AINE_PAGES_ACTIONS/);
  assert.match(doc, /Rollback/);
  const diseno = read('docs/bloque-c-diseno.md');
  assert.match(diseno, /C5[^\n]*en curso/i);
  assert.match(diseno, /pages\.yml[^\n]*creado/i);
  assert.match(read('README.md'), /pages\.yml/);
});

test('v227 versión aine-v234', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v234'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v234'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v234$/m);
});
