# Áine · Supabase (cuenta y sincronización)

Contrato entre Áine y su proyecto Supabase. La cuenta es **opcional**: sin
cuenta, Áine es local como siempre (localStorage, clave `aine-data-v1`) y
los datos no salen del aparato. Con cuenta, cada guardado sube con debounce
y al volver a la app se descarga si la nube es más nueva.


## Estado de transición del ledger (2026-12-17)

Este documento describe el protocolo REST que está activo hoy: `sync-ui.js` sigue usando `fetchCloud()`/`pushCloud()` contra `public.aine_data`. `sync.js` contiene un adaptador de bajo nivel para las RPC del ledger, pero la interfaz todavía no lo invoca.

Las tablas y RPC del ledger existen únicamente como fixtures de prueba en `tests/postgres/`. No están en `schema.sql`, no hay migración de producción y no se han aplicado en Supabase. **No copies los fixtures del ledger al SQL Editor ni revoques los permisos REST actuales**: el harness reproduce que una escritura legacy directa puede cambiar `aine_data` sin incrementar `snapshot_version`, permitiendo que un commit ledger posterior la sobrescriba. El harness ya prueba PostgREST local con JWT, cambio de rol, `auth.uid()` y RPC por HTTP; eso no sustituye la validación del proyecto Supabase gestionado (GoTrue, propietarios `SECURITY DEFINER`, roles, extensiones y políticas reales). El corte exige además compatibilidad y coordinación de todos los clientes y autorización explícita. Hasta entonces, el protocolo activo sigue siendo el descrito abajo.

**Por defecto sin cifrado de extremo a extremo**: los datos van en claro al
proyecto y quien administra el proyecto puede leerlos desde el panel; las
demás cuentas no pueden ver los ajenos (RLS). Desde la v11 Fase 3 se puede
activar el cifrado opcional (ver «Cifrado de extremo a extremo»). El cliente vive en `sync.js` (Auth + PostgREST por REST,
sin SDK) y su pegamento con la interfaz en `sync-ui.js`.

## La tabla: `public.aine_data`

Una fila por persona; el estado entero va en un único `jsonb` (no hay una
fila por movimiento ni por cuenta).

| Columna      | Tipo          | Notas                                             |
|--------------|---------------|---------------------------------------------------|
| `user_id`    | `uuid` PK     | FK a `auth.users(id)`, `on delete cascade`.       |
| `data`       | `jsonb`       | El estado completo de Áine (ver abajo).           |
| `updated_at` | `timestamptz` | Marca de la última subida; la pone el servidor (trigger). |

Operaciones del cliente (`sync.js`), siempre con el JWT del usuario:

- **Leer**: `GET /rest/v1/aine_data?user_id=eq.<uid>&select=data,updated_at`
  — como mucho una fila; si no existe, la nube está vacía.
- **Subir con fila existente**: `PATCH /rest/v1/aine_data?user_id=eq.<uid>&updated_at=eq.<marca leída>`
  con `Prefer: return=representation` y cuerpo `{ data }` (sin
  `updated_at`: lo fija el trigger `aine_data_touch_updated_at`, y el
  cliente usa la marca devuelta como base exacta de la siguiente
  subida). La
  condición sobre la marca leída hace la escritura atómica frente a otro
  aparato: si la fila cambió entre la lectura y la escritura, el PATCH no
  toca ninguna fila y el cliente redecide (nunca pisa en silencio).
- **Subir sin fila** (no había fila al leer): `POST /rest/v1/aine_data` con
  `Prefer: return=representation` y cuerpo `{ user_id, data }`, un
  insert pelado: si otro aparato creó la fila entretanto, la PK devuelve
  409 y también se redecide.
- **Borrar la nube**: `DELETE /rest/v1/aine_data?user_id=eq.<uid>`.

Antes de subir, el cliente compara el hash canónico del estado local con
el de lo leído en la nube (`stateHash` en `sync.js`, claves ordenadas
porque `jsonb` las reordena): si el contenido es el mismo, no se resube el
estado entero. También mide el tamaño (`stateBytes`) y se niega a subir
por encima de 5 MiB, el mismo tope que impone el CHECK de `schema.sql`.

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

El mismo de `schema.sql`, en la raíz del paquete (no en una carpeta
`supabase/`, para que la subida plana desde el iPhone no dependa de
carpetas). Se pega entero en **SQL Editor** del proyecto y se pulsa Run;
es idempotente (se puede volver a ejecutar sin romper nada, incluido el
CHECK de tamaño si la tabla ya existía). Si este bloque y `schema.sql`
difirieran alguna vez, manda `schema.sql`.

```sql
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
```

## RLS + grants: las dos capas (lección 42501)

Hacen falta **las dos cosas**, y no son intercambiables:

1. **Políticas RLS** (una por operación: select/insert/update/delete),
   todas `to authenticated` y con `auth.uid() = user_id` — en `using`
   (qué filas se ven/tocan) y en `with check` (qué filas se pueden
   escribir). Sin sesión no hay política que aplique: el rol anónimo no
   lee ni escribe nada. Desde C3 la tabla además lleva
   `force row level security`, para que ni su propietario se salte RLS
   por accidente.
