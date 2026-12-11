# Áine — cambios

## aine-v69 (2026-12-12) — v11 Fase 7: pulido y robustez (entrega final v11)

- **7.1 Registro de errores — Hecho**: buffer circular local de 50
  (mensaje, origen, hora y versión), también tras el arranque, visible,
  exportable y borrable en Ajustes → Diagnóstico. Importes, correos y
  tokens se redactan antes de guardar.
- **7.2 Rescate — Hecho en tests**: JSON corrupto, colección no lista,
  almacenamiento lleno y bloqueado no pisan el original y `save()` falla
  en claro. Módulo ausente: la caché atómica no activa la versión nueva.
- **7.3 Accesibilidad — Parcial**: foco atrapado, inert, aria-live,
  objetivos y contraste ya cubiertos por tests; VoiceOver y zoom 200 %
  reales quedan en la checklist de iPhone, sin marcar.
- **7.4 Rendimiento — Parcial medido en Node**: con 6.000 movimientos
  sintéticos, normalizar mediana 81,8 ms, resumen del mes 0,6 ms y
  previsión 1,5 ms en esta VM. Presupuesto Playwright CPU 4× no medido:
  Playwright no está instalado en este entorno; no se afirma en iPhone.
- **7.5 Gestos — Hecho el interruptor, pendiente iPhone**: Ajustes →
  Diagnóstico permite apagar gestos avanzados (cuerpo de hojas y swipe
  de filas); quedan asa, cabecera, ✕ y botón ⋯.
- **7.6 Actualización/offline — Hecho en código/tests**: caché atómica,
  aviso «Nueva versión · Actualizar», boot sin borrar cachés offline y
  versión visible en Ajustes. Prueba real pendiente en iPhone.
- **7.7/7.8 Documentación y barrido — Hecho/Parcial**: README y QA por
  líneas actualizados; suite Node y captura Chromium de la vista previa
  con estilos verificadas. E2E Playwright y `tsc --checkJs` no quedan en
  verde en este entorno (Playwright sin instalar; tsc con errores
  heredados de Fase 5), así que no se cuentan como cobertura.
- **Pendiente de probar en iPhone**: todo lo de la checklist QA del
  README, en especial gestos, actualización a aine-v69, modo avión,
  copias, sync entre aparatos, VoiceOver y zoom.

## aine-v68 (2026-12-12) — v11 Fase 6: festivos y generalización

- **6.1 Tablas oficiales — Hecho**: `HOLIDAYS_OFFICIAL` 2026 (Decreto
  100/2025, DOGV 7-7-2025) y 2027 (Decreto 42/2026, DOGV 25-3-2026),
  contrastadas fecha a fecha con la fuente oficial. Años futuros por
  heurística y marcados estimados en Calendario y Ajustes.
- **6.2 Región — Hecho**: `settings.region` opcional; ausente =
  Comunitat Valenciana. «Solo nacionales» en Ajustes, preparado para
  añadir más regiones; importar/sync conserva solo valores conocidos.
- **6.3 Vacaciones sin precargar — Hecho**: instalación nueva arranca
  sin días precargados y el paso 3 pide ponerlos; datos existentes y
  copias antiguas conservan sus días (incluidos los 49 de Adri).
- **6.4 Otro importe — Hecho**: «Apuntar con otro importe» visible en
  la fila de pagos fijos pendientes y en su menú ⋯.
- **Pendiente de probar en iPhone**: selector de región, puesta en
  marcha nueva y otro importe en la PWA instalada.

## aine-v67 (2026-12-12) — v11 Fase 5: arquitectura y calidad

- **5.1 Dominio fuera de la interfaz — Hecho**: `M.monthEntraDetail`,
  `M.forecastBote`, `M.copyWeek`, `M.vacationRangePlan`/
  `M.markVacationRange` y `M.isBoteMovement` viven en el modelo con
  tests; Finanzas y las acciones solo pintan/despachan el resultado.
