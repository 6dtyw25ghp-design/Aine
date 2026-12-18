\set ON_ERROR_STOP on

-- Dedicated users: two provisioned accounts and one account without a head.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000021', 'write-a@example.invalid'),
  ('00000000-0000-4000-8000-000000000022', 'write-b@example.invalid'),
  ('00000000-0000-4000-8000-000000000023', 'write-unprovisioned@example.invalid');

insert into public.aine_sync_heads (user_id)
values
  ('00000000-0000-4000-8000-000000000021'),
  ('00000000-0000-4000-8000-000000000022');

-- Fail only the specially marked snapshot, after the RPC has inserted batches.
create or replace function public.harness_abort_ledger_snapshot()
returns trigger
language plpgsql
as $$
begin
  if new.user_id = '00000000-0000-4000-8000-000000000021'::uuid
     and new.data->>'state' = 'rollback-test' then
    raise exception using errcode = 'P0001', message = 'AINE_TEST_ABORT';
  end if;
  return new;
end
$$;
create trigger harness_abort_ledger_snapshot
before insert or update on public.aine_data
for each row execute function public.harness_abort_ledger_snapshot();

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000021',false);
do $$
declare
  v jsonb;
  v_read jsonb;
  v_capabilities jsonb;
  v_batches jsonb;
