// v204 · bloque C preparado sin activar: las propuestas viven en
// experimental/ con tests, y el runtime sigue exactamente como en
// v203 (hasData sin ampliar, mergeStates sin cambios, schema.sql sin
// el endurecimiento, Pages desde la raíz).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emptyState } from '../model.js';
import { hasData } from '../sync.js';
import { hasDataPropuesto, duplicadosEnEstado, informeDuplicados }
  from '../experimental/bloque-c-propuestas.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('v204 C1: la propuesta ve los ajustes que hoy hasData no ve', () => {
  const casos = [
    { boteIncome: false }, { dayCutoffHour: 4 },
    { weeklyContractMinutes: 2400 }, { spendHorizon: 'next-pay' },
    { nextPayDate: '2027-01-31' }, { salaryCents: 0 },
  ];
  for (const patch of casos) {
    const st = emptyState();
    Object.assign(st.settings, patch);
    assert.equal(hasData(st), false, `hoy no lo ve: ${JSON.stringify(patch)}`);
    assert.equal(hasDataPropuesto(st), true, `propuesta sí: ${JSON.stringify(patch)}`);
  }
});

test('v204 C1: cuentas renombradas o excluidas cuentan en la propuesta', () => {
  const renombrada = emptyState();
  renombrada.accounts[1].name = 'Mi banco';
  assert.equal(hasData(renombrada), false);
  assert.equal(hasDataPropuesto(renombrada), true);
  const excluida = emptyState();
  excluida.accounts[0].excludeFromSpendable = true;
  assert.equal(hasData(excluida), false);
  assert.equal(hasDataPropuesto(excluida), true);
});

test('v204 C1: el estado de partida sigue sin datos en la propuesta', () => {
  assert.equal(hasDataPropuesto(emptyState()), false);
  assert.equal(hasDataPropuesto(null), false);
  const tema = emptyState();
  tema.settings.theme = 'light'; // tema local: no provoca decisión
  assert.equal(hasDataPropuesto(tema), false);
});

test('v204 C2: el informe detecta duplicados sin tocar la fusión', () => {
  const st = emptyState();
  st.movements = [{ id: 'm1' }, { id: 'm1' }, { id: 'm2' }];
  st.shifts = [{ date: '2026-12-19' }, { date: '2026-12-19' }];
  assert.deepEqual(duplicadosEnEstado(st), [
    { c: 'movements', id: 'm1', n: 2 },
    { c: 'shifts', id: '2026-12-19', n: 2 },
  ]);
  assert.deepEqual(informeDuplicados(emptyState(), st).local, []);
  assert.equal(informeDuplicados(emptyState(), st).cloud.length, 2);
});

test('v204: nada del bloque C está activado en el runtime', () => {
  for (const f of ['app.js', 'sync.js', 'model.js', 'sw.js', 'index.html'])
    assert.ok(!read(f).includes('bloque-c'), `${f} no importa la propuesta`);
  // C3 sin ejecutar: el endurecimiento vive solo en docs/, no en schema.sql.
  assert.ok(!read('schema.sql').includes('force row level security'));
  assert.ok(read('docs/bloque-c-migracion.sql').includes('revoke all on table'));
  // C5 sin activar: el workflow sigue en docs/, no en .github/workflows/.
  assert.ok(read('docs/pages-workflow.yml').includes('AINE_PAGES_ACTIONS'));
  assert.match(read('constants.js'), /VERSION = 'aine-v204'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v204'/);
});
