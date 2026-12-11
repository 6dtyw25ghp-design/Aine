# Áine · Supabase (cuenta y sincronización)

Contrato entre Áine y su proyecto Supabase. La cuenta es **opcional**: sin
sesión, Áine es local como siempre (localStorage, clave `aine-data-v1`) y
nada sale del dispositivo. Con sesión, cada guardado sube con debounce y al
volver a la app se descarga si la nube es más nueva. El cliente vive en
`sync.js` (Auth + PostgREST por REST, sin SDK) y su pegamento con la
interfaz en `sync-ui.js`.

## La tabla: `public.aine_data`

Una fila por persona; el estado entero va en un único `jsonb` (no hay una
fila por movimiento ni por cuenta).

| Columna      | Tipo          | Notas                                             |
|--------------|---------------|---------------------------------------------------|
| `user_id`    | `uuid` PK     | FK a `auth.users(id)`, `on delete cascade`.       |
| `data`       | `jsonb`       | El estado completo de Áine (ver abajo).           |
| `updated_at` | `timestamptz` | Marca de la última subida; la pone el cliente.    |

Operaciones del cliente (`sync.js`), siempre con el JWT del usuario:

- **Leer**: `GET /rest/v1/aine_data?user_id=eq.<uid>&select=data,updated_at`
  — como mucho una fila; si no existe, la nube está vacía.
- **Subir**: `POST /rest/v1/aine_data?on_conflict=user_id` con
  `Prefer: resolution=merge-duplicates` (upsert sobre la PK) y cuerpo
  `{ user_id, data, updated_at }`.
- **Borrar la nube**: `DELETE /rest/v1/aine_data?user_id=eq.<uid>`.

### Qué guarda `data`

Exactamente el mismo objeto que Áine guarda en local bajo `aine-data-v1`:
el estado con `schemaVersion` (hoy `2`), `accounts`, `movements`, `bote`,
`shifts`, `recurring`, `scheduled`, `hora`, `categories` y `settings`.
No es el envoltorio de la copia exportada (`{ app, version, exportedAt,
data }`): en la nube va el estado pelado. Al descargar, el cliente lo pasa
por `importBackup` (misma validación y reconciliación que importar una
copia, incluida la migración de versiones antiguas y el rechazo de una
versión más nueva) y después por `assertInvariants`: si quedan problemas
graves, **no se sobrescribe lo local** y se muestra el error. Único
problema tolerado: un pago fijo apuntado fuera de su ciclo actual (el
movimiento existe y el dinero es real).

La contraseña no viaja en `data` ni se guarda en la tabla: la gestiona
Supabase Auth. En el dispositivo solo quedan la sesión
(`aine-supabase-session-v1`, con refresh token) y los metadatos de sync
(`aine-sync-meta-v1`: última subida/bajada, cambios pendientes).

## SQL completo

El mismo de `aine-supabase.sql` (fuera del paquete). Se pega entero en
**SQL Editor** del proyecto y se pulsa Run; es idempotente (se puede
volver a ejecutar sin romper nada).

```sql
-- Áine · sincronización en la nube (Supabase)
-- Pega todo esto en SQL Editor de tu proyecto y pulsa Run.
-- Crea la tabla de datos y las reglas para que cada persona
-- solo pueda leer y escribir su propia fila.

create table if not exists public.aine_data (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.aine_data enable row level security;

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
```

## RLS + grants: las dos capas (lección 42501)

Hacen falta **las dos cosas**, y no son intercambiables:

1. **Políticas RLS** (una por operación: select/insert/update/delete),
   todas `to authenticated` y con `auth.uid() = user_id` — en `using`
   (qué filas se ven/tocan) y en `with check` (qué filas se pueden
   escribir). Sin sesión no hay política que aplique: el rol anónimo no
   lee ni escribe nada.
2. **Grant de tabla** al rol `authenticated`
   (`grant select, insert, update, delete …`). Las políticas RLS filtran
   filas, pero no dan permiso sobre la tabla: sin el grant, PostgREST
   devuelve **42501 «permission denied»** aunque las políticas existan y
   sean correctas. Pasó de verdad (aine-v33): la tabla existía, la sync
   fallaba, y el error se clasificaba como «falta la tabla». Hoy Áine
   distingue el 42501 y avisa de que falta el permiso. Si la sync dice
   eso, la cura es volver a pegar el SQL de arriba (incluye el grant y la
   recarga de esquema con `notify pgrst`).