begin
  v_capabilities := public.aine_sync_capabilities();
  if v_capabilities->>'protocol' <> '1'
     or v_capabilities->>'provisioned' <> 'true'
     or v_capabilities->>'account_epoch' <> '1' then
    raise exception 'provisioned capabilities response mismatch: %', v_capabilities;
  end if;

  -- First atomic commit publishes a snapshot and two ordered batches.
  v := public.aine_sync_commit(
    '41000000-0000-4000-8000-000000000001',
    1, 0,
    '{"state":"v1"}'::jsonb,
    '[
      {"batch_id":"42000000-0000-4000-8000-000000000001","payload":[{"c":"movements","id":"gone-1","at":1}]},
      {"batch_id":"42000000-0000-4000-8000-000000000002","payload":{"v":1,"salt":"opaque","ct":"ciphertext"}}
    ]'::jsonb
  );
  if v->>'ok' <> 'true' or v->>'replayed' <> 'false'
     or v->>'account_epoch' <> '1'
     or v->>'ledger_version' <> '2'
     or v->>'snapshot_version' <> '1'
     or jsonb_array_length(v->'inserted_batch_ids') <> 2 then
    raise exception 'first commit response mismatch: %', v;
  end if;

  v_read := public.aine_sync_read(null, 0, null, 10);
  if v_read->>'ledger_version' <> '2' or v_read->>'snapshot_version' <> '1'
     or v_read->>'snapshot_exists' <> 'true'
     or v_read#>>'{snapshot,data,state}' <> 'v1'
     or jsonb_array_length(v_read->'batches') <> 2 then
    raise exception 'read RPC did not observe the complete commit: %', v_read;
  end if;

  -- Same commit ID and same full request is a durable replay, not a second write.
  v := public.aine_sync_commit(
    '41000000-0000-4000-8000-000000000001',
    1, 0,
    '{"state":"v1"}'::jsonb,
    '[
      {"batch_id":"42000000-0000-4000-8000-000000000001","payload":[{"c":"movements","id":"gone-1","at":1}]},
      {"batch_id":"42000000-0000-4000-8000-000000000002","payload":{"v":1,"salt":"opaque","ct":"ciphertext"}}
    ]'::jsonb
  );
  if v->>'replayed' <> 'true' or v->>'snapshot_version' <> '1'
     or v->>'ledger_version' <> '2' then
    raise exception 'commit replay response mismatch: %', v;
  end if;
  v_read := public.aine_sync_read(1, 0, null, 10);
  if jsonb_array_length(v_read->'batches') <> 2 then
    raise exception 'commit replay duplicated batches: %', v_read;
  end if;

  -- Reusing a commit ID with different content is an integrity error.
  begin
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-000000000001',
      1, 0, '{"state":"tampered"}'::jsonb, '[]'::jsonb
    );
    raise exception 'changed commit payload unexpectedly replayed';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_COMMIT_ID_REUSED' then raise; end if;
  end;

  -- Snapshot CAS is independent of updated_at and batch sequence.
  begin
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-000000000002',
      1, 0, '{"state":"stale"}'::jsonb, '[]'::jsonb
    );
    raise exception 'stale snapshot version unexpectedly committed';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_SNAPSHOT_CONFLICT' then raise; end if;
  end;

  -- A batch ID cannot be committed a second time, even with identical payload.
  begin
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-000000000003',
      1, 1, '{"state":"v2"}'::jsonb,
      '[{"batch_id":"42000000-0000-4000-8000-000000000001","payload":[{"c":"movements","id":"gone-1","at":1}]}]'::jsonb
    );
    raise exception 'previously committed batch ID unexpectedly reused';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_BATCH_ALREADY_COMMITTED' then raise; end if;
  end;

  begin
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-000000000004',
      1, 1, '{"state":"v2"}'::jsonb,
      '[{"batch_id":"42000000-0000-4000-8000-000000000001","payload":{"different":"payload"}}]'::jsonb
    );
    raise exception 'batch ID with changed payload unexpectedly reused';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_BATCH_ID_REUSED' then raise; end if;
  end;

  -- Duplicate IDs in one request are rejected before any mutation.
  begin
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-000000000005',
      1, 1, '{"state":"v2"}'::jsonb,
      '[
        {"batch_id":"42000000-0000-4000-8000-000000000003","payload":[]},
        {"batch_id":"42000000-0000-4000-8000-000000000003","payload":[]}
      ]'::jsonb
    );
    raise exception 'duplicate batch IDs in one request unexpectedly accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_INVALID_BATCHES' then raise; end if;
  end;

  -- A payload over the per-batch limit is rejected.
  begin
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-000000000006',
      1, 1, '{"state":"v2"}'::jsonb,
      jsonb_build_array(jsonb_build_object(
        'batch_id','42000000-0000-4000-8000-000000000004',
        'payload',jsonb_build_object('blob',repeat('x',262145))
      ))
    );
    raise exception 'oversized batch unexpectedly accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_PAYLOAD_TOO_LARGE' then raise; end if;
  end;

  -- Snapshot serialization has a hard 5 MiB ceiling.
  begin
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-00000000000e',
      1, 1, jsonb_build_object('blob', repeat('x', 5242881)), '[]'::jsonb
    );
    raise exception 'oversized snapshot unexpectedly accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_PAYLOAD_TOO_LARGE' then raise; end if;
  end;

  -- More than 100 batches is rejected before sequence allocation.
  select jsonb_agg(jsonb_build_object(
    'batch_id', '52000000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'),
    'payload', '[]'::jsonb
  ) order by g) into v_batches
  from generate_series(1, 101) as series(g);
  begin
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-00000000000f',
      1, 1, '{"state":"v2"}'::jsonb, v_batches
    );
    raise exception 'more than 100 batches unexpectedly accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_PAYLOAD_TOO_LARGE' then raise; end if;
  end;

  -- The aggregate batch payload limit is 2 MiB even when each batch is valid.
  select jsonb_agg(jsonb_build_object(
    'batch_id', '53000000-0000-4000-8000-' || lpad(to_hex(g), 12, '0'),
    'payload', jsonb_build_object('blob', repeat('x', 240000))
  ) order by g) into v_batches
  from generate_series(1, 9) as series(g);
  begin
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-000000000010',
      1, 1, '{"state":"v2"}'::jsonb, v_batches
    );
    raise exception 'aggregate batch payload over 2 MiB unexpectedly accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_PAYLOAD_TOO_LARGE' then raise; end if;
  end;

  -- A successful second commit increments the snapshot version once and
  -- continues the per-user sequence without reusing earlier numbers.
  v := public.aine_sync_commit(
    '41000000-0000-4000-8000-000000000007',
    1, 1, '{"state":"v2"}'::jsonb,
    '[{"batch_id":"42000000-0000-4000-8000-000000000005","payload":[]}]'::jsonb
  );
  if v->>'snapshot_version' <> '2' or v->>'ledger_version' <> '3'
     or v#>>'{inserted_batch_ids,0}' <> '42000000-0000-4000-8000-000000000005' then
    raise exception 'second commit response mismatch: %', v;
  end if;

  -- Reset is atomic: snapshot, batches and commit receipts disappear, while
  -- the head counters remain monotonic and reset receipts survive.
  v := public.aine_sync_reset('43000000-0000-4000-8000-000000000001', 1);
  if v->>'replayed' <> 'false' or v->>'previous_account_epoch' <> '1'
     or v->>'account_epoch' <> '2' or v->>'ledger_version' <> '3' then
    raise exception 'first reset response mismatch: %', v;
  end if;
  v_read := public.aine_sync_read(2, 0, null, 10);
  if v_read->>'account_epoch' <> '2' or v_read->>'snapshot_exists' <> 'false'
     or v_read->>'snapshot_version' <> '3' or v_read->>'ledger_version' <> '3'
     or v_read->>'epoch_base_seq' <> '3' or v_read->>'next_after_seq' <> '3'
     or v_read->>'has_more' <> 'false'
     or jsonb_array_length(v_read->'batches') <> 0 then
    raise exception 'reset did not preserve counters and clear snapshot/batches: %', v_read;
  end if;

  -- Replay the reset after it has already committed.
  v := public.aine_sync_reset('43000000-0000-4000-8000-000000000001', 1);
  if v->>'replayed' <> 'true' or v->>'account_epoch' <> '2'
     or v->>'ledger_version' <> '3' then
    raise exception 'reset replay response mismatch: %', v;
  end if;

  -- The sequence and snapshot version do not restart in a new epoch.
  v := public.aine_sync_commit(
    '41000000-0000-4000-8000-000000000008',
    2, 3, '{"state":"epoch-2"}'::jsonb,
    '[{"batch_id":"42000000-0000-4000-8000-000000000006","payload":[]}]'::jsonb
  );
  if v->>'snapshot_version' <> '4' or v->>'ledger_version' <> '4' then
    raise exception 'post-reset commit did not preserve monotonic counters: %', v;
  end if;

  v := public.aine_sync_reset('43000000-0000-4000-8000-000000000002', 2);
  if v->>'account_epoch' <> '3' or v->>'ledger_version' <> '4' then
    raise exception 'second reset response mismatch: %', v;
  end if;

  -- A very late replay returns the original receipt, not the current epoch
  -- or current ledger version, and does not mutate the head.
  v := public.aine_sync_reset('43000000-0000-4000-8000-000000000001', 1);
  if v->>'replayed' <> 'true' or v->>'account_epoch' <> '2'
     or v->>'ledger_version' <> '3' then
    raise exception 'old reset replay changed its original result: %', v;
  end if;
  v_read := public.aine_sync_read(3, 0, null, 10);
  if v_read->>'account_epoch' <> '3' or v_read->>'ledger_version' <> '4'
     or v_read->>'snapshot_version' <> '5' or v_read->>'snapshot_exists' <> 'false' then
    raise exception 'old reset replay mutated current head: %', v_read;
  end if;

  -- Reusing a reset ID for a different epoch is not a replay: returning
  -- the old receipt would report ok without resetting the current epoch,
  -- exactly the silent success AINE_COMMIT_ID_REUSED prevents for commits.
  begin
    perform public.aine_sync_reset(
      '43000000-0000-4000-8000-000000000001', 3
    );
    raise exception 'reset ID reused for another epoch unexpectedly accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_RESET_ID_REUSED' then raise; end if;
  end;
  v_read := public.aine_sync_read(3, 0, null, 10);
  if v_read->>'account_epoch' <> '3' or v_read->>'ledger_version' <> '4'
     or v_read->>'snapshot_version' <> '5' then
    raise exception 'reused reset ID mutated current head: %', v_read;
  end if;

  -- Reset deletes old commit receipts: replaying the old commit ID must
  -- fail on epoch, not return a stale success receipt.
  begin
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-000000000001',
      1, 0, '{"state":"v1"}'::jsonb,
      '[
        {"batch_id":"42000000-0000-4000-8000-000000000001","payload":[{"c":"movements","id":"gone-1","at":1}]},
        {"batch_id":"42000000-0000-4000-8000-000000000002","payload":{"v":1,"salt":"opaque","ct":"ciphertext"}}
      ]'::jsonb
    );
    raise exception 'old commit receipt unexpectedly survived reset';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_EPOCH_CHANGED' then raise; end if;
  end;

  begin
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-000000000009',
      2, 3, '{"state":"old-epoch"}'::jsonb, '[]'::jsonb
    );
    raise exception 'old-epoch commit unexpectedly accepted after reset';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_EPOCH_CHANGED' then raise; end if;
  end;

  v := public.aine_sync_commit(
    '41000000-0000-4000-8000-00000000000a',
    3, 5, '{"state":"epoch-3"}'::jsonb, '[]'::jsonb
  );
  if v->>'snapshot_version' <> '6' or v->>'ledger_version' <> '4' then
    raise exception 'commit after second reset mismatch: %', v;
  end if;
  -- A reset queued for an old epoch must not delete data created later.
  begin
    perform public.aine_sync_reset(
      '43000000-0000-4000-8000-000000000005', 2
    );
    raise exception 'stale reset unexpectedly cleared a newer epoch';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_EPOCH_CHANGED' then raise; end if;
  end;
  v_read := public.aine_sync_read(3, 0, null, 10);
  if v_read#>>'{snapshot,data,state}' <> 'epoch-3'
     or v_read->>'account_epoch' <> '3' then
    raise exception 'stale reset modified the newer epoch: %', v_read;
  end if;

  v_read := public.aine_sync_read(3, 0, null, 10);
  if v_read#>>'{snapshot,data,state}' <> 'epoch-3'
     or v_read->>'snapshot_version' <> '6' or v_read->>'ledger_version' <> '4' then
    raise exception 'final snapshot after reset mismatch: %', v_read;
  end if;

  -- The trigger aborts after batch insertion. The statement must roll back
  -- the batch, snapshot, head counters and receipt as one unit.
  begin
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-00000000000d',
      3, 6, '{"state":"rollback-test"}'::jsonb,
      '[{"batch_id":"42000000-0000-4000-8000-000000000007","payload":[]}]'::jsonb
    );
    raise exception 'forced snapshot failure unexpectedly committed';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_TEST_ABORT' then raise; end if;
  end;
  v_read := public.aine_sync_read(3, 0, null, 10);
  if v_read#>>'{snapshot,data,state}' <> 'epoch-3'
     or v_read->>'snapshot_version' <> '6' or v_read->>'ledger_version' <> '4'
     or jsonb_array_length(v_read->'batches') <> 0 then
    raise exception 'failed commit was not fully rolled back: %', v_read;
  end if;
