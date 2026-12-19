import test from 'node:test';
import assert from 'node:assert/strict';
import { drainLedgerQueue } from '../experimental/ledger-queue-runner.js';

const USER = '71000000-0000-4000-8000-000000000001';
const OTHER = '72000000-0000-4000-8000-000000000002';
const COMMIT = {
  kind: 'commit', id: '73000000-0000-4000-8000-000000000001',
  userId: USER, accountEpoch: 3, createdAt: 1797500000000,
  expectedSnapshotVersion: 8,
  snapshot: { v: 1, purpose: 'snapshot', ct: 'opaque-snapshot' },
  batches: [{ batch_id: '74000000-0000-4000-8000-000000000001',
    payload: { v: 1, purpose: 'aine-ledger-batch-v1', ct: 'opaque-batch' } }],
};
const RESET = {
  kind: 'reset', id: '75000000-0000-4000-8000-000000000001',
  userId: USER, accountEpoch: 3, createdAt: 1797500000001,
};
function harness(operations = [COMMIT]) {
  const rows = new Map(operations.map(op => [op.id, { operation: structuredClone(op), state: 'pending' }]));
  const calls = [], acked = [];
  const queue = {
    async list(userId) { return [...rows.values()].filter(x => x.operation.userId.toLowerCase() === userId.toLowerCase() && x.state === 'pending')
      .sort((a,b) => a.operation.createdAt-b.operation.createdAt).map(x => structuredClone(x.operation)); },
    async get(id, userId) { const x=[...rows.values()].find(v=>v.operation.id.toLowerCase()===id.toLowerCase()); return x?.operation.userId.toLowerCase()===userId.toLowerCase() ? structuredClone(x.operation) : null; },
    async acknowledge(id, userId) {
      const x=[...rows.values()].find(v=>v.operation.id.toLowerCase()===id.toLowerCase());
      if (!x || x.operation.userId.toLowerCase()!==userId.toLowerCase()) return false;
      if (x.state === 'confirmed') return true;
      if (x.state !== 'pending') return false;
      x.state = 'confirmed'; acked.push({id,userId}); return true;
    },
  };
  const syncClient = { session: { user: { id: USER } }, ledger: {
    async commit(args) { calls.push({kind:'commit',args}); return {
      ok:true,commit_id:args.commitId,account_epoch:args.expectedAccountEpoch,
      ledger_version:9,snapshot_version:9,inserted_batch_ids:args.batches.map(b=>b.batch_id),snapshot_updated_at:'2026-12-18T09:00:00.000Z',replayed:true }; },
    async reset(id, expectedAccountEpoch) { calls.push({kind:'reset',id,expectedAccountEpoch}); return {
      ok:true,reset_id:id,previous_account_epoch:3,account_epoch:4,
      ledger_version:9,replayed:false }; },
  }};
  return { rows, calls, acked, queue, syncClient };
}

test('reproduce commit exacto y confirmar solo tras recibo válido', async () => {
  const h=harness();
  const result=await drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER});
  assert.equal(h.calls.length,1);
  assert.deepEqual(h.calls[0],{kind:'commit',args:{
    commitId:COMMIT.id,expectedAccountEpoch:3,expectedSnapshotVersion:8,
    snapshot:COMMIT.snapshot,batches:COMMIT.batches,
  }});
  assert.equal(h.acked.length,1);
  assert.equal(h.rows.size,1, 'el registro se conserva para auditoría');
  assert.equal(h.rows.get(COMMIT.id)?.state, 'confirmed');
  assert.equal(result[0].replayed,true);
});

test('reset verifica el epoch anterior y el nuevo antes de confirmar', async () => {
  const h=harness([RESET]);
  const result=await drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER});
  assert.deepEqual(h.calls,[{kind:'reset',id:RESET.id,expectedAccountEpoch:RESET.accountEpoch}]);
  assert.equal(h.acked.length,1);
  assert.equal(h.rows.get(RESET.id)?.state, 'confirmed');
  assert.equal(h.rows.size,1, 'el reset confirmado se conserva para auditoría');
  assert.equal(result[0].kind,'reset');
});

test('timeout o error de red conserva operación y no hace acknowledge', async () => {
  const h=harness();
  h.syncClient.ledger.commit=async args=>{h.calls.push(args);throw new Error('timeout');};
  await assert.rejects(drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER}),/timeout/);
  assert.equal(h.rows.size,1);
  assert.equal(h.acked.length,0);
});

