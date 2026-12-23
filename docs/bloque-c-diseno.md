# Bloque C · C1 activado en aine-v205, C3 activado en aine-v226, C5 activado en aine-v253; C2 sin activar

Diseño y tests de las cinco propuestas del bloque C de la auditoría
v201, preparados sin activar nada en v204. En v205 Adri activó SOLO
C1 («Activa C1»). En v210 se revisó la vigencia de lo pendiente tras
v208/v209. El 2026-12-21 Adri dio también el OK a C3: se ejecutó
primero en Aine pruebas y después en producción, y aine-v226 lo
incorpora a `schema.sql`/`SUPABASE.md`. El mismo día Adri dio el OK
a C5 y creó él mismo `.github/workflows/pages.yml` en GitHub; C5
quedó **en curso** en aine-v227 y se **activó el 2026-12-23**
(aine-v253): Adri creó la variable `AINE_PAGES_ACTIONS=true` y
cambió Source a «GitHub Actions», así que Pages despliega solo
`dist/` vía Actions y `tests/`, `docs/` y `experimental/` dan 404
en la web. C2 sigue
**sin activar** y C4 sigue abierto por decisión de Adri. Cada punto
restante necesita el **OK explícito de Adri por punto**; «Sigue»
prepara, no activa. Los tests históricos se actualizaron en v226/v227
para fijar el nuevo estado sin borrar cobertura: runtime sin importar
la propuesta C2, `schema.sql` ya endurecido por C3, `pages.yml`
creado con despliegue cerrado tras la variable y `dist/` sin
tests/docs/experimental.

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

## C3 · Endurecimiento SQL — activado en aine-v226

- Adri dio el OK explícito el 2026-12-21. La migración se ejecutó
  primero en **Aine pruebas** y después en producción **Aine**. La
  verificación devolvió RLS forzada, `anon` sin lectura, los cuatro
  privilegios de `authenticated` y el CHECK de objeto JSON. Una
  lectura anónima posterior contra producción devolvió **401 /
  42501**, así que `anon` ya no tiene privilegio de tabla.
- aine-v226 incorpora el endurecimiento a `schema.sql` y al SQL
  embebido de `SUPABASE.md`: `force row level security`,
  `revoke all on table public.aine_data from public, anon`, CHECK
  `aine_data_data_object`, `search_path = ''` en
  `aine_data_touch()` y grant solo a `authenticated`. Una
  instalación nueva nace endurecida y re-ejecutar el SQL es inocuo.
- Qué protege y qué no: cierra también en privilegios el acceso
  anónimo, impide que el propietario se salte RLS por accidente y
  rechaza filas que no sean un objeto JSON. No cambia el registro
  público, ni los grants de `authenticated`, ni el acceso de
  `service_role`/panel, ni el formato de datos.
- `docs/bloque-c-migracion.sql` queda como registro de la migración
  aplicada; el rollback preparado sigue en
  `docs/bloque-c-migracion-rollback.sql` (deshace force y CHECK; no
  re-concede nada a `anon`/`public` a propósito). Los datos no se
  tocan en ningún paso.

## C4 · Registro público abierto — decisión de Adri, sin tocar

- Decisión de Adri (2026-12-18): abierto, para que otra persona
  pueda crear su cuenta. No se reabre en esta fase.
- Si algún día quiere endurecerlo sin cerrarlo, en el panel de
  Supabase (sin SQL): CAPTCHA en el alta o confirmación por correo,
  límites de velocidad y protección contra contraseñas filtradas.
  Cada cuenta puede guardar hasta 5 MiB (CHECK de `schema.sql`).

## C5 · Publicar solo `dist/` — activado el 2026-12-23

- Hasta el 2026-12-23 Pages servía la raíz del repo, incluidos
  `tests/`, `docs/` y `experimental/` (código y diseño legibles en
  la web; sin datos de nadie, que viven en el aparato y en
  Supabase). Adri dio el OK el
  2026-12-21 y creó él mismo `.github/workflows/pages.yml` en GitHub
  (escribir en `.github/workflows/` devuelve 403 a la integración);
  `docs/pages-workflow.yml` guarda la copia documentada y su cuerpo
  debe coincidir con el workflow real (test v227). El primer run
  destapó que el test histórico de v210 exigía que `pages.yml` no
  existiera; aine-v227 corrige esa expectativa sin borrar cobertura.
- `dist/` ya se construye limpio (verificado en v210): 48 archivos
  de runtime calculados desde el grafo de imports
  (`scripts/build.mjs`), sin tests/docs/experimental/`schema.sql`,
  con la misma URL, los mismos nombres de archivo y la CSP estricta
  intacta en `index.html`; la caché del service worker seguiría
  actualizando igual. Lo único que cambiaría en la web: esas
  carpetas darían 404.
- Activación (OK de Adri ya dado; pasos manuales suyos en GitHub,
  orden exacto en la cabecera de `docs/pages-workflow.yml`):
  1. Hecho el 2026-12-21: `pages.yml` creado; el workflow corre el
     job build (tests + `dist/`).
  2. Hecho el 2026-12-23: variable `AINE_PAGES_ACTIONS = true`.
  3. Hecho el 2026-12-23: Settings → Pages → Source:
     «GitHub Actions» (pasos 2 y 3 en la misma sentada).
  4. Verificar en cada despliegue: workflow en verde, la URL de
     siempre sirve la misma versión, la app carga y sincroniza, y
     tests/docs/experimental dan 404.
- Era higiene (no servir el taller en la web) con rollback
  inmediato; nunca se expuso ningún dato personal.
- Rollback: Source otra vez a la rama `main` (raíz) y borrar la
  variable; la raíz del repo sigue siendo la app completa.

## Qué queda

- C5 activado el 2026-12-23 (variable y Source hechos por Adri);
  queda verificar en el despliegue de aine-v253 URL/versión/sync y
  404 de tests/docs/experimental, y copiar los cuerpos preparados
  de `docs/` a `.github/workflows/` cuando Adri quiera (tsc 5.9.3
  y deploy tras E2E). C2 sigue necesitando OK explícito por
  punto (C1 activado en v205, C3 activado en v226 y C4 abierto por
  decisión suya); recomendación en llano: C2 solo en su alcance 1 y
  sin prisa.
- Checklist D en su iPhone, sin cambios.
- Ledger sin activar, registro público sin tocar y espejo
  localStorage intacto. Dinero en céntimos enteros; cifras y
  fórmulas intactas.