end
$$;
reset role;
drop trigger harness_abort_ledger_snapshot on public.aine_data;
drop function public.harness_abort_ledger_snapshot();

-- Retrying the same commit ID after the forced failure must execute for real,
-- proving neither a batch nor a receipt escaped the rolled-back transaction.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000021',false);
do $$
declare
  v jsonb;
  v_read jsonb;
begin
  v := public.aine_sync_commit(
    '41000000-0000-4000-8000-00000000000d',
    3, 6, '{"state":"rollback-test"}'::jsonb,
    '[{"batch_id":"42000000-0000-4000-8000-000000000007","payload":[]}]'::jsonb
  );
  if v->>'replayed' <> 'false' or v->>'snapshot_version' <> '7'
     or v->>'ledger_version' <> '5' then
    raise exception 'retry after rolled-back commit did not execute: %', v;
  end if;
  v_read := public.aine_sync_read(3, 0, null, 10);
  if v_read#>>'{snapshot,data,state}' <> 'rollback-test'
     or v_read->>'snapshot_version' <> '7' or v_read->>'ledger_version' <> '5'
     or jsonb_array_length(v_read->'batches') <> 1 then
    raise exception 'retry after rollback did not publish a complete snapshot: %', v_read;
  end if;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);

-- A second provisioned account sees only its own empty ledger.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000022',false);
do $$
declare
  v jsonb;
  v_capabilities jsonb;
