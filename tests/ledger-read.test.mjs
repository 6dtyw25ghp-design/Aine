import test from 'node:test';
import assert from 'node:assert/strict';
import { readLedgerConsistent } from '../experimental/ledger-read.js';

const USER = '91000000-0000-4000-8000-000000000001';
const batch = (n, seq = n) => ({
  batch_id: '92000000-0000-4000-8000-' + String(n).padStart(12, '0'),
  seq, payload: { v: 1, ct: 'opaque-' + n },
});
const firstPage = (overrides = {}) => ({
  ok: true, account_epoch: 4, ledger_version: 3, snapshot_version: 8,
  snapshot_exists: true, through_seq: 3, epoch_base_seq: 0,
  snapshot: { exists: true, updated_at: '2026-12-17T10:00:00Z', data: { v: 1, ct: 'snapshot' } },
  batches: [batch(1), batch(2)], next_after_seq: 2, has_more: true,
  ...overrides,
});
const nextPage = (overrides = {}) => ({
  ok: true, account_epoch: 4, through_seq: 3,
  batches: [batch(3)], next_after_seq: 3, has_more: false,
  ...overrides,
});
function client(pages, onRead = null) {
  let index = 0;
  const syncClient = { session: { user: { id: USER } }, ledger: {
    async read(args) {
      onRead?.(args, index);
      const page = pages[index++];
      if (page instanceof Error) throw page;
      return page;
    },
  } };
  return syncClient;
}

test('lee snapshot y todas las páginas con epoch y through_seq fijos', async () => {
  const calls = [];
  const syncClient = client([firstPage(), nextPage()], args => calls.push(args));
  const result = await readLedgerConsistent({ syncClient, userId: USER, limit: 2 });
  assert.equal(result.accountEpoch, 4);
  assert.equal(result.snapshotVersion, 8);
  assert.equal(result.throughSeq, 3);
  assert.equal(result.pages, 2);
  assert.deepEqual(result.batches.map(x => x.seq), [1, 2, 3]);
  assert.deepEqual(calls, [
    { expectedAccountEpoch: null, afterSeq: 0, throughSeq: null, limit: 2 },
    { expectedAccountEpoch: 4, afterSeq: 2, throughSeq: 3, limit: 2 },
  ]);
});

test('descarta la lectura si cambia el epoch entre páginas', async () => {
  await assert.rejects(readLedgerConsistent({
    syncClient: client([firstPage(), nextPage({ account_epoch: 5 })]),
    userId: USER,
  }), /AINE_EPOCH_CHANGED/);
});

test('descarta la lectura si cambia el cursor fijado', async () => {
  await assert.rejects(readLedgerConsistent({
    syncClient: client([firstPage(), nextPage({ through_seq: 4 })]),
    userId: USER,
  }), /AINE_LEDGER_CURSOR_CHANGED/);
});

test('un fallo de una página no devuelve el snapshot parcial', async () => {
  await assert.rejects(readLedgerConsistent({
    syncClient: client([firstPage(), new Error('red interrumpida')]),
    userId: USER,
  }), /red interrumpida/);
});

test('detiene la lectura si cambia la cuenta durante la petición', async () => {
  const syncClient = client([firstPage(), nextPage()], (_args, index) => {
    if (index === 1) syncClient.session.user.id = '93000000-0000-4000-8000-000000000001';
  });
  await assert.rejects(readLedgerConsistent({ syncClient, userId: USER }), /AINE_QUEUE_SESSION_CHANGED/);
});

test('rechaza páginas sin progreso y batch_id repetidos', async () => {
  await assert.rejects(readLedgerConsistent({
    syncClient: client([firstPage({ next_after_seq: 1 })]),
    userId: USER,
  }), /no coincide|no avanza/);
  await assert.rejects(readLedgerConsistent({
    syncClient: client([firstPage(), nextPage({ batches: [batch(1, 3)] })]),
    userId: USER,
  }), /duplicado/);
});

test('rechaza lectura incompleta o con huecos de seq', async () => {
  // Última página declarada sin llegar a through_seq: faltan lotes y
  // devolverla como completa perdería tombstones en silencio.
  await assert.rejects(readLedgerConsistent({
    syncClient: client([firstPage(), nextPage({
      batches: [], next_after_seq: 2, has_more: false,
    })]),
    userId: USER,
  }), /AINE_LEDGER_READ_INVALID/);
  // Hueco de seq dentro de una página (1 y 3 sin 2).
  await assert.rejects(readLedgerConsistent({
    syncClient: client([firstPage({
      batches: [batch(1), batch(3)], next_after_seq: 3, has_more: false,
    })]),
    userId: USER,
  }), /AINE_LEDGER_READ_INVALID/);
});

test('rechaza batch_id duplicado dentro de la primera página', async () => {
  await assert.rejects(readLedgerConsistent({
    syncClient: client([firstPage({
      batches: [batch(1), batch(1, 2)],
    }), nextPage()]),
    userId: USER,
  }), /duplicado/);
  // El mismo UUID con distinta capitalización también es duplicado.
  const upper = { ...batch(1, 2), batch_id: batch(1).batch_id.toUpperCase() };
  await assert.rejects(readLedgerConsistent({
    syncClient: client([firstPage({ batches: [batch(1), upper] }), nextPage()]),
    userId: USER,
  }), /duplicado/);
});

