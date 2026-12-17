-- Teardown for the disposable Supabase bundle: removes every ledger
-- object and restores the plain legacy schema.sql behaviour.
-- Throwaway project only. Does not delete aine_data rows or Auth users;
-- delete the whole project afterwards for a clean slate.

drop trigger if exists aine_legacy_write_lock on public.aine_data;
drop trigger if exists aine_legacy_write_advance_head on public.aine_data;
drop trigger if exists aine_provision_ledger_head on auth.users;

drop function if exists public.aine_sync_read(bigint, bigint, bigint, integer);
drop function if exists public.aine_sync_commit(uuid, bigint, bigint, jsonb, jsonb);
drop function if exists public.aine_sync_reset(uuid, bigint);
drop function if exists public.aine_sync_capabilities();
drop function if exists public.aine_provision_ledger_head();
drop function if exists public.aine_legacy_write_lock();
drop function if exists public.aine_legacy_write_advance_head();
drop function if exists public.aine_legacy_touch_updated_at();

drop table if exists public.aine_sync_commit_receipts;
drop table if exists public.aine_sync_reset_receipts;
drop table if exists public.aine_tombstone_batches;
drop table if exists public.aine_sync_heads;

-- Restore the schema.sql updated_at trigger replaced by the bundle.
create or replace function public.aine_data_touch()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists aine_data_touch_updated_at on public.aine_data;
create trigger aine_data_touch_updated_at
  before insert or update on public.aine_data
  for each row execute function public.aine_data_touch();

notify pgrst, 'reload schema';
