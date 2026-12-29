// v93 · Importador de CSV: lectura, importes, fechas, columnas, duplicados,
// categorías y aplicación al estado. Todo sobre funciones puras de
// import-csv.js y el modelo real (céntimos enteros, sin float).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import * as I from '../import-csv.js';

const state = (movements = [], patch = {}) => {
  const st = M.emptyState();
  st.movements = movements.map((m, i) => ({ id: `m${i}`, origin: 'manual', link: null, accountId: 'banco',
    category: 'Otros', note: '', ...m }));
  Object.assign(st.accounts.find(a => a.id === 'banco'), patch);
  return st;
};

test('importes: formatos españoles y anglosajones a céntimos enteros', () => {
  const cases = [
    ['1.234,56', 123456], ['-1.234,56', -123456], ['1,234.56', 123456], ['1234,56', 123456], ['1234.56', 123456],
    ['12,5', 1250], ['12.5', 1250], ['0,05', 5], ['12', 1200], ['-12', -1200], ['+3,00', 300],
    ['(12,50)', -1250], ['12,50-', -1250], ['−7,10', -710], ['12,50 €', 1250], ['EUR 12,50', 1250],
    ['1.234', 123400], ['1.234.567,89', 123456789], ['\u00A01 234,56', 123456], ['0,00', 0],
    ['999.999.999,99', 99999999999],
  ];
  for (const [text, cents] of cases) assert.equal(I.parseAmountCents(text), cents, text);
  for (const bad of ['', '  ', 'abc', '12,3456', '1,234', '0,005', '1.234,567', '--5', '12,5x', '12.34.56', '1.23,45', '12,34.56', '1234.567', '.5', '12.', '1.000.000.000,00', null, undefined])
    assert.equal(I.parseAmountCents(bad), null, String(bad));
  assert.ok(Object.is(I.parseAmountCents('-0,00'), 0), 'sin cero negativo');
});

test('fechas: formatos habituales, validez real del calendario y orden día/mes', () => {
  const ok = [['13/12/2026', '2026-12-13'], ['13-12-2026', '2026-12-13'], ['13.12.2026', '2026-12-13'],
    ['1/2/2026', '2026-02-01'], ['13/12/26', '2026-12-13'], ['2026-12-13', '2026-12-13'], ['2026/12/13', '2026-12-13'],
    ['20261213', '2026-12-13'], ['13/12/2026 10:22', '2026-12-13'], ['2026-12-13T10:22:33Z', '2026-12-13'],
    ['13 dic 2026', '2026-12-13'], ['3 enero 2026', '2026-01-03'], ['29/02/2028', '2028-02-29']];
  for (const [t, iso] of ok) assert.equal(I.parseDate(t), iso, t);
  for (const bad of ['31/02/2026', '29/02/2027', '13/13/2026', '00/01/2026', 'hoy', '', '12/2026', '13/12/1850'])
    assert.equal(I.parseDate(bad), null, bad);
  assert.equal(I.parseDate('12/25/2026', 'mdy'), '2026-12-25');
  assert.equal(I.parseDate('03/04/2026'), '2026-04-03');
  assert.equal(I.detectDateOrder(['03/04/2026', '12/25/2026']), 'mdy');
  assert.equal(I.detectDateOrder(['03/04/2026', '25/12/2026']), 'dmy');
  assert.equal(I.detectDateOrder(['03/04/2026']), 'dmy');
});