begin
  v_capabilities := public.aine_sync_capabilities();
  if v_capabilities->>'protocol' <> '1'
     or v_capabilities->>'provisioned' <> 'true'
     or v_capabilities->>'account_epoch' <> '1' then
    raise exception 'account B capabilities mismatch: %', v_capabilities;
  end if;
  v := public.aine_sync_read(null,0,null,100);
  if v->>'snapshot_exists' <> 'false' or v->>'ledger_version' <> '0'
     or v->>'snapshot_version' <> '0'
     or jsonb_array_length(v->'batches') <> 0 then
    raise exception 'account B observed account A data: %', v;
  end if;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);

-- Unprovisioned authenticated users cannot commit or reset.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000023',false);
do $$
declare v jsonb;
begin
  v := public.aine_sync_capabilities();
  if v->>'protocol' <> '1' or v->>'provisioned' <> 'false'
     or v->'account_epoch' <> 'null'::jsonb then
    raise exception 'unprovisioned capabilities response mismatch: %', v;
  end if;
  begin
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-00000000000b',
      1, 0, '{"state":"no-head"}'::jsonb, '[]'::jsonb
    );
    raise exception 'unprovisioned commit unexpectedly accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_SYNC_NOT_PROVISIONED' then raise; end if;
  end;
  begin
    perform public.aine_sync_reset('43000000-0000-4000-8000-000000000003', 1);
    raise exception 'unprovisioned reset unexpectedly accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_SYNC_NOT_PROVISIONED' then raise; end if;
  end;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);

