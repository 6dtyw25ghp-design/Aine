// v204 · bloque C preparado sin activar: las propuestas viven en
// experimental/ con tests. En v205 Adri activó SOLO C1 («Activa C1»):
// el hasData del runtime ya ve los casos de H1, así que las
// expectativas de abajo pasan de «hoy no lo ve» a «ya lo ve, igual
// que la propuesta». La garantía de no-activación se mantiene para
// C2 (mergeStates sin cambios) sigue sin activar; C3 se activó en
// v226 con el OK de Adri y schema.sql ya lleva el endurecimiento.
// C5 estuvo en curso desde v227 y se activó en v253 (2026-12-23):
// Adri creó .github/workflows/pages.yml con su OK, puso la variable
// y Source=GitHub Actions; Pages despliega solo dist/. C4 abierto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emptyState } from '../model.js';
import { hasData } from '../sync.js';
import { hasDataPropuesto, duplicadosEnEstado, informeDuplicados }
  from '../experimental/bloque-c-propuestas.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('v204 C1: la propuesta y, desde v205, hasData ven los ajustes de H1', () => {
  const casos = [
    { boteIncome: false }, { dayCutoffHour: 4 },
    { weeklyContractMinutes: 2400 }, { spendHorizon: 'next-pay' },
    { nextPayDate: '2027-01-31' }, { salaryCents: 0 },
  ];
  for (const patch of casos) {
    const st = emptyState();
    Object.assign(st.settings, patch);
    assert.equal(hasData(st), true, `v205 ya lo ve: ${JSON.stringify(patch)}`);
    assert.equal(hasDataPropuesto(st), true, `propuesta sí: ${JSON.stringify(patch)}`);
  }
});

test('v204 C1: cuentas renombradas o excluidas cuentan (propuesta y v205)', () => {
  const renombrada = emptyState();
  renombrada.accounts[1].name = 'Mi banco';
  assert.equal(hasData(renombrada), true); // v205: C1 activado
  assert.equal(hasDataPropuesto(renombrada), true);
  const excluida = emptyState();
  excluida.accounts[0].excludeFromSpendable = true;
  assert.equal(hasData(excluida), true); // v205: C1 activado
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
  // v210: el informe añade distintos/sinClave/sobrevive (qué copia
  // ganaría hoy en el Map de mergeStates: la última del array).
  assert.deepEqual(duplicadosEnEstado(st), [
    { c: 'movements', id: 'm1', n: 2, distintos: false,
      sinClave: false, sobrevive: 1 },
    { c: 'shifts', id: '2026-12-19', n: 2, distintos: false,
      sinClave: false, sobrevive: 1 },
  ]);
  assert.deepEqual(informeDuplicados(emptyState(), st).local, []);
  assert.equal(informeDuplicados(emptyState(), st).cloud.length, 2);
});

test('v204/v205/v253: C2 sin activar, C5 activado; C3 ya en schema.sql', () => {
  for (const f of ['app.js', 'sync.js', 'model.js', 'sw.js', 'index.html'])
    assert.ok(!read(f).includes('bloque-c'), `${f} no importa la propuesta`);
  // C3 activado en v226: el endurecimiento ya vive en schema.sql.
  assert.ok(read('schema.sql').includes('force row level security'));
  assert.ok(read('schema.sql').includes(
    'revoke all on table public.aine_data from public, anon'));
  assert.ok(read('docs/bloque-c-migracion.sql').includes('revoke all on table'));
  // C5 activado en v253 (2026-12-23): workflow creado por Adri,
  // variable puesta y Source en GitHub Actions; el despliegue sigue
  // cerrado tras la variable, copia documentada en docs/.
  assert.ok(read('.github/workflows/pages.yml').includes('AINE_PAGES_ACTIONS'));
  assert.ok(read('docs/pages-workflow.yml').includes('AINE_PAGES_ACTIONS'));
  assert.match(read('constants.js'), /VERSION = 'aine-v280'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v280'/);
});
