-- Post-install assertions for the disposable Supabase bundle.
-- Raises (and therefore fails the SQL Editor run) on the first problem.
-- Read-only: safe to re-run at any time in the throwaway project.

do $aine_verify$
declare
  v_count integer;
begin
  -- pgcrypto digest must be reachable exactly where the RPCs look.
  if to_regprocedure('extensions.digest(bytea,text)') is null then
    raise exception 'AINE_VERIFY: extensions.digest(bytea,text) missing (enable pgcrypto in extensions schema)';
  end if;

  -- RLS enabled on the legacy table and every ledger table.
  select count(*) into v_count
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in ('aine_data', 'aine_sync_heads', 'aine_tombstone_batches',
                      'aine_sync_commit_receipts', 'aine_sync_reset_receipts')
    and c.relrowsecurity;
  if v_count <> 5 then
    raise exception 'AINE_VERIFY: RLS not enabled on all 5 tables (found %)', v_count;
  end if;

  -- Legacy table: exactly the four own-row policies for authenticated.
  select count(*) into v_count
  from pg_policies
  where schemaname = 'public' and tablename = 'aine_data'
    and 'authenticated' = any (roles);
  if v_count <> 4 then
    raise exception 'AINE_VERIFY: expected 4 aine_data policies, found %', v_count;
  end if;

  -- No direct client access to ledger tables (RPC-only boundary).
  if has_table_privilege('anon', 'public.aine_sync_heads', 'select,insert,update,delete')
     or has_table_privilege('authenticated', 'public.aine_sync_heads', 'select,insert,update,delete')
     or has_table_privilege('authenticated', 'public.aine_tombstone_batches', 'select,insert,update,delete')
     or has_table_privilege('authenticated', 'public.aine_sync_commit_receipts', 'select,insert,update,delete')
     or has_table_privilege('authenticated', 'public.aine_sync_reset_receipts', 'select,insert,update,delete') then
    raise exception 'AINE_VERIFY: client roles must have no direct ledger table privileges';
  end if;

  -- Legacy direct access still granted (coexistence phase).
  if not has_table_privilege('authenticated', 'public.aine_data', 'select,insert,update,delete') then
    raise exception 'AINE_VERIFY: authenticated lost legacy aine_data privileges';
  end if;
  if has_table_privilege('anon', 'public.aine_data', 'select,insert,update,delete') then
    raise exception 'AINE_VERIFY: anon must have no aine_data privileges';
  end if;

  -- RPCs: SECURITY DEFINER, empty search_path, authenticated-only execute.
  select count(*) into v_count
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public'
    and p.proname in ('aine_sync_read', 'aine_sync_commit', 'aine_sync_reset',
                      'aine_sync_capabilities', 'aine_delete_account',
                      'aine_provision_ledger_head', 'aine_legacy_write_advance_head')
    and p.prosecdef
    and coalesce(array_to_string(p.proconfig, ','), '') like '%search_path=%';
  if v_count <> 7 then
    raise exception 'AINE_VERIFY: expected 7 SECURITY DEFINER functions with pinned search_path, found %', v_count;
  end if;

  if has_function_privilege('anon', 'public.aine_sync_commit(uuid,bigint,bigint,jsonb,jsonb)', 'execute')
     or has_function_privilege('anon', 'public.aine_sync_read(bigint,bigint,bigint,integer)', 'execute')
     or has_function_privilege('anon', 'public.aine_sync_reset(uuid,bigint)', 'execute')
     or has_function_privilege('anon', 'public.aine_sync_capabilities()', 'execute') then
    raise exception 'AINE_VERIFY: anon must not execute ledger RPCs';
  end if;
  if not has_function_privilege('authenticated', 'public.aine_sync_commit(uuid,bigint,bigint,jsonb,jsonb)', 'execute')
     or not has_function_privilege('authenticated', 'public.aine_sync_read(bigint,bigint,bigint,integer)', 'execute') then
    raise exception 'AINE_VERIFY: authenticated must execute ledger RPCs';
  end if;

  -- Triggers: legacy lock + advance + provisioning.
  select count(*) into v_count
  from pg_trigger
  where not tgisinternal
    and tgname in ('aine_legacy_write_lock', 'aine_legacy_write_advance_head',
                   'aine_provision_ledger_head');
  if v_count <> 3 then
    raise exception 'AINE_VERIFY: expected 3 ledger triggers, found %', v_count;
  end if;

  -- epoch_base_seq must exist: without it post-reset reads cannot
  -- tell a complete empty epoch from a missing-batches gap.
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'aine_sync_heads'
      and column_name = 'epoch_base_seq'
  ) then
    raise exception 'AINE_VERIFY: aine_sync_heads.epoch_base_seq missing';
  end if;

  -- Every Auth user has exactly one head, and snapshot_exists is honest.
  if exists (
    select 1 from auth.users u
    left join public.aine_sync_heads h on h.user_id = u.id
    where h.user_id is null
  ) then
    raise exception 'AINE_VERIFY: an auth user has no ledger head';
  end if;
  if exists (
    select 1 from public.aine_sync_heads h
    where h.snapshot_exists is distinct from
          exists (select 1 from public.aine_data d where d.user_id = h.user_id)
  ) then
    raise exception 'AINE_VERIFY: snapshot_exists disagrees with aine_data';
  end if;

  raise notice 'AINE_VERIFY: disposable ledger install OK';
end
$aine_verify$;
