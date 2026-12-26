import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const ios = read('ios.css');
const misc = read('sheets-misc.js');
const dia = read('sheets-dia.js');
const dinero = read('sheets-dinero.js');

test('[texto] v168 · Hoy: tarjetas separadas 14px, ninguna pegada', () => {
  assert.doesNotMatch(ios, /\.home-tiles\{/); // v220: tarjeta bajo Mi dinero fuera
});

test('[texto] v168 · grupos de hoja redondeados como iOS (Añadir y día)', () => {
  assert.match(misc, /<div class="add-grid">/); // v261 rejilla Añadir
  assert.match(misc, /<div class="sheet-group">/); // v261 filas pequeñas
  assert.match(dia, /<div class="sheet-group">\s*<button class="menu-item" id="d-bote">/);
});

test('[texto] v168 · fila de Hoy a 320px sin solape: título en una línea', () => {
  assert.match(ios, /@media \(max-width:360px\)\{\.home-coming-row\{grid-template-columns:30px minmax\(0,1fr\) auto;/);
});

test('[texto] v168 · clon de salida de fila tipado (tsc limpio)', () => {
  assert.match(dinero, /\/\*\* @type \{HTMLElement\|undefined\} \*\/ \(btn\?\.closest\('\.pay-row'\)\)/);
  assert.match(dinero, /\/\*\* @type \{HTMLElement\} \*\/ \(row\.cloneNode\(true\)\)/);
});

import * as M from '../model.js';

test('v168 · merge: mismo bote en dos aparatos no suma las dos patas', () => {
  const mk = (at, cents) => {
    const s = M.emptyState();
    s.accounts = [{ id: 1, name: 'Efectivo', type: 'efectivo', openingCents: 0, openingDate: '2026-01-01', confirmed: true }];
    M.upsertBote(s, { date: '2026-12-18', amountCents: cents, status: 'cobrado', method: 'efectivo' });
    s.bote[0].updatedAt = at; s.movements.forEach(m => { m.updatedAt = at; });
    return s;
  };
  const r = M.mergeStates(mk(1000, 5000), mk(2000, 6000));
  assert.equal(r.state.bote.length, 1);
  assert.equal(r.state.bote[0].amountCents, 6000);
  assert.deepEqual(r.state.movements.map(m => m.amountCents), [6000]);
});

test('v168 · merge: desapuntar en un aparato no reabre el pago al fusionar', () => {
  const mk = at => {
    const s = M.emptyState();
    s.accounts = [{ id: 2, name: 'Banco', type: 'banco', openingCents: 100000, openingDate: '2026-01-01', confirmed: true }];
    s.recurring = [{ id: 'r1', name: 'Coche', amountCents: 32735, day: 5, accountId: 2, category: 'Coche', paidPeriods: {}, skippedPeriods: {} }];
    M.payRecurring(s, 'r1', '2026-12');
    s.recurring[0].updatedAt = at; s.movements.forEach(m => { m.updatedAt = at; });
    return s;
  };
  const a = mk(1000); const b = mk(1000);
  // v248: desapuntar de verdad deja tombstone del movimiento al
  // guardar (stampStateChanges); sin él, la entrada del otro aparato
  // sobrevive, que es justo el arreglo P0-1 (meses distintos). Tras
  // una sync previa el movimiento es el mismo en ambos (id
  // compartido): el tombstone nombra ese id, aquí los dos ids del
  // montaje sintético.
  const bMovId = b.movements[0].id;
  M.unpayRecurring(b, 'r1', '2026-12'); b.recurring[0].updatedAt = 2000;
  b.tombstones = [{ c: 'movements', id: bMovId, at: 2000 },
    { c: 'movements', id: a.movements[0].id, at: 2000 }];
  const r = M.mergeStates(a, b);
  assert.deepEqual(r.state.recurring[0].paidPeriods, {});
  assert.equal(r.state.movements.length, 0);
});

test('[texto] v168 · chevron AA en claro y blanco en «Cerrar el día»', () => {
  assert.match(ios, /html\[data-theme="light"\]\{[^}]*--chev:#5c5c62/);
  assert.match(ios, /\.add-hero \.chev\{color:inherit\}/);
});

test('[texto] v168 · accesibilidad no anulada por la capa iOS', () => {
  assert.match(ios, /@media \(prefers-contrast:more\)\{:root\{--dim:var\(--contrast-dim\)/);
  assert.match(ios, /@media \(prefers-reduced-transparency:reduce\)\{#tabbar\{background:rgb\(15,15,15\)/); // v234: ya sin cristal siempre
  assert.match(ios, /@media \(forced-colors:active\)\{\.card,#tabbar,\.segmented,\.sheet\{border:1px solid ButtonText\}/);
});

test('[texto] v168 · sin precarga ni caché de módulos muertos', () => {
  const index = read('index.html'); const sw = read('sw.js');
  for (const dead of ['demo.js','design.js','interactions.js','navigation.js','overview.js','profile.js','search.js','symbols.js','types.js','ledger-queue-runner.js']) {
    assert.doesNotMatch(index, new RegExp(`modulepreload" href="${dead}"`), dead);
    assert.doesNotMatch(sw, new RegExp(`'${dead}'`), dead);
  }
});
