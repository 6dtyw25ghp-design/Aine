import test from 'node:test';
import assert from 'node:assert/strict';
import { formatE2EResults, githubErrorAnnotation } from './e2e/results.mjs';

test('E2E: el fallo deja anotación GitHub con escenario y causa escapados', () => {
  const line = githubErrorAnnotation('webkit', 'Cerrar día: 100%',
    new Error('Timeout 8000ms\nesperando #sheet'));
  assert.equal(line,
    '::error title=E2E webkit::Cerrar día: 100%25 — Timeout 8000ms%0Aesperando #sheet');
});

test('E2E: el resumen persistible distingue verde, rojo y saltados', () => {
  const text = formatE2EResults('webkit', [
    { name: 'uno', status: 'pass' },
    { name: 'dos', status: 'fail', message: 'boom\nstack' },
    { name: 'tres', status: 'skip', message: 'solo Chromium' },
  ]);
  assert.match(text, /E2E webkit: 1 en verde, 1 en rojo, 1 saltados de 3\./);
  assert.match(text, /✖ dos\n  boom\n  stack/);
  assert.match(text, /- tres: saltado \(solo Chromium\)/);
});
