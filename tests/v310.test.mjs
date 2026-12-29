// v310 · CAS rollout en WebKit: localStorage obsoleto tras el lock.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');

test('v310 · versión aine-v314', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v314'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v314'/);
});

test('v310 · transition espera asentamiento dentro del lock antes de leer', () => {
  const src = read('experimental/ledger-rollout-store.js');
  assert.match(src, /settleMs[\s\S]*?: 300;/);
  const lockAt = src.indexOf('locks.request');
  const settleAt = src.indexOf('setTimeout(resolve, settleMs)');
  const readAt = src.indexOf('const stored = read(account);', lockAt);
  assert.ok(lockAt >= 0 && settleAt > lockAt && readAt > settleAt,
    'la espera va con el lock tomado y antes de leer la revisión');
});
