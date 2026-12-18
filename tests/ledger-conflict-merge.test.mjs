import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../model.js';
import { buildSeed } from './seed.mjs';

const clone = value => JSON.parse(JSON.stringify(value));

test('reconciliación: una misma fila editada con igual marca queda en conflicto explícito', () => {
  const base = buildSeed(M);
  const local = clone(base), cloud = clone(base);
  local.movements[0].amountCents += 100;
  cloud.movements[0].amountCents += 200;
  local.movements[0].updatedAt = 500;
  cloud.movements[0].updatedAt = 500;

  const result = M.mergeStates(local, cloud, 600);
  assert.equal(result.conflicts.length, 1);
  assert.equal(result.conflicts[0].c, 'movements');
  assert.equal(result.conflicts[0].id, local.movements[0].id);
  assert.equal(result.conflicts[0].local.amountCents, local.movements[0].amountCents);
  assert.equal(result.conflicts[0].cloud.amountCents, cloud.movements[0].amountCents);
});

test('reconciliación: cambios independientes se conservan juntos sin conflicto', () => {
  const base = buildSeed(M);
  const local = clone(base), cloud = clone(base);
  local.movements.push({
    id: 'local-independent', date: '2026-12-10', kind: 'gasto',
    category: 'Comida', accountId: 'banco', amountCents: 1200, note: 'local', link: null,
    updatedAt: 700,
  });
  cloud.movements.push({
    id: 'cloud-independent', date: '2026-12-11', kind: 'gasto',
    category: 'Comida', accountId: 'banco', amountCents: 2300, note: 'cloud', link: null,
    updatedAt: 710,
  });

  const result = M.mergeStates(local, cloud, 800);
  assert.deepEqual(result.conflicts, []);
  assert.ok(result.state.movements.some(row => row.id === 'local-independent'));
  assert.ok(result.state.movements.some(row => row.id === 'cloud-independent'));
});

test('reconciliación: tombstone posterior impide resucitar una fila remota', () => {
  const base = buildSeed(M);
  const local = clone(base), cloud = clone(base);
  const deleted = local.movements[0];
  local.movements = local.movements.filter(row => row.id !== deleted.id);
  local.tombstones = [{ c: 'movements', id: deleted.id, at: 900 }];
  const remoteCopy = clone(deleted);
  remoteCopy.updatedAt = 850;
  cloud.movements = cloud.movements.filter(row => row.id !== deleted.id);
  cloud.movements.push(remoteCopy);

  const result = M.mergeStates(local, cloud, 1000);
  assert.ok(!result.state.movements.some(row => row.id === deleted.id));
  assert.ok(result.state.tombstones.some(t => t.c === 'movements' && t.id === deleted.id && t.at === 900));
});

test('reconciliación: edición posterior al tombstone puede resucitar explícitamente la fila', () => {
  const base = buildSeed(M);
  const local = clone(base), cloud = clone(base);
  const edited = clone(local.movements[0]);
  edited.amountCents += 500;
  edited.updatedAt = 1100;
  local.movements = local.movements.filter(row => row.id !== edited.id);
  local.tombstones = [{ c: 'movements', id: edited.id, at: 1000 }];
  cloud.movements = cloud.movements.filter(row => row.id !== edited.id);
  cloud.movements.push(edited);

  const result = M.mergeStates(local, cloud, 1200);
  assert.ok(result.state.movements.some(row => row.id === edited.id && row.amountCents === edited.amountCents));
  assert.ok(result.state.tombstones.some(t => t.c === 'movements' && t.id === edited.id));
});