2. **Privilegios de tabla**: `authenticated` tiene
   `grant select, insert, update, delete …`; `public` y `anon` están
   revocados explícitamente. Las políticas RLS filtran filas, pero no
   dan permiso sobre la tabla: sin el grant de sesión, PostgREST
   devuelve **42501 «permission denied»** aunque las políticas existan y
   sean correctas. Pasó de verdad (aine-v33): la tabla existía, la sync
   fallaba, y el error se clasificaba como «falta la tabla». Hoy Áine
   distingue el 42501 y avisa de que falta el permiso. Si la sync dice
   eso, la cura es volver a pegar el SQL de arriba (incluye revoke,
   grant y la recarga de esquema con `notify pgrst`).

## C3 aplicado en producción (2026-12-21)

Con el OK explícito de Adri, el endurecimiento C3 se ejecutó primero
en **Aine pruebas** y después en el proyecto de producción **Aine**.
La verificación devolvió `rls_forzada=true`, `anon_puede_leer=false`,
los cuatro privilegios de `authenticated` en `true` y
`solo_objetos_json=true`. Una lectura posterior sin sesión contra
producción, usando solo la clave publishable, devolvió **401** con
código **42501** («permission denied for table aine_data»): `anon` ya
no tiene privilegio de tabla, no solo RLS ocultando filas.

El endurecimiento queda incorporado a `schema.sql` para que una
instalación nueva nazca igual: `force row level security`,
`revoke all on table public.aine_data from public, anon`, CHECK
`aine_data_data_object` para que `data` sea siempre un objeto JSON y
`search_path = ''` en `aine_data_touch()`. No cambia el registro
público abierto, los grants de `authenticated`, el acceso del panel o
`service_role`, ni el formato de datos. El rollback preparado sigue
en `docs/bloque-c-migracion-rollback.sql` y no re-concede nada a
`anon`/`public`.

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

## Endurecimiento del proyecto (uso privado)

La clave publishable es pública y el alta de cuentas, si está abierta,
permite a cualquiera crear una cuenta en tu proyecto (no puede ver datos
ajenos por RLS, pero consume cuota y ensucia el proyecto). Si Áine es solo
para ti o para unas pocas personas conocidas:

1. **Desactivar el alta abierta** una vez creadas las cuentas que hagan
   falta: en el panel, **Authentication → Sign In / Providers → Email**,
   apagar «Allow new users to sign up». Quien ya tiene cuenta sigue
   entrando igual; para dar de alta a alguien nuevo se reactiva un momento
   o se crea el usuario desde **Authentication → Users**.
2. Si el alta debe seguir abierta, activar **captcha** (Authentication →
   Bot and Abuse Protection) y mantener la confirmación por correo.
3. Contraseñas: Áine pide mínimo 8 caracteres al crear o cambiar la contraseña (entrar con una antigua de 6 sigue valiendo); el panel permite exigir
   más (Authentication → Policies / password requirements). Para una
   cuenta con tus finanzas, usa una contraseña larga y única.
4. Nunca compartir la clave `service_role` (ver arriba) y revisar de vez
   en cuando **Authentication → Users** por si aparece una cuenta que no
   reconoces.

## Tamaño y crecimiento

Cada subida manda el estado entero en un solo `jsonb`. Según la auditoría
de la v9, el estado crece unos **385 KB por año** de uso, así que a los
cinco años cada guardado subiría unos **1,9 MB**. El hash canónico evita
resubir cuando el contenido no cambió, pero no reduce el tamaño cuando sí
cambia. El límite duro es el CHECK de `schema.sql`
(`pg_column_size(data) <= 5242880`, 5 MiB) y el cliente avisa antes de
llegar a él; con el crecimiento estimado hay margen para más de una
década. Plan si algún día se acerca: trocear el estado (por colección o
por año) o comprimir antes de subir, con migración y tests, nunca
recortando datos. El medidor de Ajustes (caracteres en localStorage
frente a ~5M) da la señal temprana en el propio aparato.

## Auth: Site URL y Redirect URLs

En el panel de Supabase, **Authentication → URL Configuration**:

