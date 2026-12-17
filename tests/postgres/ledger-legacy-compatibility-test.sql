\set ON_ERROR_STOP on

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000091', 'legacy-compat@example.invalid'),
  ('00000000-0000-4000-8000-000000000092', 'legacy-unprovisioned@example.invalid');
insert into public.aine_sync_heads (user_id)
values ('00000000-0000-4000-8000-000000000091');

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000091',false);

do $$
declare
  v_version bigint;
  v_exists boolean;
  v_result jsonb;
begin
  insert into public.aine_data (user_id, data)
  values ('00000000-0000-4000-8000-000000000091', '{"source":"legacy-insert"}');
  v_result := public.aine_sync_read(null, 0, null, 1);
  v_version := (v_result->>'snapshot_version')::bigint;
  v_exists := (v_result->>'snapshot_exists')::boolean;
  if v_version <> 1 or not v_exists then
    raise exception 'legacy INSERT did not advance head exactly once: %, %', v_version, v_exists;
  end if;

  update public.aine_data set data = '{"source":"legacy-update"}'
  where user_id = auth.uid();
  v_result := public.aine_sync_read(null, 0, null, 1);
  v_version := (v_result->>'snapshot_version')::bigint;
  v_exists := (v_result->>'snapshot_exists')::boolean;
  if v_version <> 2 or not v_exists then
    raise exception 'legacy UPDATE did not advance head exactly once: %, %', v_version, v_exists;
  end if;

  delete from public.aine_data where user_id = auth.uid();
  v_result := public.aine_sync_read(null, 0, null, 1);
  v_version := (v_result->>'snapshot_version')::bigint;
  v_exists := (v_result->>'snapshot_exists')::boolean;
  if v_version <> 3 or v_exists then
    raise exception 'legacy DELETE did not advance head exactly once: %, %', v_version, v_exists;
  end if;

  -- Ledger INSERT also fires the compatibility trigger; the RPC must not
  -- increment snapshot_version a second time.
  v_result := public.aine_sync_commit(
    '61000000-0000-4000-8000-000000000091',
    1, 3, '{"source":"ledger-commit"}', '[]'::jsonb
  );
  if v_result->>'snapshot_version' <> '4' or v_result->>'replayed' <> 'false' then
    raise exception 'ledger commit double-counted or missed snapshot version: %', v_result;
  end if;
  v_result := public.aine_sync_read(null, 0, null, 1);
  v_version := (v_result->>'snapshot_version')::bigint;
  v_exists := (v_result->>'snapshot_exists')::boolean;
  if v_version <> 4 or not v_exists then
    raise exception 'head after ledger commit mismatch: %, %', v_version, v_exists;
  end if;

  -- Reset DELETE also advances once through the same trigger.
  v_result := public.aine_sync_reset(
    '62000000-0000-4000-8000-000000000091', 1
  );
  v_result := public.aine_sync_read(null, 0, null, 1);
  v_version := (v_result->>'snapshot_version')::bigint;
  v_exists := (v_result->>'snapshot_exists')::boolean;
  if v_version <> 5 or v_exists or v_result->>'account_epoch' <> '2' then
    raise exception 'reset compatibility accounting mismatch: %, %, %', v_version, v_exists, v_result;
  end if;
end
$$;

-- An unprovisioned account must fail closed; the legacy row must roll back.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000092',false);
do $$
begin
  begin
    insert into public.aine_data (user_id, data)
    values (auth.uid(), '{"source":"must-rollback"}');
    raise exception using errcode = 'P0001', message = 'TEST_EXPECTED_PROVISIONING_FAILURE';
  exception when sqlstate 'P0001' then
    if sqlerrm not in ('AINE_SYNC_NOT_PROVISIONED','TEST_EXPECTED_PROVISIONING_FAILURE') then
      raise;
    end if;
    if sqlerrm = 'TEST_EXPECTED_PROVISIONING_FAILURE' then
      raise exception 'unprovisioned legacy write unexpectedly succeeded';
    end if;
  end;
  if exists (select 1 from public.aine_data where user_id = auth.uid()) then
    raise exception 'unprovisioned legacy write left a partial row';
  end if;
