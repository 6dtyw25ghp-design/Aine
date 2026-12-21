-- Áine · sincronización en la nube (Supabase)
-- Pega todo esto en SQL Editor de tu proyecto y pulsa Run.
-- Crea la tabla de datos y las reglas para que cada persona
-- solo pueda leer y escribir su propia fila.
-- Es idempotente: se puede volver a ejecutar sin romper nada.
-- Vive en la raíz del paquete (schema.sql), no en supabase/, para que
-- la subida plana desde el iPhone no dependa de carpetas.

create table if not exists public.aine_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- Tope de tamaño por fila: ~5 MiB de jsonb. El cliente mide antes de
-- subir y avisa en claro; esto es la red de seguridad en el servidor.
-- Si la tabla ya existía sin el CHECK, se añade sin tocar los datos.
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'aine_data_data_size'
      and conrelid = 'public.aine_data'::regclass
  ) then
    alter table public.aine_data
      add constraint aine_data_data_size
      check (pg_column_size(data) <= 5242880);
  end if;
end $$;

-- La fila es siempre un objeto JSON (el estado o el sobre cifrado),
-- nunca un array/escalar suelto (C3, aine-v226).
do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'aine_data_data_object'
      and conrelid = 'public.aine_data'::regclass
  ) then
    alter table public.aine_data
      add constraint aine_data_data_object
      check (jsonb_typeof(data) = 'object');
  end if;
end $$;

-- updated_at lo pone el servidor (v11 Fase 3.1), no el reloj de cada
-- aparato: así la marca que devuelve la subida es la base exacta del
-- siguiente PATCH condicional y un reloj adelantado no manda.
create or replace function public.aine_data_touch()
returns trigger
language plpgsql
set search_path = ''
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

alter table public.aine_data enable row level security;

-- C3 (aine-v226): ni el propietario se salta RLS por accidente y
-- anon/public no conservan privilegios de tabla por defecto. Las
-- políticas de abajo siguen siendo solo para authenticated.
alter table public.aine_data force row level security;

revoke all on table public.aine_data from public, anon;

drop policy if exists "aine_data_select_own" on public.aine_data;
create policy "aine_data_select_own"
  on public.aine_data
  for select
  to authenticated
  using (auth.uid() = user_id);

drop policy if exists "aine_data_insert_own" on public.aine_data;
create policy "aine_data_insert_own"
  on public.aine_data
  for insert
  to authenticated
  with check (auth.uid() = user_id);

drop policy if exists "aine_data_update_own" on public.aine_data;
create policy "aine_data_update_own"
  on public.aine_data
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "aine_data_delete_own" on public.aine_data;
create policy "aine_data_delete_own"
  on public.aine_data
  for delete
  to authenticated
  using (auth.uid() = user_id);

-- Permiso de tabla para usuarios con sesión (sin esto, PostgREST
-- devuelve 42501 «permission denied» aunque existan las políticas RLS).
grant select, insert, update, delete on public.aine_data to authenticated;

-- Recarga la caché de esquema de la API.
notify pgrst, 'reload schema';

-- Borrado de la cuenta desde la app (v12 Fase 1.4): borra SOLO la
-- cuenta de quien llama (auth.uid()); su fila de aine_data cae por el
-- ON DELETE CASCADE. security definer porque auth.users no es
-- accesible para el rol authenticated; search_path vacío y referencias
-- cualificadas para que no se pueda secuestrar con objetos propios.
create or replace function public.aine_delete_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Sin sesión';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.aine_delete_account() from public, anon;
grant execute on function public.aine_delete_account() to authenticated;

notify pgrst, 'reload schema';