- **5.2 Mutaciones por dispatch — Hecho**: tema, vibración, modo de
  vacaciones, horizonte, añadir categoría, ajustes `set-*`, filtros y
  navegación pasan por `dispatch`; sin deshacer también restaura la
  foto previa si guardar falla (fuera el rollback a mano).
- **5.3 Tabla de acciones — Hecho**: `actions.js` se crea una vez
  (antes la tabla se recreaba en cada clic); acción desconocida avisa
  por consola. `app.js` baja de 903 a 670 líneas.
- **5.4 Contexto mínimo y tipos — Parcial**: cada factory recibe solo
  la lista explícita de nombres que desestructura (`pickCtx`, con
  test), JSDoc con `@typedef` en `types.js` y el `@param` roto de las
  vistas corregido. `tsc --noEmit --checkJs` (jsconfig incluido) aún
  marca 214 errores heredados de tipado implícito: queda como paso de
  desarrollo, no como puerta en verde.
- **5.5 Pendientes con clave estable — Hecho**: `kind:fecha:id` en
  vez de índice; el botón ya no depende de reevaluar la lista.
- **5.6 Vencidos por fecha — Hecho**: la firma se calcula una vez por
  pintado sin serializar `recurring`/`scheduled` en cada celda.
- **5.7 Toasts con kind explícito — Hecho**: fuera la regex que
  adivinaba el tipo del texto; cada llamada declara ok/info/error.
- **5.8 Carga del estado — Hecho**: `migrateState` ligero para el
  estado canónico propio e `importLegacy` para alias heredados.
  Medido con 10.000 movimientos: `normalizeState` mediana ~155 ms →
  ~16 ms en esta VM (sin el rodeo JSON.stringify/parse).
- **5.9 Tests — Parcial**: 251 en verde (199 de comportamiento + 52
  `[texto]`, conteo generado); los `[texto]` que tocaban esta fase se
  actualizaron al nuevo diseño, pero no se convirtieron en masa.
  E2E sigue en `tests/e2e/` fuera del zip y hay CI opcional
  (`.github/workflows/ci.yml`, solo Node). E2E no ejecutado en esta
  fase: Playwright no está instalado en este entorno.
- **5.10 Carga inicial — Hecho**: `modulepreload` de los 21 módulos;
  verificado en Chromium headless que se piden en paralelo y la app
  arranca. El tiempo absoluto ahí lo domina el arranque del propio
  Chromium, así que no se afirma una mejora en ms.
- **5.11 Versión única — Hecho**: `VERSION` en `constants.js`, la
  misma que la caché de `sw.js` (literal, comparado por test) y la
  visible en Ajustes.
- **Pendiente de probar en iPhone**: actualización a aine-v67,
  acciones tras la extracción (tema, ajustes, copiar semana,
  vacaciones por rango), pendientes desde Hoy, modo avión y copias.


## aine-v66 (2026-12-12) — v11 Fase 4: navegación e interfaz

- **4.1 Finanzas en una página — Hecho**: fuera el selector
  Resumen/Movimientos/Pagos. Orden único: mes → acciones rápidas →
  Pagos del mes → Categorías con sobres y «Gestionar categorías» →
  Movimientos (filtro plegado y «Mostrar más») → Cuentas. Los enlaces
  de Hoy hacen scroll a la sección (`fin-pagos`, `fin-cuentas`).
- **4.2 Calendario siempre mes — Hecho**: fuera Mes/Semana/Resumen;
  swipe de mes como siempre, resumen analítico bajo la rejilla y
  «Copiar esta semana a la siguiente» en el bloque de bolsa.
  **Decisión**: vista semana eliminada; la hoja del día gana
  Anterior/Siguiente. La preferencia antigua `calView` se ignora.
- **4.3 Hoy — Hecho**: Tu día → Puedes gastar como cifra principal →
  Pendientes (máx. 5) → Tu semana → Siguiente pago y turno → Este
  mes. Total en una línea enlazada a Cuentas; una sola etiqueta
  «estimación». Medido en Chromium con seed a 390×844: 1.612 px =
  1,91 pantallas (antes 2,115); Ajustes 3.056 px = 3,62 (antes 3,97).