end
$$;

reset role;
select 'legacy compatibility trigger accounting passed' as result;

-- Legacy writes after a ledger commit with batches: the snapshot moves
-- and the CAS version advances, but tombstone batches stay. A snapshot
-- deleted by a legacy client therefore does NOT mean an empty account;
-- the future reconciliation coordinator must merge, not assume emptiness.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000095', 'legacy-after-batches@example.invalid'),
  ('00000000-0000-4000-8000-000000000096', 'missing-trigger@example.invalid');
insert into public.aine_sync_heads (user_id) values
  ('00000000-0000-4000-8000-000000000095'),
  ('00000000-0000-4000-8000-000000000096');

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000095',false);
do $$
declare
  v_result jsonb;
begin
  v_result := public.aine_sync_commit(
    '63000000-0000-4000-8000-000000000095',
    1, 0, '{"source":"ledger-with-batch"}',
    '[{"batch_id":"64000000-0000-4000-8000-000000000095","payload":[]}]'::jsonb
  );
  if v_result->>'snapshot_version' <> '1' or v_result->>'ledger_version' <> '1' then
    raise exception 'commit with batch accounting mismatch: %', v_result;
  end if;

  update public.aine_data set data = '{"source":"legacy-after-batches"}'
  where user_id = auth.uid();
  v_result := public.aine_sync_read(null, 0, null, 10);
  if v_result->>'snapshot_version' <> '2'
     or v_result#>>'{snapshot,data,source}' <> 'legacy-after-batches'
     or jsonb_array_length(v_result->'batches') <> 1
     or v_result->>'ledger_version' <> '1' then
    raise exception 'legacy UPDATE after batches mismatch: %', v_result;
  end if;

  delete from public.aine_data where user_id = auth.uid();
  v_result := public.aine_sync_read(null, 0, null, 10);
  if v_result->>'snapshot_version' <> '3'
     or v_result->>'snapshot_exists' <> 'false'
     or jsonb_array_length(v_result->'batches') <> 1
     or v_result->>'ledger_version' <> '1' then
    raise exception 'legacy DELETE after batches must keep batches: %', v_result;
  end if;

  -- Reset with no snapshot: epoch advances, snapshot_version does not.
  v_result := public.aine_sync_reset(
    '65000000-0000-4000-8000-000000000095', 1
  );
  v_result := public.aine_sync_read(null, 0, null, 10);
  if v_result->>'account_epoch' <> '2'
     or v_result->>'snapshot_version' <> '3'
     or v_result->>'snapshot_exists' <> 'false'
     or jsonb_array_length(v_result->'batches') <> 0 then
    raise exception 'reset without snapshot accounting mismatch: %', v_result;
  end if;

  -- Characterization of the coexistence limit: the epoch does not fence
  -- legacy clients. A late legacy INSERT resurrects a snapshot inside
  -- the new epoch; stale ledger commits must conflict, never overwrite.
  insert into public.aine_data (user_id, data)
  values (auth.uid(), '{"source":"legacy-after-reset"}');
  v_result := public.aine_sync_read(null, 0, null, 10);
  if v_result->>'account_epoch' <> '2'
     or v_result->>'snapshot_version' <> '4'
     or v_result#>>'{snapshot,data,source}' <> 'legacy-after-reset' then
    raise exception 'legacy INSERT after reset characterization mismatch: %', v_result;
  end if;

  begin
    perform public.aine_sync_commit(
      '66000000-0000-4000-8000-000000000095',
      1, 3, '{"source":"stale-epoch"}', '[]'::jsonb
    );
    raise exception 'TEST_EXPECTED_EPOCH_CHANGED';
  exception when sqlstate 'P0001' then
    if sqlerrm not in ('AINE_EPOCH_CHANGED','TEST_EXPECTED_EPOCH_CHANGED') then raise; end if;
    if sqlerrm = 'TEST_EXPECTED_EPOCH_CHANGED' then
      raise exception 'stale-epoch commit unexpectedly succeeded';
    end if;
  end;

  begin
    perform public.aine_sync_commit(
      '67000000-0000-4000-8000-000000000095',
      2, 3, '{"source":"stale-version"}', '[]'::jsonb
    );
    raise exception 'TEST_EXPECTED_SNAPSHOT_CONFLICT';
  exception when sqlstate 'P0001' then
    if sqlerrm not in ('AINE_SNAPSHOT_CONFLICT','TEST_EXPECTED_SNAPSHOT_CONFLICT') then raise; end if;
    if sqlerrm = 'TEST_EXPECTED_SNAPSHOT_CONFLICT' then
      raise exception 'stale-version commit unexpectedly succeeded';
    end if;
  end;

  v_result := public.aine_sync_read(null, 0, null, 10);
  if v_result->>'snapshot_version' <> '4'
     or v_result#>>'{snapshot,data,source}' <> 'legacy-after-reset' then
    raise exception 'stale commits overwrote the resurrected legacy snapshot: %', v_result;
  end if;
