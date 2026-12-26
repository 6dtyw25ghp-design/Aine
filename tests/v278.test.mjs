// v278 · resto blanco en Datos y copia (llave literal) + deduplicación
// CSV bancario por concepto: mismo importe/fecha con concepto distinto
// es un movimiento nuevo, no un duplicado.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import * as I from '../import-csv.js';
import { createViewAjustes } from '../view-ajustes.js';

const state = movements => {
  const st = M.emptyState(); st.onboarded = true;
  st.movements = movements.map((m, i) => ({ id: `m${i}`, origin: 'manual', link: null,
    accountId: 'banco', category: 'Otros', note: '', ...m }));
  return st;
};
const ctx = st => ({ getState: () => st, prefs: {}, header: t => `<h1>${t}</h1>`,
  vacMode: () => 'naturales', today: () => '2026-12-26', dias: n => `${n} días`,
  corrupt: {}, safeGet: () => null, syncStatusText: () => '',
  syncClient: { session: null }, localHolidayEntries: () => [],
  readHistory: () => [], readErrorLog: () => [], gesturesOff: () => false,
  autoBackupInfo: () => ({ rows: [], warning: '' }), e2eState: () => 'off',
  ledgerObservationText: () => '', hasLegacyCopy: () => false,
  getSubView: () => 'datos' });

test('v278 · Datos y copia no pinta una llave suelta bajo CSV bote', () => {
  const html = createViewAjustes(ctx(state([]))).renderAjustes();
  assert.match(html, /CSV bote/);
  assert.doesNotMatch(html, /CSV bote[\s\S]*?\n\}\s*<\/div>/);
  assert.ok(!html.includes('\n}</div>'), 'sin texto «}» dentro de la tarjeta');
});

test('v278 · mismo importe y fecha con concepto distinto importa como nuevo', () => {
  const st = state([
    { date: '2026-12-05', kind: 'gasto', amountCents: 32735, note: 'Coche', category: 'Transporte' },
    { date: '2026-12-20', kind: 'gasto', amountCents: 13177, note: 'Dentista', category: 'Salud' },
    { date: '2026-12-01', kind: 'gasto', amountCents: 60000, note: 'Alquiler', category: 'Casa' },
    { date: '2026-12-24', kind: 'gasto', amountCents: 299, note: 'iCloud', category: 'Suscripciones' },
  ]);
  const rows = I.parseCsv([
    'Fecha de operación;Fecha de valor;Concepto;Importe;Saldo',
    '05/12/2026;05/12/2026;RECIBO FINANCIERA COCHE REF 884120;-327,35;1.000,00',
    '05/12/2026;05/12/2026;COMPRA TARJ MERCADONA;-327,35;672,65',
    '21/12/2026;21/12/2026;COMPRA FARMACIA;-131,77;540,88',
    '02/12/2026;02/12/2026;BIZUM ENVIADO;-600,00;-59,12',
    '24/12/2026;24/12/2026;COMPRA APPLE.COM/BILL REF 991200;-2,99;-62,11',
    '24/12/2026;24/12/2026;COMPRA APPLE.COM/BILL REF 991201;-2,99;-65,10',
  ].join('\n'));
  const { items } = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
  const byNote = Object.fromEntries(items.map(i => [i.note, i.status]));
  assert.equal(byNote['RECIBO FINANCIERA COCHE REF 884120'], 'dup', 'mismo concepto: duplicado');
  assert.equal(byNote['COMPRA TARJ MERCADONA'], 'new', 'mismo día e importe, otro concepto: nuevo');
  assert.equal(byNote['COMPRA FARMACIA'], 'new', 'parecido ±3 días sin concepto común: nuevo');
  assert.equal(byNote['BIZUM ENVIADO'], 'new');
  // Dos cargos Apple el mismo día e importe con referencias distintas:
  // ninguno es el «iCloud» apuntado a mano por concepto, entran los dos
  // (quedan visibles en revisión por si uno era ese iCloud).
  const apple = items.filter(i => i.note.includes('APPLE'));
  assert.deepEqual(apple.map(i => i.status).sort(), ['new', 'new']);
  assert.ok(items.filter(i => i.include).length >= 4, 'hay movimientos nuevos marcados');
});

test('v278 · reimportar el mismo extracto sigue sin duplicar', () => {
  const csv = 'Fecha;Concepto;Importe;Saldo\n'
    + '24/12/2026;COMPRA APPLE.COM/BILL REF 991200;-2,99;100,00\n'
    + '24/12/2026;COMPRA APPLE.COM/BILL REF 991201;-2,99;97,01\n'
    + '25/12/2026;NOMINA HOTEL BENIDORM;1.432,38;1.529,39';
  const rows = I.parseCsv(csv);
  const st = state([]);
  const first = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
  assert.deepEqual(first.items.map(i => i.status), ['new', 'new', 'new']);
  I.applyImport(st, first.items, 'banco');
  const second = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
  assert.deepEqual(second.items.map(i => i.status), ['dup', 'dup', 'dup']);
  assert.equal(second.items.filter(i => i.include).length, 0);
});

test('v278 · referencias distintas del mismo comercio no se tapan entre sí', () => {
  const st = state([{ date: '2026-12-24', kind: 'gasto', amountCents: 299,
    note: 'COMPRA APPLE.COM/BILL REF 991200' }]);
  const rows = I.parseCsv('Fecha;Concepto;Importe\n24/12/2026;COMPRA APPLE.COM/BILL REF 991201;-2,99');
  const { items } = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
  assert.equal(items[0].status, 'new');
  assert.equal(items[0].include, true);
});

test('v278 · cabeceras de bancos españoles se reconocen', () => {
  for (const text of [
    'Fecha;Fecha valor;Movimiento;Más datos;Importe;Saldo\n26/12/2026;26/12/2026;COMPRA;REF;-10,00;100,00',
    'Fecha Operación;Fecha Valor;Concepto;Importe EUR;Saldo\n26/12/2026;26/12/2026;COMPRA;-10,00;100,00',
    'F.Valor;Fecha;Concepto;Movimiento;Importe;Divisa;Disponible;Observaciones\n26/12/2026;26/12/2026;COMPRA;Pago;-10,00;EUR;100,00;',
    'F. VALOR;CATEGORÍA;SUBCATEGORÍA;DESCRIPCIÓN;COMENTARIO;IMAGEN;IMPORTE (€);SALDO (€)\n26/12/2026;Compras;Súper;MERCADONA;;;-10,00;100,00',
    'Fecha;Concepto;Cargo;Abono;Saldo\n26/12/2026;COMPRA;10,00;;100,00',
  ]) {
    const rows = I.parseCsv(text);
    const { mapping } = I.guessMapping(rows);
    assert.ok(I.mappingReady(mapping), text.split('\n')[0]);
    assert.equal(I.buildItems(rows, mapping).items.length, 1, text.split('\n')[0]);
  }
});

test('v278 · sin marcados, el mensaje dice cómo marcarlos a mano', async () => {
  const { readFileSync } = await import('node:fs');
  const sheets = readFileSync(new URL('../sheets-misc.js', import.meta.url), 'utf8');
  assert.match(sheets, /marca a mano los que sean nuevos de verdad/);
});
