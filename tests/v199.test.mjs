// Fase 7 de la auditoría v192 (aine-v199): segunda pasada.
// Hallazgos en docs/fase7-hallazgos.md; aquí, en rojo primero, los
// bugs demostrados que se corrigen en esta versión (H2-H10, H12, H13,
// H15). Lo que exige decisión de Adri (hasData/sync H1, merge H11,
// purga ledger H17, SQL H18) queda como propuesta, sin tocar.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as M from '../model.js';
import { createSyncClient, syncErrorInfo } from '../sync.js';
import { clampPillX, settlePillX } from '../gestures.js';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

test('H5: el nivel del sobre usa la fracción exacta, no el % redondeado', () => {
  const st = M.emptyState();
  st.settings.budgets = { gasto: { Comida: 10000 }, ingreso: {} };
  st.movements = [{ id: '1', date: '2026-01-02', kind: 'gasto',
    amountCents: 7960, accountId: 'banco', category: 'Comida' }];
  const [row] = M.budgetStatus(st, '2026-01');
  assert.equal(row.pct, 80); // lo mostrado no cambia
  assert.equal(row.level, 'ok'); // 79,6 % aún no es «cerca»
  st.movements[0].amountCents = 8000;
  assert.equal(M.budgetStatus(st, '2026-01')[0].level, 'near');
});

test('H12: periodos con año negativo no producen fechas imposibles', () => {
  assert.equal(M.recurringDueDate({ day: 31 }, '-0100-02'), '-0100-02-28');
  assert.equal(M.recurringDueDate({ day: 31 }, '-0400-02'), '-0400-02-29');
  const st = M.emptyState();
  st.movements = [{ id: '1', date: '-0100-02-10', kind: 'gasto',
    amountCents: 100, accountId: 'banco', category: 'Otros' }];
  assert.equal(M.monthSummary(st, '-0100-02').sale, 100);
  assert.equal(M.filterMovements(st, { period: '-0100-02' }).movements.length, 1);
});

test('H13: vacaciones por rango con tope de un año también en el modelo', () => {
  const st = M.emptyState();
  const plan = M.vacationRangePlan(st, '0001-01-01', '9999-12-31');
  assert.ok(plan.marked <= 366, `marked=${plan.marked}`);
  assert.throws(() => M.markVacationRange(st, '2026-01-01', '2027-06-01'),
    /año/);
  assert.equal(st.shifts.length, 0); // atómico: no marca nada a medias
});

test('H6: el CHECK de tamaño (23514) es permanente, no reintentable', () => {
  const info = syncErrorInfo(Object.assign(
    new Error('new row violates check constraint "aine_data_data_size"'),
    { code: '23514', status: 400 }));
  assert.equal(info.retry, false);
  assert.match(info.text, /límite|tamaño/i);
});

test('H7: un error de Auth en objeto no pinta [object Object]', async () => {
  const client = createSyncClient({
    fetchFn: async () => ({ ok: false, status: 400,
      text: async () => JSON.stringify({ error: { code: 'x' } }) }),
    storage: { get: () => null, set: () => {}, del: () => {} },
  });
  await assert.rejects(client.signIn('a@b.c', '12345678'),
    e => !/\[object Object\]/.test(e.message));
});

test('H15: la lente sanea entradas no finitas sin salirse de la barra', () => {
  assert.ok(Number.isFinite(clampPillX(NaN, 320, 60)));
  assert.ok(Number.isFinite(clampPillX(10, NaN, 60)));
  assert.ok(Number.isFinite(clampPillX(10, 320, NaN)));
  assert.ok(Number.isFinite(settlePillX(NaN, 320, 60, 1.24)));
  // Lo aprobado no cambia: dentro de la barra en los extremos.
  assert.ok(clampPillX(-999, 320, 60) >= 2);
  assert.ok(clampPillX(999, 320, 60) + 60 <= 318);
});

test('H2/H3/H4: las hojas rebuscan la fila y no tragan texto inválido', () => {
  const dia = read('sheets-dia.js'), dinero = read('sheets-dinero.js');
  // H2: nada de Object.assign sobre la fila capturada al abrir.
  assert.doesNotMatch(dia, /Object\.assign\(existing,/);
  assert.doesNotMatch(dinero, /Object\.assign\(existing,/);
  assert.doesNotMatch(dinero, /a\.name = name/);
  // H3: gasto del día y saldo de cuenta nueva validan el texto tecleado;
  // el mes de inicio usa isPeriodStr (0000-01 fuera).
  assert.match(dia, /c-expense', sheet\)\.value\.trim\(\)/);
  assert.match(dinero, /ac-amount', sheet\)\.value\.trim\(\)/);
  assert.match(dinero, /M\.isPeriodStr\(anchor\)/);
  // H4: los minutos ya redondeados mandan (0,0001 h no guarda un 0).
  assert.match(dia, /const minutes = .*Math\.round\(v \* 60\)/);
});

test('H8/H9: etiquetas acotadas por ancho (gráfico y Transferencia)', () => {
  assert.match(read('styles.css'),
    /\.fin-chart-col button\{[^}]*font-size:max\(12px,min\(var\(--fs-xs\),3\.9vw\)\)/);
  assert.match(read('ios.css'),
    /\.quick-actions button\{[^}]*font-size:clamp\(12px,3\.9vw,1rem\)/); // v219: suelo 12px
});

test('H10: en CI, E2E sin navegador es rojo, no verde', () => {
  const run = read('tests/e2e/run.mjs');
  assert.match(run, /GITHUB_ACTIONS/);
  assert.doesNotMatch(run, /E2E saltado[\s\S]{0,200}process\.exit\(0\);\n\}/);
});

test('H21 (Adri, iPhone texto grande): la barra no recorta iconos ni etiquetas', () => {
  const ios = read('ios.css');
  const bar = ios.match(/#tabbar\{left:max\(16px,[^}]*\}/)?.[0] || ''; // v235 Material todo ancho
  // overflow-x:clip + overflow-y:visible: en Safari esa combinación
  // puede computar el eje Y como recorte y cortar iconos/etiquetas por
  // abajo con texto grande; la lente ya queda dentro por clampPillX.
  assert.doesNotMatch(bar, /overflow-x:clip/);
  assert.match(bar, /overflow:hidden/); // v235: ripple recortado, etiqueta dentro de 80px
  // Alto mínimo, no fijo: si el contenido crece (Dynamic Type), la
  // barra crece con él en vez de recortarlo contra 64px.
  assert.match(bar, /min-height:56px/);
  assert.doesNotMatch(bar, /(?<!min-)height:56px/);
  assert.match(ios, /#tabbar \.tabs\{min-height:56px;height:56px;padding:0 4px\}/);
  // Capa propia: fixed + backdrop-filter sin capa se repinta mal al
  // hacer scroll en Safari/PWA (la barra «se cortaba» al bajar).
  assert.match(bar, /transform:translateZ\(0\)/);
  // Pegada abajo con safe-area y colores WhatsApp intactos.
  // v212 (Adri): hueco +6px, max(18px, safe-area-7px).
  assert.match(bar, /bottom:max\(32px,calc\(env\(safe-area-inset-bottom\) - 2px\)\)/); // v236 flotante
});