test('CSV: separadores, comillas, saltos de línea y filas vacías', () => {
  assert.deepEqual(I.parseCsv('a;b;c\r\n1;2,5;"x;y"\r\n\r\n3;4;5'), [['a', 'b', 'c'], ['1', '2,5', 'x;y'], ['3', '4', '5']]);
  assert.deepEqual(I.parseCsv('\uFEFFa,b\n"1,5","di ""hola"""\n'), [['a', 'b'], ['1,5', 'di "hola"']]);
  assert.deepEqual(I.parseCsv('a\tb\n1\t2'), [['a', 'b'], ['1', '2']]);
  assert.deepEqual(I.parseCsv('a;b\n"línea 1\nlínea 2";2'), [['a', 'b'], ['línea 1\nlínea 2', '2']]);
  assert.equal(I.detectDelimiter('Fecha;Importe\n01/01/2026;1,5\n02/01/2026;2,5'), ';');
  assert.equal(I.detectDelimiter('Fecha,Importe\n2026-01-01,1.5'), ',');
  assert.equal(I.detectDelimiter('cuenta ES00 con preámbulo;;\nFecha;Importe;Saldo\n1;2,5;3,5\n1;2,5;3,5'), ';');
  const big = 'a;b\n' + '1;2\n'.repeat(I.MAX_CSV_ROWS + 5);
  assert.throws(() => I.parseCsv(big), /20\.000 filas/);
});

test('bytes: UTF-8 y, si no es válido, Windows-1252 (ñ, acentos y €)', () => {
  assert.equal(I.decodeCsvBytes(new TextEncoder().encode('Nómina;1.500,00 €')), 'Nómina;1.500,00 €');
  const latin1 = Uint8Array.from([0x4e, 0xf3, 0x6d, 0x69, 0x6e, 0x61, 0x3b, 0x80]); // «Nómina;€» en cp1252
  assert.equal(I.decodeCsvBytes(latin1), 'Nómina;€');
});

test('columnas: cabecera con preámbulo, F.Valor frente a Fecha y divisa', () => {
  const rows = I.parseCsv([
    'Cuenta ES00 0000 0000 0000 0000 0000;;;;;;;',
    'F.Valor;Fecha;Concepto;Movimiento;Importe;Divisa;Disponible;Observaciones',
    '13/12/2026;13/12/2026;COMPRA MERCADONA;Pago;-23,45;EUR;1.000,00;',
  ].join('\n'));
  const { mapping } = I.guessMapping(rows);
  assert.equal(mapping.headerRow, 1);
  assert.deepEqual([mapping.date, mapping.concept, mapping.amount, mapping.currency], [1, 2, 4, 5]);
  assert.equal(mapping.mode, 'signed');
  assert.ok(I.mappingReady(mapping));
});

test('columnas: cargo y abono por separado, y sin cabecera por el contenido', () => {
  const split = I.guessMapping(I.parseCsv('Fecha operación;Descripción;Cargo;Abono\n13/12/2026;Café;2,50;\n14/12/2026;Nómina;;1.500,00'));
  assert.equal(split.mapping.mode, 'split');
  assert.deepEqual([split.mapping.date, split.mapping.concept, split.mapping.debit, split.mapping.credit], [0, 1, 2, 3]);
  const none = I.guessMapping(I.parseCsv('13/12/2026;COMPRA TARJ MERCADONA VALENCIA;-23,45;1.000,00\n14/12/2026;NOMINA EMPRESA SL;1.850,00;2.850,00\n15/12/2026;RECIBO LUZ;-60,10;2.789,90'));
  assert.equal(none.mapping.headerRow, -1);
  assert.deepEqual([none.mapping.date, none.mapping.concept, none.mapping.amount], [0, 1, 2]);
});

