-- TEST-ONLY first ledger RPC: consistent, paginated read.
-- SECURITY DEFINER is restricted to this function; identity always comes from auth.uid().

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
  v_head public.aine_sync_heads%rowtype;
  v_snapshot public.aine_data%rowtype;
  v_has_snapshot boolean;
  v_batches jsonb;
  v_last_seq bigint;
  v_has_more boolean;
  v_result jsonb;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception using errcode = 'P0001', message = 'AINE_AUTH_REQUIRED';
  end if;
  if p_limit is null or p_limit < 1 or p_limit > 200
     or p_after_seq is null or p_after_seq < 0
     or (p_through_seq is not null and (
       p_expected_account_epoch is null
       or p_through_seq < 0 or p_after_seq > p_through_seq
     )) then
    raise exception using errcode = 'P0001', message = 'AINE_INVALID_CURSOR';
  end if;

  select h.* into v_head
  from public.aine_sync_heads as h
  where h.user_id = v_user_id
  for share;

  if not found then
    raise exception using errcode = 'P0001', message = 'AINE_SYNC_NOT_PROVISIONED';
  end if;

  if p_expected_account_epoch is not null
     and p_expected_account_epoch <> v_head.account_epoch then
    raise exception using errcode = 'P0001', message = 'AINE_EPOCH_CHANGED';
  end if;

  if p_after_seq > v_head.ledger_version
     or (p_through_seq is not null and p_through_seq > v_head.ledger_version) then
    raise exception using errcode = 'P0001', message = 'AINE_INVALID_CURSOR';
  end if;

  if p_through_seq is null then
    select d.* into v_snapshot
    from public.aine_data as d
    where d.user_id = v_user_id;

    v_has_snapshot := found;
    if v_head.snapshot_exists is distinct from v_has_snapshot then
      raise exception using errcode = 'P0001', message = 'AINE_SYNC_INVARIANT_BROKEN';
    end if;
  end if;

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'batch_id', page.batch_id,
        'seq', page.seq,
        'payload', page.payload
      ) order by page.seq
    ),
    '[]'::jsonb
  ), max(page.seq)
  into v_batches, v_last_seq
  from (
    select b.batch_id, b.seq, b.payload
    from public.aine_tombstone_batches as b
    where b.user_id = v_user_id
      and b.account_epoch = v_head.account_epoch
      and b.seq > p_after_seq
      and b.seq <= coalesce(p_through_seq, v_head.ledger_version)
    order by b.seq
    limit p_limit
  ) as page;

  if v_last_seq is null then
    -- Epoch vacío tras reset: el cursor ya está en la base, no en 0;
    -- si no, la lectura completa parecería incompleta al cliente.
    v_last_seq := greatest(p_after_seq, v_head.epoch_base_seq);
  end if;

  select exists (
    select 1
    from public.aine_tombstone_batches as b
    where b.user_id = v_user_id
      and b.account_epoch = v_head.account_epoch
      and b.seq > v_last_seq
      and b.seq <= coalesce(p_through_seq, v_head.ledger_version)
  ) into v_has_more;

  if p_through_seq is null then
    v_result := jsonb_build_object(
      'ok', true,
      'account_epoch', v_head.account_epoch,
      'ledger_version', v_head.ledger_version,
      'snapshot_version', v_head.snapshot_version,
      'snapshot_exists', v_has_snapshot,
      'through_seq', v_head.ledger_version,
      'epoch_base_seq', v_head.epoch_base_seq,
      'snapshot', jsonb_build_object(
        'exists', v_has_snapshot,
        'updated_at', case when v_has_snapshot then to_jsonb(v_snapshot.updated_at) else 'null'::jsonb end,
        'data', case when v_has_snapshot then v_snapshot.data else 'null'::jsonb end
      ),
      'batches', v_batches,
      'next_after_seq', v_last_seq,
      'has_more', v_has_more
    );
  else
    v_result := jsonb_build_object(
      'ok', true,
      'account_epoch', v_head.account_epoch,
      'through_seq', p_through_seq,
      'batches', v_batches,
      'next_after_seq', v_last_seq,
      'has_more', v_has_more
    );
  end if;

  return v_result;
end;
$$;

revoke all on function public.aine_sync_read(bigint, bigint, bigint, integer) from public, anon;
grant execute on function public.aine_sync_read(bigint, bigint, bigint, integer) to authenticated;