- **4.4 Cerrar el día — Hecho**: visibles bote y método; fecha,
  horario, descanso, segundo tramo y gasto en «Más detalles» plegado
  con la plantilla precargada. Día normal: teclear y guardar.
- **4.5 Controles duplicados — Hecho**: en pagos y movimientos solo
  se ve la acción principal; Editar/Borrar/Omitir quedan en swipe
  (oculto a tecnología asistiva) y en el botón «⋯» con menú, sin
  gesto. Test de una acción principal por fila.
- **4.6 Ajustes agrupados — Hecho**: Cuenta y sincronización, Datos
  (copia, CSV y lista única de copias automáticas con fecha y
  Restaurar por fila), Calendario laboral (festivos locales dentro),
  Dinero, Apariencia, Privacidad y Diagnóstico (versión aine-v66,
  conteos e histórico). Categorías se gestionan en Finanzas.
  **Parcial**: el registro de errores de Diagnóstico queda para la
  Fase 7.1, como en el prompt completo.
- **4.7 Tipografía y accesibilidad — Hecho**: escala en variables
  `--fs-*` con rem/clamp y suelo real de 12 px también en la barra
  inferior; sin desborde horizontal a 320/375/390/430 ni con zoom
  200 % en Chromium; contraste AA calculado desde las variables de
  ambos temas en test; foco visible y `prefers-contrast`.
- **4.8 CSS y CSP — Parcial**: fuera todos los `style=""` de
  plantillas (geometría dinámica con `data-w/h/left/i` aplicada por
  CSSOM) y fuera `'unsafe-inline'` de `style-src` (queda
  `style-src 'self'`). CSS de la vista semana eliminada retirado y
  utilidades nuevas; los selectores históricos repetidos (capas de
  pulido) se quedan a propósito: consolidarlos sin comparación
  visual en iPhone arriesga el aspecto. Capturas en
  `aine-capturas-v11-fase4/` (fuera del zip).
- **4.9 Textos — Hecho**: menos explicación en pantalla; el detalle
  vive plegado («Cómo se calcula», «Más detalles», privacidad) y una
  sola etiqueta «estimación».
- Arreglo encontrado por el E2E: guardar un movimiento nuevo fallaba
  («Cannot access 'amount' before initialization», desde la Fase
  2.3: el aviso de saldo fijado se pintaba antes de que el teclado
  devolviera el importe vacío). Corregido y cubierto por el E2E de
  gasto de 12,50 €.
- Tests: 244 en verde (192 de comportamiento + 52 `[texto]`, conteo
  generado); 8 nuevos en `tests/v11-fase4.test.mjs`, escritos antes
  del arreglo. E2E Playwright 11/11 en Chromium, actualizado a la
  navegación nueva. Asserts antiguos adaptados a una página por
  pestaña, suelo de 12 px y caché aine-v66, mismo intento.
- **Pendiente de probar en iPhone**: actualización a aine-v66,
  scroll a sección desde Hoy, swipe de mes y de filas, hojas con
  «Más detalles», botón «⋯», zoom/texto grande, modo avión, copias
  y que la CSP sin `unsafe-inline` no rompa nada en Safari/PWA.

## aine-v65 (2026-12-11) — v11 Fase 3: sincronización y privacidad

- **3.1 `updated_at` en servidor — Hecho**: trigger
  `aine_data_touch_updated_at` (`before insert or update`) en
  `schema.sql` y `SUPABASE.md`; el cliente ya no manda `updated_at`,
  pide `return=representation` y usa la marca devuelta como base
  exacta del siguiente PATCH condicional. **Decisión**: hasta que se
  pegue el SQL nuevo en el proyecto, la subida sigue funcionando con
  el `default now()` de la columna en el insert y la marca devuelta;
  en el PATCH sin trigger la marca no cambiaría y la condición
  seguiría casando, así que conviene pegar el SQL cuanto antes.
  No se ha tocado el proyecto Supabase real.
