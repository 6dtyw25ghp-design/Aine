\set ON_ERROR_STOP on

-- Verify execute grants before exercising the function through authenticated.
do $$
begin
  if not has_function_privilege(
    'authenticated',
    'public.aine_sync_read(bigint,bigint,bigint,integer)',
    'EXECUTE'
  ) then
    raise exception 'authenticated cannot execute aine_sync_read';
  end if;
  if has_function_privilege(
    'anon',
    'public.aine_sync_read(bigint,bigint,bigint,integer)',
    'EXECUTE'
  ) then
    raise exception 'anon unexpectedly can execute aine_sync_read';
  end if;
end
$$;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000011', 'read-a@example.invalid'),
  ('00000000-0000-4000-8000-000000000012', 'read-b@example.invalid'),
  ('00000000-0000-4000-8000-000000000013', 'read-c@example.invalid');

insert into public.aine_sync_heads
  (user_id, ledger_version, snapshot_version, snapshot_exists, account_epoch)
values
  ('00000000-0000-4000-8000-000000000011', 3, 1, true, 1),
  ('00000000-0000-4000-8000-000000000012', 1, 1, true, 1);

insert into public.aine_data (user_id, data)
values
  ('00000000-0000-4000-8000-000000000011', '{"owner":"A"}'),
  ('00000000-0000-4000-8000-000000000012', '{"owner":"B"}');

insert into public.aine_tombstone_batches
  (user_id, batch_id, account_epoch, seq, payload)
values
  ('00000000-0000-4000-8000-000000000011',
   '10000000-0000-4000-8000-000000000011', 1, 1, '{"item":"A1"}'),
  ('00000000-0000-4000-8000-000000000011',
   '10000000-0000-4000-8000-000000000012', 1, 2, '{"item":"A2"}'),
  ('00000000-0000-4000-8000-000000000011',
   '10000000-0000-4000-8000-000000000013', 1, 3, '{"item":"A3"}'),
  ('00000000-0000-4000-8000-000000000012',
   '10000000-0000-4000-8000-000000000014', 1, 1, '{"item":"B1"}');

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000011', false);

do $$
declare
  v_page jsonb;
begin
  v_page := public.aine_sync_read(null, 0, null, 2);
  if v_page #>> '{snapshot,data,owner}' <> 'A'
     or v_page->>'snapshot_exists' <> 'true'
     or jsonb_array_length(v_page->'batches') <> 2
     or v_page->>'next_after_seq' <> '2'
     or v_page->>'through_seq' <> '3'
     or v_page->>'has_more' <> 'true' then
    raise exception 'first page response is incorrect: %', v_page;
  end if;
  if exists (
    select 1
      from jsonb_array_elements(v_page->'batches') as item
     where item->'payload'->>'item' like 'B%'
  ) then
    raise exception 'user A received user B batch data';
  end if;

  v_page := public.aine_sync_read(1, 2, 3, 2);
  if v_page ? 'snapshot'
     or jsonb_array_length(v_page->'batches') <> 1
     or v_page #>> '{batches,0,payload,item}' <> 'A3'
     or v_page->>'next_after_seq' <> '3'
     or v_page->>'has_more' <> 'false' then
    raise exception 'second page response is incorrect: %', v_page;
  end if;
end
$$;
reset role;

-- Simulate the state left by a reset: snapshot absent, but snapshot_version
-- remains monotonic. The first page must report absence without treating it
-- as an invariant violation.
delete from public.aine_data
where user_id = '00000000-0000-4000-8000-000000000011';
delete from public.aine_tombstone_batches
where user_id = '00000000-0000-4000-8000-000000000011';
update public.aine_sync_heads
   set account_epoch = 2, snapshot_exists = false
 where user_id = '00000000-0000-4000-8000-000000000011';

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000011', false);

do $$
declare
  v_page jsonb;
begin
  v_page := public.aine_sync_read(2, 0, null, 10);
  if v_page->>'snapshot_exists' <> 'false'
     or v_page #>> '{snapshot,exists}' <> 'false'
     or v_page #>> '{snapshot,data}' <> 'null'
     or v_page->>'snapshot_version' <> '1' then
    raise exception 'post-reset absent snapshot response is incorrect: %', v_page;
  end if;

  begin
    perform public.aine_sync_read(1, 0, 3, 10);
    raise exception 'stale epoch cursor unexpectedly succeeded';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_EPOCH_CHANGED' then
      raise;
    end if;
  end;
end
$$;
reset role;

-- Missing auth subject and unprovisioned account have stable errors.
select set_config('request.jwt.claim.sub', '', false);
do $$
begin
  begin
    perform public.aine_sync_read(null, 0, null, 10);
    raise exception 'unauthenticated read unexpectedly succeeded';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_AUTH_REQUIRED' then raise; end if;
  end;
end
$$;

set role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-4000-8000-000000000013', false);
do $$
begin
  begin
    perform public.aine_sync_read(null, 0, null, 10);
    raise exception 'unprovisioned read unexpectedly succeeded';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_SYNC_NOT_PROVISIONED' then raise; end if;
  end;
end
$$;
reset role;

select 'aine_sync_read RPC fixture OK' as result;