end
$$;
select 'legacy after batches and after reset characterization passed' as result;

-- Fail closed without the compatibility trigger: commit and reset must
-- raise AINE_SYNC_INVARIANT_BROKEN and publish nothing (no snapshot
-- change, no batches, no receipts), instead of reporting a false
-- snapshot_version. Retrying the same commit_id after restoring the
-- trigger must succeed as a brand-new commit, proving the rollback.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000096',false);
insert into public.aine_data (user_id, data)
values (auth.uid(), '{"source":"before-missing-trigger"}');
reset role;
drop trigger aine_legacy_write_advance_head on public.aine_data;
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000096',false);
do $$
declare
  v_result jsonb;
begin
  begin
    perform public.aine_sync_commit(
      '68000000-0000-4000-8000-000000000096',
      1, 1, '{"source":"must-not-publish"}',
      '[{"batch_id":"69000000-0000-4000-8000-000000000096","payload":[]}]'::jsonb
    );
    raise exception 'TEST_EXPECTED_INVARIANT_BROKEN';
  exception when sqlstate 'P0001' then
    if sqlerrm not in ('AINE_SYNC_INVARIANT_BROKEN','TEST_EXPECTED_INVARIANT_BROKEN') then raise; end if;
    if sqlerrm = 'TEST_EXPECTED_INVARIANT_BROKEN' then
      raise exception 'commit without compatibility trigger unexpectedly succeeded';
    end if;
  end;

  begin
    perform public.aine_sync_reset(
      '6a000000-0000-4000-8000-000000000096', 1
    );
    raise exception 'TEST_EXPECTED_INVARIANT_BROKEN';
  exception when sqlstate 'P0001' then
    if sqlerrm not in ('AINE_SYNC_INVARIANT_BROKEN','TEST_EXPECTED_INVARIANT_BROKEN') then raise; end if;
    if sqlerrm = 'TEST_EXPECTED_INVARIANT_BROKEN' then
      raise exception 'reset without compatibility trigger unexpectedly succeeded';
    end if;
  end;

  v_result := public.aine_sync_read(null, 0, null, 10);
  if v_result->>'account_epoch' <> '1'
     or v_result->>'snapshot_version' <> '1'
     or v_result->>'ledger_version' <> '0'
     or v_result#>>'{snapshot,data,source}' <> 'before-missing-trigger'
     or jsonb_array_length(v_result->'batches') <> 0 then
    raise exception 'missing-trigger failures left partial state: %', v_result;
  end if;
end
$$;
reset role;
create trigger aine_legacy_write_advance_head
after insert or update or delete on public.aine_data
for each row execute function public.aine_legacy_write_advance_head();

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000096',false);
do $$
declare
  v_result jsonb;
