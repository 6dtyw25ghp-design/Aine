// v279 · etiqueta visible «Día X de Y» en la barra de Este mes (Hoy).
import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import { createViewHoy } from '../view-hoy.js';

const RealDate = Date;
function hoyHtmlOn(iso) {
  const fixed = new RealDate(`${iso}T12:00:00`);
  globalThis.Date = class extends RealDate {
    constructor(...args) { super(...(args.length ? args : [fixed.getTime()])); }
    static now() { return fixed.getTime(); }
  };
  try {
    const st = M.emptyState(); st.onboarded = true;
    st.accounts.forEach(a => { a.confirmed = true; a.openingDate = '2026-01-01'; a.openingCents = 100000; });
    return createViewHoy({
      getState: () => st, render: () => {}, openSheet: () => {}, closeSheet: () => {},
      header: t => `<h1>${t}</h1>`, holidayName: () => null, today: () => iso,
      fmtSignedEUR: (c, s) => c ? `${s}${M.fmtEUR(Math.abs(c))}` : M.fmtEUR(0),
      prefs: {}, corrupt: {}, safeGet: () => null, setTab: () => {}, setFinMonth: () => {},
      openBoteSheet: () => {}, openDaySheet: () => {}, syncClient: { session: null },
      swipeRow: i => i, syncAlertState: () => ({}), save: () => true, toast: () => {},
    }).renderHoy();
  } finally { globalThis.Date = RealDate; }
}

test('v279 · barra de Este mes etiquetada «Día X de Y» dinámica', () => {
  for (const [iso, label] of [
    ['2026-12-26', 'Día 26 de 31'],
    ['2027-02-10', 'Día 10 de 28'],
    ['2028-02-29', 'Día 29 de 29'],
    ['2026-04-15', 'Día 15 de 30'],
  ]) {
    const html = hoyHtmlOn(iso);
    assert.match(html, new RegExp(`class="home-month-progress-label" aria-hidden="true">${label}<`),
      `${iso}: etiqueta visible ${label}, oculta a lector (el progressbar ya lo dice)`);
    assert.match(html, /role="progressbar" aria-label="Mes transcurrido: día \d+ de \d+"/,
      'la lectura accesible sigue en el progressbar, sin duplicar');
  }
});
