// v220 · Hoy a petición de Adri (2026-12-21): la tarjeta
// «Patrimonio total» pasa a llamarse «Mi dinero», se quita la tarjeta
// de debajo (Cierre previsto / Próx. 7 días), «Este mes» y «Tu semana»
// van justo debajo de Mi dinero, fuera «Cómo se calcula» y bajo Banco
// va cuánto puede gastar (misma cifra del forecast, sin fórmula nueva).
import { mock } from 'node:test';
mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 11, 10, 0) });
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const M = await import('../model.js');
const { createViewHoy } = await import('../view-hoy.js');
const { homeModel } = await import('../home-model.js');
const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const TODAY = '2026-12-11';

function seed() {
  const st = M.emptyState(); st.onboarded = true;
  st.accounts[0].confirmed = true; st.accounts[0].openingCents = 20000;
  st.accounts[1].confirmed = true; st.accounts[1].openingCents = 111515;
  st.accounts[1].openingDate = '2026-12-01';
  return st;
}
const header = (t, o = {}) => `<header>${o.dateLine || ''}<h1>${t}</h1></header>`;
const base = st => ({ getState: () => st, save: () => true, render: () => {}, toast: () => {},
  openSheet: () => {}, closeSheet: () => {}, header, holidayName: () => null,
  today: () => TODAY, fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
  prefs: { calcOpen: true, weekOpen: true }, corrupt: {},
  safeGet: () => String(Date.now()), syncClient: { session: null },
  swipeRow: inner => inner });
const order = (html, labels) => {
  const idx = labels.map(l => html.indexOf(l));
  idx.forEach((i, k) => assert.ok(i >= 0, `falta «${labels[k]}»`));
  assert.deepEqual([...idx].sort((a, b) => a - b), idx, `orden: ${labels.join(' < ')}`);
};

test('v220 · Mi dinero manda, sin tarjeta debajo y Este mes/Tu semana debajo', () => {
  const st = seed();
  const html = createViewHoy(base(st)).renderHoy();
  assert.match(html, /patrimonio-title">Mi dinero</);
  assert.doesNotMatch(html, /Patrimonio total/);
  // Fuera la tarjeta de debajo de Mi dinero.
  assert.doesNotMatch(html, /Cierre previsto|Próx\. 7 días|home-tiles|data-home-section="tiles"/);
  order(html, ['Mi dinero', 'Este mes', 'Tu semana', 'Lo que viene']);
  // El modelo ya no emite la sección tiles y ordena mes/semana tras hero.
  const hm = homeModel(st, new Date(2026, 11, 11, 10, 0), { weekOpen: true });
  assert.ok(!hm.sections.includes('tiles'));
  // v261: franja del día y Tu semana son secciones propias.
  assert.deepEqual(hm.sections.filter(s => ['hero', 'workday', 'month', 'week', 'coming'].includes(s)),
    ['hero', 'workday', 'month', 'week', 'coming']);
});

test('v220 · sin «Cómo se calcula»; v261 Puedes gastar héroe', () => {
  const st = seed();
  const html = createViewHoy(base(st)).renderHoy();
  const hero = html.slice(html.indexOf('data-home-section="hero"'),
    html.indexOf('data-home-section="month"'));
  assert.doesNotMatch(hero, /Cómo se calcula|calc-details/);
  // v261: Puedes gastar manda como héroe; cuentas en tiles debajo,
  // cifra exacta del forecast (puedesGastar), sin recalcular.
  const f = M.forecast(st, TODAY);
  order(hero, ['Puedes gastar', 'Efectivo', 'Banco']);
  assert.match(hero, new RegExp(`Puedes gastar[\\s\\S]*?${M.fmtEUR(f.puedesGastar).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  // La cifra total sigue siendo la del modelo.
  assert.ok(hero.includes(M.fmtEUR(f.total)));
});

test('v220 · turno que termina 3:00 de madrugada: cerrar ayer desde las 3', () => {
  const st = seed();
  st.shifts = [{ id: 'n1', date: '2026-12-10', type: 'previsto',
    start: '19:00', end: '03:00', shiftMode: 'seguido' }];
  const at = (h, m = 0) => homeModel(st, new Date(2026, 11, 11, h, m), { weekOpen: true }).work;
  // Antes de las 3 el turno de ayer aún no ha terminado: la franja
  // apunta a ayer pero no se eleva como cerrable.
  assert.equal(at(2).date, '2026-12-10');
  assert.equal(at(2).elevated, false);
  // A las 3:00 termina: Cerrar el día se eleva para ayer.
  assert.equal(at(3).date, '2026-12-10');
  assert.equal(at(3).elevated, true);
  assert.equal(at(3, 30).elevated, true);
  // Por la tarde la franja vuelve a hoy (ayer queda en Lo que viene).
  assert.equal(at(15).date, '2026-12-11');
});

test('v220 · versión y caché aine-v230', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v275'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v275'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v275$/m);
});
