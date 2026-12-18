-- TEST-ONLY fixture for the Aine tombstone ledger.
-- Deliberately isolated from schema.sql and Supabase production.
-- Tables are owned by the migration/test administrator. Client roles receive no
-- direct table privileges; RPC fixtures are installed and tested separately in the disposable harness.

begin;

do $$
begin
  if to_regprocedure('extensions.digest(bytea,text)') is null then
    raise exception 'pgcrypto digest(bytea,text) is required in schema extensions';
  end if;
end
$$;

create table public.aine_sync_heads (
  user_id uuid primary key references auth.users(id) on delete cascade,
  ledger_version bigint not null default 0 check (ledger_version between 0 and 9007199254740991),
  snapshot_version bigint not null default 0 check (snapshot_version between 0 and 9007199254740991),
  snapshot_exists boolean not null default false,
  account_epoch bigint not null default 1 check (account_epoch between 1 and 9007199254740991),
  -- seq del último batch borrado por el reset que abrió el epoch
  -- actual (0 en el primero): seq no reinicia entre epochs y la
  -- lectura necesita la base para distinguir completo de hueco.
  epoch_base_seq bigint not null default 0
    check (epoch_base_seq between 0 and 9007199254740991
           and epoch_base_seq <= ledger_version),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.aine_tombstone_batches (
  user_id uuid not null references public.aine_sync_heads(user_id) on delete cascade,
  batch_id uuid not null,
  account_epoch bigint not null check (account_epoch between 1 and 9007199254740991),
  seq bigint not null check (seq between 1 and 9007199254740991),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, batch_id),
  unique (user_id, seq),
  check (jsonb_typeof(payload) <> 'null'),
  check (pg_column_size(payload) <= 262144),
  check (octet_length(payload::text) <= 262144)
);

create index aine_tombstone_batches_page_idx
  on public.aine_tombstone_batches (user_id, account_epoch, seq);

create table public.aine_sync_commit_receipts (
  user_id uuid not null references public.aine_sync_heads(user_id) on delete cascade,
  commit_id uuid not null,
  account_epoch bigint not null check (account_epoch between 1 and 9007199254740991),
  request_fingerprint bytea not null check (octet_length(request_fingerprint) = 32),
  result jsonb not null check (jsonb_typeof(result) = 'object'),
  committed_at timestamptz not null default now(),
  primary key (user_id, commit_id)
);

create index aine_sync_commit_receipts_epoch_idx
  on public.aine_sync_commit_receipts (user_id, account_epoch);

create table public.aine_sync_reset_receipts (
  user_id uuid not null references public.aine_sync_heads(user_id) on delete cascade,
  reset_id uuid not null,
  from_epoch bigint not null check (from_epoch >= 1),
  to_epoch bigint not null check (to_epoch > from_epoch and to_epoch <= 9007199254740991),
  ledger_version bigint not null default 0 check (ledger_version between 0 and 9007199254740991),
  reset_at timestamptz not null default now(),
  primary key (user_id, reset_id)
);

alter table public.aine_sync_heads enable row level security;
alter table public.aine_tombstone_batches enable row level security;
alter table public.aine_sync_commit_receipts enable row level security;
alter table public.aine_sync_reset_receipts enable row level security;

revoke all on table
  public.aine_sync_heads,
  public.aine_tombstone_batches,
  public.aine_sync_commit_receipts,
  public.aine_sync_reset_receipts
from public, anon, authenticated;

commit;
