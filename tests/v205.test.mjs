// v205 · C1 activado con el OK de Adri («Activa C1»): el hasData del
// runtime (sync.js) ve los ajustes y cuentas de H1, para que en un
// aparato nuevo decideSync pregunte antes de bajar la nube encima.
// C2 sigue sin activar; C3 se activó en v226 con su OK; C5 está en
// curso desde v227 (workflow creado por Adri, falta variable/Source)
// y C4 sigue abierto por decisión suya.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emptyState } from '../model.js';
import { hasData, decideSync } from '../sync.js';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');

test('v205 C1: hasData ve cada ajuste de H1 como dato', () => {
  const casos = [
    { boteIncome: false }, { dayCutoffHour: 4 },
    { weeklyContractMinutes: 2400 }, { spendHorizon: 'payday' },
    { nextPayDate: '2027-01-31' }, { salaryCents: 0 },
    { vibration: false }, { region: 'andalucia' },
  ];
  for (const patch of casos) {
    const st = emptyState();
    Object.assign(st.settings, patch);
    assert.equal(hasData(st), true, `debe verse: ${JSON.stringify(patch)}`);
  }
});

test('v205 C1: cuentas renombradas, excluidas o de otro tipo cuentan', () => {
  const renombrada = emptyState();
  renombrada.accounts[1].name = 'Mi banco';
  assert.equal(hasData(renombrada), true);
  const excluida = emptyState();
  excluida.accounts[0].excludeFromSpendable = true;
  assert.equal(hasData(excluida), true);
  const otroTipo = emptyState();
  otroTipo.accounts[1].type = 'tarjeta';
  assert.equal(hasData(otroTipo), true);
  const conFecha = emptyState();
  conFecha.accounts[0].openingDate = '2026-01-01';
  assert.equal(hasData(conFecha), true);
});

test('v205 C1: el estado de partida sigue sin datos (tema incluido)', () => {
  assert.equal(hasData(emptyState()), false);
  assert.equal(hasData(null), false);
  assert.equal(hasData({ onboarded: true }), false);
  const tema = emptyState();
  tema.settings.theme = 'light'; // tema local: no provoca decisión
  assert.equal(hasData(tema), false);
  const onboarded = emptyState();
  onboarded.onboarded = true;
  assert.equal(hasData(onboarded), false);
});

test('v205 C1: aparato nuevo con solo ajustes pregunta, no baja en silencio', () => {
  const local = emptyState();
  local.settings.boteIncome = false;
  assert.equal(decideSync({
    localHasData: hasData(local), cloudHasData: true, cloudExists: true,
    cloudUpdatedAt: 1000, lastSyncedAt: 0, dirty: false,
  }), 'needs-decision');
  // Y un aparato de verdad vacío sigue bajando la nube sin preguntar.
  assert.equal(decideSync({
    localHasData: hasData(emptyState()), cloudHasData: true,
    cloudExists: true, cloudUpdatedAt: 1000, lastSyncedAt: 0,
    dirty: false,
  }), 'download');
});

test('v205/v227: C2 sin activar, C5 en curso, C3 activado; versión aine-v238', () => {
  for (const f of ['app.js', 'sync.js', 'model.js', 'sw.js', 'index.html'])
    assert.ok(!read(f).includes('bloque-c'), `${f} no importa la propuesta`);
  assert.ok(read('schema.sql').includes('force row level security'));
  assert.ok(read('docs/pages-workflow.yml').includes('AINE_PAGES_ACTIONS'));
  assert.match(read('constants.js'), /VERSION = 'aine-v238'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v238'/);
});
