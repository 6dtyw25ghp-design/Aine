-- Isolated Supabase-compatible identity bootstrap for local PostgreSQL tests.
-- This is test-only scaffolding; it is not a production migration.

create role anon nologin;
create role authenticated nologin;
create role authenticator login noinherit password 'postgrest-test-password';
grant anon, authenticated to authenticator;

create schema if not exists auth;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
grant usage on schema public to anon, authenticated, authenticator;

create table auth.users (
  id uuid primary key,
  email text unique
);

create or replace function auth.uid()
returns uuid
language sql
stable
as $uid$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  )::uuid
$uid$;

grant usage on schema auth to anon, authenticated;
grant execute on function auth.uid() to anon, authenticated;
grant select on auth.users to authenticated;

-- Minimal test-only counterpart of the existing legacy snapshot table.
create table public.aine_data (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.aine_data enable row level security;
create policy aine_data_select_own on public.aine_data
  for select to authenticated using (auth.uid() = user_id);
create policy aine_data_insert_own on public.aine_data
  for insert to authenticated with check (auth.uid() = user_id);
create policy aine_data_update_own on public.aine_data
  for update to authenticated using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy aine_data_delete_own on public.aine_data
  for delete to authenticated using (auth.uid() = user_id);
grant select, insert, update, delete on public.aine_data to authenticated;
