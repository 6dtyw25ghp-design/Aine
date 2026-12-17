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

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000021',false);
do $$
declare
  v jsonb;
  v_read jsonb;
  v_head public.aine_sync_heads%rowtype;
  v_data jsonb;
  v_count integer;
begin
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

  select h.* into v_head from public.aine_sync_heads h
  where h.user_id = auth.uid();
  select d.data into v_data from public.aine_data d where d.user_id = auth.uid();
  select count(*) into v_count from public.aine_tombstone_batches b where b.user_id = auth.uid();
  if v_head.ledger_version <> 2 or v_head.snapshot_version <> 1
     or v_head.snapshot_exists is distinct from true
     or v_data->>'state' <> 'v1' or v_count <> 2 then
    raise exception 'first commit was not atomic: head %, data %, batches %', v_head, v_data, v_count;
  end if;

  v_read := public.aine_sync_read(null, 0, null, 10);
  if v_read->>'through_seq' <> '2'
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
  select count(*) into v_count from public.aine_tombstone_batches b where b.user_id = auth.uid();
  if v_count <> 2 then raise exception 'commit replay duplicated batches'; end if;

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
  v := public.aine_sync_reset('43000000-0000-4000-8000-000000000001');
  if v->>'replayed' <> 'false' or v->>'previous_account_epoch' <> '1'
     or v->>'account_epoch' <> '2' or v->>'ledger_version' <> '3' then
    raise exception 'first reset response mismatch: %', v;
  end if;
  select h.* into v_head from public.aine_sync_heads h where h.user_id = auth.uid();
  if v_head.account_epoch <> 2 or v_head.snapshot_exists
     or v_head.snapshot_version <> 2 or v_head.ledger_version <> 3 then
    raise exception 'reset did not preserve monotonic head counters: %', v_head;
  end if;
  if exists (select 1 from public.aine_data d where d.user_id = auth.uid())
     or exists (select 1 from public.aine_tombstone_batches b where b.user_id = auth.uid())
     or exists (select 1 from public.aine_sync_commit_receipts r where r.user_id = auth.uid()) then
    raise exception 'reset left snapshot, batches or commit receipts behind';
  end if;
  if not exists (select 1 from public.aine_sync_reset_receipts r
    where r.user_id = auth.uid()
      and r.reset_id = '43000000-0000-4000-8000-000000000001'
      and r.ledger_version = 3) then
    raise exception 'reset receipt did not retain the original ledger version';
  end if;

  -- Replay the reset after it has already committed.
  v := public.aine_sync_reset('43000000-0000-4000-8000-000000000001');
  if v->>'replayed' <> 'true' or v->>'account_epoch' <> '2'
     or v->>'ledger_version' <> '3' then
    raise exception 'reset replay response mismatch: %', v;
  end if;

  -- The sequence and snapshot version do not restart in a new epoch.
  v := public.aine_sync_commit(
    '41000000-0000-4000-8000-000000000008',
    2, 2, '{"state":"epoch-2"}'::jsonb,
    '[{"batch_id":"42000000-0000-4000-8000-000000000006","payload":[]}]'::jsonb
  );
  if v->>'snapshot_version' <> '3' or v->>'ledger_version' <> '4' then
    raise exception 'post-reset commit did not preserve monotonic counters: %', v;
  end if;

  v := public.aine_sync_reset('43000000-0000-4000-8000-000000000002');
  if v->>'account_epoch' <> '3' or v->>'ledger_version' <> '4' then
    raise exception 'second reset response mismatch: %', v;
  end if;

  -- A very late replay returns the original receipt, not the current epoch
  -- or current ledger version, and does not mutate the head.
  v := public.aine_sync_reset('43000000-0000-4000-8000-000000000001');
  if v->>'replayed' <> 'true' or v->>'account_epoch' <> '2'
     or v->>'ledger_version' <> '3' then
    raise exception 'old reset replay changed its original result: %', v;
  end if;
  select h.* into v_head from public.aine_sync_heads h where h.user_id = auth.uid();
  if v_head.account_epoch <> 3 or v_head.ledger_version <> 4 then
    raise exception 'old reset replay mutated current head: %', v_head;
  end if;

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
    3, 3, '{"state":"epoch-3"}'::jsonb, '[]'::jsonb
  );
  if v->>'snapshot_version' <> '4' or v->>'ledger_version' <> '4' then
    raise exception 'commit after second reset mismatch: %', v;
  end if;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);

-- A second provisioned account sees only its own empty ledger.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000022',false);
do $$
declare v jsonb;
begin
  v := public.aine_sync_read(null,0,null,100);
  if v->>'snapshot_exists' <> 'false'
     or v->>'ledger_version' <> '0'
     or v#>>'{snapshot,data}' <> '' then
    if v->>'snapshot_exists' <> 'false' or v->>'ledger_version' <> '0' then
      raise exception 'account B observed account A data: %', v;
    end if;
  end if;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);

-- Unprovisioned authenticated users cannot commit or reset.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000023',false);
do $$
begin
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
    perform public.aine_sync_reset('43000000-0000-4000-8000-000000000003');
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
    perform public.aine_sync_commit(
      '41000000-0000-4000-8000-00000000000c',
      1, 0, '{"state":"anonymous"}'::jsonb, '[]'::jsonb
    );
    raise exception 'unauthenticated commit unexpectedly accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_AUTH_REQUIRED' then raise; end if;
  end;
  begin
    perform public.aine_sync_reset('43000000-0000-4000-8000-000000000004');
    raise exception 'unauthenticated reset unexpectedly accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_AUTH_REQUIRED' then raise; end if;
  end;
end
$$;

delete from auth.users
where id in (
  '00000000-0000-4000-8000-000000000021',
  '00000000-0000-4000-8000-000000000022',
  '00000000-0000-4000-8000-000000000023'
);

select 'tombstone ledger write RPC OK' as result;
