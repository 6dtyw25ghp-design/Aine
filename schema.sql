-- Áine · esquema Supabase (Auth + PostgREST)
-- Ejecutar entero en SQL Editor del proyecto.

create table if not exists public.aine_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  constraint aine_data_size check (pg_column_size(data) <= 5242880)
);

create or replace function public.aine_touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists aine_data_touch on public.aine_data;
create trigger aine_data_touch
  before update on public.aine_data
  for each row execute function public.aine_touch_updated_at();

alter table public.aine_data enable row level security;

drop policy if exists "aine_select_own" on public.aine_data;
drop policy if exists "aine_insert_own" on public.aine_data;
drop policy if exists "aine_update_own" on public.aine_data;
drop policy if exists "aine_delete_own" on public.aine_data;

create policy "aine_select_own" on public.aine_data
  for select using (auth.uid() = user_id);
create policy "aine_insert_own" on public.aine_data
  for insert with check (auth.uid() = user_id);
create policy "aine_update_own" on public.aine_data
  for update using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
create policy "aine_delete_own" on public.aine_data
  for delete using (auth.uid() = user_id);

create or replace function public.aine_delete_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  delete from public.aine_data where user_id = uid;
  -- Requiere permiso sobre auth.users (rol service o configuración del proyecto).
  -- Si falla, borra el usuario desde el panel Auth → Users.
  delete from auth.users where id = uid;
end;
$$;

revoke all on function public.aine_delete_account() from public;
grant execute on function public.aine_delete_account() to authenticated;

-- Privilegios de tabla para los roles de la API (RLS sigue limitando por usuario)
grant select, insert, update, delete on public.aine_data to authenticated;
grant select, insert, update, delete on public.aine_data to anon;
