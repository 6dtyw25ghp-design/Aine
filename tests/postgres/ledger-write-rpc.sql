-- TEST-ONLY write RPCs for the Aine tombstone ledger.
-- These functions are installed only in the disposable PostgreSQL harness.
-- They are not production migrations and are not connected to the client.

create or replace function public.aine_sync_commit(
  p_commit_id uuid,
  p_expected_account_epoch bigint,
  p_expected_snapshot_version bigint,
  p_snapshot jsonb,
  p_batches jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_head public.aine_sync_heads%rowtype;
  v_receipt public.aine_sync_commit_receipts%rowtype;
  v_item jsonb;
  v_batch_id uuid;
  v_existing_epoch bigint;
  v_existing_payload jsonb;
  v_actual_snapshot_exists boolean;
  v_batch_count integer;
  v_batch_total_bytes bigint;
  v_request jsonb;
  v_fingerprint bytea;
  v_next_ledger bigint;
  v_head_after public.aine_sync_heads%rowtype;
  v_updated_at timestamptz;
  v_inserted_ids jsonb := '[]'::jsonb;
  v_result jsonb;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AINE_AUTH_REQUIRED';
  end if;

  if p_commit_id is null
     or p_expected_account_epoch is null or p_expected_account_epoch < 1
     or p_expected_snapshot_version is null or p_expected_snapshot_version < 0 then
    raise exception using errcode = 'P0001', message = 'AINE_INVALID_COMMIT';
  end if;
  if p_snapshot is null or jsonb_typeof(p_snapshot) is distinct from 'object' then
    raise exception using errcode = 'P0001', message = 'AINE_INVALID_SNAPSHOT';
  end if;
  if p_batches is null or jsonb_typeof(p_batches) is distinct from 'array' then
    raise exception using errcode = 'P0001', message = 'AINE_INVALID_BATCHES';
  end if;

  v_batch_count := jsonb_array_length(p_batches);
  if v_batch_count > 100 then
    raise exception using errcode = 'P0001', message = 'AINE_PAYLOAD_TOO_LARGE';
  end if;
  if octet_length(p_snapshot::text) > 5242880 then
    raise exception using errcode = 'P0001', message = 'AINE_PAYLOAD_TOO_LARGE';
  end if;

  select coalesce(sum(octet_length((e.value->'payload')::text)), 0)
    into v_batch_total_bytes
  from jsonb_array_elements(p_batches) as e(value);
  if v_batch_total_bytes > 2097152 then
    raise exception using errcode = 'P0001', message = 'AINE_PAYLOAD_TOO_LARGE';
  end if;

  for v_item in
    select e.value from jsonb_array_elements(p_batches) as e(value)
  loop
    if jsonb_typeof(v_item) is distinct from 'object' then
      raise exception using errcode = 'P0001', message = 'AINE_INVALID_BATCHES';
    end if;
    if (select count(*) from jsonb_object_keys(v_item)) <> 2
       or not (v_item ? 'batch_id')
       or not (v_item ? 'payload') then
      raise exception using errcode = 'P0001', message = 'AINE_INVALID_BATCHES';
    end if;
    if jsonb_typeof(v_item->'batch_id') is distinct from 'string'
       or (v_item->>'batch_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       or v_item->'payload' is null
       or jsonb_typeof(v_item->'payload') not in ('object', 'array') then
      raise exception using errcode = 'P0001', message = 'AINE_INVALID_BATCHES';
    end if;
    if octet_length((v_item->'payload')::text) > 262144 then
      raise exception using errcode = 'P0001', message = 'AINE_PAYLOAD_TOO_LARGE';
    end if;
  end loop;

  if exists (
    select 1
    from (
      select (e.value->>'batch_id')::uuid as batch_id, count(*) as n
      from jsonb_array_elements(p_batches) as e(value)
      group by (e.value->>'batch_id')::uuid
      having count(*) > 1
    ) as duplicates
  ) then
    raise exception using errcode = 'P0001', message = 'AINE_INVALID_BATCHES';
  end if;

  v_request := jsonb_build_object(
    'contract_version', 1,
    'expected_account_epoch', p_expected_account_epoch,
    'expected_snapshot_version', p_expected_snapshot_version,
    'snapshot', p_snapshot,
    'batches', p_batches
  );
  if octet_length(v_request::text) > 8388608 then
    raise exception using errcode = 'P0001', message = 'AINE_PAYLOAD_TOO_LARGE';
  end if;
  v_fingerprint := extensions.digest(convert_to(v_request::text, 'UTF8'), 'sha256');

  -- Serialize legacy REST writes and ledger mutations before any row lock.
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 741852963));

  -- Every mutation locks the head after the per-account advisory lock.
  select h.* into v_head
  from public.aine_sync_heads as h
  where h.user_id = v_user_id
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'AINE_SYNC_NOT_PROVISIONED';
  end if;

  -- Check the durable receipt before epoch/version CAS so a lost response can replay.
  select r.* into v_receipt
  from public.aine_sync_commit_receipts as r
  where r.user_id = v_user_id and r.commit_id = p_commit_id;
  if found then
    if v_receipt.request_fingerprint is distinct from v_fingerprint then
      raise exception using errcode = 'P0001', message = 'AINE_COMMIT_ID_REUSED';
    end if;
    return v_receipt.result || jsonb_build_object('replayed', true);
  end if;

  if p_expected_account_epoch <> v_head.account_epoch then
    raise exception using errcode = 'P0001', message = 'AINE_EPOCH_CHANGED';
  end if;
  if p_expected_snapshot_version <> v_head.snapshot_version then
    raise exception using errcode = 'P0001', message = 'AINE_SNAPSHOT_CONFLICT';
  end if;

  select exists (
    select 1 from public.aine_data as d where d.user_id = v_user_id
  ) into v_actual_snapshot_exists;
  if v_head.snapshot_exists is distinct from v_actual_snapshot_exists then
    raise exception using errcode = 'P0001', message = 'AINE_SYNC_INVARIANT_BROKEN';
  end if;

  if v_head.snapshot_version = 9007199254740991::bigint
     or v_batch_count::bigint > 9007199254740991::bigint - v_head.ledger_version then
    raise exception using errcode = 'P0001', message = 'AINE_COUNTER_OVERFLOW';
  end if;

  v_next_ledger := v_head.ledger_version;
  for v_item in
    select e.value from jsonb_array_elements(p_batches) with ordinality as e(value, ord)
    order by e.ord
  loop
    v_batch_id := (v_item->>'batch_id')::uuid;
    select b.account_epoch, b.payload
      into v_existing_epoch, v_existing_payload
    from public.aine_tombstone_batches as b
    where b.user_id = v_user_id and b.batch_id = v_batch_id;
    if found then
      if v_existing_epoch <> v_head.account_epoch
         or v_existing_payload is distinct from v_item->'payload' then
        raise exception using errcode = 'P0001', message = 'AINE_BATCH_ID_REUSED';
      end if;
      raise exception using errcode = 'P0001', message = 'AINE_BATCH_ALREADY_COMMITTED';
    end if;

    v_next_ledger := v_next_ledger + 1;
    insert into public.aine_tombstone_batches
      (user_id, batch_id, account_epoch, seq, payload)
    values
      (v_user_id, v_batch_id, v_head.account_epoch, v_next_ledger, v_item->'payload');
    v_inserted_ids := v_inserted_ids || jsonb_build_array(v_batch_id);
  end loop;

  if v_actual_snapshot_exists then
    update public.aine_data as d
    set data = p_snapshot, updated_at = clock_timestamp()
    where d.user_id = v_user_id
    returning d.updated_at into v_updated_at;
  else
    insert into public.aine_data (user_id, data, updated_at)
    values (v_user_id, p_snapshot, clock_timestamp())
    returning updated_at into v_updated_at;
  end if;

  -- Fail closed if the compatibility trigger is missing or disabled:
  -- the snapshot write above must have advanced snapshot_version exactly
  -- once. Raising here rolls back the snapshot, batches and any receipt,
  -- so a commit never reports a version the head does not actually hold.
  select h.* into v_head_after
  from public.aine_sync_heads as h
  where h.user_id = v_user_id;
  if not found
     or v_head_after.snapshot_version <> v_head.snapshot_version + 1
     or v_head_after.snapshot_exists is distinct from true then
    raise exception using errcode = 'P0001', message = 'AINE_SYNC_INVARIANT_BROKEN';
  end if;

  update public.aine_sync_heads as h
  set ledger_version = v_next_ledger,
      snapshot_exists = true,
      updated_at = clock_timestamp()
  where h.user_id = v_user_id;

  v_result := jsonb_build_object(
    'ok', true,
    'commit_id', p_commit_id,
    'account_epoch', v_head.account_epoch,
    'ledger_version', v_next_ledger,
    'snapshot_version', v_head.snapshot_version + 1,
    'snapshot_updated_at', v_updated_at,
    'inserted_batch_ids', v_inserted_ids
  );

  insert into public.aine_sync_commit_receipts
    (user_id, commit_id, account_epoch, request_fingerprint, result)
  values
    (v_user_id, p_commit_id, v_head.account_epoch, v_fingerprint, v_result);

  return v_result || jsonb_build_object('replayed', false);
