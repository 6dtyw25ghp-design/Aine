// v98 · «Pagos del mes» de Finanzas: «Apuntar» solo donde ya toca; lo que aún no vence es una fila
// tranquila con estado, importe y «›». Se renderiza con una fecha fija inyectada (today).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const M = await import('../model.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const TODAY = '2026-12-11';

function vista() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  const pago = (id, name, date, extra = {}) => ({ id, name, date, amountCents: 1500, kind: 'gasto',
    accountId: 'banco', category: 'Otros', paidMovementId: null, ...extra });
  st.movements = [{ id: 'm9', date: '2026-12-04', kind: 'gasto', category: 'Otros', accountId: 'banco', amountCents: 1500, note: 'Pagado' }];
  st.scheduled = [pago('p-venc', 'Vencido', '2026-12-03'), pago('p-hoy', 'DeHoy', TODAY),
    pago('p-fut', 'Futuro', '2026-12-20'), pago('p-pag', 'Pagado', '2026-12-04', { paidMovementId: 'm9' })];
  return createViewFinanzas({
    getState: () => st, save: () => true, render: () => {}, toast: () => {}, openSheet: () => {}, closeSheet: () => {},
    header: t => `<h1>${t}</h1>`, field: (l, i) => i, today: () => TODAY,
    fmtSignedEUR: (c, s) => `${s}${M.fmtEUR(Math.abs(c))}`, dias: n => `${n} días`,
    categorySummaryRows: (p, k) => M.categorySummary(st, p, k).filter(x => x.totalCents > 0),
    freqLabel: r => `Día ${r.day} de cada mes`, getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
    getFinFiltersOpen: () => false, monthNav: () => '<div class="month-nav"></div>',
    getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
    swipeRow: inner => inner, getFinShow: () => 120, getChartSel: () => null });
}
const fila = (html, nombre) => {
  const trozos = html.split('<div class="pay-row').slice(1).map(t => '<div class="pay-row' + t.split('\n    </div>')[0]);
  return trozos.find(t => t.includes(`<span class="title lg">${nombre}</span>`)) || '';
};

test('v98 · Finanzas: vencido y de hoy conservan «Apuntar» y menú; lo futuro es una fila tranquila (v195: iconos, sin glifos)', () => {
  const html = vista().renderFinanzas();
  const venc = fila(html, 'Vencido'), hoy = fila(html, 'DeHoy'), fut = fila(html, 'Futuro');
  assert.ok(venc && hoy && fut, 'las tres filas existen');
  for (const f of [venc, hoy]) {
    assert.match(f, /data-action="pay"/); assert.match(f, /more-btn[^>]*><svg/); assert.doesNotMatch(f, /pay-calm/);
  }
  assert.match(fut, /class="pay-row pay-unified calm pay-calm"/);
  assert.doesNotMatch(fut, /data-action="pay"|data-action="pay-other"/);
  assert.match(fut, /data-action="payment-menu"[^>]*aria-label="Más acciones de Futuro"><svg/);
  assert.match(fut, /Pendiente/); // el estado sigue a la vista
});

test('v98 · Finanzas: lo ya apuntado conserva «Desapuntar» y nunca es una fila tranquila', () => {
  const pag = fila(vista().renderFinanzas(), 'Pagado');
  assert.match(pag, /data-action="unpay"/);
  assert.doesNotMatch(pag, /pay-calm/);
});

test('v98 · Finanzas: el menú «›» de un pago futuro sigue ofreciendo apuntarlo (no se pierde la acción)', () => {
  const src = read('sheets-dinero.js');
  assert.match(src, /label: type === 'recurring' \? 'Apuntar con otro importe' : 'Apuntar', fn: \(\) => openPaySheet/);
  assert.match(read('actions.js'), /'payment-menu': el => openPaymentContext/);
});

test('[texto] v98 · el botón «Apuntar con otro importe» sigue en la vista para las filas que sí lo llevan', () => {
  assert.match(read('actions.js'), /'pay-other': el => openPaySheet/); // vive en el menú ⋯, no en la fila (v160)
});

test('[texto] v98 · la fila tranquila va en una línea, sin envolver, y no toca la de Hoy (.home-coming-row.calm)', () => {
  const ios = read('ios.css'), bloque = ios.slice(ios.indexOf('/* v98 ·'), ios.indexOf('/* v100 ·'));
  assert.match(bloque, /\.pay-row\.pay-calm\{flex-wrap:nowrap;align-items:center\}/);
  assert.match(bloque, /\.pay-row\.pay-calm \.pay-main\{flex:1 1 0;min-width:0\}/);
  assert.doesNotMatch(bloque, /home-coming-row/);
  assert.match(read('tests/e2e/aine.e2e.mjs'), /classList\.contains\('pay-calm'\)/);
});
