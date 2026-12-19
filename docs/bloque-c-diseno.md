# Bloque C · preparado en aine-v204, C1 activado en aine-v205, revisado en aine-v210

Diseño y tests de las cinco propuestas del bloque C de la auditoría
v201, preparados sin activar nada en v204. En v205 Adri activó SOLO
C1 («Activa C1»). En v210 (Fase 3 del prompt v207) se revisó la
vigencia de lo pendiente tras v208/v209 y se completó la preparación
sin cambiar el comportamiento: C2, C3 y C5 siguen **sin activar** y
C4 sigue abierto por decisión de Adri. Cada punto restante necesita
el **OK explícito de Adri por punto**; «Sigue» prepara, no activa.
Los tests de `tests/v210.test.mjs` garantizan que nada de C2/C3/C5
está activado (runtime sin importar la propuesta, `schema.sql` sin
el endurecimiento, sin `.github/workflows/pages.yml`, `dist/` sin
tests/docs/experimental).

## C1 · `hasData` ampliado (H1) — activado, no se rehace

- Activado en aine-v205 con el OK de Adri: `hasData` en `sync.js`
  ve ajustes distintos del perfil de partida y cuentas renombradas,
  de otro tipo, excluidas u `openingDate`; en un aparato nuevo con
  solo ajustes, `decideSync` pregunta antes de bajar la nube en vez
  de pisar en silencio. Tests en `tests/v205.test.mjs`.
- `hasDataPropuesto` en `experimental/bloque-c-propuestas.js` queda
  como referencia (hoy equivale a `hasData`). C1 activado en
  aine-v205: **no se rehace** en esta fase.
- Riesgo asumido: preguntar alguna vez de más; nunca pisar en
  silencio. Rollback: revertir el commit de v205.

## C2 · Duplicados en `mergeStates` (H11) — preparado, sin activar

- Hoy: dos filas con el mismo id (o misma fecha en `shifts`/`bote`)
  en un mismo lado entran en un `Map` y una desaparece sin
  conflicto; gana la **última del array**, aunque su `updatedAt` sea
  más viejo (verificado en v210 con reproducción). Las filas sin
  clave también colapsan entre sí bajo la clave `''`.
- Por qué el riesgo real es bajo hoy: la normalización previa ya
  resuelve duplicados (movimientos: la segunda copia recibe un id
  nuevo y ambas quedan; bote por fecha: gana el cobrado; turnos por
  fecha: queda uno) y el único llamante de runtime, `sync-ui.js`,
  fusiona sobre `normalizeState(cloud.data)` y el estado local ya
  normalizado. v208 endureció ese camino (copia importada pendiente
  de decisión, re-decisión si se edita durante las copias previas)
  sin tocar `mergeStates`. Quedaría expuesto un llamante futuro con
  estados en crudo (p. ej. el coordinador ledger experimental).
- Propuesta lista: `duplicadosEnEstado`/`informeDuplicados` en
  `experimental/bloque-c-propuestas.js` detectan duplicados por
  colección sin tocar la fusión, y desde v210 informan también si
  las copias **difieren de verdad** (`distintos`, contando
  `updatedAt`), si van **sin clave** (`sinClave`) y **cuál
  sobreviviría hoy** (`sobrevive`, índice de la última). Los
  duplicados idénticos colapsan sin perder nada. Tests en
  `tests/v204.test.mjs` y `tests/v210.test.mjs`; este último fija
  además el comportamiento vigente (colapso sin conflicto), así que
  activar C2 lo pondrá en rojo a propósito.
- Activación (con OK, dos alcances a elegir):
  1. **Solo guarda en `mergeStates`**: devolver los duplicados
     `distintos` de cada lado como conflictos
     (`{c, id, local, cloud}` con la marca de duplicado), igual que
     las filas que difieren sin marca que desempate. Quien llama ya
     sabe qué hacer: `sync-ui.js` deja de auto-fusionar y pregunta
     qué copia manda (con copias automáticas previas de ambos
     lados); el coordinador ledger detiene la cola. En el flujo
     actual casi nunca saltaría, porque la nube llega normalizada:
     es defensa para llamantes en crudo, sin cambio visible.
  2. **Además, revisar la nube en crudo** antes de
     `normalizeState(cloud.data)` en `sync-ui.js` y bloquear la
     auto-fusión si trae duplicados distintos. Esto sí sería
     visible: preguntaría qué copia manda ante un dato que hoy la
     normalización resuelve sola, y elegir una copia entera puede
     perder ediciones del otro lado. No recomendado sin un caso
     real que lo pida.
- Recomendación: activar solo el alcance 1 cuando toque tocar sync
  por otro motivo, o dejarlo preparado; el beneficio hoy es pequeño
  y el riesgo de preguntar de más (alcance 2) no compensa.
- Rollback: revertir el commit de activación; sin migración de
  datos (los estados guardados no cambian de formato).

## C3 · Endurecimiento SQL — preparado, sin ejecutar