-- Anonymous/no-subject calls fail before any ledger access.
do $$
begin
  begin
    perform public.aine_sync_capabilities();
    raise exception 'unauthenticated capabilities unexpectedly accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_AUTH_REQUIRED' then raise; end if;
  end;
  begin
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-00000000000c',
      1, 0, '{"state":"anonymous"}'::jsonb, '[]'::jsonb
    );
    raise exception 'unauthenticated commit unexpectedly accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_AUTH_REQUIRED' then raise; end if;
  end;
  begin
    perform public.aine_sync_reset('43000000-0000-4000-8000-000000000004', 1);
    raise exception 'unauthenticated reset unexpectedly accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_AUTH_REQUIRED' then raise; end if;
  end;
end
$$;

-- anon has no EXECUTE privilege on any ledger RPC.
set role anon;
do $anon$
begin
  begin
    perform public.aine_sync_capabilities();
    raise exception 'anon unexpectedly executed capabilities RPC';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.aine_sync_read(null, 0, null, 10);
    raise exception 'anon unexpectedly executed read RPC';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.aine_sync_commit(
      '74000000-0000-4000-8000-000000000001',
      1, 0, '{"state":"anon"}'::jsonb, '[]'::jsonb
    );
    raise exception 'anon unexpectedly executed commit RPC';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.aine_sync_reset('75000000-0000-4000-8000-000000000001', 1);
    raise exception 'anon unexpectedly executed reset RPC';
  exception when insufficient_privilege then null;
  end;
end
$anon$;
reset role;

delete from auth.users
where id in (
  '00000000-0000-4000-8000-000000000021',
  '00000000-0000-4000-8000-000000000022',
  '00000000-0000-4000-8000-000000000023'
);

select 'tombstone ledger write RPC OK' as result;


-- Test-only Auth signup provisioning: the head is created in the same
-- transaction as auth.users, without copying or modifying aine_data.
create or replace function public.harness_provision_ledger_head()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.aine_sync_heads (user_id)
  values (new.id)
  on conflict (user_id) do nothing;
  return new;
end
$$;

create trigger harness_provision_ledger_head
after insert on auth.users
for each row execute function public.harness_provision_ledger_head();
revoke all on function public.harness_provision_ledger_head() from public, anon, authenticated;

