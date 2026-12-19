# Fase 7 · Propuesta SQL (NO aplicada a producción)

Auditoría en lectura de `schema.sql`. Lo esencial está bien: RLS
activado, políticas `auth.uid() = user_id` solo para `authenticated`,
grant mínimo, `updated_at` fijado por trigger del servidor, CHECK de
tamaño (5 MiB) y `aine_delete_account()` `security definer` con
`search_path = ''` y revoke a `public, anon`.

Esto es una **propuesta** para que Adri la revise; no se ha ejecutado
en Supabase ni se toca producción, el registro público (abierto por
su decisión) ni los grants actuales en aine-v199. Si algún día se
aplica, que sea pegando el SQL en el SQL Editor como siempre y
comprobando después que sincronizar sigue funcionando.

Mejoras propuestas, todas idempotentes:

```sql
-- 1) Que ni el propietario de la tabla se salte RLS por accidente
--    (PostgREST no entra como propietario, es defensa en profundidad).
alter table public.aine_data force row level security;

-- 2) Revoke explícito: hoy anon/public no tienen políticas y RLS les
--    deniega, pero que conste también en privilegios.
revoke all on table public.aine_data from public, anon;

-- 3) La fila es siempre un objeto JSON (el estado o el sobre cifrado),
--    nunca un array/escalar suelto.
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

-- 4) search_path fijo también en el trigger (no es security definer,
--    pero que no dependa del search_path de quien escribe).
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
```

Y, al re-ejecutar `schema.sql` entero, envolverlo en
`begin; … commit;` para que no exista ni un instante sin políticas o
sin trigger entre el `drop` y el `create` (hoy ese instante deniega
lecturas y dejaría pasar un `updated_at` de cliente en una escritura
justo en ese momento; es una ventana de milisegundos al pegar el SQL,
no un agujero permanente).