begin
  v_result := public.aine_sync_commit(
    '68000000-0000-4000-8000-000000000096',
    1, 1, '{"source":"after-trigger-restored"}',
    '[{"batch_id":"69000000-0000-4000-8000-000000000096","payload":[]}]'::jsonb
  );
  if v_result->>'replayed' <> 'false'
     or v_result->>'snapshot_version' <> '2'
     or v_result->>'ledger_version' <> '1' then
    raise exception 'retry after restoring trigger was not a fresh commit: %', v_result;
  end if;

  v_result := public.aine_sync_reset(
    '6a000000-0000-4000-8000-000000000096', 1
  );
  v_result := public.aine_sync_read(null, 0, null, 10);
  if v_result->>'account_epoch' <> '2'
     or v_result->>'snapshot_version' <> '3'
     or v_result->>'snapshot_exists' <> 'false' then
    raise exception 'reset after restoring trigger mismatch: %', v_result;
  end if;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);
select 'missing compatibility trigger fail-closed passed' as result;

-- Legacy UPSERT (INSERT ... ON CONFLICT DO UPDATE, e.g. PostgREST
-- resolution=merge-duplicates): each branch must advance the head
-- exactly once, and the no-op branches must not advance it at all.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000097', 'legacy-upsert@example.invalid'),
  ('00000000-0000-4000-8000-000000000098', 'repeated-reset@example.invalid');
insert into public.aine_sync_heads (user_id) values
  ('00000000-0000-4000-8000-000000000097'),
  ('00000000-0000-4000-8000-000000000098');

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000097',false);
do $$
declare
  v_result jsonb;
begin
  -- INSERT branch of the upsert.
  insert into public.aine_data (user_id, data)
  values (auth.uid(), '{"source":"upsert-insert"}')
  on conflict (user_id) do update set data = excluded.data;
  v_result := public.aine_sync_read(null, 0, null, 1);
  if v_result->>'snapshot_version' <> '1'
     or v_result#>>'{snapshot,data,source}' <> 'upsert-insert' then
    raise exception 'legacy UPSERT insert branch mismatch: %', v_result;
  end if;

  -- UPDATE branch of the upsert: exactly one advance, not two
  -- (the speculative INSERT must not fire the AFTER ROW trigger).
  insert into public.aine_data (user_id, data)
  values (auth.uid(), '{"source":"upsert-update"}')
  on conflict (user_id) do update set data = excluded.data;
  v_result := public.aine_sync_read(null, 0, null, 1);
  if v_result->>'snapshot_version' <> '2'
     or v_result#>>'{snapshot,data,source}' <> 'upsert-update' then
    raise exception 'legacy UPSERT update branch mismatch: %', v_result;
  end if;

  -- DO NOTHING on conflict writes no row: no advance, data untouched.
  insert into public.aine_data (user_id, data)
  values (auth.uid(), '{"source":"upsert-ignored"}')
  on conflict (user_id) do nothing;
  v_result := public.aine_sync_read(null, 0, null, 1);
  if v_result->>'snapshot_version' <> '2'
     or v_result#>>'{snapshot,data,source}' <> 'upsert-update' then
    raise exception 'legacy UPSERT do-nothing must not advance: %', v_result;
  end if;

  -- DO UPDATE ... WHERE false also writes no row: no advance.
  insert into public.aine_data (user_id, data)
  values (auth.uid(), '{"source":"upsert-skipped"}')
  on conflict (user_id) do update set data = excluded.data where false;
  v_result := public.aine_sync_read(null, 0, null, 1);
  if v_result->>'snapshot_version' <> '2'
     or v_result#>>'{snapshot,data,source}' <> 'upsert-update' then
    raise exception 'legacy UPSERT where-false must not advance: %', v_result;
  end if;
end
$$;
select 'legacy upsert branch accounting passed' as result;

