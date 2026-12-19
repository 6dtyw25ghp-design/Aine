# Fase 7 · Segunda pasada sobre lo no auditado (aine-v199)

Lista de hallazgos escrita **antes de editar código**, sobre aine-v198.
Alcance: `model.js` (2.028 líneas), `sheets.js`, `sheets-dia.js`,
`sheets-dinero.js`, `sheets-misc.js`, `sync.js`, `ledger-queue.js` (y
observación ledger en raíz), `gestures.js`, `schema.sql`/RLS (solo
lectura), tests E2E y capturas 320/375/430, zoom 200 % y modo
«Relleno» (geometría con Playwright en Chromium + inspección visual de
muestras a raíz 20/23). Severidad: alta = pérdida/corrupción de datos o
seguridad; media = comportamiento erróneo visible o bloqueo; baja =
borde raro, robustez o mantenimiento. «Demostrado» = reproducido en
Node/Chromium en esta pasada; «sospecha» = lectura de código sin
reproducción. Disposición: **corregido en v199** (con test en rojo en
`tests/v199.test.mjs`), **propuesta** (decisión de Adri o reescritura,
No hecho) o **aceptado** (sin acción, con motivo).

## Alta

- **H1 · `hasData` no ve ajustes ni cuentas renombradas.**
  `sync.js:57`. Demostrado: un estado solo con `boteIncome:false`,
  `dayCutoffHour`, `weeklyContractMinutes`, `spendHorizon/nextPayDate`,
  `salaryCents:0` o cuentas renombradas/con `excludeFromSpendable`
  devuelve `hasData=false`; en `decideSync` eso puede bajar la nube
  encima sin preguntar en un aparato nuevo. Es decisión de
  sincronización (cambia cuándo se pregunta): **propuesta, No hecho**
  sin OK de Adri. Propuesta: contar como dato todo ajuste distinto del
  perfil de partida y toda cuenta distinta de las dos de partida.

## Media

- **H2 · Hojas que mutan la fila capturada al abrir.**
  `sheets-dia.js:84` (ajuste de bolsa), `sheets-dinero.js:181,254,397`
  (movimiento, pago fijo, pago con fecha) y renombrado de cuenta
  (`a.name=…`). Sospecha fundada: la cabecera de los módulos dice «el
  estado se pide fresco, nunca se captura», pero la fila sí se captura;
  si el estado se reasigna con la hoja abierta (descarga de sync,
  deshacer), `Object.assign(existing,…)` escribe en un objeto ya fuera
  del estado y el toast dice «guardado» sin guardar. **Corregido en
  v199** rebuscando la fila por id/fecha dentro de `mutate` (sin
  cambio de comportamiento normal).
- **H3 · Texto inválido tragado en silencio en tres hojas.**
  Demostrado por lectura + `parseEUR`: gasto del día «abc» o «-5» en
  Cerrar el día (`sheets-dia.js:315,346`) se ignora y el día se cierra
  como si nada (y un gasto anterior se queda); saldo «abc» al crear
  cuenta (`sheets-dinero.js:66,73`) crea la cuenta sin saldo fijado;
  mes de inicio `0000-01` (`sheets-dinero.js:242`, regex propia)
  pasa la validación pero `isPeriodStr` lo rechaza y el ancla se
  pierde. **Corregido en v199**: aviso y no guardar.
- **H4 · Ajuste de bolsa de 0 minutos.** `sheets-dia.js:77-84`.
  Demostrado: `0,0001` h pasa (`v!==0`) y `Math.round(v*60)` da 0:
  se guarda un ajuste que no ajusta. **Corregido en v199** (validar
  los minutos ya redondeados).
- **H5 · Nivel de sobre por porcentaje redondeado.**
  `model.js:308-315`. Demostrado: 79,6 % del techo redondea a 80 y
  `level` sale `near`, contra el propio comentario (ok <80 %).
  **Corregido en v199** comparando la fracción exacta; el `pct`
  mostrado no cambia.
- **H6 · `syncErrorInfo` reintenta un rechazo permanente.**
  `sync.js:127`. Demostrado: un 23514 (CHECK de tamaño de
  `schema.sql`) cae en `unknown` con `retry:true`: reintento en bucle
  de una subida que el servidor rechazará siempre (el tope cliente
  mide texto JSON y el servidor `pg_column_size(jsonb)`, no coinciden
  al byte cerca de 5 MiB). **Corregido en v199**: 23514 = permanente
  con texto en claro. Sin tocar producción SQL.
- **H7 · Error de Auth como «[object Object]».** `sync.js:108`.
  Demostrado con `fetchFn` falso: si `error` viene como objeto,
  `errMsg` lo devuelve tal cual y `new Error(objeto)` pinta
  `[object Object]`. **Corregido en v199** (solo se aceptan textos).
