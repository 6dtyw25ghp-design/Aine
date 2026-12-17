\set ON_ERROR_STOP on

do $$
declare
  v_digest bytea;
begin
  v_digest := extensions.digest(convert_to('aine-ledger-fixture', 'UTF8'), 'sha256');
  if octet_length(v_digest) <> 32 then
    raise exception 'pgcrypto SHA-256 returned an unexpected length';
  end if;
end
$$;

do $$
declare
  v_table text;
  v_oid regclass;
begin
  foreach v_table in array array[
    'public.aine_sync_heads',
    'public.aine_tombstone_batches',
    'public.aine_sync_commit_receipts',
    'public.aine_sync_reset_receipts'
  ] loop
    v_oid := to_regclass(v_table);
    if v_oid is null then
      raise exception 'missing ledger table: %', v_table;
    end if;
    if not (select relrowsecurity from pg_class where oid = v_oid) then
      raise exception 'RLS is not enabled on %', v_table;
    end if;
    if exists (select 1 from pg_policies where schemaname = 'public' and tablename = split_part(v_table, '.', 2)) then
      raise exception 'unexpected client policy on %', v_table;
    end if;
    if has_table_privilege('anon', v_oid, 'SELECT')
       or has_table_privilege('anon', v_oid, 'INSERT')
       or has_table_privilege('anon', v_oid, 'UPDATE')
       or has_table_privilege('anon', v_oid, 'DELETE')
       or has_table_privilege('authenticated', v_oid, 'SELECT')
       or has_table_privilege('authenticated', v_oid, 'INSERT')
       or has_table_privilege('authenticated', v_oid, 'UPDATE')
       or has_table_privilege('authenticated', v_oid, 'DELETE') then
      raise exception 'client role has direct table privileges on %', v_table;
    end if;
  end loop;
end
$$;

set role authenticated;
do $$
begin
  begin
    perform 1 from public.aine_sync_heads;
    raise exception 'authenticated unexpectedly read aine_sync_heads';
  exception when insufficient_privilege then
    null;
  end;
end
$$;
reset role;

insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-000000000001', 'ledger-a@example.invalid');

insert into public.aine_sync_heads (user_id)
values ('00000000-0000-4000-8000-000000000001');

do $$
begin
  if (select snapshot_exists from public.aine_sync_heads
      where user_id = '00000000-0000-4000-8000-000000000001') is distinct from false then
    raise exception 'new head must start without a snapshot';
  end if;
end
$$;

insert into public.aine_tombstone_batches
  (user_id, batch_id, account_epoch, seq, payload)
values
  ('00000000-0000-4000-8000-000000000001',
   '10000000-0000-4000-8000-000000000001', 1, 1, '{"ciphertext":"test"}');

insert into public.aine_sync_commit_receipts
  (user_id, commit_id, account_epoch, request_fingerprint, result)
values
  ('00000000-0000-4000-8000-000000000001',
   '20000000-0000-4000-8000-000000000001', 1,
   extensions.digest(convert_to('commit', 'UTF8'), 'sha256'),
   '{"ok":true,"snapshot_version":1}');

insert into public.aine_sync_reset_receipts
  (user_id, reset_id, from_epoch, to_epoch)
values
  ('00000000-0000-4000-8000-000000000001',
   '30000000-0000-4000-8000-000000000001', 1, 2);

do $$
begin
  begin
    insert into public.aine_tombstone_batches
      (user_id, batch_id, account_epoch, seq, payload)
    values
      ('00000000-0000-4000-8000-000000000001',
       '10000000-0000-4000-8000-000000000002', 1, 2,
       to_jsonb(repeat('x', 262145)));
    raise exception 'oversized batch unexpectedly inserted';
  exception when check_violation then
    null;
  end;
end
$$;

delete from auth.users
where id = '00000000-0000-4000-8000-000000000001';

do $$
begin
  if exists (select 1 from public.aine_sync_heads) or
     exists (select 1 from public.aine_tombstone_batches) or
     exists (select 1 from public.aine_sync_commit_receipts) or
     exists (select 1 from public.aine_sync_reset_receipts) then
    raise exception 'Auth deletion did not cascade through the ledger';
  end if;
end
$$;

select 'tombstone ledger schema fixture OK' as result;