test('filas a movimientos: signo, positivos como gasto, cargo/abono y motivos de omisión', () => {
  const rows = I.parseCsv([
    'Fecha;Concepto;Importe;Divisa',
    '13/12/2026;Café;-2,50;EUR', '14/12/2026;Nómina;1.500,00;EUR', '15/12/2026;Cero;0,00;EUR',
    '16/12/2026;Dólares;-5,00;USD', 'Total;;;', '17/12/2026;Sin importe;;EUR', '31/02/2026;Fecha mala;-1,00;EUR',
  ].join('\n'));
  const { mapping } = I.guessMapping(rows);
  const a = I.buildItems(rows, mapping);
  assert.deepEqual(a.items.map(i => [i.date, i.kind, i.amountCents, i.note]),
    [['2026-12-13', 'gasto', 250, 'Café'], ['2026-12-14', 'ingreso', 150000, 'Nómina']]);
  assert.deepEqual(a.skipped, { fecha: 2, importe: 1, cero: 1, divisa: 1, doble: 0 });
  const b = I.buildItems(rows, mapping, { positive: 'gasto' }); // extracto de tarjeta
  assert.deepEqual(b.items.map(i => i.kind), ['ingreso', 'gasto']);
  const sp = I.guessMapping(I.parseCsv('Fecha;Concepto;Cargo;Abono\n13/12/2026;A;2,50;\n14/12/2026;B;;3,00\n15/12/2026;C;1,00;1,00\n16/12/2026;D;;'));
  const c = I.buildItems(I.parseCsv('Fecha;Concepto;Cargo;Abono\n13/12/2026;A;2,50;\n14/12/2026;B;;3,00\n15/12/2026;C;1,00;1,00\n16/12/2026;D;;'), sp.mapping);
  assert.deepEqual(c.items.map(i => [i.kind, i.amountCents]), [['gasto', 250], ['ingreso', 300]]);
  assert.equal(c.skipped.doble, 1); assert.equal(c.skipped.importe, 1);
  assert.equal(I.signHint(rows, mapping), 'ingreso');
  const onlyPositive = I.parseCsv('Fecha;Concepto;Importe\n13/12/2026;A;2,50\n14/12/2026;B;3,00');
  assert.equal(I.signHint(onlyPositive, I.guessMapping(onlyPositive).mapping), 'gasto');
});

test('duplicados: mismo día, parecidos ±3 días, cuenta y reparto uno a uno', () => {
  const st = state([
    { date: '2026-12-10', kind: 'gasto', amountCents: 250 },
    { date: '2026-12-10', kind: 'gasto', amountCents: 1000, accountId: 'efectivo' },
    { date: '2026-12-12', kind: 'gasto', amountCents: 800 },
  ]);
  const items = [
    { date: '2026-12-10', kind: 'gasto', amountCents: 250 },   // exacto
    { date: '2026-12-10', kind: 'gasto', amountCents: 250 },   // segundo café: solo había uno apuntado
    { date: '2026-12-10', kind: 'gasto', amountCents: 1000 },  // otra cuenta: nuevo
    { date: '2026-12-14', kind: 'gasto', amountCents: 800 },   // 2 días: parecido
    { date: '2026-12-16', kind: 'gasto', amountCents: 800 },   // 4 días del apuntado: nuevo
    { date: '2026-12-10', kind: 'ingreso', amountCents: 250 }, // otro tipo: nuevo
  ];
  assert.deepEqual(I.matchExisting(items, st, 'banco').map(r => r.status), ['dup', 'new', 'new', 'near', 'new', 'new']);
  // Un apuntado casa con una sola fila: el exacto manda sobre el parecido.
  const one = state([{ date: '2026-12-10', kind: 'gasto', amountCents: 500 }]);
  assert.deepEqual(I.matchExisting([{ date: '2026-12-12', kind: 'gasto', amountCents: 500 },
    { date: '2026-12-10', kind: 'gasto', amountCents: 500 }], one, 'banco').map(r => r.status), ['new', 'dup']);
});

