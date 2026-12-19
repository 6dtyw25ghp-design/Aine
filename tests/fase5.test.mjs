// Fase 5 (rendimiento y cierre): la lista de Finanzas pinta como
// mucho 120 filas y amplía con «Mostrar más»; y regresión del fallo
// que la vista previa concatenada enmascaraba: view-finanzas usaba
// swipeRow sin desestructurarlo del contexto (ReferenceError con
// cualquier movimiento o pago en la app modular publicada).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { app } from './sources.mjs';

const M = await import('../model.js');
const { createViewFinanzas } = await import('../view-finanzas.js');

function finanzasCon(nMovimientos, finShow) {
  const state = M.emptyState();
  for (let i = 0; i < nMovimientos; i++) {
    state.movements.push({ id: 'm' + i, date: '2026-12-' + String(1 + (i % 28)).padStart(2, '0'),
      kind: 'gasto', amountCents: 500 + i, accountId: 'efectivo',
      category: 'Comida', note: 'Mov ' + i });
  }
  const view = createViewFinanzas({
    getState: () => state,
    header: title => `<h1>${title}</h1>`,
    categorySummaryRows: () => [],
    freqLabel: () => '',
    today: () => '2026-12-11',
    fmtSignedEUR: cents => M.fmtEUR(cents),
    dias: n => `${n} días`,
    getFinMonth: () => '2026-12',
    getFinCatKind: () => 'gasto',
    monthNav: () => '',
    getFinFilter: () => ({ accountId: '', category: '', range: 'todo', pendingOnly: false }),
    swipeRow: (inner, actions) => `<div class="swipe">${inner}${actions}</div>`,
    getFinShow: () => finShow,
    getFinView: () => 'movimientos', // Fase 2: la lista vive en su vista
    getFinFiltersOpen: () => false,
  });
  return view.renderFinanzas();
}

test('Fase 5 Finanzas: pinta movimientos sin ReferenceError (swipeRow inyectado)', () => {
  const html = finanzasCon(3, 120);
  assert.equal((html.match(/movement-row/g) || []).length, 3);
  assert.match(app, /getFinShow: \(\) => ui\.finShow, swipeRow,/);
  assert.match(app, /getFinFilter, swipeRow, getFinShow, getFinFiltersOpen, getChartSel \} = ctx;/);
});

test('Fase 5 Finanzas: lista larga se limita a 120 filas con «Mostrar más»', () => {
  const html = finanzasCon(300, 120);
  assert.equal((html.match(/movement-row/g) || []).length, 120);
  assert.match(html, /data-action="fin-more">Mostrar más · quedan 180</);
  const mas = finanzasCon(300, 240);
  assert.equal((mas.match(/movement-row/g) || []).length, 240);
  assert.match(mas, /Mostrar más · quedan 60/);
  const todo = finanzasCon(300, 360);
  assert.equal((todo.match(/movement-row/g) || []).length, 300);
  assert.doesNotMatch(todo, /fin-more/);
  // Cambiar filtro/mes reinicia el límite; «Mostrar más» amplía de 120 en 120.
  assert.match(app, /'fin-more': el => dispatch\(\{ undo: false, persist: false, mutate: \(\) => \{ nav\.finShow \+= 120; \} \}\)/);
  assert.match(app, /nav\.finFilter = \{ \.\.\.nav\.finFilter, \[key\]: e\.target\.value \}; nav\.finShow = 120;/);
});

test('Fase 5 modelo: filtrar 10.000 movimientos sigue siendo barato', () => {
  const state = M.emptyState();
  for (let i = 0; i < 10000; i++) {
    state.movements.push({ id: 'm' + i, date: '2026-12-01', kind: 'gasto',
      amountCents: 100, accountId: 'efectivo', category: 'Comida', note: '' });
  }
  const t0 = performance.now();
  const { movements } = M.filterMovements(state, { today: '2026-12-11' });
  assert.equal(movements.length, 10000);
  // Holgado a propósito: en local son ~3 ms; el límite solo caza
  // regresiones cuadráticas, no mide la máquina de CI.
  assert.ok(performance.now() - t0 < 500, 'filterMovements demasiado lento');
});
