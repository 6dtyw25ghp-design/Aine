// v214 · Corrección de v213 (Adri, 2026-12-19 23:49): «El banner de
// puedes gastar en inicio sustitúyelo por mi patrimonio total, para
// tener una vista clara de cuánto tengo, en la pestaña finanzas quita
// el banner de entre todas tus cuentas y sustitúyelo por el de puedes
// gastar de la pantalla de inicio». En v213 el banner principal de Hoy
// seguía siendo «Puedes gastar» y Patrimonio quedaba debajo como tile
// ancho (duplicado con Finanzas). Aquí se pinta Hoy y Finanzas reales.
import { mock } from 'node:test';
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) });
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const M = await import('../model.js');
const { createViewHoy } = await import('../view-hoy.js');
const { createViewFinanzas } = await import('../view-finanzas.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-11';

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  // Cuenta fuera del margen: su nota en Hoy no debe resucitar la frase
  // «puedes gastar» ni en el banner ni en «Cómo se calcula» abierto.
  st.accounts.push({ id: 'ahorro', name: 'Ahorro', type: 'otra', openingCents: 420000,
    openingDate: '2026-12-01', openingBaselineCents: 0, confirmed: true,
    excludeFromSpendable: true });
  st.movements = [{ id: 'm1', date: '2026-12-02', kind: 'gasto', category: 'Comida',
    accountId: 'banco', amountCents: 4230, note: 'Mercado' }];
  st.recurring = [{ id: 'r1', name: 'Coche', day: 5, amountCents: 32735, kind: 'gasto',
    accountId: 'banco', category: 'Transporte', paidPeriods: {}, createdAt: '2026-01-01' }];
  return st;
}
const header = (t, o = {}) => `<header>${o.dateLine || ''}<h1>${t}</h1></header>`;
const field = (l, i) => `<div class="field"><label>${l}</label>${i}</div>`;
const base = st => ({ getState: () => st, save: () => true, render: () => {}, toast: () => {},
  openSheet: () => {}, closeSheet: () => {}, field, header, holidayName: () => null,
  holidaysForYear: () => [], holidayYearsLoaded: () => [2026], vacMode: () => 'naturales',
  vacUsedCount: () => 0, today: () => TODAY, clampPeriod: p => p,
  fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  dias: n => `${n} ${n === 1 ? 'día' : 'días'}`, prefs: { calcOpen: true, weekOpen: true },
  corrupt: {}, safeGet: () => String(Date.now()), syncPill: () => '', syncStatusText: () => '',
  syncClient: { session: null }, getCatKind: () => 'gasto', readHistory: () => [],
  localHolidayEntries: () => [], categorySummaryRows: () => [],
  freqLabel: () => 'Cada mes', getFinMonth: () => '2026-12', getFinCatKind: () => 'gasto',
  monthNav: () => '', getFinFilter: () => ({ accountId: '', category: '', range: 'mes', pendingOnly: false }),
  swipeRow: inner => inner, getFinShow: () => 120, getFinFiltersOpen: () => false });
const count = (html, needle) => html.split(needle).length - 1;

test('v214 · Hoy: banner principal Mi dinero (v220), sin tile duplicado', () => {
  const st = seed();
  const f = M.forecast(st, TODAY);
  const html = createViewHoy(base(st)).renderHoy();
  assert.doesNotMatch(html, /Patrimonio total|Cierre previsto|Cómo se calcula/); // v220
  const hero = html.slice(html.indexOf('data-home-section="hero"'),
    html.indexOf('data-home-section="month"'));
  assert.match(hero, /Mi dinero/);
  assert.match(hero, /Puedes gastar[\s\S]*?Banco/); // v261: héroe sobre tiles
  assert.ok(hero.includes(M.fmtEUR(f.total)), `hero con ${M.fmtEUR(f.total)}`);
  assert.match(hero, /data-action="goto"[^>]*data-tab="finanzas"[^>]*data-scroll="fin-cuentas"/);
  // v220: sin tarjeta debajo; Este mes y Tu semana van debajo.
  assert.equal(count(html, 'class="home-tile"'), 0);
  assert.doesNotMatch(html, /patrimonio-banner|Saldo total/);
  assert.ok(html.indexOf('Mi dinero') < html.indexOf('Este mes'));
  assert.ok(html.indexOf('Este mes') < html.indexOf('Tu semana'));
  assert.ok(html.indexOf('Tu semana') < html.indexOf('Lo que viene'));
  // «Tu semana» sigue abierta por defecto (v213).
  assert.match(html, /<details class="week-fold" id="week-details" open>/);
});

test('v214 · Hoy sin saldo fijado tampoco anuncia «Puedes gastar»', () => {
  const st = seed();
  st.accounts = st.accounts.map(a => ({ ...a, openingDate: null, openingCents: 0 }));
  st.movements = [];
  const html = createViewHoy(base(st)).renderHoy();
  assert.doesNotMatch(html, /Puedes gastar|Patrimonio total/); // v220: sin saldo, sin cifra inventada
  assert.match(html, /Mi dinero/);
  assert.match(html, /Fija el saldo de tus cuentas/);
});

test('v214 · Finanzas: «Puedes gastar» sustituye a «Entre todas tus cuentas», cuentas debajo', () => {
  const st = seed();
  const f = M.forecast(st, TODAY);
  const html = createViewFinanzas(base(st)).renderFinanzas();
  assert.doesNotMatch(html, /Entre todas tus cuentas/);
  const banner = html.slice(html.indexOf('id="fin-cuentas"'));
  assert.match(banner, /Puedes gastar/);
  assert.ok(banner.includes(M.fmtEUR(f.puedesGastar)), `banner con ${M.fmtEUR(f.puedesGastar)}`);
  assert.ok(banner.indexOf('Puedes gastar') < banner.indexOf('account-row'),
    'las filas de cuentas quedan debajo del banner');
  assert.match(banner, /data-action="adjust"/); // se siguen pudiendo ajustar
});

test('v214 · versión y caché aine-v214', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v273'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v273'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v273$/m);
});