test('categorías: aprende de lo apuntado y cae en «Otros» / «Otros ingresos»', () => {
  const st = state([
    { date: '2026-11-01', kind: 'gasto', amountCents: 100, note: 'Mercadona compra', category: 'Comida' },
    { date: '2026-11-02', kind: 'gasto', amountCents: 100, note: 'Mercadona', category: 'Comida' },
    { date: '2026-11-03', kind: 'gasto', amountCents: 100, note: 'Netflix', category: 'Suscripciones' },
    { date: '2026-11-04', kind: 'gasto', amountCents: 100, note: 'Gasto del día Mercadona', category: 'Ocio', origin: 'cierre-dia' },
    { date: '2026-11-05', kind: 'ingreso', amountCents: 100, note: 'Empresa', category: 'Nómina' },
  ]);
  const cat = I.categorizer(st);
  assert.equal(cat('gasto', 'COMPRA TARJ. 5489 MERCADONA VALENCIA'), 'Comida');
  assert.equal(cat('gasto', 'NETFLIX.COM'), 'Suscripciones');
  assert.equal(cat('gasto', 'Peluquería Marta'), 'Otros');
  assert.equal(cat('ingreso', 'TRANSFERENCIA EMPRESA SL'), 'Nómina');
  assert.equal(cat('ingreso', 'Bizum Ana'), 'Otros ingresos');
  assert.equal(I.merchantKey('COMPRA TARJ. 5489 MERCADONA VALENCIA'), 'mercadona valencia');
  assert.equal(I.merchantKey('12345 6789'), '');
});

test('preparar: orden reciente primero, solo los nuevos marcados y categoría sugerida', () => {
  const st = state([{ date: '2026-12-13', kind: 'gasto', amountCents: 250, note: 'Café Luna', category: 'Ocio' }]);
  const rows = I.parseCsv('Fecha;Concepto;Importe\n12/12/2026;CAFE LUNA;-1,20\n13/12/2026;CAFE LUNA;-2,50\n14/12/2026;Otro;-9,99');
  const { items } = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
  assert.deepEqual(items.map(i => [i.date, i.status, i.include]),
    [['2026-12-14', 'new', true], ['2026-12-13', 'dup', false], ['2026-12-12', 'new', true]]);
  assert.equal(items[2].category, 'Ocio');
  const s = I.summarize(items, st.accounts.find(a => a.id === 'banco'));
  assert.deepEqual([s.chosen, s.spent, s.income, s.dup, s.near], [2, 1119, 0, 1, 0]);
});

test('aplicar: movimientos válidos, origin manual y estado coherente', () => {
  const st = state();
  const rows = I.parseCsv('Fecha;Concepto;Importe\n12/12/2026;A;-1,20\n13/12/2026;B;1.000,00');
  const { items } = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
  const res = I.applyImport(st, items, 'banco');
  assert.equal(res.added, 2);
  assert.deepEqual(st.movements.map(m => [m.accountId, m.origin, m.link, m.kind]).sort(),
    [['banco', 'manual', null, 'gasto'], ['banco', 'manual', null, 'ingreso']]);
  assert.equal(new Set(st.movements.map(m => m.id)).size, 2);
  assert.deepEqual(M.assertInvariants(st), []);
  assert.throws(() => I.applyImport(st, items, 'no-existe'), /Cuenta no encontrada/);
});

test('saldo: lo anterior al saldo fijado no lo mueve; lo posterior sí', () => {
  const mk = () => state([], { openingCents: 100000, openingDate: '2026-12-10', openingBaselineCents: 0, confirmed: true });
  const rows = I.parseCsv('Fecha;Concepto;Importe\n09/12/2026;Antes;-20,00\n10/12/2026;Mismo día;-5,00\n11/12/2026;Después;-3,00');
  const run = keepBalance => {
    const st = mk();
    const { items } = I.prepareImport(rows, I.guessMapping(rows).mapping, st, 'banco');
    const sum = I.summarize(items, st.accounts.find(a => a.id === 'banco'));
    const before = M.accountBalance(st, st.accounts.find(a => a.id === 'banco'));
    const res = I.applyImport(st, items, 'banco', { keepBalance });
    return { sum, before, after: M.accountBalance(st, st.accounts.find(a => a.id === 'banco')), res };
  };
  const kept = run(true);
  assert.equal(kept.sum.beforeCutoff, 2);
  assert.equal(kept.sum.beforeCutoffNet, -2500);
  assert.equal(kept.res.keptCents, -2500);
  assert.equal(kept.after, kept.before - 300, 'solo baja el movimiento posterior al saldo');
  const loose = run(false);
  assert.equal(loose.after, loose.before - 2800, 'sin mantener, todo mueve el saldo');
  // Sin saldo fijado no hay corte que respetar.
  const free = state(); const r2 = I.prepareImport(rows, I.guessMapping(rows).mapping, free, 'banco');
  assert.equal(I.summarize(r2.items, free.accounts.find(a => a.id === 'banco')).beforeCutoff, 0);
});

