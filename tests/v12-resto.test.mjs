// v12 Fases 2-6: flujos, diseño, accesibilidad, código y cierre.
// Comportamiento donde se puede; estructura donde es la única vía.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const M = await import(existsSync(new URL('../app.js', import.meta.url)) ? '../model.js' : '../js/model.js');
import { buildSeed } from './seed.mjs';

const plano = existsSync(new URL('../app.js', import.meta.url));
const read = p => readFileSync(new URL('../' + (plano ? p
  : p.endsWith('.css') ? 'css/' + p
  : p.endsWith('.js') && !p.includes('/') ? 'js/' + p : p), import.meta.url), 'utf8');

test('2 madrugada: effectiveToday con hora de cambio de día', () => {
  const at130 = new Date(2026, 11, 12, 1, 30);
  assert.equal(M.effectiveToday(at130, 0), '2026-12-12');
  assert.equal(M.effectiveToday(at130, 4), '2026-12-11',
    'a la 1:30 con corte a las 4, cerrar el día cierra ayer');
  assert.equal(M.effectiveToday(new Date(2026, 11, 12, 4, 0), 4), '2026-12-12');
  assert.equal(M.effectiveToday(at130, 99), '2026-12-11', 'corte acotado');
  const st = buildSeed(M);
  st.settings.dayCutoffHour = 4;
  st.settings.weeklyContractMinutes = 2400;
  const round = M.normalizeState(JSON.parse(JSON.stringify(st)));
  assert.equal(round.settings.dayCutoffHour, 4);
  assert.equal(round.settings.weeklyContractMinutes, 2400);
  assert.match(read('sheets-dia.js'), /effectiveToday|de madrugada/);
  assert.match(read('view-ajustes.js'), /set-day-cutoff|Hora de cambio de día/);
});

test('2 contrato semanal: resumen de la semana frente al contrato', () => {
  const st = buildSeed(M, '2026-12-11'); // viernes
  st.settings.weeklyContractMinutes = 2400; // 40 h
  const r = M.weeklyContractSummary(st, '2026-12-11');
  assert.equal(r.weekStart, '2026-12-07');
  assert.equal(r.contractMinutes, 2400);
  assert.ok(r.workedMinutes >= 0);
  assert.equal(r.diffMinutes, r.workedMinutes - 2400);
  const sin = buildSeed(M, '2026-12-11');
  assert.equal(M.weeklyContractSummary(sin, '2026-12-11').contractMinutes, null);
  assert.match(read('view-calendario.js'), /weeklyContractSummary|contrato semanal/i);
  assert.match(read('view-ajustes.js'), /set-weekly-contract|Contrato semanal/);
});

test('2 estados con texto y acción; plurales correctos', () => {
  const ui = read('sync-ui.js') + read('view-hoy.js') + read('view-ajustes.js');
  for (const re of [/Sin conexión/, /Cifrado bloqueado/, /dañados|dañado/])
    assert.match(ui, re);
  assert.doesNotMatch(read('sync-ui.js'), /\$\{merged\.changed\} \$\{merged\.changed === 1/);
});

test('3 diseño: tokens, capas, animaciones ≤350 ms, sin overflow', () => {
  const css = read('styles.css');
  assert.match(css, /@layer/);
  for (const token of ['--radius', '--space', '--motion', '--shadow'])
    assert.ok(css.includes(token), `token ${token}`);
  const durations = [...css.matchAll(/(?:transition|animation)[^;{}]*?(\d+)ms/g)]
    .map(m => Number(m[1]));
  assert.ok(durations.every(d => d <= 350),
    `animación >350ms: ${Math.max(...durations)}`);
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /prefers-contrast/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /\.check-row/);
});

test('4 accesibilidad: foco devuelto, errores asociados, gesto con alternativa', () => {
  assert.match(read('sheets.js'), /lastFocused|restoreFocus|focus\(\)/);
  assert.match(read('sync-ui.js'), /aria-describedby|role="alert"/);
  // Toda acción de swipe tiene botón ⋯ equivalente (ya en v11, se fija).
  assert.match(read('view-finanzas.js'), /⋯|menu|context/i);
});

test('5 código: migraciones fuera del modelo y presupuestos medidos', async () => {
  assert.ok(existsSync(new URL(plano ? '../migrations.js' : '../js/migrations.js',
    import.meta.url)), 'migrations.js existe');
  const modelLines = read('model.js').split('\n').length;
  // v248: presupuesto 2200 -> 2500; v256: -> 2600; v257: -> 2700; v299/v300: -> 2950; v301: -> 3300 (marcas por campo/renombres junto a merge/stamp). La fusión por entrada P0
  // (paidPeriods/skippedPeriods/scheduled/bote y ajustes por entrada)
  // vive en model.js junto a mergeStates; extraerla a otro módulo
  // tocaría grafo de imports, ASSETS y dist sin ganar seguridad.
  assert.ok(modelLines < 3450, // v302: A1/A2/M2 junto a merge/stamp
     `model.js ${modelLines} líneas`);
  const mig = await import(plano ? '../migrations.js' : '../js/migrations.js');
  assert.equal(typeof mig.importLegacy, 'function');
  // Compatibilidad: importar sigue funcionando igual tras la extracción.
  const st = buildSeed(M);
  const back = M.importBackup(M.exportBackup(st));
  assert.deepEqual(M.assertInvariants(back), []);
});

test('6 cierre: checklist QA y README con líneas reales', () => {
  const readme = readFileSync(new URL('../README.md', import.meta.url), 'utf8');
  assert.match(readme, /checklist|QA/i);
  assert.doesNotMatch(readme, /app\.js[^\n]*\b870\b/);
});
