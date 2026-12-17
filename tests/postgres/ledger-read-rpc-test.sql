\set ON_ERROR_STOP on

-- The authenticated caller reads only its own provisioned ledger.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000011', 'read-a@example.invalid'),
  ('00000000-0000-4000-8000-000000000012', 'read-b@example.invalid'),
  ('00000000-0000-4000-8000-000000000013', 'read-c@example.invalid'),
  ('00000000-0000-4000-8000-000000000014', 'read-unprovisioned@example.invalid');

insert into public.aine_sync_heads (user_id, ledger_version, snapshot_version, snapshot_exists, account_epoch)
values
  ('00000000-0000-4000-8000-000000000011', 2, 4, true, 3),
  ('00000000-0000-4000-8000-000000000012', 0, 0, false, 1),
  ('00000000-0000-4000-8000-000000000013', 0, 8, false, 4);

insert into public.aine_data (user_id, data)
values ('00000000-0000-4000-8000-000000000011', '{"state":"encrypted"}');

insert into public.aine_tombstone_batches (user_id, batch_id, account_epoch, seq, payload)
values
 ('00000000-0000-4000-8000-000000000011','11000000-0000-4000-8000-000000000001',3,1,'{"t":1}'),
 ('00000000-0000-4000-8000-000000000011','11000000-0000-4000-8000-000000000002',3,2,'{"t":2}');

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000011',false);
do $$
declare
  v jsonb;
begin
  v := public.aine_sync_read(null,0,null,1);
  if v->>'account_epoch' <> '3'
     or v->>'snapshot_version' <> '4'
     or v#>>'{snapshot,data,state}' <> 'encrypted'
     or jsonb_array_length(v->'batches') <> 1
     or v->>'through_seq' <> '2'
     or v->>'has_more' <> 'true' then
    raise exception 'first page response mismatch: %', v;
  end if;

  v := public.aine_sync_read(3,1,2,1);
  if v ? 'snapshot' or jsonb_array_length(v->'batches') <> 1
     or v#>>'{batches,0,seq}' <> '2'
     or v->>'has_more' <> 'false' then
    raise exception 'continuation page response mismatch: %', v;
  end if;

  begin
    perform public.aine_sync_read(null,1,2,1);
    raise exception 'continuation page without expected epoch was accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_INVALID_CURSOR' then raise; end if;
  end;

  v := public.aine_sync_read(3,0,null,10);
  if v->>'snapshot_exists' <> 'true' then
    raise exception 'snapshot existence not returned';
  end if;

  begin
    perform public.aine_sync_read(2,0,null,10);
    raise exception 'stale epoch was accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_EPOCH_CHANGED' then raise; end if;
  end;

  begin
    perform public.aine_sync_read(3,3,null,10);
    raise exception 'after_seq beyond head was accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_INVALID_CURSOR' then raise; end if;
  end;

  begin
    perform public.aine_sync_read(3,0,3,10);
    raise exception 'through_seq beyond head was accepted';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_INVALID_CURSOR' then raise; end if;
  end;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);

set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000012',false);
do $$
declare
  v jsonb;
begin
  v := public.aine_sync_read(null,0,null,100);
  if v->>'snapshot_exists' <> 'false'
     or v#>>'{snapshot,exists}' <> 'false'
     or jsonb_array_length(v->'batches') <> 0 then
    raise exception 'empty provisioned account response mismatch: %', v;
  end if;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);

-- A user without provisioning cannot read another user's data.
-- Reset fence: the monotonic snapshot counter survives while the current snapshot is absent.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000013',false);
do $$
declare v jsonb;
begin
  v := public.aine_sync_read(4,0,null,100);
  if v->>'snapshot_version' <> '8' or v->>'snapshot_exists' <> 'false' then
    raise exception 'post-reset monotonic snapshot metadata mismatch: %', v;
  end if;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);

-- A valid Auth user without a head must receive the stable provisioning error.
set role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000014',false);
do $$
begin
  begin
    perform public.aine_sync_read(null,0,null,100);
    raise exception 'unprovisioned user unexpectedly read ledger';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_SYNC_NOT_PROVISIONED' then raise; end if;
  end;
end
$$;
reset role;
select set_config('request.jwt.claim.sub','',false);

delete from auth.users
where id in ('00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000013','00000000-0000-4000-8000-000000000014');

select 'tombstone ledger read RPC OK' as result;