test('aplicar: respeta el máximo de movimientos', () => {
  const st = state(); st.movements = new Array(M.LIMITS.MAX_ROWS_PER_COLLECTION - 1).fill(null);
  const item = { date: '2026-12-13', kind: 'gasto', amountCents: 1, note: '', category: 'Otros', include: true };
  assert.throws(() => I.applyImport(st, [item, { ...item }], 'banco'), /máximo de movimientos/);
});

test('CSV: neutraliza fórmulas precedidas por espacios o tabuladores', () => {
  const src = state([
    { date: '2026-12-10', kind: 'gasto', amountCents: 100, note: ' =HYPERLINK("https://evil.example","abrir")', category: 'Otros' },
    { date: '2026-12-11', kind: 'gasto', amountCents: 100, note: '\t+1+1', category: 'Otros' },
    { date: '2026-12-12', kind: 'gasto', amountCents: 100, note: 'Compra normal', category: 'Otros' },
  ]);
  const csv = M.movementsCSV(src);
  assert.match(csv, /' =HYPERLINK/);
  assert.match(csv, /'\t\+1\+1/);
  assert.match(csv, /Compra normal/);
});

test('ida y vuelta: el CSV que exporta Áine se vuelve a leer igual', () => {
  const src = state([
    { date: '2026-12-10', kind: 'gasto', amountCents: 123456, note: 'Alquiler; "piso"', category: 'Casa' },
    { date: '2026-12-11', kind: 'ingreso', amountCents: 150000, note: 'Nómina', category: 'Nómina' },
    { date: '2026-12-12', kind: 'gasto', amountCents: 5, note: '-ojo', category: 'Otros' },
  ]);
  const rows = I.parseCsv(M.movementsCSV(src));
  const { mapping } = I.guessMapping(rows);
  assert.deepEqual([mapping.date, mapping.concept, mapping.amount], [0, 4, 5]);
  const { items } = I.buildItems(rows, mapping);
  assert.deepEqual(items.map(i => [i.date, i.kind, i.amountCents, i.note]),
    [['2026-12-10', 'gasto', 123456, 'Alquiler; "piso"'], ['2026-12-11', 'ingreso', 150000, 'Nómina'],
      ['2026-12-12', 'gasto', 5, '-ojo']]);
  // …y todo coincide con lo que ya tenía: ninguna fila nueva.
  assert.deepEqual(I.matchExisting(items, src, 'banco').map(r => r.status), ['dup', 'dup', 'dup']);
});

test('[texto] v93 · el módulo está registrado y la hoja cableada', async () => {
  const { readFileSync } = await import('node:fs');
  const read = f => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.match(read('sw.js'), /'import-csv\.js'/);
  assert.match(read('index.html'), /id="import-csv-file" accept="\.csv/);
  assert.match(read('actions.js'), /'import-csv':/);
  assert.match(read('actions.js'), /importCsvFromFile\(e\.target\.files\[0\]\)/);
  assert.match(read('view-ajustes.js'), /link\('import-csv'/);
  assert.match(read('sheets-misc.js'), /dispatch\(\{ msg: `Importados/);
  assert.doesNotMatch(read('import-csv.js'), /document\.|window\.|localStorage/, 'el módulo es puro');
});

test('v318 · csv bote pendiente no degrada un cobrado mixto del mismo total', () => {
  const st = state();
  M.upsertBote(st, { date: '2026-12-10', amountCents: 5000, status: 'cobrado',
    method: 'mixto', cashCents: 3000, cardCents: 2000 });
  const before = st.movements.length;
  const item = { line: 2, date: '2026-12-10', kind: 'ingreso', amountCents: 5000,
    note: '', csvType: 'bote', boteStatus: 'pendiente', include: true, status: 'new' };
  assert.throws(() => I.applyImport(st, [item], 'banco'), /ya está cobrado/);
  assert.equal(st.bote[0].status, 'cobrado');
  assert.equal(st.movements.length, before);
});

test('v318 · csv bote pendiente a 0 entra y no bloquea el resto del archivo', () => {
  const st = state();
  const items = [
    { line: 2, date: '2026-12-10', kind: 'ingreso', amountCents: 0, note: '',
      csvType: 'bote', boteStatus: 'pendiente', include: true, status: 'new' },
    { line: 3, date: '2026-12-11', kind: 'gasto', amountCents: 1000, note: 'Mercado',
      category: 'Comida', include: true, status: 'new' },
  ];
  I.applyImport(st, items, 'banco');
  assert.equal(st.bote.find(b => b.date === '2026-12-10')?.status, 'pendiente');
  assert.equal(st.bote.find(b => b.date === '2026-12-10')?.amountCents, 0);
  assert.ok(st.movements.some(m => m.note === 'Mercado'));
});

test('v318 · summarize: bote pendiente no suma ingreso ni saldo previsto', () => {
  const st = state();
  const banco = st.accounts.find(a => a.id === 'banco');
  const items = [{ line: 2, date: '2026-12-10', kind: 'ingreso', amountCents: 9000,
    note: '', csvType: 'bote', boteStatus: 'pendiente', include: true, status: 'new' }];
  const s = I.summarize(items, banco, '2026-12-29', st.accounts);
  assert.equal(s.income, 0);
  assert.equal(s.net, 0);
  assert.equal(s.byAccount.reduce((sum, r) => sum + r.net, 0), 0);
});

test('v318 · csv bote: cuenta con ; en el nombre conserva su pata ida y vuelta', () => {
  const st = state();
  st.accounts.push({ id: 'caja', name: 'Caja; fuerte', type: 'efectivo',
    openingCents: 0, openingDate: null });
  M.upsertBote(st, { date: '2026-12-10', amountCents: 5000, status: 'cobrado',
    legs: [{ accountId: 'caja', amountCents: 5000 }] });
  const csv = M.boteCSV(st);
  const rows = I.parseCsv(csv);
  const { mapping } = I.guessMapping(rows);
  const { items } = I.buildItems(rows, mapping);
  assert.equal(items.length, 1);
  assert.equal(items[0].accountName, 'Caja; fuerte');
});

test('v318 · cabecera Cargo/Abono en una columna es importe con signo', () => {
  const rows = I.parseCsv('Fecha;Concepto;Cargo/Abono\n13/12/2026;Café;-2,50\n14/12/2026;Nómina;1.500,00');
  const { mapping } = I.guessMapping(rows);
  assert.equal(mapping.mode, 'signed');
  const { items } = I.buildItems(rows, mapping);
  assert.deepEqual(items.map(i => [i.kind, i.amountCents]), [['gasto', 250], ['ingreso', 150000]]);
});

test('v318 · csv bote histórico no crea patas ni saldo al reimportar', () => {
  const st = state();
  M.upsertBote(st, { date: '2026-12-10', amountCents: 5000, status: 'cobrado' },
    { historical: true });
  assert.equal(st.movements.length, 0);
  const rows = I.parseCsv(M.boteCSV(st));
  const { mapping } = I.guessMapping(rows);
  const { items } = I.buildItems(rows, mapping);
  const clean = state();
  I.applyImport(clean, items.map(i => ({ ...i, include: true, status: 'new' })), 'banco');
  assert.equal(clean.movements.length, 0);
  assert.equal(clean.bote[0].amountCents, 5000);
});