- **3.2 Fusión por registro — Hecho**: `updatedAt` opcional por fila
  (lo sella `store.js` al guardar comparando con lo último guardado;
  lo descargado se aplica sin sellar), tombstones `{c, id, at}` con
  purga a los 90 días, `mergeStates` puro en el modelo (unión por id,
  turnos/bote por fecha, gana la edición más reciente, borrado
  posterior gana, ajustes por clave con `settingsUpdatedAt`). Solo en
  `conflict-*`: sin conflictos se une con resumen («Se unieron N
  cambios de tu otro aparato») y copia automática previa de ambos
  lados; misma fila sin desempate, hoja de decisión. Sin base común
  sigue preguntando como antes. Copia/sync conservan marcas y
  tombstones.
- **3.3 Cifrado de extremo a extremo — Hecho**: opcional y apagado por
  defecto, en Ajustes. Frase distinta de la contraseña de la cuenta,
  PBKDF2-SHA256 con 600.000 iteraciones y AES-GCM-256 (WebCrypto,
  `crypto.js`); en la nube va `{v:1, salt, iv, ct, iter, rec}`, donde
  `rec` guarda la frase cifrada con el código de recuperación
  mostrado una vez y exportable. Sin frase ni código no se pueden
  recuperar los datos de la nube, dicho en claro al activar. Activar
  cifra la fila, desactivar la resube en claro, bloqueado no sube nada
  en claro y el tope de 5 MB mide el sobre cifrado. La frase solo vive
  en memoria: al recargar hay que desbloquear.
- **3.4 Contraseña — Hecho**: mínimo 8 caracteres al crear cuenta o
  cambiarla (cliente y hoja); entrar con una antigua de 6 sigue
  valiendo.
- **3.5 Errores de red — Hecho**: mensajes accionables por tipo
  (sin conexión, sesión caducada, servidor, límite, permiso, tabla),
  reintento con espera creciente 5 s → 60 s solo si merece reintento,
  y la píldora muestra la hora de la última sincronización correcta.
- Tests: 236 en verde (184 de comportamiento + 52 `[texto]`, conteo
  generado con `tests/count-tests.mjs`); 8 nuevos de comportamiento
  en `tests/v11-fase3.test.mjs`, escritos antes del arreglo. Dos
  asserts antiguos adaptados al comportamiento nuevo (marca del
  servidor y resumen de privacidad con cifrado opcional), mismo
  intento.
- **Pendiente de probar en iPhone**: actualización a aine-v65, pegar
  el SQL nuevo en Supabase y comprobar el trigger, fusión entre dos
  aparatos reales, activar/desbloquear/desactivar el cifrado en
  Safari/PWA, código de recuperación, modo avión e importar/compartir
  copia.

## aine-v64 (2026-12-11) — v11 Fase 2: reglas de dinero

- **2.1 Horizonte de «puedes gastar» — Hecho**: por defecto mira hasta
  fin de mes descontando también los pagos que vencen en los 7 días
  siguientes, y Hoy lo dice («incluye 600 € del 1 ene»). El cierre
  previsto sigue siendo el de fin de mes. Opcional en Ajustes > Dinero:
  «Hasta tu próximo cobro» con fecha (`settings.spendHorizon` /
  `settings.nextPayDate`, opcionales y conservados en la copia); solo
  descuenta lo que vence antes de cobrar y la fecha rueda mes a mes si
  pasa. **Decisión**: el €/día se reparte hasta fin de mes en el modo
  por defecto y hasta la víspera del cobro en el modo cobro.
- **2.2 `projectedBote` — Hecho**: media de los últimos 90 días si hay
  al menos 5 días con bote cobrado; si no, la del mes; si tampoco, 0 y
  no se pinta. El día 1 con histórico ya proyecta. Finanzas usa la
  misma media (`boteAveragePerDay`).
