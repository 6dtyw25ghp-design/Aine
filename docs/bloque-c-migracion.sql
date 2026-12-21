-- Bloque C3 · endurecimiento de aine_data (APLICADO el 2026-12-21).
-- Adri dio el OK explícito; se ejecutó primero en Aine pruebas y
-- después en producción. La lectura anónima posterior contra
-- producción devolvió 401 / 42501. aine-v226 incorpora el mismo
-- endurecimiento a schema.sql; este archivo queda como registro.
-- Idempotente y en una transacción: no hay ventana sin políticas ni
-- trigger, y re-ejecutarla no rompe nada.
-- No toca el registro público ni los grants de authenticated.
--
-- Preflight (solo lectura, ejecutar antes y anotar el resultado):
--   select count(*) from public.aine_data
--    where jsonb_typeof(data) <> 'object';   -- debe dar 0; si no,
--    el CHECK de abajo aborta la transacción entera sin tocar nada.
--   select relrowsecurity, relforcerowsecurity from pg_class
--    where oid = 'public.aine_data'::regclass;
--   select has_table_privilege('anon', 'public.aine_data', 'select'),
--          has_table_privilege('authenticated',
--            'public.aine_data', 'select');
begin;

-- Si otra sesión retiene la tabla, fallar en 5 s en vez de quedarse
-- en cola bloqueando sincronizaciones detrás (el CHECK y el force
-- piden un lock breve; la tabla es una fila por persona).
set local lock_timeout = '5s';

-- Que ni el propietario de la tabla se salte RLS por accidente
-- (PostgREST no entra como propietario: defensa en profundidad).
-- service_role y el SQL Editor siguen pudiendo, como hasta ahora.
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

-- Verificación posterior (solo lectura):
--   relforcerowsecurity = true; anon sin privilegios de tabla;
--   authenticated conserva select/insert/update/delete;
--   existe la constraint aine_data_data_object;
--   y en la app: sincronizar (subir y bajar) sigue funcionando.
-- Rollback preparado en docs/bloque-c-migracion-rollback.sql.