- **H8 · Etiquetas del gráfico de 6 meses pegadas a 320/raíz 23.**
  `styles.css:1123` (`--fs-xs` en rem). Demostrado en Chromium:
  «AgoSep» y «NovDic» sin separación a 320 con raíz 23 (y
  `scrollWidth>clientWidth` también a raíz 16/20 y a 375/430).
  **Corregido en v199** acotando por ancho de pantalla, como las
  celdas del calendario: `max(12px,min(var(--fs-xs),3.9vw))`.
- **H9 · «Transferencia» al borde en Finanzas.**
  `ios.css:732` (`min(1rem,4.4vw)`, `nowrap`). Demostrado en
  capturas: a 320 y 375 con raíz 23 el texto toca/clipa los bordes
  del botón. **Corregido en v199**: `min(1rem,3.9vw)` (a 320 son
  12,5 px, por encima del suelo de 12).
- **H10 · E2E verde sin navegador.** `tests/e2e/run.mjs:28,42`.
  Demostrado por lectura: si Playwright no está o el navegador no
  arranca, `npm test` sale con código 0; en CI (donde sí se instala)
  un fallo de arranque quedaría verde. **Corregido en v199** solo en
  CI (`GITHUB_ACTIONS`): ahí es rojo; en local sigue saltando con
  aviso, como hasta ahora.
- **H11 · `mergeStates` colapsa duplicados en silencio.**
  `model.js:1819`. Demostrado: dos movimientos con el mismo id en un
  lado entran en un `Map` y uno desaparece sin conflicto. En la
  práctica la normalización previa ya deduplica, así que el riesgo
  real es bajo; cambiar la fusión es decisión de sync: **propuesta,
  No hecho**.

## Baja

- **H12 · Periodos con año negativo mal parseados.**
  `model.js:822` (`recurringDueDate`), `1135` (`monthSummary`),
  `1038` (`filterMovements`): `period.split('-').map(Number)` sobre
  `-0100-02` da año 0 y mes 100. Demostrado:
  `recurringDueDate({day:31},'-0100-02')` → `-0100-02-31`, fecha
  imposible, pese a que `isPeriodStr` acepta el periodo y
  `prevPeriod/nextPeriod` sí lo tratan. Borde irreal en uso, pero es
  una fecha inválida que puede colarse a vencidos. **Corregido en
  v199** con un parser de periodo compartido en esos tres sitios.
- **H13 · `vacationRangePlan` sin tope en el modelo.**
  `model.js:1229`. La UI capa a 366 días (`actions.js`), pero la API
  del modelo recorrería 3,65 millones de días (0001→9999) con
  búsquedas por día. **Corregido en v199**: el plan capa el recorrido
  a 366 y `markVacationRange` lanza si el rango supera un año (la UI
  ya lo impide; es defensa en profundidad, sin cambio visible).
- **H14 · `paymentCalendar` trunca a 240 meses en silencio.**
  `model.js:1018`. Demostrado: rango de 31 años devuelve 240 filas
  sin aviso. Los llamantes reales piden ≤5 años. **Aceptado** como
  guarda anti-bucle; documentado aquí.
- **H15 · `clampPillX/settlePillX` con NaN.** `gestures.js:18,28`.
  Demostrado: `clampPillX(NaN,…)` devuelve NaN (un `transform` con
  NaN se ignora en CSS: la lente se quedaría donde estaba, no se
  sale). **Corregido en v199** saneando entradas no finitas a los
  valores de reposo; sin cambio de aspecto ni de la lente aprobada.
  La lente en sí **no se simplifica**: no hay evidencia nueva de
  riesgo (v192 la dejó dentro en Chromium y en la sonda de esta fase
  la burbuja queda dentro a 320/375/430, raíz 20/23, zoom y
  «Relleno»); queda **Parcial** hasta el veredicto en el iPhone de
  Adri, como siempre.
- **H16 · `stateHash` revienta con ciclos.** `sync.js:25`.
  Sospecha: un estado con referencias circulares daría `RangeError`.
  El estado real viene de JSON (sin ciclos). **Aceptado**.
- **H17 · Cola ledger: filas confirmadas sin purga y `getAll` en
  cada operación.** `ledger-queue.js:341,405,532`. Sospecha de
  crecimiento sin cota si el ledger se activara algún día; hoy solo
  hay observación y no se activa nada. **Propuesta** para cuando se
  decida la activación (purga de confirmadas con retención), No
  hecho.
