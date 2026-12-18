-- TEST-ONLY legacy-write compatibility triggers.
-- These fixtures serialize PostgREST writes with ledger RPCs. Never deploy this file directly.

create or replace function public.aine_legacy_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $body$
begin
  new.updated_at := clock_timestamp();
  return new;
end;
$body$;

drop trigger if exists aine_data_touch_updated_at on public.aine_data;
create trigger aine_data_touch_updated_at
before insert or update on public.aine_data
for each row execute function public.aine_legacy_touch_updated_at();

create or replace function public.aine_legacy_write_lock()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_user_id uuid;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    -- Cascaded deletes from auth.users run inside RI triggers. The account
    -- and its head are being removed together, so no per-account CAS remains.
    if pg_trigger_depth() > 1 then return null; end if;
    raise exception using errcode = 'P0001', message = 'AINE_AUTH_REQUIRED';
  end if;
  -- BEFORE STATEMENT runs before PostgreSQL locks target rows.
  perform pg_advisory_xact_lock(hashtextextended(v_user_id::text, 741852963));
  return null;
end;
$$;

create or replace function public.aine_legacy_write_advance_head()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_auth_user uuid;
  v_exists boolean;
begin
  v_auth_user := auth.uid();
  if tg_op = 'DELETE' then
    v_user_id := old.user_id;
  else
    v_user_id := new.user_id;
  end if;

  -- The FK cascade from deleting auth.users also removes the head; do not
  -- try to version a snapshot whose owning account is already disappearing.
  if not exists (select 1 from auth.users as u where u.id = v_user_id) then
    if tg_op = 'DELETE' then return old; end if;
    return new;
  end if;
  if v_auth_user is null or v_user_id is distinct from v_auth_user
     or (tg_op = 'UPDATE' and old.user_id is distinct from new.user_id) then
    raise exception using errcode = 'P0001', message = 'AINE_AUTH_REQUIRED';
  end if;

  update public.aine_sync_heads as h
  set snapshot_version = h.snapshot_version + 1,
      snapshot_exists = (tg_op <> 'DELETE'),
      updated_at = clock_timestamp()
  where h.user_id = v_user_id
    and h.snapshot_version < 9007199254740991::bigint;

  if not found then
    select exists (
      select 1 from public.aine_sync_heads as h where h.user_id = v_user_id
    ) into v_exists;
    if not v_exists then
      raise exception using errcode = 'P0001', message = 'AINE_SYNC_NOT_PROVISIONED';
    end if;
    raise exception using errcode = 'P0001', message = 'AINE_COUNTER_OVERFLOW';
  end if;

  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

drop trigger if exists aine_legacy_write_lock on public.aine_data;
create trigger aine_legacy_write_lock
before insert or update or delete on public.aine_data
for each statement execute function public.aine_legacy_write_lock();

drop trigger if exists aine_legacy_write_advance_head on public.aine_data;
create trigger aine_legacy_write_advance_head
after insert or update or delete on public.aine_data
for each row execute function public.aine_legacy_write_advance_head();

revoke all on function public.aine_legacy_write_lock() from public, anon;
revoke all on function public.aine_legacy_write_advance_head() from public, anon, authenticated;
