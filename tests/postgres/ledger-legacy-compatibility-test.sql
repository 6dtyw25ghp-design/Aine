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