- **H18 · `schema.sql`/RLS (lectura).** Correcto en lo esencial:
  RLS activado, políticas por `auth.uid()=user_id` para
  select/insert/update/delete solo a `authenticated`, grant mínimo a
  `authenticated`, `updated_at` por trigger del servidor, CHECK de
  5 MiB y `aine_delete_account` `security definer` con
  `search_path=''` y revoke a `public, anon`. Mejoras posibles
  **solo como propuesta** en `docs/fase7-schema-propuesta.md`, sin
  aplicar a producción: `force row level security`, revoke explícito
  a `anon`/`public` sobre la tabla, CHECK de que `data` es objeto
  jsonb, `search_path` también en `aine_data_touch` y envolver el
  script en transacción para que no haya ventana sin políticas ni
  trigger al re-ejecutarlo. El registro público sigue abierto por
  decisión de Adri: no se toca.
- **H19 · E2E: fragilidad y cobertura.** 136 `waitForTimeout` en
  `aine.e2e.mjs` (esperas fijas = flakiness), sin timeout por
  escenario (un cuelgue consume los 10 min de CI sin dejar resumen),
  contextos que no se cierran si un escenario falla a mitad, `today`
  fijado al importar (cruce de medianoche) y helpers que sirven
  `.svg/.webp` como `application/octet-stream` y no acotan la ruta
  (`fileFor` con `../`, solo servidor local de tests). **Propuesta**
  de endurecimiento gradual; en v199 solo se corrige H10 y se añade
  el escenario de geometría de H8/H9. CI usa tsc 5.6.3 y las fases se
  verifican con 5.9: anotado, sin cambiar CI en esta versión.
- **H20 · Capturas/geometría.** Sin desbordes de documento ni lente
  fuera a 320/375/430 claro/oscuro, raíz 20/23, zoom 200 % ni
  «Relleno» (sonda Playwright + muestras visuales), salvo H8/H9 y:
  «Calendario» se elipsa en la barra a 320 con raíz 23 (la etiqueta
  ya va acotada por ancho desde v194; a 375/430 entra entera) y los
  títulos de mes parten en dos líneas con raíz 23 («Diciembre de
  2026»), legible y sin recorte. La tabla `visually-hidden` del
  gráfico da falsos positivos de desborde en la sonda (es sr-only).
  **Aceptado** lo de la barra a 320/raíz 23: tocar la barra aprobada
  por un ancho que no es el de Adri arriesga más de lo que arregla;
  queda anotado para su veredicto en iPhone.

## Sin hallazgos (revisado y correcto)

- `model.js`: dinero en céntimos enteros en todo el cálculo;
  `fmtEUR/fmtEURCell/parseEUR` correctos también en el máximo
  (999.999.999,99 €); CSV con anti-fórmulas y coma decimal;
  mutadores atómicos con borrador; bote/patas, bolsa, vencidos,
  previsión e invariantes sin cambios de cifra en esta fase.
- `sheets.js`: escudo anti-ghost-tap, foco atrapado, fondo `inert`,
  historial de una sola entrada y arrastre para cerrar, sin
  hallazgos nuevos.
- `sheets-misc.js`: búsqueda con `esc()` en todo lo pintado;
  importar/restaurar con copia previa y confirmación; CSV con
  revisión previa. Solo se anota que buscar «-12» no casa por
  importe (el importe se compara en positivo): aceptado.
- `sync.js` (resto): decisión por marcas del servidor, PATCH
  condicional con marca exacta, refresh con rotación y sesiones
  ligadas a la petición que las inició, sin hallazgos nuevos.
- `ledger-queue.js` (resto): validación jsonb (profundidad, texto,
  tamaños como `jsonb::text`), seq causal, supersesión atómica y
  corrupción cerrada, sin hallazgos nuevos. Ledger sin activar.
- `gestures.js` (resto): barra WhatsApp oscura con lente dentro,
  swipe de filas/calendario y borde de vuelta, sin hallazgos nuevos.

- **H21 · Barra inferior recortada en el iPhone de Adri (captura suya,
  texto grande, Ajustes).** Iconos cortados por abajo y la barra sin
  quedar abajo al hacer scroll. En Chromium a 402 raíz 20/23 y 320 la
  geometría sale bien (barra a 12px del borde, iconos y etiquetas
  dentro, también tras scroll al final en las 4 pestañas), así que es
  específico de Safari/PWA: la combinación de recorte solo en X con Y
  visible en `#tabbar` (ios.css) puede computar como recorte vertical,
  el alto fijo de 64px no deja crecer la barra si el contenido crece
  con Dynamic Type, y `fixed`+`backdrop-filter` sin capa propia se
  repinta cortado al bajar. **Corregido en v199**: `overflow:visible`
  (la lente sigue dentro por `clampPillX`, v192), `min-height:64px`
  en barra y `.tabs`, y `transform:translateZ(0)`. Sin tocar colores
  WhatsApp en oscuro ni el `bottom` con safe-area. Pendiente de su
  veredicto en iPhone: no se afirma verificado allí.