test('reintento tras timeout reutiliza exactamente el mismo commit y lo conserva tras replay', async () => {
  const h=harness();
  const sent=[];
  h.syncClient.ledger.commit=async args=>{
    sent.push(structuredClone(args));
    if(sent.length===1) throw new Error('timeout after server commit');
    return {ok:true,commit_id:args.commitId,account_epoch:3,snapshot_version:9,ledger_version:9,inserted_batch_ids:args.batches.map(b=>b.batch_id),snapshot_updated_at:'2026-12-18T09:00:00.000Z',replayed:true};
  };
  await assert.rejects(drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER}),/timeout after server commit/);
  assert.equal(h.rows.size,1);
  assert.equal(h.acked.length,0);
  const result=await drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER});
  assert.deepEqual(sent[0],sent[1]);
  assert.equal(result[0].replayed,true);
  assert.equal(h.rows.size,1, 'el commit confirmado se conserva para auditoría');
  assert.equal(h.rows.get(COMMIT.id)?.state, 'confirmed');
  assert.equal(h.acked.length,1);
});

test('reset tras respuesta perdida reutiliza el mismo reset_id y acepta su recibo replay', async () => {
  const h=harness([RESET]);
  const sent=[];
  h.syncClient.ledger.reset=async id=>{
    sent.push(id);
    if(sent.length===1) throw new Error('timeout after server reset');
    return {ok:true,reset_id:id,previous_account_epoch:3,account_epoch:4,
      ledger_version:9,replayed:true};
  };
  await assert.rejects(drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER}),
    /timeout after server reset/);
  assert.equal(h.rows.size,1);
  assert.equal(h.acked.length,0);
  const result=await drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER});
  assert.deepEqual(sent,[RESET.id,RESET.id]);
  assert.equal(result[0].replayed,true);
  assert.equal(h.rows.size,1, 'el reset confirmado se conserva para auditoría');
  assert.equal(h.rows.get(RESET.id)?.state, 'confirmed');
  assert.equal(h.acked.length,1);
});

test('conflicto de versión conserva la operación y detiene el drenado', async () => {
  const second={...COMMIT,id:'73000000-0000-4000-8000-000000000003',
    createdAt:COMMIT.createdAt+1};
  const h=harness([COMMIT,second]);
  let calls=0;
  h.syncClient.ledger.commit=async()=>{calls++;const e=new Error('snapshot version conflict');e.code='AINE_SYNC_CONFLICT';throw e;};
  await assert.rejects(drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER}),
    e=>e.code==='AINE_SYNC_CONFLICT');
  assert.equal(calls,1,'no debe saltar una operación conflictiva');
  assert.equal(h.rows.size,2);
  assert.equal(h.acked.length,0);
});

test('recibo incorrecto conserva operación', async () => {
  const h=harness();
  h.syncClient.ledger.commit=async()=>({ok:true,commit_id:'otro',account_epoch:3,replayed:false});
  await assert.rejects(drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER}),/AINE_QUEUE_BAD_RECEIPT/);
  assert.equal(h.rows.size,1);
  assert.equal(h.acked.length,0);
});

test('cambio de cuenta durante la petición impide confirmar la operación', async () => {
  const h=harness();
  h.syncClient.ledger.commit=async args=>{
    h.syncClient.session={user:{id:OTHER}};
    return {ok:true,commit_id:args.commitId,account_epoch:3,snapshot_version:9,ledger_version:9,inserted_batch_ids:args.batches.map(b=>b.batch_id),snapshot_updated_at:'2026-12-18T09:00:00.000Z',replayed:false};
  };
  await assert.rejects(drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER}),/AINE_QUEUE_SESSION_CHANGED/);
  assert.equal(h.rows.size,1);
  assert.equal(h.acked.length,0);
});

test('no mezcla operaciones de otra cuenta', async () => {
  const otherOp={...COMMIT,id:'73000000-0000-4000-8000-000000000002',userId:OTHER};
  const h=harness([COMMIT,otherOp]);
  const result=await drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER});
  assert.equal(result.length,1);
  assert.equal(h.rows.has(otherOp.id),true);
});