- Migración idempotente en `docs/bloque-c-migracion.sql` (revoke a
  `anon`/`public`, `force row level security`, CHECK de objeto
  jsonb, `search_path` fijo en `aine_data_touch`, `lock_timeout`
  de 5 s, todo en una transacción, con preflight y verificación de
  solo lectura comentados). **No ejecutada** contra producción ni
  contra ningún proyecto. Rollback preparado en
  `docs/bloque-c-migracion-rollback.sql` (deshace force y CHECK; no
  re-concede nada a `anon`/`public` a propósito).
- Qué protege y qué no: hoy `anon` ya no puede leer nada (sin
  políticas RLS), pero Supabase concede privilegios de tabla por
  defecto y `schema.sql` no los revoca; C3 deja el cierre también
  en privilegios, impide que el propietario se salte RLS por
  accidente y rechaza filas que no sean un objeto JSON. No cambia
  el registro público, ni los grants de `authenticated`, ni el
  acceso de `service_role`/panel.
- Activación (con OK, en este orden):
  1. Verificarla en **Aine pruebas** (o el harness
     `tests/postgres`): pegar la migración, ejecutar las
     consultas de verificación del propio archivo y comprobar que
     una cuenta de prueba sincroniza (subir y bajar) y que `anon`
     sigue sin acceso. Re-ejecutarla debe ser inocuo.
  2. Preflight en producción (solo lectura, en la cabecera del
     archivo): filas no-objeto = 0 y privilegios actuales anotados.
  3. Adri pega la migración en el SQL Editor de producción y se
     comprueba la verificación posterior + sincronizar desde la app
     (subir y bajar) con su cuenta.
  4. En el mismo cambio, incorporar el endurecimiento a
     `schema.sql` y anotarlo en `SUPABASE.md`, para que una
     instalación nueva nazca ya endurecida y no haya deriva.
- Recomendación: sí, es el punto con mejor relación
  beneficio/riesgo de los tres: cierra privilegios que hoy sobran
  sin cambiar cómo usa la app nadie. Aun así, primero en Aine
  pruebas y con su OK aparte, porque toca producción.
- Rollback: pegar `docs/bloque-c-migracion-rollback.sql` en el SQL
  Editor y verificar que sincronizar sigue funcionando; los datos
  no se tocan en ningún paso.

## C4 · Registro público abierto — decisión de Adri, sin tocar

- Decisión de Adri (2026-12-18): abierto, para que otra persona
  pueda crear su cuenta. No se reabre en esta fase.
- Si algún día quiere endurecerlo sin cerrarlo, en el panel de
  Supabase (sin SQL): CAPTCHA en el alta o confirmación por correo,
  límites de velocidad y protección contra contraseñas filtradas.
  Cada cuenta puede guardar hasta 5 MiB (CHECK de `schema.sql`).

## C5 · Publicar solo `dist/` — preparado, sin activar

- Hoy Pages sirve la raíz del repo, incluidos `tests/`, `docs/` y
  `experimental/` (código y diseño legibles en la web; sin datos de
  nadie, que viven en el aparato y en Supabase). El pipeline está
  listo en `docs/pages-workflow.yml` pero sin activar: escribir en
  `.github/workflows/` devuelve 403 a la integración.
- `dist/` ya se construye limpio (verificado en v210): 48 archivos
  de runtime calculados desde el grafo de imports
  (`scripts/build.mjs`), sin tests/docs/experimental/`schema.sql`,
  con la misma URL, los mismos nombres de archivo y la CSP estricta
  intacta en `index.html`; la caché del service worker seguiría
  actualizando igual. Lo único que cambiaría en la web: esas
  carpetas darían 404.
- Activación (con OK de Adri, paso manual suyo en GitHub; orden
  exacto en la cabecera de `docs/pages-workflow.yml`):
  1. Crear `.github/workflows/pages.yml` pegando ese archivo; el
     workflow corre solo el job build y el despliegue se salta.
  2. Variable `AINE_PAGES_ACTIONS = true`.
  3. Settings → Pages → Source: «GitHub Actions» (pasos 2 y 3 en la
     misma sentada).
  4. Verificar: workflow en verde, la URL de siempre sirve la misma
     versión, la app carga y sincroniza, y tests/docs/experimental
     dan 404.
- Recomendación: sí, cuando Adri tenga cinco minutos para los pasos
  manuales; es higiene (no servir el taller en la web) con rollback
  inmediato. Sin prisa: hoy no se expone ningún dato personal.
- Rollback: Source otra vez a la rama `main` (raíz) y borrar la
  variable; la raíz del repo sigue siendo la app completa.

## Qué queda

- OK explícito de Adri por punto para C2, C3 y C5, cada uno por
  separado (C1 activado en v205; C4 abierto por decisión suya).
  Recomendación en llano: C3 primero (seguridad real, riesgo bajo,
  probado antes en Aine pruebas), C5 cuando le venga bien hacer los
  pasos en GitHub, C2 solo en su alcance 1 y sin prisa.
- Checklist D en su iPhone, sin cambios.
- Ledger sin activar, registro público sin tocar, espejo
  localStorage intacto, producción Supabase/SQL/RLS/grants sin
  tocar. Dinero en céntimos enteros; cifras y fórmulas intactas.
