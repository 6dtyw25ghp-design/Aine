import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';

const HOY = '2027-01-02';
const meta = extra => ({ id: 'g', name: 'Viaje', targetCents: 50000, savedCents: 1000, pct: 10, since: HOY, ...extra });
const norm = s => M.normalizeState(structuredClone(s));
const base = norm(M.emptyState());
const edit = (s, fn) => { const n = structuredClone(s); fn(n); M.stampStateChanges(s, n); return norm(n); };
const conMeta = extra => edit(base, s => { s.settings.goals = [meta(extra)]; });
const bote = (s, extra) => s.bote.push({ id: 'b', date: HOY, amountCents: 5000, status: 'cobrado', ...extra });

test('metas: lo apartado se descuenta de Puedes gastar', () => {
  const s = conMeta(); bote(s);
  const f = M.forecast(s, HOY);
  assert.equal(f.goalsCents, 1500);
  assert.equal(M.forecast(base, HOY).puedesGastar - f.puedesGastar, 1500);
});

test('metas: el bote pendiente o sin ingreso no cuenta', () => {
  for (const extra of [{ status: 'pendiente' }, { incomeOff: true }]) {
    const s = conMeta(); bote(s, extra);
    assert.equal(M.forecast(s, HOY).goalsCents, 1000);
  }
});

test('metas: nunca superan el objetivo ni bajan de cero', () => {
  assert.equal(M.forecast(conMeta({ savedCents: 99999 }), HOY).goalsCents, 50000);
  assert.equal(M.forecast(conMeta({ savedCents: -500 }), HOY).goalsCents, 0);
});

test('metas: fecha límite reparte lo que falta por meses', () => {
  const [g] = M.forecast(conMeta({ due: '2027-03-31' }), HOY).goals;
  assert.equal(g.perMonth, Math.ceil(49000 / 3));
  assert.equal(M.forecast(conMeta({ due: '2026-12-31' }), HOY).goals[0].perMonth, 0);
});

test('metas: sobreviven a exportar e importar una copia', () => {
  const s = conMeta({ due: '2027-06-01' });
  assert.deepEqual(M.importBackup(M.exportBackup(s)).settings.goals, s.settings.goals);
});

test('metas: alta y borrado se respetan al sincronizar en los dos sentidos', async () => {
  const con = conMeta();
  assert.equal(M.mergeStates(con, base).state.settings.goals.length, 1);
  await new Promise(r => setTimeout(r, 5));
  const sin = edit(con, s => { s.settings.goals = []; });
  for (const [a, b] of [[sin, con], [con, sin]])
    assert.equal(M.mergeStates(a, b).state.settings.goals?.length || 0, 0);
});

test('metas: cambios en dos móviles se conservan meta a meta', async () => {
  const comun = edit(base, s => { s.settings.goals = [meta({ id: 'a' }), meta({ id: 'b' })]; });
  await new Promise(r => setTimeout(r, 5));
  const uno = edit(comun, s => { s.settings.goals[0].savedCents = 2000; });
  await new Promise(r => setTimeout(r, 5));
  const dos = edit(comun, s => { s.settings.goals[1].name = 'Coche'; s.settings.goals.push(meta({ id: 'c' })); });
  for (const [x, y] of [[uno, dos], [dos, uno]]) {
    const { goals } = M.mergeStates(x, y).state.settings;
    assert.deepEqual(goals.map(g => [g.id, g.savedCents, g.name]),
      [['a', 2000, 'Viaje'], ['b', 1000, 'Coche'], ['c', 1000, 'Viaje']]);
  }
});

test('metas: borrar una y editar otra a la vez no resucita la borrada', async () => {
  const comun = edit(base, s => { s.settings.goals = [meta({ id: 'a' }), meta({ id: 'b' })]; });
  await new Promise(r => setTimeout(r, 5));
  const borra = edit(comun, s => { s.settings.goals = [s.settings.goals[1]]; });
  await new Promise(r => setTimeout(r, 5));
  const edita = edit(comun, s => { s.settings.goals[1].savedCents = 3000; });
  for (const [x, y] of [[borra, edita], [edita, borra]])
    assert.deepEqual(M.mergeStates(x, y).state.settings.goals.map(g => [g.id, g.savedCents]), [['b', 3000]]);
});
