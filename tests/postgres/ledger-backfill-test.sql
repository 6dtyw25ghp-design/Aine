\set ON_ERROR_STOP on

-- TEST-ONLY legacy backfill rehearsal. This is deliberately not a production
-- migration: it exercises the required lock, snapshot-preservation and
-- provisioning semantics in the disposable PostgreSQL harness.

create or replace function public.harness_provision_ledger_head()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.aine_sync_heads (user_id, snapshot_exists)
  values (
    new.id,
    exists (select 1 from public.aine_data where user_id = new.id)
  )
  on conflict (user_id) do nothing;
  return new;
end
$$;

-- These accounts predate the ledger. One has an encrypted legacy snapshot;
-- the other has never uploaded one. The stale head simulates a partially
-- provisioned account that a safe backfill must reconcile.
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000061', 'backfill-snapshot@example.invalid'),
  ('00000000-0000-4000-8000-000000000062', 'backfill-empty@example.invalid');

insert into public.aine_data (user_id, data)
values (
  '00000000-0000-4000-8000-000000000061',
  '{
    "format":"aine-e2e-envelope",
    "version":7,
    "vault":{"salt":"00ff11","iv":"aabbcc","ct":"opaque-ciphertext=="},
    "metadata":{"unicode":"áé漢字","array":[null,true,17,{"x":"y"}]}
  }'::jsonb
);

insert into public.aine_sync_heads (user_id, snapshot_exists)
values ('00000000-0000-4000-8000-000000000061', false);

-- Install signup provisioning only after the legacy population exists.
create trigger harness_provision_ledger_head
after insert on auth.users
for each row execute function public.harness_provision_ledger_head();

-- The migration's critical section: prevent legacy snapshot writes/deletes
-- while the Auth population and aine_data presence are reconciled. The
-- SHARE ROW EXCLUSIVE lock conflicts with the ROW EXCLUSIVE lock acquired by
-- INSERT/UPDATE/DELETE, while remaining compatible with ordinary SELECTs.
begin;
lock table public.aine_data in share row exclusive mode;
lock table auth.users in share row exclusive mode;

insert into public.aine_sync_heads (user_id, snapshot_exists)
select u.id, (d.user_id is not null)
from auth.users as u
left join public.aine_data as d on d.user_id = u.id
on conflict (user_id) do update
set snapshot_exists = excluded.snapshot_exists,
    updated_at = clock_timestamp();

do $$
declare
  v_snapshot jsonb;
begin
  if (select snapshot_exists from public.aine_sync_heads
      where user_id = '00000000-0000-4000-8000-000000000061') is distinct from true then
    raise exception 'backfill did not reconcile an existing legacy snapshot';
  end if;
  if (select snapshot_exists from public.aine_sync_heads
      where user_id = '00000000-0000-4000-8000-000000000062') is distinct from false then
    raise exception 'backfill marked an account without a snapshot as populated';
  end if;

  select data into v_snapshot from public.aine_data
  where user_id = '00000000-0000-4000-8000-000000000061';
  if v_snapshot is distinct from '{
    "format":"aine-e2e-envelope",
    "version":7,
    "vault":{"salt":"00ff11","iv":"aabbcc","ct":"opaque-ciphertext=="},
    "metadata":{"unicode":"áé漢字","array":[null,true,17,{"x":"y"}]}
  }'::jsonb then
    raise exception 'backfill altered the opaque legacy snapshot';
  end if;

  if (select snapshot_version from public.aine_sync_heads
      where user_id = '00000000-0000-4000-8000-000000000061') <> 0
     or (select ledger_version from public.aine_sync_heads
      where user_id = '00000000-0000-4000-8000-000000000061') <> 0 then
    raise exception 'backfill must establish a baseline without inventing commits';
  end if;
end
$$;
commit;

-- Signup after the provisioning trigger is installed must create a head.
insert into auth.users (id, email)
values ('00000000-0000-4000-8000-000000000063', 'backfill-new-signup@example.invalid');

do $$
begin
  if not exists (
    select 1 from public.aine_sync_heads
    where user_id = '00000000-0000-4000-8000-000000000063'
      and snapshot_exists = false
      and ledger_version = 0
      and snapshot_version = 0
      and account_epoch = 1
  ) then
    raise exception 'new signup was not provisioned with an empty baseline';
  end if;
end
$$;

-- A failed backfill transaction must leave neither a partial head nor a
-- modified legacy snapshot.
insert into auth.users (id, email)
values ('00000000-0000-4000-8000-000000000064', 'backfill-rollback@example.invalid');
-- Remove the signup-created row to model an account that predates provisioning.
delete from public.aine_sync_heads
where user_id = '00000000-0000-4000-8000-000000000064';

do $$
begin
  begin
    insert into public.aine_sync_heads (user_id, snapshot_exists)
    select u.id, (d.user_id is not null)
    from auth.users as u
    left join public.aine_data as d on d.user_id = u.id
    where u.id = '00000000-0000-4000-8000-000000000064'
    on conflict (user_id) do update
    set snapshot_exists = excluded.snapshot_exists;
    raise exception using errcode = 'P0001', message = 'AINE_TEST_BACKFILL_ROLLBACK';
  exception when sqlstate 'P0001' then
    if sqlerrm <> 'AINE_TEST_BACKFILL_ROLLBACK' then raise; end if;
  end;

  if exists (select 1 from public.aine_sync_heads
      where user_id = '00000000-0000-4000-8000-000000000064') then
    raise exception 'failed backfill left a partial head behind';
  end if;
end
$$;

drop trigger harness_provision_ledger_head on auth.users;
drop function public.harness_provision_ledger_head();

delete from auth.users where id in (
  '00000000-0000-4000-8000-000000000061',
  '00000000-0000-4000-8000-000000000062',
  '00000000-0000-4000-8000-000000000063',
  '00000000-0000-4000-8000-000000000064'
);

select 'tombstone ledger legacy backfill fixture OK' as result;
