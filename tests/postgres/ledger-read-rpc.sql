-- TEST-ONLY implementation of the read RPC.
-- This is not a production migration and is not wired into the application.

create or replace function public.aine_sync_read(
  p_expected_account_epoch bigint default null,
  p_after_seq bigint default 0,
  p_through_seq bigint default null,
  p_limit integer default 100
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid;
  v_account_epoch bigint;
  v_ledger_version bigint;
  v_snapshot_version bigint;
  v_snapshot_exists boolean;
  v_snapshot_exists_actual boolean;
  v_snapshot_data jsonb;
  v_snapshot_updated_at timestamptz;
  v_snapshot jsonb;
  v_first_page boolean;
  v_through_seq bigint;
  v_batches jsonb;
  v_next_after_seq bigint;
  v_has_more boolean;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AINE_AUTH_REQUIRED';
  end if;

  if p_limit is null or p_limit < 1 or p_limit > 200
     or p_after_seq is null or p_after_seq < 0 then
    raise exception using errcode = 'P0001', message = 'AINE_INVALID_CURSOR';
  end if;

  select h.account_epoch, h.ledger_version, h.snapshot_version, h.snapshot_exists
    into v_account_epoch, v_ledger_version, v_snapshot_version, v_snapshot_exists
    from public.aine_sync_heads as h
   where h.user_id = v_user_id
   for share;

  if not found then
    raise exception using errcode = 'P0001', message = 'AINE_SYNC_NOT_PROVISIONED';
  end if;

  v_first_page := p_through_seq is null;
  if v_first_page then
    if p_after_seq <> 0 then
      raise exception using errcode = 'P0001', message = 'AINE_INVALID_CURSOR';
    end if;
    if p_expected_account_epoch is not null
       and p_expected_account_epoch <> v_account_epoch then
      raise exception using errcode = 'P0001', message = 'AINE_EPOCH_CHANGED';
    end if;
    v_through_seq := v_ledger_version;
  else
    if p_expected_account_epoch is null
       or p_through_seq < 0
       or p_after_seq > p_through_seq
       or p_through_seq > v_ledger_version then
      raise exception using errcode = 'P0001', message = 'AINE_INVALID_CURSOR';
    end if;
    if p_expected_account_epoch <> v_account_epoch then
      raise exception using errcode = 'P0001', message = 'AINE_EPOCH_CHANGED';
    end if;
    v_through_seq := p_through_seq;
  end if;

  if v_first_page then
    select d.data, d.updated_at
      into v_snapshot_data, v_snapshot_updated_at
      from public.aine_data as d
     where d.user_id = v_user_id;
    v_snapshot_exists_actual := found;

    if v_snapshot_exists is distinct from v_snapshot_exists_actual then
      raise exception using errcode = 'P0001', message = 'AINE_SYNC_INVARIANT_BROKEN';
    end if;

    v_snapshot := jsonb_build_object(
      'exists', v_snapshot_exists,
      'updated_at', v_snapshot_updated_at,
      'data', v_snapshot_data
    );
  end if;

  select
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'batch_id', page.batch_id,
          'seq', page.seq,
          'payload', page.payload
        ) order by page.seq
      ),
      '[]'::jsonb
    ),
    coalesce(max(page.seq), p_after_seq)
    into v_batches, v_next_after_seq
    from (
      select b.batch_id, b.seq, b.payload
        from public.aine_tombstone_batches as b
       where b.user_id = v_user_id
         and b.account_epoch = v_account_epoch
         and b.seq > p_after_seq
         and b.seq <= v_through_seq
       order by b.seq
       limit p_limit
    ) as page;

  select exists (
    select 1
      from public.aine_tombstone_batches as b
     where b.user_id = v_user_id
       and b.account_epoch = v_account_epoch
       and b.seq > v_next_after_seq
       and b.seq <= v_through_seq
  ) into v_has_more;

  if v_first_page then
    return jsonb_build_object(
      'ok', true,
      'account_epoch', v_account_epoch,
      'ledger_version', v_ledger_version,
      'snapshot_version', v_snapshot_version,
      'snapshot_exists', v_snapshot_exists,
      'through_seq', v_through_seq,
      'snapshot', v_snapshot,
      'batches', v_batches,
      'next_after_seq', v_next_after_seq,
      'has_more', v_has_more
    );
  end if;

  -- Later pages intentionally omit snapshot metadata. A commit may happen
  -- between HTTP requests without changing epoch; the fixed through_seq keeps
  -- the original snapshot/batch view coherent, while current head versions
  -- would misleadingly describe a newer snapshot.
  return jsonb_build_object(
    'ok', true,
    'account_epoch', v_account_epoch,
    'through_seq', v_through_seq,
    'batches', v_batches,
    'next_after_seq', v_next_after_seq,
    'has_more', v_has_more
  );
end;
$$;

revoke all on function public.aine_sync_read(bigint, bigint, bigint, integer)
  from public, anon;
grant execute on function public.aine_sync_read(bigint, bigint, bigint, integer)
  to authenticated;