- **Site URL**: `https://6dtyw25ghp-design.github.io/Aine/`
- **Redirect URLs**: la misma URL,
  `https://6dtyw25ghp-design.github.io/Aine/`. Hace falta para los
  enlaces de los correos de confirmación y de recuperación de
  contraseña: desde v247 el cliente pide ambos con `redirect_to` =
  origen + ruta de la página actual, y Supabase solo redirige a URLs
  permitidas; si la URL pedida no está en Redirect URLs, Supabase
  ignora el `redirect_to` y manda el enlace a la Site URL. Si la
  Site URL no es la URL pública de Áine (p. ej. quedó la de ejemplo
  `http://localhost:3000` o la raíz de GitHub Pages sin `/Aine/`), el
  correo de confirmación aterriza en un **404** (pasó el 2026-12-22:
  el alta no pasaba `redirect_to` y dependía solo de la Site URL).
  Cura: dejar Site URL y Redirect URLs exactamente como arriba,
  guardar, y volver a crear la cuenta o reenviar la confirmación: el
  enlace ya enviado lleva la URL vieja y seguirá dando 404.
  Hecho en producción el 2026-12-23: la Site URL ya era la correcta
  y Adri añadió la misma URL a Redirect URLs (Total URLs: 1).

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
- **Conflicto con base común** (ambos lados editaron desde la última
  sync): se fusiona por registro (`mergeStates` en `model.js`): cada
  fila lleva `updatedAt` opcional, los borrados dejan tombstones
  `{c, id, at}` que se conservan sin purga automática para evitar que un
  aparato que lleva meses sin sincronizar resucite datos borrados; gana la edición más reciente
  y los ajustes se fusionan por clave. Si se fusiona sin conflictos se
  avisa con un resumen («Se unieron N cambios de tu otro aparato»); si
  la misma fila se editó en ambos sin marca que desempate, se pregunta
  qué datos mandan. Siempre hay copia automática previa de ambos lados;
  si no se puede guardar, no se sobrescribe nada.
- **Sin base común** (primera sync en un aparato con datos en ambos
  lados): se pregunta qué datos mandan, con copia previa de lo pisado.
- Otra cuenta en el mismo aparato: lo local no se da por suyo; manda la
  nube (con copia automática previa) y solo si está vacía se sube.
- La decisión de sincronizar usa solo marcas del servidor
  (`updated_at` de la nube frente a la última marca ya incorporada) y
  si hay cambios locales sin subir; el reloj del móvil no decide
  (v12 Fase 1.2). Para el ganador por fila en la fusión, las marcas
  son un reloj híbrido: editar tras ver una marca futura la supera.
- Si la fila de la nube desaparece y aquí ya había sincronización, no
  se resube en silencio: la app pregunta (v12 Fase 1.3).

## Borrar la nube ≠ borrar la cuenta

- **«Borrar mis datos de la nube»** (Ajustes) borra la fila de
  `aine_data` y cierra la sesión. Lo local queda intacto, la cuenta de
  Auth sigue existiendo, y si se vuelve a entrar, los datos locales se
  suben de nuevo.
- **«Borrar mi cuenta»** (Ajustes, v12 Fase 1.4) llama a la función
  `public.aine_delete_account()` (`security definer`, `search_path`
  vacío), que borra solo `auth.uid()`; la FK con `on delete cascade`
  se lleva su fila de `aine_data`. Execute revocado a `public` y
  `anon`, concedido solo a `authenticated`. La clave `service_role`
  nunca va en la app. Exporta una copia antes si quieres conservar
  tus datos; lo local del aparato no se toca.

## Límites del plan gratuito

No constan en este repo ni se han verificado contra el panel: no se
afirma aquí ninguna cifra (tamaño de base de datos, usuarios activos,
pausa por inactividad…). El uso de Áine es mínimo —una fila `jsonb` por
persona y peticiones solo al guardar/abrir—, pero si la sync empieza a
fallar sin cambios de código, lo primero es mirar el estado y los
límites del proyecto en el panel de Supabase antes de tocar la app.


## Cifrado de extremo a extremo (opcional, apagado por defecto)

Desde Ajustes → Cuenta y sincronización se puede activar. La frase de
cifrado es **distinta de la contraseña de la cuenta** (esa llega al
servidor de Auth; la frase no sale del aparato y solo vive en memoria:
al recargar hay que desbloquear). En `data` va entonces un sobre
`{ v:1, salt, iv, ct, iter, rec }`: clave derivada con PBKDF2-SHA256
(600.000 iteraciones) y AES-GCM-256 (`crypto.js`, WebCrypto). `rec`
guarda la frase cifrada con el código de recuperación que se muestra
una vez al activar y se puede exportar; con el código se recupera la
frase. **Sin frase ni código no se pueden recuperar los datos de la
nube**, ni siquiera quien administra el proyecto. Activar cifra la
fila y desactivar la resube en claro; el tope de 5 MB mide el sobre
cifrado. En el aparato los datos siguen en claro bajo `aine-data-v1`:
el cifrado protege la nube, no el móvil desbloqueado.


## Registro público (verificado 2026-12-18, aine-v171)

El endpoint público de ajustes de Auth del proyecto de producción indica
`disable_signup: false` (registro abierto) y `mailer_autoconfirm: false`
(confirmación por correo activa). No se cambió nada: cerrar el registro,
exigir invitación o CAPTCHA es decisión de Adri, porque Áine también puede
usarla otra persona con sus propios datos.

## Riesgo aceptado: tokens de sesión en localStorage (v216 M5)

Como es habitual con Supabase en el navegador, los tokens de sesión se
guardan en `localStorage`. Un XSS futuro podría leerlos; lo mitiga la
CSP estricta sin `unsafe-inline` y la regla del proyecto: **ningún
`innerHTML` con texto del usuario sin `esc()`** (con test de escaneo en
la suite). Se acepta el riesgo; no se cambia sin decisión de Adri.
