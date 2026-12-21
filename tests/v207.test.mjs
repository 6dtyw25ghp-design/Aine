import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createUIState } from '../ui-state.js';
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v207 · ui-state rechaza tab inválida y claves iniciales desconocidas', () => {
  assert.throws(() => createUIState({ tab: null }), /tab/);
  assert.throws(() => createUIState({ fantasma: 1 }), /desconocida/);
  const { ui, setUI } = createUIState({ tab: 'hoy' });
  assert.throws(() => setUI({ tab: null }), /tab/);
  assert.equal(ui.tab, 'hoy');
  setUI({ tab: 'ajustes' });
  assert.equal(ui.tab, 'ajustes');
});
test('v207 · boot solo cuenta LINK de estilo/preload como fallo de carga', () => {
  assert.match(src('boot.js'), /stylesheet|modulepreload/);
});
test('v207 · salto de mes con año <1000 y tipo desconocido con fallback', () => {
  assert.match(src('view-calendario.js'), /padStart\(4, '0'\)/);
  assert.match(src('view-calendario.js'), /typeLabelFor\(sh\.type, sh\.date, today\(\)\) \|\| 'Día'/); // v230: libre previsto, mismo fallback
});
test('v207 · keypad no duplica keydown físico', () => {
  assert.match(src('keypad.js'), /dataset\.keypadBound/);
});
