-- Disposable-Supabase provisioning for the ledger head.
-- Adapted from the backfill rehearsal in
-- tests/postgres/ledger-backfill-test.sql. Idempotent.
-- NOT a production migration: only run via the guarded bundle in a
-- throwaway project (see README.md in this directory).

create or replace function public.aine_provision_ledger_head()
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

revoke all on function public.aine_provision_ledger_head()
  from public, anon, authenticated;

drop trigger if exists aine_provision_ledger_head on auth.users;
create trigger aine_provision_ledger_head
after insert on auth.users
for each row execute function public.aine_provision_ledger_head();

-- Backfill accounts that predate the trigger. The SHARE ROW EXCLUSIVE
-- locks block legacy snapshot writes/deletes and signups while presence
-- is reconciled, without blocking ordinary reads. Snapshot payloads are
-- never read or modified; only snapshot_exists is reconciled, and the
-- baseline counters (ledger_version, snapshot_version, account_epoch)
-- are left untouched for already-provisioned accounts.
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
commit;