test('acepta la misma cuenta UUID con distinta capitalización y canonicaliza batch_id', async () => {
  const userId = '91000000-0000-4000-8000-00000000000A';
  const syncClient = client([
    firstPage({
      ledger_version: 1, through_seq: 1, epoch_base_seq: 0, has_more: false, next_after_seq: 1,
      batches: [{ ...batch(1), batch_id: '92000000-0000-4000-8000-00000000000B' }],
    }),
  ]);
  syncClient.session.user.id = userId.toLowerCase();
  const result = await readLedgerConsistent({ syncClient, userId });
  assert.equal(result.batches[0].batch_id, '92000000-0000-4000-8000-00000000000b');
});

test('acepta lectura tras reset: seq monotónico y base del epoch nuevo', async () => {
  // Reset borra batches pero ledger_version no reinicia: epoch nuevo
  // vacío tiene through=base=3 y el siguiente batch es seq 4, no 1.
  const empty = await readLedgerConsistent({
    syncClient: client([firstPage({
      account_epoch: 5, ledger_version: 3, through_seq: 3, epoch_base_seq: 3,
      snapshot_exists: false,
      snapshot: { exists: false, updated_at: null, data: null },
      batches: [], next_after_seq: 3, has_more: false,
    })]),
    userId: USER,
  });
  assert.deepEqual(empty.batches, []);
  assert.equal(empty.epochBaseSeq, 3);

  const afterCommit = await readLedgerConsistent({
    syncClient: client([firstPage({
      account_epoch: 5, ledger_version: 4, through_seq: 4, epoch_base_seq: 3,
      batches: [batch(4)], next_after_seq: 4, has_more: false,
    })]),
    userId: USER,
  });
  assert.deepEqual(afterCommit.batches.map(x => x.seq), [4]);

  // Sin base declarada o con hueco tras la base sigue fallando cerrado.
  await assert.rejects(readLedgerConsistent({
    syncClient: client([firstPage({
      ledger_version: 4, through_seq: 4, epoch_base_seq: undefined,
      batches: [batch(4)], next_after_seq: 4, has_more: false,
    })]),
    userId: USER,
  }), /AINE_LEDGER_READ_INVALID/);
  await assert.rejects(readLedgerConsistent({
    syncClient: client([firstPage({
      ledger_version: 5, through_seq: 5, epoch_base_seq: 3,
      batches: [batch(5)], next_after_seq: 5, has_more: false,
    })]),
    userId: USER,
  }), /AINE_LEDGER_READ_INVALID/);
});

test('rechaza página vacía que salta el cursor hasta through_seq', async () => {
  // Primera página vacía declarando completa una lectura de 3 lotes:
  // sin lotes devueltos el cursor no puede pasar de la base.
  await assert.rejects(readLedgerConsistent({
    syncClient: client([firstPage({
      batches: [], next_after_seq: 3, has_more: false,
    })]),
    userId: USER,
  }), /AINE_LEDGER_READ_INVALID/);
  // Página siguiente vacía que salta el lote 3.
  await assert.rejects(readLedgerConsistent({
    syncClient: client([firstPage(), nextPage({
      batches: [], next_after_seq: 3, has_more: false,
    })]),
    userId: USER,
  }), /AINE_LEDGER_READ_INVALID/);
});

test('rechaza snapshot sin marca CAS válida o marca sin snapshot', async () => {
  // updated_at es la marca CAS legacy: sin ella (o imposible) la
  // captura no describe el snapshot que la RPC dice haber leído, y
  // aceptarla dejaría la integración sin marca que comparar.
  for (const snapshot of [
    { exists: true, data: { v: 1, ct: 'snapshot' } },
    { exists: true, updated_at: null, data: { v: 1, ct: 'snapshot' } },
    { exists: true, updated_at: 'no-es-una-fecha', data: { v: 1, ct: 'snapshot' } },
    { exists: true, updated_at: '2026-02-30T10:00:00Z', data: { v: 1, ct: 'snapshot' } },
    { exists: true, updated_at: '2026-12-17T10:00:00+16:00', data: { v: 1, ct: 'snapshot' } },
    // timestamptz tiene precisión de microsegundos: PostgreSQL nunca
    // emite fracción de más de 6 dígitos.
    { exists: true, updated_at: '2026-12-17T10:00:00.1234567Z', data: { v: 1, ct: 'snapshot' } },
    // El desplazamiento nunca lleva minutos >59 ni el año es 0000
    // (PostgreSQL no tiene año cero): esa marca no la emitió la RPC.
    { exists: true, updated_at: '2026-12-17T10:00:00+01:99', data: { v: 1, ct: 'snapshot' } },
    { exists: true, updated_at: '0000-12-17T10:00:00Z', data: { v: 1, ct: 'snapshot' } },
  ]) {
    await assert.rejects(readLedgerConsistent({
      syncClient: client([firstPage({ snapshot, batches: [batch(1), batch(2), batch(3)],
        next_after_seq: 3, has_more: false })]), userId: USER,
    }), /AINE_LEDGER_READ_INVALID/);
  }
  await assert.rejects(readLedgerConsistent({
    syncClient: client([firstPage({
      snapshot_exists: false,
      snapshot: { exists: false, updated_at: '2026-12-17T10:00:00Z', data: null },
      batches: [batch(1), batch(2), batch(3)], next_after_seq: 3, has_more: false,
    })]), userId: USER,
  }), /AINE_LEDGER_READ_INVALID/);
});
