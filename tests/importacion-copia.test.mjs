import { rx } from './version.mjs';
// Fase 4b (OK de Adri): tests agrupados por función (importacion-copia),
// antes repartidos en archivos por versión. Cada bloque conserva su
// ámbito e imports; nombres y conteo de casos fijados en
// tests/test-manifest.json. No añadir casos aquí sin actualizar el
// manifiesto a propósito.

import { describe as __describe, before as __before, after as __after } from 'node:test';
import { test as __imp1 } from 'node:test';
import __imp2 from 'node:assert/strict';
import { readFileSync as __imp3 } from 'node:fs';

// ── Origen: tests/v216.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v216.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
// v216 · Auditoría externa v207 aplicada sobre v215 (Adri, 2026-12-20).
// F1 ya estaba hecho en v208; aquí F2-F7 y M seguros (M1 aviso, M4, M5).
// Bloque P sin activar: necesita OK explícito de Adri por punto.
const M = await import('../model.js');
const { parseCsv } = await import('../import-csv.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const NOW = Date.UTC(2026, 11, 20, 12);
const Y10 = 10 * 365 * 864e5;
const mv = (note, updatedAt) => ({ id: 'm1', date: '2026-12-01', kind: 'gasto',
  category: 'Comida', accountId: 'banco', amountCents: 100, note, updatedAt });
const st = rows => { const s = M.emptyState(); s.movements = rows; return s; };

test('v216 F2 · reloj adelantado no gana para siempre al fusionar', () => {
  const r = M.mergeStates(st([mv('hoy', NOW)]), st([mv('futuro', NOW + Y10)]), NOW);
  assert.equal(r.state.movements[0].note, 'hoy');
  assert.ok(r.state.movements[0].updatedAt <= NOW + 864e5);
  // Tombstone futuro: no impide editar después de ahora.
  const local = st([mv('editada', NOW + 36e5)]);
  const cloud = st([]); cloud.tombstones = [{ c: 'movements', id: 'm1', at: NOW + Y10 }];
  const r2 = M.mergeStates(local, cloud, NOW);
  assert.equal(r2.state.movements.length, 1);
  assert.ok(r2.state.tombstones[0].at <= NOW + 864e5);
  // Normal intacto: gana la edición posterior real.
  const r3 = M.mergeStates(st([mv('a', NOW - 1e5)]), st([mv('b', NOW)]), NOW);
  assert.equal(r3.state.movements[0].note, 'b');
});

test('v216 F3 · CSV neutraliza -<dígito> en texto, importe numérico intacto', () => {
  const s = st([{ ...mv("-2+3+cmd|' /C calc'!A0", NOW), category: '@SUM(A1)',
    amountCents: 17000 }]);
  s.accounts = [{ id: 'banco', name: '+1', type: 'banco', openingCents: 0 }];
  const csv = M.movementsCSV(s);
  assert.match(csv, /'@SUM\(A1\)/); assert.match(csv, /'\+1/);
  assert.match(csv, /'-2\+3\+cmd/); assert.match(csv, /;-170,00/);
  assert.doesNotMatch(csv, /;-170,00/ && /';-170/);
  const b = M.emptyState();
  b.bote = [{ id: 'b1', date: '2026-12-01', amountCents: -500, status: 'cobrado',
    method: '\t=1+1', note: '-9x' }];
  const bc = M.boteCSV(b);
  assert.match(bc, /;-5,00;/); assert.match(bc, /'\t=1\+1/); assert.match(bc, /'-9x/);
});

test('v216 F4 · CSV con comillas sin cerrar avisa, no fusiona en silencio', () => {
  assert.throws(() => parseCsv('a;b\n"1;2\n3;4\n5;6'), /comillas sin cerrar/i);
  assert.deepEqual(parseCsv('a;b\n"1;2";3'), [['a', 'b'], ['1;2', '3']]);
});

test('v216 F5 · fecha de hoy local, no UTC, en Ajustes', () => {
  assert.doesNotMatch(src('view-ajustes.js'), /toISOString\(\)\.slice\(0, ?10\)/);
  assert.match(src('view-ajustes.js'), /holidayTableWarning\(M\.todayStr\(\)\)/);
});

test('v216 F6 · recorte antes de escapar en vista previa CSV', () => {
  const s = src('sheets-misc.js');
  assert.doesNotMatch(s, /esc\(mv\.note\)[^)]*\)\}`\.slice\(0, 48\)/);
  assert.match(s, /esc\(String\(mv\.note\)\.slice\(0, 40\)\)/);
});

test('v216 F7+M4 · capturas PNG del manifiesto y format-detection', () => {
  // Sin clave screenshots: Chrome ignora SVG y el conector de GitHub
  // solo sube texto UTF-8, así que un PNG no puede viajar en el push.
  const man = JSON.parse(src('manifest.webmanifest'));
  assert.equal(man.screenshots, undefined);
  assert.match(src('index.html'), /format-detection" content="telephone=no"/);
});

test('v216 M1+M5 · aviso no instalada en iOS y riesgo tokens documentado', () => {
  assert.match(src('app.js'), /\.standalone === true/);
  assert.match(src('app.js'), /display-mode: standalone/);
  assert.match(src('SUPABASE.md'), /localStorage/);
  assert.match(src('SUPABASE.md'), /esc\(\)/);
});

test('v216 F1 · hojas no cierran si dispatch falla (guardia v208)', () => {
  for (const f of ['sheets-dia.js', 'sheets-dinero.js', 'sheets-misc.js'])
    assert.doesNotMatch(src(f), /dispatch\(\{[^}]*\}\);?\s*closeSheet\(\)/s, f);
});

test('v216 · versión', () => {
  assert.match(src('constants.js'), rx(/VERSION = '__V__'/));
  assert.match(src('sw.js'), rx(/CACHE = '__V__'/));
});

});

// ── Origen: tests/v306.test.mjs (Fase 4b: agrupado por función, casos intactos) ──
__describe('origen tests/v306.test.mjs', async () => {
const test = __imp1;
const assert = __imp2;
const readFileSync = __imp3;
// v306 · CI WebKit: content-visibility:auto sobre contenido principal
// bajo el pliegue lo salta en WebKit y su innerText sale vacío aunque
// checkVisibility lo da por visible (Chromium sí lo incluye). Síntomas
// en CI: «Lo que viene» y «Resumen del año» ausentes del texto de la
// página activa y button.backup-export («Exportar») sin nombre
// accesible en Hoy. La causa es la hoja, no lazy folds (el summary y
// las filas ya están en el DOM), keep-alive (la página activa va
// primero y sin inert) ni idle/IntersectionObserver (no hay ninguno
// rellenando esas secciones). Solo los paneles laterales del
// calendario —duplicados aria-hidden + inert— pueden saltarse.

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
// Reglas CSS planas selector{...}: basta para las hojas de la app
// (sin anidamiento; los @media quedan como selector con llaves dentro
// y no casan con la búsqueda de content-visibility de abajo si se
// quitan primero los comentarios).
function cvRules(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, , body]) => /content-visibility\s*:/.test(body))
    .map(([, selector, body]) => ({
      selector: selector.trim().replace(/\s+/g, ' '),
      body: body.trim(),
    }));
}

test('v306 · content-visibility solo en duplicados inertes, no en contenido principal', () => {
  for (const sheet of ['styles.css']) {
    for (const rule of cvRules(read(sheet))) {
      assert.match(rule.selector, /^\.cal-panel\.side$|^#app \.cal-panel\.side$/,
        `${sheet}: «${rule.selector}» salta contenido principal en WebKit ` +
        '(innerText vacío bajo el pliegue: Lo que viene / Resumen del año / Exportar)');
    }
  }
  // El panel lateral sigue saltándose: es el duplicado aria-hidden+inert.
  assert.ok(cvRules(read('styles.css').split('/* ── Fase 4d · capa iOS')[1]).some(r => r.selector.includes('.cal-panel.side')),
    'cal-panel.side conserva content-visibility:auto');
  assert.match(read('view-calendario.js'),
    /cal-panel\$\{side \? ` side \$\{side\}` : ' current'\}"\$\{side \? ' aria-hidden="true" inert'/,
    'el panel lateral es aria-hidden + inert');
});

test('v306 · las secciones afectadas se pintan en el DOM (no dependen de lazy/idle)', () => {
  // Lo que viene y el aviso de copia (con «Exportar») salen en el
  // render de Hoy; el summary «Resumen del año» también, solo su
  // cuerpo es lazy. Si el texto falta en WebKit es la hoja, no el DOM.
  const hoy = read('view-hoy.js');
  assert.match(hoy, /<h2>Lo que viene<\/h2>/);
  assert.match(hoy, /<button class="backup-export" data-action="export">Exportar<\/button>/,
    'Exportar lleva su nombre como texto visible, sin aria-label de parche');
  assert.match(read('view-calendario.js'), /<summary>Resumen del año/);
});

});