end;
$$;

create or replace function public.aine_sync_reset(
  p_reset_id uuid,
  p_expected_account_epoch bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_head public.aine_sync_heads%rowtype;
  v_receipt public.aine_sync_reset_receipts%rowtype;
  v_head_after public.aine_sync_heads%rowtype;
  v_snapshot_existed boolean;
  v_previous_epoch bigint;
  v_next_epoch bigint;
  v_result jsonb;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AINE_AUTH_REQUIRED';
  end if;
  if p_reset_id is null or p_expected_account_epoch is null
     or p_expected_account_epoch < 1 then
    raise exception using errcode = 'P0001', message = 'AINE_INVALID_RESET';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 741852963));

  select h.* into v_head
  from public.aine_sync_heads as h
  where h.user_id = v_user_id
  for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'AINE_SYNC_NOT_PROVISIONED';
  end if;

  -- Reset receipts survive later resets; an old retry returns its original result.
  select r.* into v_receipt
  from public.aine_sync_reset_receipts as r
  where r.user_id = v_user_id and r.reset_id = p_reset_id;
  if found then
    -- A reset ID names one epoch transition. Reusing it for another
    -- epoch is not a replay: returning the old receipt would report
    -- ok without resetting the current epoch. Fail closed, as commit
    -- does with AINE_COMMIT_ID_REUSED.
    if v_receipt.from_epoch <> p_expected_account_epoch then
      raise exception using errcode = 'P0001', message = 'AINE_RESET_ID_REUSED';
    end if;
    return jsonb_build_object(
      'ok', true,
      'reset_id', p_reset_id,
      'previous_account_epoch', v_receipt.from_epoch,
      'account_epoch', v_receipt.to_epoch,
      'ledger_version', v_receipt.ledger_version,
      'replayed', true
    );
  end if;

  -- A delayed reset must never clear a newer account epoch. Check only
  -- after receipt lookup so a lost-response retry remains idempotent.
  if p_expected_account_epoch <> v_head.account_epoch then
    raise exception using errcode = 'P0001', message = 'AINE_EPOCH_CHANGED';
  end if;
  if v_head.account_epoch = 9007199254740991::bigint then
    raise exception using errcode = 'P0001', message = 'AINE_COUNTER_OVERFLOW';
  end if;

  v_previous_epoch := v_head.account_epoch;
  v_next_epoch := v_previous_epoch + 1;

  select exists (
    select 1 from public.aine_data as d where d.user_id = v_user_id
  ) into v_snapshot_existed;
  if v_head.snapshot_exists is distinct from v_snapshot_existed then
    raise exception using errcode = 'P0001', message = 'AINE_SYNC_INVARIANT_BROKEN';
  end if;

  delete from public.aine_data as d where d.user_id = v_user_id;
  delete from public.aine_tombstone_batches as b where b.user_id = v_user_id;
  delete from public.aine_sync_commit_receipts as r where r.user_id = v_user_id;

  -- Fail closed if the compatibility trigger is missing or disabled:
  -- deleting an existing snapshot must have advanced snapshot_version
  -- exactly once (and cleared snapshot_exists). With no snapshot there
  -- is nothing to advance and the epoch increment below is the fence.
  -- Raising here rolls back the deletes, so a reset never half-applies.
  select h.* into v_head_after
  from public.aine_sync_heads as h
  where h.user_id = v_user_id;
  if not found
     or v_head_after.snapshot_version
          <> v_head.snapshot_version + (case when v_snapshot_existed then 1 else 0 end)
     or v_head_after.snapshot_exists is distinct from false then
    raise exception using errcode = 'P0001', message = 'AINE_SYNC_INVARIANT_BROKEN';
  end if;

  update public.aine_sync_heads as h
  set account_epoch = v_next_epoch,
      epoch_base_seq = v_head.ledger_version,
      snapshot_exists = false,
      updated_at = clock_timestamp()
  where h.user_id = v_user_id;

  v_result := jsonb_build_object(
    'ok', true,
    'reset_id', p_reset_id,
    'previous_account_epoch', v_previous_epoch,
    'account_epoch', v_next_epoch,
    'ledger_version', v_head.ledger_version
  );

  insert into public.aine_sync_reset_receipts
    (user_id, reset_id, from_epoch, to_epoch, ledger_version)
  values
    (v_user_id, p_reset_id, v_previous_epoch, v_next_epoch, v_head.ledger_version);

  return v_result || jsonb_build_object('replayed', false);
end;
$$;

create or replace function public.aine_sync_capabilities()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_epoch bigint;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AINE_AUTH_REQUIRED';
  end if;

  select h.account_epoch into v_epoch
  from public.aine_sync_heads as h
  where h.user_id = v_user_id;

  if not found then
    return jsonb_build_object(
      'protocol', 1,
      'provisioned', false,
      'account_epoch', null
    );
  end if;

  return jsonb_build_object(
    'protocol', 1,
    'provisioned', true,
    'account_epoch', v_epoch
  );
end;
$$;

revoke all on function public.aine_sync_commit(uuid, bigint, bigint, jsonb, jsonb) from public, anon;
grant execute on function public.aine_sync_commit(uuid, bigint, bigint, jsonb, jsonb) to authenticated;
revoke all on function public.aine_sync_reset(uuid, bigint) from public, anon;
grant execute on function public.aine_sync_reset(uuid, bigint) to authenticated;
revoke all on function public.aine_sync_capabilities() from public, anon;
grant execute on function public.aine_sync_capabilities() to authenticated;