insert into auth.users (id, email)
values ('00000000-0000-4000-8000-000000000041', 'provisioned@example.invalid');

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000041',false);
do $$
declare
  v jsonb;
  v_capabilities jsonb;
begin
  v_capabilities := public.aine_sync_capabilities();
  if v_capabilities->>'protocol' <> '1'
     or v_capabilities->>'provisioned' <> 'true'
     or v_capabilities->>'account_epoch' <> '1' then
    raise exception 'signup did not provision the ledger head: %', v_capabilities;
  end if;
  v := public.aine_sync_read(null, 0, null, 10);
  if v->>'snapshot_exists' <> 'false' or v->>'snapshot_version' <> '0'
     or v->>'ledger_version' <> '0' then
    raise exception 'signup provisioning unexpectedly changed snapshot state: %', v;
  end if;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);

-- A failed signup transaction must roll back both the Auth row and its head.
do $$
begin
  begin
    insert into auth.users (id, email)
    values ('00000000-0000-4000-8000-000000000042', 'rolled-back@example.invalid');
    raise exception using errcode = 'P0001', message = 'AINE_TEST_ROLLBACK';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_TEST_ROLLBACK' then raise; end if;
  end;
  if exists (select 1 from auth.users
      where id = '00000000-0000-4000-8000-000000000042')
     or exists (select 1 from public.aine_sync_heads
      where user_id = '00000000-0000-4000-8000-000000000042') then
    raise exception 'failed signup left an Auth row or ledger head behind';
  end if;
end
$$;

drop trigger harness_provision_ledger_head on auth.users;
drop function public.harness_provision_ledger_head();
delete from auth.users where id = '00000000-0000-4000-8000-000000000041';

select 'ledger signup provisioning fixture OK' as result;


-- JSONB counters are consumed by JavaScript clients as numbers. The RPC and
-- schema cap them at Number.MAX_SAFE_INTEGER instead of allowing silent
-- precision loss before PostgreSQL's bigint limit.
insert into auth.users (id, email)
values ('00000000-0000-4000-8000-000000000051', 'counter-limit@example.invalid');
insert into public.aine_sync_heads
  (user_id, ledger_version, snapshot_version, account_epoch, snapshot_exists)
values
  ('00000000-0000-4000-8000-000000000051', 9007199254740991, 0, 1, false);

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000051',false);
do $$
begin
  begin
    perform public.aine_sync_commit(
      '71000000-0000-4000-8000-000000000001',
      1, 0, '{"state":"ledger-overflow"}'::jsonb,
      '[{"batch_id":"72000000-0000-4000-8000-000000000001","payload":[]}]'::jsonb
    );
    raise exception 'ledger_version exceeded the JavaScript safe integer limit';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_COUNTER_OVERFLOW' then raise; end if;
  end;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);

update public.aine_sync_heads
set ledger_version = 0, snapshot_version = 9007199254740991
where user_id = '00000000-0000-4000-8000-000000000051';

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000051',false);
do $$
begin
  begin
    perform public.aine_sync_commit(
      '71000000-0000-4000-8000-000000000002',
      1, 9007199254740991, '{"state":"snapshot-overflow"}'::jsonb, '[]'::jsonb
    );
    raise exception 'snapshot_version exceeded the JavaScript safe integer limit';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_COUNTER_OVERFLOW' then raise; end if;
  end;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);

update public.aine_sync_heads
set snapshot_version = 0, account_epoch = 9007199254740991
where user_id = '00000000-0000-4000-8000-000000000051';

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000051',false);
do $$
begin
  begin
    perform public.aine_sync_reset('73000000-0000-4000-8000-000000000001', 9007199254740991);
    raise exception 'account_epoch exceeded the JavaScript safe integer limit';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_COUNTER_OVERFLOW' then raise; end if;
  end;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);
delete from auth.users where id = '00000000-0000-4000-8000-000000000051';

select 'ledger safe-integer counter limits OK' as result;