- **2.3 Saldo fijado y movimientos anteriores — Hecho (aviso)**:
  cálculo intacto. La hoja de movimiento avisa en vivo si la fecha es
  anterior o igual a la del saldo fijado («ese saldo ya incluía ese
  día; al apuntarlo bajará X €»). **Propuesta de semántica, no
  aplicada**: que un movimiento nuevo anterior al corte ajuste también
  `openingBaselineCents` para no mover el saldo fijado, con aviso
  inverso; se deja para decidir con datos reales, porque cambia qué
  significa fijar el saldo y puede esconder gastos olvidados.
- **2.4 Omitir este mes — Hecho**: `skippedPeriods` opcional en pagos
  fijos, estado `omitido` en `recurringStatus`, `pendingPayments`,
  `allPaymentsForMonth`, filtros y previsión. Acción «Omitir este mes»
  en el swipe y en el menú del pago (pulsación larga), con deshacer;
  «Volver a contar» para desomitir. Apuntar un mes omitido lo desomite.
  Importar, exportar y sync lo conservan; pagado y omitido a la vez se
  resuelve a favor del dinero real al cargar.
- **2.5 Cerrar el día en el modelo — Hecho**: `M.closeDay` con tests
  sustituye la lógica de `sheets-dia.js`. El gasto se enlaza con
  `origin: 'cierre-dia'` en vez de por la nota; los movimientos
  antiguos con esa nota y sin link se marcan al cargar, y los manuales
  nuevos llevan `origin: 'manual'` para que una copia no los confunda.
- **2.6 Bote aleatorio — Hecho**: 240 secuencias con semilla fija
  (3.360 operaciones de `upsertBote`, `deleteBote`, `setBoteIncome` y
  exportar/importar) comprobando `assertInvariants` y el saldo total
  contra un oráculo independiente. Sin cambiar el modelo guardado.
- Tests: 228 en verde (176 de comportamiento + 52 `[texto]`, conteo
  generado con `tests/count-tests.mjs`); 8 nuevos de comportamiento
  en `tests/v11-fase2.test.mjs`, escritos antes del arreglo. Dos
  `[texto]` adaptados al texto nuevo, mismo intento.
- **Pendiente de probar en iPhone**: actualización del service worker
  a aine-v64, horizonte y omitir en la app instalada, aviso de saldo
  fijado con el teclado de importe, menú de pago por pulsación larga,
  modo avión e importar/compartir copia.

## aine-v63 (2026-12-11) — v11 Fase 1: integridad de datos y almacenamiento

- **Paso previo (línea base, sin cambios de código)**: suite y recuento,
  capturas de referencia y medidas anotadas en el informe de la fase.
- **1.1 Carga sin pérdida silenciosa — Hecho**:
  `normalizeStateWithReport` devuelve `{state, report}` con
  `dropped` por colección y `repaired`; `normalizeState` lleva el
  informe como propiedad no enumerable (no se persiste). Si al cargar
  se descarta alguna fila, el texto original se respalda en
  `aine-corrupt-backup-*`, Hoy avisa («Faltan filas en tus datos
  guardados», botón «Exportar original») y `save()` queda bloqueado
  hasta decidir, como en el flujo de datos dañados. Importar avisa en
  la confirmación si la copia trae filas ilegibles; la descarga de
  sync avisa y la subida respalda el texto crudo de la nube si al
  normalizarla se descartara algo; otra pestaña con filas ilegibles
  no se aplica en silencio.
- **1.2 Copias automáticas fuera de `localStorage` — Hecho**: la
  rotación de 3 huecos con fecha vive en IndexedDB
  (`aine-backups/auto`), con escritura temporal y confirmación de
  lectura antes de rotar; los llamadores (importar, sync, restaurar)
  esperan con `await`. Al abrir se migran las copias antiguas de
  `localStorage` (leer → escribir → confirmar → borrar). Sin
  IndexedDB se sigue en localStorage con aviso visible en Ajustes.
  La misma copia no rota aunque cambie `exportedAt`. El medidor de
  Ajustes cuenta ambos almacenes por separado.