test('si IndexedDB no puede confirmar, propaga el error y deja retry seguro', async () => {
  const h=harness();
  h.queue.acknowledge=async()=>{throw new Error('IndexedDB abort');};
  await assert.rejects(drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER}),/IndexedDB abort/);
  assert.equal(h.rows.size,1);
});


test('dos runners concurrentes aceptan el mismo recibo sin error de acknowledge', async () => {
  const h = harness();
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  let calls = 0;
  h.syncClient.ledger.commit = async args => {
    calls++;
    await gate;
    return { ok: true, commit_id: args.commitId, account_epoch: 3, snapshot_version: 9, ledger_version: 9, inserted_batch_ids: args.batches.map(b=>b.batch_id), snapshot_updated_at:'2026-12-18T09:00:00.000Z', replayed: calls > 1 };
  };
  const first = drainLedgerQueue({ queue: h.queue, syncClient: h.syncClient, userId: USER });
  const second = drainLedgerQueue({ queue: h.queue, syncClient: h.syncClient, userId: USER });
  await new Promise(resolve => setImmediate(resolve));
  release();
  const results = await Promise.all([first, second]);
  assert.equal(calls, 2, 'ambos runners pueden alcanzar el endpoint idempotente');
  assert.equal(results.length, 2);
  assert.equal(h.rows.size, 1, 'el registro no se elimina');
  assert.equal(h.rows.get(COMMIT.id)?.state, 'confirmed');
  assert.equal(h.acked.length, 1, 'solo una transición pendiente -> confirmed');
});


test('recibo commit con versiones imposibles no confirma la operación', async () => {
  for (const receipt of [
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:999, ledger_version:9, replayed:false },
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:9, replayed:false },
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:9, ledger_version:-1, replayed:false },
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:9, ledger_version:9, replayed:false },
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:9, ledger_version:9,
      inserted_batch_ids:[], replayed:false },
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:9, ledger_version:9,
      inserted_batch_ids:['74000000-0000-4000-8000-000000000099'], replayed:false },
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:9, ledger_version:0,
      inserted_batch_ids:COMMIT.batches.map(b=>b.batch_id),
      snapshot_updated_at:'2026-12-18T09:00:00.000Z', replayed:false },
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:9, ledger_version:9,
      inserted_batch_ids:COMMIT.batches.map(b=>b.batch_id), replayed:false },
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:9, ledger_version:9,
      inserted_batch_ids:COMMIT.batches.map(b=>b.batch_id),
      snapshot_updated_at:'no-es-una-fecha', replayed:false },
    // Date.parse normaliza el 30 de febrero al 2 de marzo: una marca
    // imposible no es la marca CAS que devolvió PostgreSQL.
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:9, ledger_version:9,
      inserted_batch_ids:COMMIT.batches.map(b=>b.batch_id),
      snapshot_updated_at:'2026-02-30T09:00:00.000Z', replayed:false },
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:9, ledger_version:9,
      inserted_batch_ids:COMMIT.batches.map(b=>b.batch_id),
      snapshot_updated_at:'2026-12-18T24:00:00.000Z', replayed:false },
    // PostgreSQL rechaza desplazamientos más allá de ±15:59: esa marca no
    // la devolvió la RPC.
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:9, ledger_version:9,
      inserted_batch_ids:COMMIT.batches.map(b=>b.batch_id),
      snapshot_updated_at:'2026-12-18T09:00:00+16:00', replayed:false },
    // timestamptz tiene precisión de microsegundos: fracción de más
    // de 6 dígitos no la devolvió PostgreSQL.
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:9, ledger_version:9,
      inserted_batch_ids:COMMIT.batches.map(b=>b.batch_id),
      snapshot_updated_at:'2026-12-18T09:00:00.1234567Z', replayed:false },
    // Desplazamiento con minutos imposibles y año 0000: PostgreSQL
    // nunca emite esa marca CAS.
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:9, ledger_version:9,
      inserted_batch_ids:COMMIT.batches.map(b=>b.batch_id),
      snapshot_updated_at:'2026-12-18T09:00:00+01:99', replayed:false },
    { ok:true, commit_id:COMMIT.id, account_epoch:3, snapshot_version:9, ledger_version:9,
      inserted_batch_ids:COMMIT.batches.map(b=>b.batch_id),
      snapshot_updated_at:'0000-12-18T09:00:00Z', replayed:false },
  ]) {
    const h=harness();
    h.syncClient.ledger.commit=async()=>receipt;
    await assert.rejects(drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER}),
      /AINE_QUEUE_BAD_RECEIPT/);
    assert.equal(h.rows.get(COMMIT.id)?.state, 'pending');
    assert.equal(h.acked.length, 0);
  }
});