## Claves: publishable sí, `service_role` jamás

- En `sync.js` van la URL del proyecto y la clave **publishable**
  (`sb_publishable_…`). Es pública por diseño: identifica el proyecto,
  no autoriza nada por sí sola. La seguridad la ponen Auth (cada petición
  lleva el JWT del usuario) y las políticas RLS de arriba.
- La clave **`service_role`** (o `sb_secret_…`) salta RLS por completo:
  quien la tenga lee y escribe las filas de todo el mundo. **Nunca** va
  en el cliente, ni en este repo, ni en una captura. Áine no la necesita
  para nada; si alguna vez se filtra, hay que rotarla en el panel de
  Supabase.

## Auth: Site URL y Redirect URLs

En el panel de Supabase, **Authentication → URL Configuration**:

- **Site URL**: la URL pública de Áine (hoy,
  `https://6dtyw25ghp-design.github.io/Aine/`).
- **Redirect URLs**: la misma URL. Hace falta para los enlaces de los
  correos de confirmación y de recuperación de contraseña: el cliente
  pide la recuperación con `redirect_to` = origen + ruta de la página
  actual, y Supabase solo redirige a URLs permitidas; si la URL de Áine
  cambia (otro dominio o repo) y no se actualiza aquí, esos correos
  aterrizan en el sitio equivocado o fallan.

El alta puede exigir confirmar el correo antes de la primera sesión
(según la configuración de Auth del proyecto); Áine lo contempla y avisa
de mirar la bandeja de entrada.

## Conflictos y copia previa

La decisión subir/bajar/conflicto es pura (`decideSync` en `sync.js`) y
compara marcas de tiempo (`updated_at` de la nube contra la última
edición local y la última sincronización conocida):

- Sin nube y con datos locales → sube. Sin datos locales y con nube →
  baja (así se recupera todo en un aparato nuevo al entrar).
- Nube más nueva → baja. Local más nuevo o con cambios pendientes →
  sube. Sin conexión, los cambios quedan en cola y reintentan solos con
  espera creciente.
- **Conflicto** (ambos lados editaron desde la última sync, o no hay
  base común): gana el lado más nuevo, pero el perdedor **no se pisa en
  silencio**: antes de sobrescribir se guarda en la copia automática
  (`aine-auto-backup`, restaurable desde Ajustes) y se avisa con un
  toast. Si la copia automática no se puede guardar, no se sobrescribe
  nada.
- Otra cuenta en el mismo aparato: lo local no se da por suyo; manda la
  nube (con copia automática previa) y solo si está vacía se sube.
- Reloj adelantado en otro aparato: una marca futura no bloquea para
  siempre las ediciones de aquí; con cambios locales pendientes gana lo
  local, guardando lo de la nube en la copia automática.

## Borrar la nube ≠ borrar la cuenta

- **«Borrar mis datos de la nube»** (Ajustes) borra la fila de
  `aine_data` y cierra la sesión. Lo local queda intacto, la cuenta de
  Auth sigue existiendo, y si se vuelve a entrar, los datos locales se
  suben de nuevo.
- **Borrar la cuenta** no está implementado en el cliente (exigiría la
  clave `service_role`, que nunca va en la app). Se hace desde el panel
  de Supabase (Authentication → Users); al borrar el usuario, la FK con
  `on delete cascade` se lleva su fila de `aine_data` con él.

## Límites del plan gratuito

No constan en este repo ni se han verificado contra el panel: no se
afirma aquí ninguna cifra (tamaño de base de datos, usuarios activos,
pausa por inactividad…). El uso de Áine es mínimo —una fila `jsonb` por
persona y peticiones solo al guardar/abrir—, pero si la sync empieza a
fallar sin cambios de código, lo primero es mirar el estado y los
límites del proyecto en el panel de Supabase antes de tocar la app.