-- Reset between page one and page two fences the partial read by epoch.
insert into auth.users (id, email)
values ('00000000-0000-4000-8000-000000000061', 'read-reset-pages@example.invalid');
insert into public.aine_sync_heads
  (user_id, ledger_version, snapshot_version, snapshot_exists, account_epoch)
values ('00000000-0000-4000-8000-000000000061', 2, 0, true, 1);
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000061',false);
insert into public.aine_data (user_id, data)
values ('00000000-0000-4000-8000-000000000061', '{"state":"before-reset"}');
reset role;
select set_config('request.jwt.claim.sub','',false);
insert into public.aine_tombstone_batches
  (user_id, batch_id, account_epoch, seq, payload)
values
 ('00000000-0000-4000-8000-000000000061','76000000-0000-4000-8000-000000000001',1,1,'[]'),
 ('00000000-0000-4000-8000-000000000061','76000000-0000-4000-8000-000000000002',1,2,'[]');

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000061',false);
do $pages$
declare
  v_page jsonb;
  v_reset jsonb;
begin
  v_page := public.aine_sync_read(1, 0, null, 1);
  if v_page->>'through_seq' <> '2'
     or v_page->>'next_after_seq' <> '1'
     or v_page->>'has_more' <> 'true'
     or jsonb_array_length(v_page->'batches') <> 1 then
    raise exception 'first page before reset mismatch: %', v_page;
  end if;

  v_reset := public.aine_sync_reset('77000000-0000-4000-8000-000000000001', 1);
  if v_reset->>'account_epoch' <> '2' then
    raise exception 'reset did not advance epoch between pages: %', v_reset;
  end if;

  begin
    perform public.aine_sync_read(1, 1, 2, 1);
    raise exception 'page two from the old epoch unexpectedly succeeded';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_EPOCH_CHANGED' then raise; end if;
  end;
end
$pages$;
reset role;
select set_config('request.jwt.claim.sub','',false);
delete from auth.users where id = '00000000-0000-4000-8000-000000000061';

select 'ledger reset pagination epoch fence OK' as result;


-- A legacy direct write must advance the same CAS version. A ledger commit
-- based on the pre-legacy version must conflict rather than overwrite it.
insert into auth.users (id, email)
values ('00000000-0000-4000-8000-000000000062', 'legacy-write-hazard@example.invalid');
insert into public.aine_sync_heads
  (user_id, ledger_version, snapshot_version, snapshot_exists, account_epoch)
values ('00000000-0000-4000-8000-000000000062', 0, 0, true, 1);

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000062',false);
insert into public.aine_data (user_id, data)
values ('00000000-0000-4000-8000-000000000062', '{"state":"initial"}');
do $legacy$
declare
  v jsonb;
begin
  update public.aine_data
  set data = '{"state":"legacy-direct-write"}'::jsonb
  where user_id = auth.uid();

  v := public.aine_sync_read(1, 0, null, 10);
  if v->>'snapshot_version' <> '2'
     or v#>>'{snapshot,data,state}' <> 'legacy-direct-write' then
    raise exception 'legacy direct write did not advance the head version: %', v;
  end if;

  begin
    perform public.aine_sync_commit(
      '78000000-0000-4000-8000-000000000001',
      1, 1, '{"state":"must-not-overwrite"}'::jsonb, '[]'::jsonb
    );
    raise exception 'stale ledger commit unexpectedly overwrote the legacy snapshot';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_SNAPSHOT_CONFLICT' then raise; end if;
  end;
end
$legacy$;
reset role;
select set_config('request.jwt.claim.sub','',false);

do $legacy_check$
begin
  if (select data->>'state' from public.aine_data
      where user_id='00000000-0000-4000-8000-000000000062') <> 'legacy-direct-write'
     or (select snapshot_version from public.aine_sync_heads
      where user_id='00000000-0000-4000-8000-000000000062') <> 2 then
    raise exception 'legacy write was overwritten or its version was not advanced';
  end if;
end
$legacy_check$;
delete from auth.users where id = '00000000-0000-4000-8000-000000000062';
select 'legacy direct-write CAS compatibility passed' as result;select 'legacy direct-write coexistence hazard reproduced (activation blocked)' as result;
