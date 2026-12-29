// Fase 4a (OK de Adri): el ledger en observación sale del runtime.
// Los seis módulos viven en experimental/; ningún módulo de la app,
// ASSETS, modulepreload ni dist puede volver a incluir un ledger-*
// sin una decisión expresa nueva. No se borran datos locales
// huérfanos ni se toca el adaptador RPC de sync.js / crypto.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { reachableRuntime, root } from '../scripts/reachability.mjs';

const read = f => readFileSync(join(root, f), 'utf8');
const MOVED = ['ledger-capabilities.js', 'ledger-observe.js',
  'ledger-queue.js', 'ledger-rollout.js', 'ledger-rollout-store.js',
  'ledger-sync-observer.js'];

test('v314: los seis módulos ledger viven en experimental, no en raíz', () => {
  for (const f of MOVED) {
    assert.equal(existsSync(join(root, f)), false, `${f} fuera de raíz`);
    assert.equal(existsSync(join(root, 'experimental', f)), true,
      `${f} en experimental/`);
  }
});

test('v314: ningún ledger-* es alcanzable en runtime ni va en el bundle', () => {
  const { js } = reachableRuntime();
  for (const f of js)
    assert.ok(!/(^|\/)ledger-[^/]+\.js$/.test(f), `${f} fuera del grafo`);
  const assets = read('sw.js').match(/const ASSETS = \[([\s\S]*?)\];/)[1];
  const preloads = read('index.html');
  for (const f of MOVED) {
    assert.ok(!assets.includes(`'${f}'`), `${f} fuera de ASSETS`);
    assert.ok(!preloads.includes(`href="${f}"`), `${f} fuera de preload`);
    assert.equal(existsSync(join(root, 'dist', f)), false, `${f} fuera de dist`);
  }
});

test('v314: sync-ui/app/ajustes sin observación ni fila de diagnóstico', () => {
  for (const f of ['sync-ui.js', 'app.js', 'view-ajustes.js', 'types.js']) {
    assert.doesNotMatch(read(f), /ledgerObservation|observeLedger|ledger-observe|ledger-queue/,
      `${f} sin observación ledger`);
  }
  assert.doesNotMatch(read('view-ajustes.js'), /Sincronización ledger/);
});

test('v314: adaptador RPC y cifrado de lotes intactos (no es 4a)', () => {
  assert.match(read('sync.js'), /aine_sync_capabilities/);
  assert.match(read('crypto.js'), /aine-ledger-batch-v1|ledger/i);
});