- **1.3 Almacenamiento persistente — Hecho**: Ajustes muestra
  «Almacenamiento protegido: sí/no» según
  `navigator.storage.persist()`/`persisted()`.
- Tests: 220 en verde (168 de comportamiento + 52 `[texto]`, conteo
  generado con `tests/count-tests.mjs`); 5 nuevos de comportamiento
  en `tests/v11-fase1.test.mjs`, escritos antes del arreglo. Con
  cuota simulada de 5M caracteres y 10.000 movimientos, el estado
  cabe y las copias previas quedan confirmadas en IndexedDB.
- **Pendiente de probar en iPhone**: migración de copias a
  IndexedDB en Safari/PWA, aviso de filas descartadas, actualización
  del service worker a aine-v63, modo avión, importar/compartir
  copia y gestos de hojas.

## aine-v62 (2026-12-11) — cerrar hojas con gesto + inventario de gestos

- **Hojas**: todas cierran tirando hacia abajo desde el asa, la
  cabecera **y el cuerpo** (menú del +, hoja del día de Calendario,
  encadenadas y menús contextuales). Antes el gesto solo nacía en
  asa/cabecera y el dedo en el cuerpo lo capturaba el scroll. El
  táctil va por `touchmove` no pasivo: con el cuerpo arriba del todo
  y tirando hacia abajo manda la hoja (1:1, asentamiento smooth tipo
  iOS, cancelar vuelve); con el cuerpo desplazado o tirando hacia
  arriba manda el scroll interno. Campos, teclado, segmentados,
  chips, interruptores y botones principales conservan su gesto; las
  filas de menú arrastran sin encadenar al soltar (escudo
  anti-ghost-tap). Zona de agarre del asa ampliada.
- **Swipe de filas**: en táctil se cancelaba solo en el primer
  movimiento horizontal —la transferencia de la captura implícita
  (botón → fila) disparaba `lostpointercapture` y se trataba como
  pérdida—. Ahora solo cancela si la fila no tiene la captura; misma
  guarda en la barra de pestañas.
- **Interruptor «El bote cuenta como ingreso»**: lanzaba
  `openContextMenu is not defined` (estaba en `extracted` pero no
  desestructurado en `app.js`). Corregido.
- **Inventario de gestos verificado en Chromium** (E2E con arrastres
  táctiles reales): barra (arrastre, selección, +), hojas (cuerpo,
  cabecera, encadenadas, contexto, cancelar, scroll interno, ✕),
  calendario (swipe de mes y vuelta), swipe de filas (abrir y tocar
  fuera), pulsación larga, segmentados (calendario y método),
  interruptor, toast con Deshacer, teclado (mantener borrar repite),
  barra compacta y cambio de pestaña. **Pendiente de probar en
  dispositivo** (iPhone): sensación del gesto de cierre y del swipe
  de filas en Safari/PWA.
- Tests: 215/215 en Node y E2E 11/11 en Chromium.

## v10 (aine-v61, 2026-12-11)

Siete puntos de pulido y producto sobre la v9, cada uno con test que
fallaba antes de corregirlo. Sin dependencias ni bundler, CSP intacto,
compatibilidad de copias v3–v9/Argent/Muse y campo nuevo opcional sin
migración destructiva ni cambio de `schemaVersion`. Conteo generado con
`node tests/count-tests.mjs`: **215 tests = 163 de comportamiento + 52
`[texto]`, 215/215 en verde** en ambas copias. E2E Playwright **9/9**
en Chromium (solo tests, zip aparte `aine-e2e-v10.zip`, fuera de ASSETS
y del zip de la app). Todo lo medido en Chromium/Node queda
**pendiente de probar en dispositivo** (iPhone).