-- Repeated resets: each new reset advances the epoch even with no
-- snapshot to delete, snapshot_version only moves when a snapshot is
-- actually deleted, replaying a reset_id is idempotent, and a commit
-- from an old epoch fails even when its snapshot_version still matches.
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000098',false);
do $$
declare
  v_result jsonb;
begin
  insert into public.aine_data (user_id, data)
  values (auth.uid(), '{"source":"before-resets"}');

  v_result := public.aine_sync_reset(
    '6b000000-0000-4000-8000-000000000098', 1
  );
  if v_result->>'account_epoch' <> '2' or v_result->>'replayed' <> 'false' then
    raise exception 'first reset mismatch: %', v_result;
  end if;

  -- Second reset, no snapshot left: epoch 2 -> 3, version stays 2
  -- (1 legacy insert + 1 reset delete).
  v_result := public.aine_sync_reset(
    '6c000000-0000-4000-8000-000000000098', 2
  );
  if v_result->>'account_epoch' <> '3' or v_result->>'replayed' <> 'false' then
    raise exception 'repeated reset mismatch: %', v_result;
  end if;
  v_result := public.aine_sync_read(null, 0, null, 1);
  if v_result->>'account_epoch' <> '3'
     or v_result->>'snapshot_version' <> '2'
     or v_result->>'snapshot_exists' <> 'false' then
    raise exception 'repeated reset accounting mismatch: %', v_result;
  end if;

  -- Replaying the same reset_id returns the original result and
  -- does not advance the epoch again.
  v_result := public.aine_sync_reset(
    '6c000000-0000-4000-8000-000000000098', 2
  );
  if v_result->>'account_epoch' <> '3' or v_result->>'replayed' <> 'true' then
    raise exception 'reset replay mismatch: %', v_result;
  end if;
  v_result := public.aine_sync_read(null, 0, null, 1);
  if v_result->>'account_epoch' <> '3' or v_result->>'snapshot_version' <> '2' then
    raise exception 'reset replay mutated the head: %', v_result;
  end if;

  -- A different reset queued for an old epoch must not clear epoch 3.
  begin
    perform public.aine_sync_reset(
      '6d000000-0000-4000-8000-000000000098', 2
    );
    raise exception 'TEST_EXPECTED_EPOCH_CHANGED';
  exception when sqlstate 'P0001' then
    if sqlerrm not in ('AINE_EPOCH_CHANGED','TEST_EXPECTED_EPOCH_CHANGED') then raise; end if;
    if sqlerrm = 'TEST_EXPECTED_EPOCH_CHANGED' then
      raise exception 'stale-epoch reset unexpectedly succeeded';
    end if;
  end;

  -- A commit from epoch 2 fails on the epoch fence alone: its
  -- expected snapshot_version (2) still matches the head.
  begin
    perform public.aine_sync_commit(
      '6e000000-0000-4000-8000-000000000098',
      2, 2, '{"source":"old-epoch-matching-version"}', '[]'::jsonb
    );
    raise exception 'TEST_EXPECTED_EPOCH_CHANGED';
  exception when sqlstate 'P0001' then
    if sqlerrm not in ('AINE_EPOCH_CHANGED','TEST_EXPECTED_EPOCH_CHANGED') then raise; end if;
    if sqlerrm = 'TEST_EXPECTED_EPOCH_CHANGED' then
      raise exception 'old-epoch commit with matching version unexpectedly succeeded';
    end if;
  end;

  -- The current epoch can still commit on the unchanged version.
  v_result := public.aine_sync_commit(
    '6f000000-0000-4000-8000-000000000098',
    3, 2, '{"source":"after-repeated-resets"}', '[]'::jsonb
  );
  if v_result->>'snapshot_version' <> '3' or v_result->>'replayed' <> 'false' then
    raise exception 'commit after repeated resets mismatch: %', v_result;
  end if;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);
select 'repeated reset epoch fencing passed' as result;
