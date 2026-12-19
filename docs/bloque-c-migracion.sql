-- Bloque C3 · endurecimiento de aine_data (PROPUESTA, NO ejecutada).
-- Idempotente y en una transacción: no hay ventana sin políticas ni
-- trigger. No pegar en producción sin el OK explícito de Adri y sin
-- verificarla antes en Aine pruebas / tests/postgres.
-- No toca el registro público ni los grants de authenticated.
begin;

-- Que ni el propietario de la tabla se salte RLS por accidente
-- (PostgREST no entra como propietario: defensa en profundidad).
alter table public.aine_data force row level security;

-- Revoke explícito: hoy anon/public no tienen políticas y RLS les
-- deniega, pero que conste también en privilegios (Supabase concede
-- privilegios por defecto a anon en tablas nuevas).
revoke all on table public.aine_data from public, anon;

-- La fila es siempre un objeto JSON (el estado o el sobre cifrado),
-- nunca un array/escalar suelto.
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

-- search_path fijo también en el trigger (no es security definer,
-- pero que no dependa del search_path de quien escribe).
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

commit;

notify pgrst, 'reload schema';