1. **Hecho — «puedes gastar» sin ahorro**: campo opcional por cuenta
   `excludeFromSpendable` (ausente = comportamiento v9 exacto, con
   fixture). `forecast` calcula «puedes gastar» y €/día sin las cuentas
   excluidas; «Tienes en total» y «Entre todas tus cuentas» siguen
   sumando todas. Interruptor «No contar en «puedes gastar»» al crear y
   editar cuenta, etiqueta «fuera de «puedes gastar»» (12 px) en Hoy y
   Finanzas y «Cómo se calcula» nombra las excluidas. Importar,
   `normalizeState`, exportar y sync conservan el campo (las cuentas se
   reconstruyen campo a campo al importar: se añadió ahí). E2E marca
   Ahorro y ve Hoy actualizado.
2. **Hecho — chips «Repetir esta semana»**: rejilla de 7 columnas en una
   fila (`repeat(7,minmax(0,1fr))`, hueco 6 px, alto 44 px) sin salto
   entre 320 y 430 px, medido en E2E (misma coordenada superior). El
   scroll de hojas con pie fijo reserva 84 px + zona segura al final.
3. **Hecho — KPI de Hoy sin truncar**: fuera el ellipsis en valores,
   reparto 1fr/1,25fr/1fr, `clamp()` en el tamaño y etiquetas cortas
   («Vacaciones», «de 49»). E2E con bolsa extrema: ningún valor cumple
   `scrollWidth > clientWidth` a 320/375/390/430.
4. **Hecho — tipo de día no solo por color**: segunda línea de la celda
   de Mes con «Lib.», «Vac.», «Fest.» o «Baja» a 12 px (coherente con la
   tira de semana; «Libre» pasa a «Lib.» en `TYPE_SHORT`). Con bote se
   muestra el importe y en previsto las horas, como antes.
5. **Hecho — Hoy sin redundancias**: fuera el chip «Sin apuntar» que
   repetía el titular (se conserva «Bote pendiente» cuando aporta).
   «Este mes» con «Diciembre» de subtítulo, 3 mini-datos (Entra, Sale,
   Bote con media) y «Balance del mes» a la derecha. Medido con el seed
   a 390×844: Hoy 2,11 pantallas (objetivo ≤2,4).
6. **Hecho — Ajustes más corto**: privacidad plegada en `<details>` con
   resumen de 2 líneas y el texto completo al abrir, sin perder ninguna
   afirmación (administrador puede leer, RLS entre cuentas, exportar,
   borrar la nube, borrar la nube no borra la cuenta de acceso).
   Placeholder «Nueva categoría» sin recorte a 320–430 (medido con
   canvas) y tarjetas de Ajustes compactadas: 3,95 pantallas a 390×844
   con el seed (objetivo ≤4; a 320 sigue siendo más largo).
7. **Hecho — detalles menores**: a) celda de día 46 px a 390 y ~44 px a
   375 reduciendo el padding de la tarjeta del calendario a 12 px; se
   corrige la afirmación v9 de ~44,6 px (medido entonces: 43 a 390, 41
   a 375). b) barras de «El bote por meses» con área tocable ≥24 px y
   scroll horizontal del gráfico. c) eje con abreviaturas de 3 letras
   (Ene…Dic) sin recorte. d) una sola barra por categoría: la del sobre
   si hay techo, la de proporción si no. e) `late()` ya fallaba al
   arrancar recorriendo los nombres registrados; queda cubierto por
   test. f) README sin la mención obsoleta a la copia con carpetas.

- Extra cazado por el barrido E2E de recortes: el título de Pendientes
  en Hoy se elipsaba a 320 px; ahora parte en dos líneas.
- Capturas antes/después de Hoy, Calendario Mes, editor de turno y
  Ajustes en oscuro y claro (16 PNG) fuera del zip, en
  `aine-capturas-v10/`.
- **Checklist manual en iPhone, pendiente de probar**: actualizar el
  service worker a aine-v61, exportar y compartir copia, importar,
  modo avión, entrar en un segundo aparato con onboarding vacío (debe
  preguntar, no subir), chips de repetir (punto 2) y bolsa de horas
  (punto 3) a mano.
