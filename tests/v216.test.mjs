// v216 · Auditoría externa v207 aplicada sobre v215 (Adri, 2026-12-20).
// F1 ya estaba hecho en v208; aquí F2-F7 y M seguros (M1 aviso, M4, M5).
// Bloque P sin activar: necesita OK explícito de Adri por punto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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
  assert.match(src('constants.js'), /VERSION = 'aine-v217'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v217'/);
});