test('recibo reset con versiones imposibles no confirma la operación', async () => {
  for (const receipt of [
    { ok:true, reset_id:RESET.id, previous_account_epoch:3, account_epoch:4, replayed:false },
    { ok:true, reset_id:RESET.id, previous_account_epoch:3, account_epoch:4,
      ledger_version:-1, replayed:false },
    { ok:true, reset_id:RESET.id, previous_account_epoch:3, account_epoch:4,
      ledger_version:1.5, replayed:false },
  ]) {
    const h=harness([RESET]);
    h.syncClient.ledger.reset=async()=>receipt;
    await assert.rejects(drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER}),
      /AINE_QUEUE_BAD_RECEIPT/);
    assert.equal(h.rows.get(RESET.id)?.state, 'pending');
    assert.equal(h.acked.length, 0);
  }
});

test('acknowledge perdedor ante otra pestaña ya confirmada es éxito idempotente', async () => {
  const h=harness();
  h.queue.inspect=async(id,userId)=>{
    const x=h.rows.get(id);
    return x?.operation.userId===userId
      ? { operation:structuredClone(x.operation), state:x.state,
          supersedesId:null, supersededBy:null, confirmedAt:123 }
      : null;
  };
  h.queue.acknowledge=async()=>{
    h.rows.get(COMMIT.id).state='confirmed';
    return false;
  };
  const result=await drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER});
  assert.equal(result.length,1);
  assert.equal(result[0].id,COMMIT.id);
});

test('acknowledge falso con operación superseded no se disfraza de éxito', async () => {
  const h=harness();
  h.queue.inspect=async(id,userId)=>{
    const x=h.rows.get(id);
    return x?.operation.userId===userId
      ? { operation:structuredClone(x.operation), state:'superseded',
          supersedesId:null,
          supersededBy:'73000000-0000-4000-8000-000000000099', confirmedAt:null }
      : null;
  };
  h.queue.acknowledge=async()=>false;
  await assert.rejects(drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,userId:USER}),
    /AINE_QUEUE_ACK_FAILED/);
});

test('UUID de operación, cuenta y recibo no dependen de la capitalización', async () => {
  const user = '71000000-0000-4000-8000-00000000000a';
  const id = '73000000-0000-4000-8000-00000000000b';
  const operation = { ...COMMIT, id: id.toUpperCase(), userId: user.toUpperCase() };
  const h = harness([operation]);
  h.syncClient.session.user.id = user.toUpperCase();
  h.syncClient.ledger.commit = async args => ({
    ok: true, commit_id: id, account_epoch: 3,
    snapshot_version: 9, ledger_version: 9,
    inserted_batch_ids: args.batches.map(b => b.batch_id.toUpperCase()),
    snapshot_updated_at:'2026-12-18T09:00:00.000Z', replayed: false, sentCommitId: args.commitId,
  });
  const result = await drainLedgerQueue({
    queue: h.queue, syncClient: h.syncClient, userId: user,
  });
  assert.equal(result[0].id, id);
  assert.equal(h.acked.length, 1);
});

test('onlyOperationId drena solo esa operación y deja el sufijo pending', async () => {
  const second={...COMMIT,id:'73000000-0000-4000-8000-000000000004',
    createdAt:COMMIT.createdAt+1,expectedSnapshotVersion:9};
  const h=harness([COMMIT,second]);
  const result=await drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,
    userId:USER,onlyOperationId:COMMIT.id.toUpperCase()});
  assert.equal(result.length,1);
  assert.equal(h.calls.length,1,'el sufijo encolado tras la comprobación no se envía');
  assert.equal(h.rows.get(COMMIT.id)?.state,'confirmed');
  assert.equal(h.rows.get(second.id)?.state,'pending');
  await assert.rejects(drainLedgerQueue({queue:h.queue,syncClient:h.syncClient,
    userId:USER,onlyOperationId:'no-uuid'}),/AINE_QUEUE_INVALID_OPERATION/);
  assert.equal(h.calls.length,1);
});
