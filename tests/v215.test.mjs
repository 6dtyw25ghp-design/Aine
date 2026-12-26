// v215 · Rediseño de la tarjeta Patrimonio total (Adri, 2026-12-20):
// «Rediseña la tarjeta de patrimonio total». Nativa iOS: cabecera con
// icono en cuadrado de color de sistema + chevron (tocable a cuentas),
// cifra que manda y desglose por cuentas con separadores finos, para
// ver de un vistazo cuánto hay y dónde. Cifras del modelo intactas:
// el desglose suma exactamente el total y «Puedes gastar» no vuelve.
import { mock } from 'node:test';
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) });
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const M = await import('../model.js');
const { createViewHoy } = await import('../view-hoy.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-11';

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  st.accounts.push({ id: 'ahorro', name: 'Ahorro', type: 'otra', openingCents: 420000,
    openingDate: '2026-12-01', openingBaselineCents: 0, confirmed: true,
    excludeFromSpendable: true });
  st.movements = [{ id: 'm1', date: '2026-12-02', kind: 'gasto', category: 'Comida',
    accountId: 'banco', amountCents: 4230, note: 'Mercado' }];
  return st;
}
const header = (t, o = {}) => `<header>${o.dateLine || ''}<h1>${t}</h1></header>`;
const base = st => ({ getState: () => st, save: () => true, render: () => {}, toast: () => {},
  openSheet: () => {}, closeSheet: () => {}, header, holidayName: () => null,
  today: () => TODAY, fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  prefs: { calcOpen: false, weekOpen: true }, corrupt: {},
  safeGet: () => String(Date.now()), syncClient: { session: null },
  swipeRow: inner => inner });
const heroOf = html => html.slice(html.indexOf('data-home-section="hero"'),
  html.indexOf('data-home-section="month"')); // v220: sin tiles, sigue Este mes

test('v215 · cabecera nativa: icono, título y chevron tocables a las cuentas', () => {
  const st = seed();
  const hero = heroOf(createViewHoy(base(st)).renderHoy());
  assert.match(hero, /class="patrimonio-head"[^>]*data-action="goto"[^>]*data-tab="finanzas"[^>]*data-scroll="fin-cuentas"/);
  assert.match(hero, /tile-ico green patrimonio-ico/);
  assert.match(hero, /patrimonio-title">Mi dinero</); // v220: renombrada
  assert.match(hero, /patrimonio-chev[^>]*aria-hidden="true"/);
  // La cifra sigue siendo la del modelo, entera y seleccionable.
  assert.ok(hero.includes(M.fmtEUR(M.forecast(st, TODAY).total)));
  assert.match(hero, /Puedes gastar/); // v220: bajo Banco
  assert.doesNotMatch(hero, /Cómo se calcula/);
});

test('v215 · desglose por cuentas que suma el total, excluida marcada', () => {
  const st = seed();
  const hero = heroOf(createViewHoy(base(st)).renderHoy());
  assert.match(hero, /home-account-tiles/); // v261: cuentas en tiles
  let sum = 0;
  for (const a of st.accounts) {
    const bal = M.accountBalance(st, a); sum += bal;
    assert.ok(hero.includes(`fin-tile-label">${a.name}`), a.name); // v261
    assert.ok(hero.includes(M.fmtEUR(bal)), `${a.name} ${M.fmtEUR(bal)}`);
  }
  assert.equal(sum, M.forecast(st, TODAY).total);
  assert.match(hero, /Ahorro[\s\S]*?fuera del margen/);
  // v276 (Adri): cada tile abre ajustar saldo real de su cuenta.
  assert.equal((hero.match(/data-action="adjust"/g) || []).length, st.accounts.length);
});

test('v215 · CSS nativo y texto grande: importes acotados por ancho', () => {
  const css = src('ios.css');
  assert.match(css, /\.patrimonio-hero\{/);
  assert.match(css, /\.patrimonio-amount\{[^}]*font-size:max\(var\(--fs-hero-amount\),min\(/); // v222 rol protagonista
  assert.match(css, /\.patrimonio-amount\{[^}]*vw/);
  assert.match(css, /\.fin-tile-value\{[^}]*cqw/); // v261: tiles por ancho real
  assert.match(css, /\.home-account-tiles/); // v261: cuentas en tiles
  // Sin barra de color bajo la cifra (regla de Adri desde la spec iOS).
  const block = css.slice(css.indexOf('v215'), css.indexOf('v261')); // v261: la barra fina es del mes en Este mes, no bajo la cifra
  assert.doesNotMatch(block, /linear-gradient\(90deg|height:4px|height:3px/);
});

test('v215 · versión y caché aine-v230', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v280'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v280'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v280$/m);
});
