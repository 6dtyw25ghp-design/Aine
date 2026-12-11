# Áine — cambios (archivo histórico)

Entradas anteriores a la v10 (v9 y aine-v54 y antes), separadas del
`CHANGELOG.md` para que el principal solo lleve la versión actual.
Nada se ha borrado: esto es el resto, tal cual.

## Corrección final v9 (aine-v60, 2026-12-11)

- **Hoy, fila «Sin copia»**: a 390 px el subtítulo se elipsaba
  («nunca exp…») porque «Recordármelo en 7 días» dejaba sin sitio al
  texto. Ahora el subtítulo es «nunca exportada» y el botón «En 7
  días» (texto completo en su `aria-label`); el subtítulo ya no se
  elipsa, parte en dos líneas antes que cortarse. Medido en Chromium
  a 320/375/390: sin truncar y misma altura de fila (58 px).
- **Finanzas, cuenta sin fijar**: la píldora «sin fijar · toca para
  fijarlo» empujaba el nombre a «Efectivo …». Ahora la píldora es
  «sin fijar» (la pista completa va en el `aria-label` de la fila,
  con el saldo) y el nombre vive en su propio span: solo un nombre
  larguísimo se elipsa, la píldora nunca se corta y a 320 baja de
  línea si hace falta. Medido a 320/375/390: «Efectivo» y píldora
  enteros, fila a 56 px, sin desborde horizontal.
- Test de comportamiento/CSS nuevo en `tests/fase2-v9.test.mjs`;
  caché subida a `aine-v60` por cambiar JS/CSS servidos. Suite:
  **206 tests = 154 de comportamiento + 52 `[texto]`, 206/206 en
  verde** en ambas copias. Zip y vista previa regenerados; sin
  publicar.

## Fase 4 v9: calidad, mantenimiento y entrega (aine-v59, 2026-12-11)

### 4.1 Tests de comportamiento

- **Hecho — tests solo-texto marcados**: los 48 de `ui.test.mjs` y los 4
  de `fase4.test.mjs` llevan prefijo `[texto]` en el título y cabecera
  que lo explica: leen fuentes con regex y **no cuentan como cobertura
  de comportamiento**. No se ha roto ni borrado ninguno.
- **Hecho — conteo generado, no a mano**: `tests/count-tests.mjs`
  ejecuta la suite con el reporter TAP de `node:test` y clasifica por
  título. Resultado de esta entrega: **205 tests = 153 de
  comportamiento + 52 `[texto]`, 205/205 en verde** en ambas copias
  (`aine-plano/` y `argent-pwa/`).
- **Hecho — E2E Playwright solo tests**: `tests/e2e/` con su propio
  `package.json` (`playwright-core`), fuera de ASSETS del service worker
  y fuera del zip de la app; si Playwright o Chromium no están, se salta
  con aviso y código 0 sin tocar la suite de Node. 7 escenarios:
  arranque sembrado, barrido sin `undefined`/`NaN` en todas las
  pestañas y subvistas, tipos de turno con etiquetas, importe de
  12,50 € con el teclado, cerrar día (turno + bote), pagar un vencido
  con persistencia tras recarga, offline con service worker y decisión
  de sincronización sin base común (Supabase interceptado; Cancelar no
  sube ni baja nada). **Validado en esta entrega: 7/7 en verde en ambas
  disposiciones**, con `playwright-core` instalado solo en `/tmp` y el
  Chromium del entorno (ninguna dependencia entró en la app).
- **Hecho — seed desde el modelo**: `tests/seed.mjs` construye el estado
  con `emptyState`/`upsertBote`/`payRecurring`/`adjustAccount` (nada de
  JSON a mano que diverja); lo usan los tests de la fase, el E2E y el
  generador de la vista previa.
- **Parcial — fixture v3 y compatibilidad v3→v9**:
  `tests/fixture-v3.json` + tests en `tests/fase4-v9.test.mjs` comprueban
  saldos exactos (Efectivo 195,00 €, Banco 1.959,22 €), resumen de
  noviembre/diciembre, cero filas perdidas, invariantes vacíos,
  `normalizeState` idempotente e ida y vuelta de copia. Parcial porque
  no se conserva una exportación literal de la época v3 en el workspace:
  la fixture está reconstruida con el formato antiguo que
  `importBackup` acepta (schemaVersion 1, sin sobres, sin
  `movementIds`, sin `everyMonths`, categorías en lista única), que es
  lo que protege la compatibilidad real.
- **Hecho — arreglo cazado al validar**: una categoría con sobre y sin
  gasto pintaba «−0,00 €» en Finanzas; ahora usa `fmtSignedEUR` como el
  resto (test de comportamiento en rojo antes del cambio). Es el único
  cambio de código de la app en esta fase y el motivo de subir la caché
  a `aine-v59`.

### 4.2 Documentación

- **Hecho**: este `CHANGELOG.md` lleva solo la v9 (Fases 0–4); el resto
  (aine-v54 y antes) vive en `CHANGELOG-archive.md`, sin borrar nada.
- **Hecho — README**: tests con `node --test tests/*.test.mjs`, conteo
  generado, E2E (instalación, salto si falta, qué cubre), actualización
  del service worker (aviso, caché atómica, qué hacer si no llega),
  revisión anual de festivos contra el DOGV, rutina de copias en el
  iPhone y privacidad (sin cuenta no sale del aparato; con cuenta va a
  Supabase sin cifrado de extremo a extremo). Conteo de archivos del zip
  actualizado.
- **Hecho — SQL suelto sincronizado**: `aine-supabase.sql` (fuera del
  paquete) era una copia obsoleta sin el CHECK de tamaño; ahora es
  idéntico a `schema.sql` para que no diverja. No se ha borrado.

### 4.3 Estructura

- **No hecho, a propósito**: no se ha reestructurado más código. Los
  módulos ya salieron de `app.js` en la Fase 1 de arquitectura, el
  modelo es cohesivo y está cubierto por tests de comportamiento, y
  partirlo o consolidar la cascada CSS en la entrega final arriesga
  regresión visual/datos sin ganancia para el uso diario. Las deudas
  conscientes ya están documentadas en el README.

### Entrega v9 (sin publicar)

- `aine-plano.zip` y `aine-planov9.zip` regenerados (52 archivos:
  34 en raíz + 18 en `tests/`, sin `tests/e2e/`), verificados
  extrayendo en limpio y corriendo la suite dentro; ASSETS del service
  worker cubre todos los imports reales (test existente en verde).
- `aine-preview.html` regenerada sembrada con los datos de diciembre y
  **sin sesión** (borra sesión y metadatos de sync al sembrar); la PWA
  real sigue arrancando vacía.
- Capturas antes/después fuera del zip (`aine-capturas-v9/`, 20 PNG:
  Hoy, Finanzas, Calendario Mes/Semana y Ajustes, en oscuro y claro).
  **Parcial**: el «antes» es la última vista previa conservada antes de
  la v9 (semilla de diciembre, época aine-v34), no la v58 inmediata,
  porque esa preview ya no existía; aun así se ve el P0 original
  («undefined» en Semana) frente al después ya corregido.
- Sin publicar: nada se ha subido a GitHub Pages ni a ningún sitio.

### Checklist iPhone pendiente de probar (no consta probado)

- [ ] Actualizar a aine-v60 desde la PWA instalada: aviso, aceptar y
      recarga limpia con los datos intactos.
- [ ] Hoy/Finanzas/Calendario Mes y Semana/Ajustes en oscuro y claro:
      sin solapes y con la cápsula de la barra deslizando suave.
- [ ] Cerrar día y Apuntar bote con el teclado de importe.
- [ ] Pagar un vencido desde Finanzas · Pagos y comprobar el saldo.
- [ ] Modo avión tras instalar: abre y funciona sin conexión.
- [ ] Exportar copia a Archivos e importarla de vuelta.
- [ ] Con cuenta: «Sincronizar ahora» sin errores entre aparatos.
- [ ] Tema claro: contraste y barra de estado legibles.

## Fase 3 v9: pulido y accesibilidad (aine-v58, 2026-12-11)

- **Objetivos táctiles ≥44 px**: renombrar categoría (antes 33–41 de
  ancho con nombres cortos) y su papelera sin margen negativo que
  recortara el área; chips de una letra (repetir día) también a 44.
  Celda de día con hueco de 2 px entre celdas: a 390 px llega a
  ~44,6 px de ancho sin recortar el margen de la tarjeta; a 320 gana
  aire y nada desborda.
- **Texto ≥12 px** en todo lo informativo (meta de celda, etiqueta de
  estimación, balance de «Este mes», gráficas); etiquetas de pestaña
  fijas a 11 px, sin encoger con `vw` en pantallas estrechas. La
  palabra corta de la tira de semana se acorta («Prev.», «Fest.»,
  «Vac.») para caber a 12 px en 320; el nombre completo sigue en el
  `aria-label`.
- **Cerrar día / Apuntar turno**: precargan el turno previsto de ese
  día o, si no lo hay, el último trabajado (horas, modo partido,
  segundo tramo y descanso); 09–17 solo queda de reserva sin
  histórico. Si la fecha es hoy, el campo Fecha va plegado tras un
  resumen tocable de 44 px; otro día se muestra como siempre.
- **Título de mes a 320 px**: «Diciembre de 2026» completo en dos
  líneas dentro de la fila, sin ellipsis ni abreviatura.
- `<meta name="color-scheme" content="dark light">`. Sin imágenes de
  arranque iOS (`apple-touch-startup-image`): limitación documentada
  en el README (un PNG por tamaño frente a la subida plana; el fondo
  negro del manifiesto cubre la transición).
- Foco atrapado en hojas incluyendo `summary` (la Fecha plegada es
  alcanzable y no se salta al tabular hacia atrás); `inert`,
  `aria-live` del teclado y nombres accesibles intactos.
- 200/200 tests en verde en ambas copias (11 nuevos de comportamiento
  en `tests/fase3-v9.test.mjs`, en rojo antes del cambio). Sin publicar
  y sin regenerar zip/preview en esta fase.

## Fase 2 v9: reestructurar la interfaz (aine-v57, 2026-12-11)

- **Hoy**: cabecera «Hoy» con la fecha; aviso de copia en una fila de
  ~56 px con «Exportar» y «Recordármelo en 7 días» (preferencia local
  en `aine-prefs-v1`, sin tocar datos ni sincronización). Orden: Tu día
  (Cerrar el día y Apuntar bote visibles sin scroll en 375×667; turno y
  gasto solo desde el +), Pendientes si los hay, total y puedes gastar,
  Tu semana, Siguiente pago y turno, y fila compacta «Este mes» hacia
  Finanzas. Fuera las tarjetas El mes/Bote y los datos duplicados.
- **Finanzas**: selector Resumen | Movimientos | Pagos, con Resumen por
  defecto. Resumen: mes («Balance del mes», ya no «Queda»), cuentas,
  Gasto/Ingreso/Mover y una sola lista por categoría con el sobre
  integrado en la fila. Movimientos: filtros plegados tras «Filtrar»,
  chip conmutable «Solo pendientes» y lista por día. Pagos: Vencidos,
  Pendientes, Ya apuntados y Con fecha fija; los pendientes de Hoy
  enlazan aquí.
- **Calendario**: Mes | Semana | Resumen. Mes es calendario, leyenda y
  festivos plegados; Resumen concentra la analítica (cifras, gráficas,
  año, bolsa) y las listas plegables de turnos, bote y ajustes.
- **Ajustes** en orden: Cuenta y sincronización, Copia de seguridad,
  Calendario laboral, Dinero, Categorías, Festivos locales (formulario
  apilado, sin recorte del placeholder), Apariencia y Privacidad.
- **Barra de pestañas** más opaca (96–97 %) con desenfoque y degradado,
  etiquetas legibles en oscuro y claro, y aire inferior del contenido
  por encima de la barra más la zona segura.
- 189/189 tests en verde en ambas copias (9 nuevos de comportamiento en
  `tests/fase2-v9.test.mjs`, en rojo antes del cambio; la base medida
  antes de empezar era 180, no 181). Sin publicar y sin regenerar
  zip/preview en esta fase.

## Fase 1 v9: fiabilidad, privacidad y docs (aine-v56, 2026-12-11)

- **Privacidad coherente**: README con una sola sección de privacidad
  (fuera la contradicción «sin servidor, sin cuentas») y la misma
  redacción en Ajustes (Privacidad y Cuenta), bienvenida y hojas de
  cuenta/borrado: sin cuenta los datos no salen del aparato; con cuenta
  van a Supabase **sin cifrado de extremo a extremo** y quien administra
  el proyecto puede leerlos (las demás cuentas no, por RLS). Exportar y
  borrar la nube desde Ajustes; borrar la nube no borra la cuenta de
  acceso y se explica cómo pedir su eliminación a quien administra el
  proyecto, pensado para quien no es admin.
- **Supabase real y endurecido**: `schema.sql` en la raíz del paquete
  plano (no `supabase/`, para no romper la subida desde el iPhone),
  sincronizado con el bloque SQL de `SUPABASE.md`, con CHECK de tamaño
  `pg_column_size(data) <= 5242880` (~5 MiB, idempotente sobre tablas ya
  creadas), RLS y grants documentados. `SUPABASE.md` ya describe la
  subida real (PATCH condicionado a la marca leída / POST insert si no
  había fila; fuera el upsert con `on_conflict` también del código) y
  documenta desactivar el alta abierta o captcha en uso privado,
  confirmación por correo y contraseñas.
- **Menos subida**: hash canónico del estado (`stateHash`, claves
  ordenadas porque `jsonb` las reordena); si el contenido coincide con
  el de la nube no se resube el estado entero. Tamaño medido antes de
  subir (`stateBytes`, tope 5 MiB con aviso en claro). Crecimiento
  documentado: ~385 KB/año, ~1,9 MB a los cinco años por guardado, con
  plan (trocear o comprimir con migración) antes de acercarse al tope.
- **boot.js**: sin conexión (`navigator.onLine === false`) no se borra
  ninguna caché —es lo que permite abrir sin red— y se va directo a la
  pantalla de rescate, que no toca los datos guardados.
- **Copys**: tarjeta de copia con dos estados en Hoy y Ajustes (nunca
  exportada frente a antigua de N días); tipo de cuenta oculto si
  coincide con el nombre («Efectivo · Efectivo»); fuera el subtítulo
  huérfano «Dinero» de Finanzas; medidor de almacenamiento con los
  caracteres de las claves de Áine frente al tope práctico de 5M y aviso
  al 70 %, sin mezclar la caché de la app; interruptor de vibración solo
  si `'vibrate' in navigator`; fuera «si vienes de Argent en Muse» de la
  bienvenida (queda «Importar copia», importación intacta).
- **Colores de gráfica**: `--chart1`–`--chart4` nuevos en oscuro y claro,
  todos ≥3:1 frente a tarjeta y pista, distintos entre sí (≥1,4:1 por
  pares) y sin duplicados; test de contraste desde las variables CSS.
- **Festivos**: 2026 contrastado por web con el Decreto 100/2025 del
  Consell (DOGV de 7-7-2025) y la relación del BOE: los 12 festivos
  nacionales/autonómicos coinciden fecha a fecha, sin cambios. 2028 en
  adelante marcados estimados en Calendario y ahora también en Ajustes.
- 181/181 tests en verde (8 nuevos en `tests/fase1-v9.test.mjs`, que
  reproducían cada fallo antes de corregirlo). Sin publicar y sin
  regenerar zip/preview en esta fase.

## Fase 0 P0 v8→v9: undefined, celda y sync (aine-v55, 2026-12-11)

- **Tipos sin undefined**: `TYPE_LABEL`, `TYPE_SHORT` y `LEGEND` viven
  en `constants.js` y se importan directamente en Hoy, Calendario y
  hojas. Ya no pasan por `late()` de `app.js` (que envuelve funciones
  y al indexarlas daba `undefined` y el selector de turno vacío);
  `late()` solo admite funciones y lanza un error claro, también al
  arrancar, si un destino deja de serlo.
- **Celda de mes**: formateador compacto único `fmtEURCell` en el
  modelo (céntimos enteros, NBSP conservado): «25 €», «58,9 €»,
  «58,95 €» y desde 1.000 € «1,2 k €». La celda lleva día, color y un
  solo dato (bote si hay, si no horas), sin la barrita gris y sin
  encoger la letra por debajo de 11px.
- **Sync no pisa la nube**: `hasData` ya no cuenta `onboarded` solo;
  exige movimiento, turno, bote, pago, ajuste, saldo ≠ 0 o fijado, o
  ajustes/categorías distintos de los de partida (`PROFILE` y
  `DEFAULT_CATEGORIES` importados del modelo). Con datos en ambos
  lados y sin base común se abre hoja de decisión (usar la nube /
  usar este aparato / cancelar) en vez de pisar por marca de tiempo;
  cancelar no toca nada. Copias automáticas con rotación de tres
  huecos con sello, confirmadas en temporal antes de rotar, y la
  tercera restaurable desde Ajustes.

## Antes de la v9

El histórico anterior (aine-v54 y antes) vive en
[`CHANGELOG-archive.md`](CHANGELOG-archive.md).

## Auditoría general: datos, sync, interfaz y animaciones (aine-v54, 2026-12-11)

Auditoría honesta pedida por Adri («alguna mejora de código o detalle
por pulir: interfaz, animaciones, etc.»), con dos revisiones en
paralelo. Se aplicó solo lo que aporta; lo demás queda documentado
abajo como deuda consciente, sin forzar.

- **Sync, crítico**: la app vacía «tenía datos» porque `hasData`
  contaba los sobres vacíos `{gasto:{}, ingreso:{}}` que crea
  `emptyState()`: un aparato nuevo podía subir su vacío y pisar los
  datos reales del otro. Ahora un sobre solo cuenta si tiene techos.
- **Sync, carrera entre aparatos**: la subida ya no es un upsert
  incondicional; va condicionada a la marca `updated_at` leída
  (PATCH con condición, o insertar si no había fila). Si el otro
  aparato subió entre lectura y escritura, no se pisa nada: se
  redecide enseguida y, si hay conflicto, queda copia automática.
- **Datos dañados parseables**: un `aine-data-v1` que es JSON válido
  pero escalar, lista o con una colección que no es lista ya no se
  sanea en silencio ni se sobrescribe al arrancar: entra en el flujo
  de datos dañados, con respaldo del texto y decisión de Adri.
- **Versión futura enmascarada**: importar ya mira el
  `schemaVersion` mayor entre envoltorio y estado (la descarga de
  sync envolvía con la versión propia y degradaba datos de una Áine
  más nueva); `normalizeState` también respeta `version` futura.
- **Copia automática con rotación**: dos huecos
  (`aine-auto-backup` y `-prev`, restaurable desde Ajustes); un
  segundo conflicto/importación ya no destruye el salvavidas del
  primero.
- **Invariantes**: la bolsa de horas (ids, fechas, minutos) y
  `salaryCents` entran en `assertInvariants`, la red que protege
  importaciones y descargas de sync.
- **Código**: fuera los wrappers de respaldo del modelo en `app.js`
  (deuda consciente cerrada: el modelo viaja en la misma caché
  atómica, las ramas «por si falta» eran inalcanzables; quedan
  adaptadores finos), fuera el alias muerto `allPayments` y el
  `'naturales'.toString()` duplicado. `dispatch` respeta
  `persist`/`renderAfter` también en la rama con deshacer, y
  `boot.js` ya no se cuelga si Cache Storage no responde.
- **Interfaz/animaciones**: «pago vencido» en Semana con contraste
  AA en oscuro, claro y sobre pastel (antes 2,1–4,3:1); foco visible
  en `.text-input`; las barras de gráficas/sobres/flujo solo crecen
  al entrar en la pestaña, no en cada repintado (tocar un mes o un
  filtro ya no re-anima todo); etiqueta de importe semanal sin
  solape a ≤380 px; clases CSS probadamente muertas fuera
  (`.state-dot`, `.grid3`, `.big-section`, `.row.divided`,
  `.cat-bar.budget-bar`). Curvas y duraciones smooth tipo iOS
  intactas: no había nada que tocar ahí.
- Dejado a propósito: consolidación grande de la cascada CSS
  (150 selectores repetidos por capas históricas; riesgo visual sin
  ganancia), encadenado de hojas a 80 ms (velocidad deliberada; si
  en el iPhone se nota «pop», se revisa), previsión contando bote
  pendiente antiguo (es «si cobras lo pendiente», estimación
  etiquetada), virtualización, TypeScript, selección múltiple,
  háptica/Liquid Glass en web iPhone y QA en dispositivo.
- 163/163 tests en verde (8 nuevos en `tests/auditoria-v54.test.mjs`);
  caché `aine-v54`. `aine-data-v1` intacto. Sin publicar: subir el
  zip a GitHub y tocar «Actualizar». Esta subida importa: lleva las
  correcciones de sync y datos dañados.

## Media de bote, gráfico de sobres y pago vencido (aine-v53, 2026-12-11)

- Tres retoques de lectura rápida propuestos y aprobados por Adri,
  sin ruido nuevo y con la identidad dark/silver intacta:
  - **Hoy**: el bote del mes lleva al lado su media diaria
    (total ÷ días con bote, céntimos exactos) en la métrica del
    dashboard y en el bloque «Bote»; sin bote este mes no se inventa
    ninguna media.
  - **Finanzas**: «Sobres del mes» es ahora un gráfico por categoría
    frente a su techo: cada barra llega hasta lo gastado y una marca
    vertical señala el techo, con escala honesta (el carril es el
    mayor de techo/gastado, así pasarse se ve más allá de la marca
    sin recortar el exceso). Nivel ámbar al acercarse y rojo al
    pasarse, como antes; sin sobres, un estado vacío explica cómo
    poner el primer techo desde «Por categoría».
  - **Calendario**: punto rojo discreto en la esquina de los días
    con pago vencido (mes, semana y tira de Hoy), con leyenda
    «Pago vencido» y etiqueta accesible con nombre e importe; en
    Semana también se lee «pago vencido: …» en la fila. Solo vencidos
    de verdad: hoy, futuro y apuntados no marcan. Se calcula una vez
    por pintado con firma, no por celda.
- Animación de las barras de sobres con la curva iOS del sistema
  smooth (transform, reduced motion respetado); punto y marca
  legibles en oscuro, claro, pastel y colores forzados.
- 155/155 tests en verde (2 nuevos: vencidos por fecha en el modelo
  y regresión de interfaz de los tres retoques); caché `aine-v53`.
  Datos, sync y `aine-data-v1` intactos. Sin publicar: subir el zip
  a GitHub y tocar «Actualizar».

## Swipe de calendario paginado (aine-v52, 2026-12-11)

- Captura de Adri en Calendario Mes: al desplazar con el gesto, la
  rejilla se movía sin las letras de la semana, quedaba cortada y
  desalineada, asomaba fuera de la tarjeta y el mes vecino no entraba.
  Causa: el swipe transformaba solo `#cal-grid` (y `#week-rows` en
  Semana) sin recorte, con las letras quietas y huecos de columna
  distintos (5 px frente a 4 px).
- Ahora mes y semana paginan tipo iOS: cada panel lleva letras +
  rejilla (o las 7 filas) y los paneles anterior/siguiente ya están
  pintados a los lados, inertes y sin acciones, dentro de un viewport
  con `overflow:hidden`. Seguimiento 1:1 con el dedo, goma solo pasado
  el panel vecino, asentamiento smooth con la curva iOS y altura que
  acompaña a la del vecino (meses de 5/6 semanas sin salto). Al soltar
  sin llegar o al cancelar (`touchcancel`, segundo dedo) vuelve exacto
  a 0 y limpia los estilos en línea; re-agarrar a mitad parte de la
  posición visual. El repintado tras paginar no re-anima la entrada.
- Flechas, Hoy y salto de mes intactos: su animación mueve ahora el
  bloque entero. Gestos equivalentes revisados: filas swipe ya
  recortaban (`overflow:hidden`) y la cápsula de la barra vive dentro
  de la barra; sin cambios ahí.
- 153/153 tests en verde (regresión nueva del swipe paginado); caché
  `aine-v52`. Datos y `aine-data-v1` intactos. Sin publicar: subir el
  zip a GitHub y tocar «Actualizar».

## Animaciones smooth tipo iOS (aine-v51, 2026-12-11)

- Todas las animaciones con muelles y curvas nativas de iOS, sin
  volver lentas las duraciones de v50: `--ease-ios`
  cubic-bezier(.32,.72,0,1) en hojas/páginas/calendario, `--spring`
  (.25,1.08,.35,1) en la cápsula y `--spring-soft` (.28,1.03,.36,1),
  casi críticamente amortiguado, en segmentados, swipe, toast,
  botones, interruptor y latido del importe. Fuera el overshoot
  1.25/1.3 que rebotaba. Bloque final de CSS que unifica cada
  selector animado (botones, filas, chips, teclado, barra compacta,
  pestañas, páginas, tarjetas, hojas, scrim, segmentados, switch,
  onboarding, calendario, swipe, desplegables, búsqueda, toast,
  gráficas y barras de progreso por transform). Solo
  transform/opacity; reduced motion intacto.
- **Cierre de hojas rápido y smooth** (Cerrar el día, Apuntar bote,
  Apuntar turno, Gasto y el resto): 240→190 ms (contextuales
  220→160), arranca ya sin pendiente muerta, parte de la posición
  visual actual al interrumpir la entrada o la vuelta del arrastre,
  timer exactamente igual a la animación y encadenado
  menú→formulario a 80 ms con entrada corta de 280 ms, sin espera
  muerta. Cierre por arrastre 140–220 ms según inercia, con timer
  de seguridad; cancelar el arrastre vuelve sin rebote y el scrim
  acompaña al dedo.
- Continuidad al interrumpir en todo: la cápsula parte de su
  posición visual (no del destino anterior), escala gradual al
  arrastrar sin pop, fundido continuo sobre Añadir y momento iOS
  al soltar (flick proyecta la pestaña destino). Segmentados
  continúan desde la pastilla visible; toast sale desde donde se ve.
- Gestos 1:1 con goma elástica iOS y velocidad suavizada (media
  exponencial): barra, filas swipe (asentamiento 170–320 ms según
  distancia/inercia) y calendario mes/semana, que ahora siguen al
  dedo con flick y vuelta suave en vez de no moverse hasta soltar.
- Página sin doble transform (fundido + tarjetas), pestañas con
  dirección real de 16 px, cascada más corta y suave, hoja sin pop
  de opacidad, toast de recorrido corto y presión de botones/teclas
  sin escala exagerada. Sin parpadeos: doble rAF al colocar cápsula
  y pastillas, y reduced motion sin fotogramas intermedios.
- 152/152 tests en verde (nueva regresión que inventaría cada
  animación del sistema smooth); caché `aine-v51`. Datos y
  `aine-data-v1` intactos. Sin publicar: subir el zip a GitHub y
  tocar «Actualizar». La sensación final se comprueba en el iPhone.

## Animaciones ágiles y auditoría general (aine-v50, 2026-12-11)

- Adri notaba animaciones lentas: era la cola de asentamiento, no la
  fluidez (sin blur ni layout animado; solo transform/opacity). Hoja
  550→400 ms (contextual 550→320, con su animación propia recuperada),
  cápsula 560→360, página 380→280, cascada de tarjetas 550+340 de
  delay → 360+125, barras 850+35·i → 550+20·i con tope, segmentado y
  swipe 450→300, toast 450→320, botón 380→100 al pulsar/220 al soltar,
  mes/semana 380/440→280/300, barra compacta 360→260.
- Timers que bloqueaban: escudo anti-ghost 800→400 ms (se comía toques
  legítimos), busy de botones 600→300, encadenado menú→formulario
  285→170, cierre de hoja igualado a su animación (240), pulsación
  larga 480→450. Curvas e identidad intactas.
- **Crítico corregido**: `$` sin importar en sheets-dia/dinero/misc y
  view-calendario, y `syncClient` sin desestructurar en view-hoy:
  Hoy caía a rescate y guardar en hojas lanzaba ReferenceError en la
  PWA modular (la vista previa concatenada lo enmascaraba). Regresión
  que escanea cada módulo real buscando helpers sin importar.
- **Sync**: guardar sin cambios al arrancar ya no marca dirty (abrir un
  segundo aparato podía sobrescribir la nube más nueva); una edición
  durante la descarga ya no se pisa; logout/borrado invalidan un sync
  en vuelo; errores permanentes no se reintentan en bucle; `hasData`
  cuenta sobres y categorías propias.
- **Datos**: «solo pendientes» funciona en febrero y meses de 30 días
  y en «Todo» incluye vencidos sin listar un año futuro; importar y
  restaurar piden confirmación con resumen y guardan lo actual como
  copia automática (intercambio); CSV con protección anti-fórmulas;
  dispatch ya no anuncia éxito si guardar falla; vacaciones por rango
  sin doble conteo y desglosadas por año; otra pestaña cierra la hoja
  abierta en vez de guardar sobre objetos huérfanos.
- **Interfaz**: turno sin fin ya no imprime «9:00–null» ni rompe la
  semana; bolsa admite ajustes de minutos exactos (100 min); descanso
  importado no estándar se conserva; etiquetas de Finanzas según
  rango/mes y filtros huérfanos ignorados; festivos con copy honesto
  (nacionales y valencianos, calculados por reglas fuera de 2026–2030);
  la oferta de actualización del SW se reofrece si caduca.
- 151/151 tests en verde; caché `aine-v50`. Datos y `aine-data-v1`
  intactos. Sin publicar: subir el zip a GitHub y tocar «Actualizar».

## Pie de hoja limpio y botón centrado (aine-v49, 2026-12-11)

- Fuera el degradado sobre el pie de las hojas: oscurecía el selector
  Estado (Ya cobrado/Pendiente) en Bote. El contenido se ve limpio
  hasta el botón de guardar, separado solo por la línea del pie.
- Botón de guardar centrado en todas las hojas: el pie sangra hasta
  los bordes con ancho explícito y márgenes simétricos; antes el
  `max-width:100%` de los hijos de la hoja lo capaba y, con el margen
  negativo, el botón quedaba desplazado a la izquierda.
- Revisados los fundidos equivalentes: bajo la barra inferior queda
  uno corto y muy suave (sin banda oscura; fuera con transparencia
  reducida) y la cabecera compacta ya era opaca, sin degradado.
- Regresión en `tests/ui.test.mjs`; caché `aine-v49`.

## Pie de hoja sin solapes (aine-v48, 2026-12-11)

- **Fallo de la captura de Adri corregido**: el pie «Guardar bote» era
  `sticky` dentro del scroll de la hoja y al abrir se pegaba sobre el
  selector de método Efectivo/Tarjeta/Mixto (igual en Cerrar el día).
  Ahora la hoja normal es flex en columna: asa y cabecera fijas, el
  cuerpo desplaza en `.sheet-scroll` y el pie queda en el flujo
  reservando su alto, con fundido de borde de scroll que no captura
  toques. Al desplazar hasta el final, el último campo queda entero
  sobre el pie. Aplica a todas las hojas con botón de guardar.
- Revisados los demás fijos: con hoja abierta el toast va arriba (abajo
  taparía el pie); la barra inferior y la compacta ya quedan inertes
  tras la hoja y el contenido de página reserva 224 px bajo la barra.
- Regresión en `tests/ui.test.mjs`; caché `aine-v48`.

## Rendimiento y cierre, Fase 5 (aine-v47, 2026-12-11)

- **Fallo grave encontrado y corregido**: `view-finanzas.js` usaba
  `swipeRow` sin desestructurarlo del contexto ni estar en `appCtx`, así
  que la app modular publicada lanzaba `ReferenceError` en cuanto Finanzas
  pintaba un movimiento o un pago. La vista previa concatenada lo
  enmascaraba (allí todo comparte ámbito) y ningún test pintaba Finanzas
  con filas. Ahora `swipeRow` va en el contexto y hay regresión que pinta
  Finanzas con movimientos de verdad.
- Rendimiento medido (10.000 movimientos sintéticos): el modelo filtra en
  ~3 ms; el cuello es el DOM. Finanzas pinta como mucho 120 filas de
  movimientos/pendientes y amplía de 120 en 120 con «Mostrar más»;
  cambiar filtro o mes reinicia el límite. Sin virtualización a propósito
  (rompería swipe/long-press/foco); queda documentado en el README.
- Validación final: 149/149 tests en verde en ambas copias y desde el zip
  limpio (3 nuevos en `tests/fase5.test.mjs`: regresión swipeRow, límite
  de pintado y coste de filtrar 10.000 movimientos). Flujos clave cubiertos
  por tests/código: onboarding, cerrar día, bote, pago recurrente,
  import/export, login/sync y errores de red, actualización SW atómica
  manual, claro/oscuro con contraste WCAG. La sensación en iPhone sigue
  siendo comprobación en dispositivo (QA del README).
- README al día: arquitectura por módulos, subida desde iPhone contando
  archivos (41 en el zip; 32 de app en raíz + 9 de tests), rendimiento y
  lista final de deudas conscientes con motivos.
- Datos, sync e identidad intactos; `aine-data-v1` sin tocar. Caché
  `aine-v47`.

## Pulido UI/UX/A11y, Fase 4 (aine-v46, 2026-12-11)

- Hoy: bote pendiente de cobrar destacado con banda ámbar tocable (días esperando, desde cuándo e importe si consta) y métrica «Por cobrar»; la previsión se etiqueta siempre como estimación («Cierre previsto · estimación») y su bloque se anuncia así.
- Calendario: la vista semanal anuncia con VoiceOver fecha, hoy, tipo de día, festivo, turno y bote (o pendiente); segmentado Mes/Semana con `aria-pressed`; salto rápido con rejilla de los 12 meses del año mostrado además del campo mes y los años; legibilidad reforzada a ≤360 px (tarjetas, leyenda, semana y navegación).
- Hojas: Tab/Shift+Tab ciclan dentro de la hoja (el fondo ya era inert); el importe del teclado y los toasts ya vivían en regiones `aria-live`.
- Modo claro: acento silver con más personalidad (grafito azulado `#4c5261`, sin perder el carácter silver) y contraste de chips/pasteles del calendario verificado en el test WCAG (pares texto/fondo pastel en oscuro y claro ≥4,5:1).
- Háptica diferenciada donde la plataforma la permite (toque, guardado y error con patrones distintos); en iPhone web `navigator.vibrate` no existe y Ajustes lo dice en claro, sin fingirla.
- Empty states, toasts tipados (✓/i/!) y microcopy cercano mantenidos. Datos y sync intactos; `aine-data-v1` sin tocar. Caché `aine-v46`; 146/146 tests en verde en ambas copias y desde el zip limpio (4 nuevos en `tests/fase4.test.mjs`).

## Producto, Fase 3 (aine-v45, 2026-12-11)

- Presupuestos/sobres ligeros por categoría: techo mensual opcional en `settings.budgets` (campo nuevo retrocompatible, sin subir `schemaVersion` ni tocar `aine-data-v1`; una copia anterior sin el campo se migra a `{}` y está testeado), aviso visual al acercarse (≥80 %) y al pasarse en Finanzas, sección «Sobres del mes» y edición desde el menú de cada categoría. Renombrar una categoría mueve su sobre; borrarla lo quita sin resucitarlo en el destino.
- Filtros rápidos en Finanzas: cuenta, categoría, rango (mes, 30 días, 3 meses, todo) y solo pendientes (pagos por apuntar y bote por cobrar, incluido el pendiente sin importe). Selección múltiple no entra: con swipe/editar por fila ya se resuelve sin complicar la lista.
- Recurrentes: «Último día del mes» explícito (`lastDay`, importable también como `day: 'last'`), calendario de vencimientos próximos 30 días y estados pendiente/hoy/vencido/pagado como ya se pintaban, ahora también en esa lista.
- Export CSV de movimientos y de bote desde Ajustes, además del JSON: separador `;`, coma decimal y BOM para Excel/Numbers es-ES, con escapado de notas.
- Privacidad en claro en Ajustes y en la bienvenida: sin cuenta todo vive en el dispositivo; con cuenta, en tu Supabase y solo tu sesión lo ve; sin publicidad ni rastreadores; ojo con compartir copias/CSV.
- Histórico local ligero de últimas acciones en Ajustes: solo etiquetas y fecha, máximo 20, en `localStorage` aparte (no entra en `aine-data-v1` ni se sincroniza), borrable.
- De paso, Ajustes recibía `syncClient`/`localHolidayEntries` sin inyectar: ahora van en el contexto como el resto.
- Caché `aine-v45`; 142/142 tests en verde en ambas copias y desde el zip limpio (5 nuevos en `tests/fase3.test.mjs`).

## Robustez y tests, Fase 2 (aine-v44, 2026-12-11)

- Sin cambio visible salvo robustez: 18 tests nuevos de interacción en `tests/interaction.test.mjs` con DOM mínimo propio (sin jsdom ni dependencias): cerrar día con Deshacer, bote pendiente/cobrado/editar sin duplicar, pago recurrente sin doble cobro, import/export e import dañado sin mutar, conflictos de sync no cubiertos, errores de red de sync (offline, 500 no-JSON, 401 con refresh, timeout, sin sesión) y accesibilidad básica (roles, nombres y contraste WCAG calculado de las variables reales, 13 pares oscuro/claro ≥4,5:1).
- `assertInvariants` ahora se aplica tras importar/restaurar copia y tras descargar de la nube: un estado con problemas graves no sobrescribe lo local. Único tolerado: pago fijo apuntado fuera de su ciclo actual (dinero real ya apuntado). El chequeo va en los puntos de entrada, no dentro de `importBackup`, porque `normalizeState` lo usa al arrancar y rechazar ahí vaciaría lo local.
- `sw.js`: `ASSETS` agrupado por categorías con comentarios, mismos assets, atómico y actualización manual sin `skipWaiting` automático, como siempre.
- `SUPABASE.md` nuevo: contrato de `public.aine_data`, SQL completo, RLS + grants (lección 42501), claves publishable/`service_role`, Site/Redirect URL, conflictos y borrado de nube frente a cuenta.
- `aine-data-v1` intacto. Caché `aine-v44`; 137/137 tests en verde en ambas copias y desde el zip limpio.

## Arquitectura Fase 1, Pasos 8, 9 y 10 (aine-v43, 2026-12-11)

- Sin cambio visible ni de comportamiento: `app.js` baja de 2.486 a 827 líneas y queda como raíz de composición (arranque en orden, cabecera, `renderInner` + binding de eventos y listeners globales).
- Paso 8: renders por pestaña en `view-hoy.js`, `view-calendario.js`, `view-finanzas.js` y `view-ajustes.js` (constructores HTML; el binding sigue en `renderInner`). Paso 9: hojas de acción en `sheets-dia.js` (bolsa, bote, turno, cerrar día, día y menús), `sheets-dinero.js` (movimientos, pagos, cuentas y categorías) y `sheets-misc.js` (menú Añadir, búsqueda y copia de seguridad). Todas factories con un único contexto inyectado: estado siempre fresco con `getState()`, navegación con getters/setters y funciones entre módulos con envoltorios tardíos, sin ciclos de imports ni estado capturado.
- Paso 10: `dispatch.js` con `dispatch({ msg, mutate, undo, persist, renderAfter, after })` envolviendo `withUndo` (foto previa -> mutación -> save -> render -> toast con Deshacer; `scheduleSync` ya va dentro de `save()`). Migrados todos los `withUndo` sueltos (35) y la navegación save/render suelta de acciones (cat-kind, goto, hora-more, month, today, fin-cat-kind); los guardados con rollback propio (tema, vibración, ajustes, categoría nueva) se quedan como están a propósito, porque su orden de recuperación es deliberado.
- Tests nuevos (2): dispatch con/sin deshacer (orden mutación/save/render/toast/after y navegación sin save) y `view-finanzas` pintando con `getState` fresco tras reasignar el estado entero. Asserts existentes adaptados a la extracción con el mismo intent (`getState()`, `getCatKind()`, `setSkipTypedOnce`, slice de Finanzas y caché v43).
- Los 8 módulos nuevos en `ASSETS` de ambos `sw.js` y en el script `sync-aine-argent.sh`; `aine-data-v1` intacto. Caché `aine-v43`; 119/119 tests en verde en ambas copias y desde el zip limpio. Ojo al subir desde el iPhone: son 8 archivos más que seleccionar (dispatch, view-* y sheets-*); si falta uno, la caché atómica no activa la versión nueva y la anterior sigue sirviendo.

## Arquitectura Fase 1, Pasos 6 y 7 (aine-v42, 2026-12-11)

- Sin cambio visible ni de comportamiento: sigue la extracción incremental de `app.js` (de 2.774 a 2.487 líneas).
- Paso 6: `store.js` con carga/guardado, flujo de datos dañados, preferencias y el estado con `getState`/`setState`, como factory `createStore(ctx)`. Orden de arranque exacto: crear el store carga el estado y respalda el texto dañado antes que nada, las preferencias se cargan con `loadPrefs()` en el mismo punto de antes y `save()` sigue bloqueado mientras la decisión sobre datos dañados esté pendiente. `onLocalChange`/`notify` enlazan tarde con sync-ui/toast; en `app.js` queda un espejo local del estado y toda reasignación pasa por `setState`.
- Paso 7: `sync-ui.js` con el pegamento de cuenta/sync (runSync con conflictos y copia automática previa, hojas de auth/recuperación/borrado de nube, píldora de estado) como factory `createSyncUI(ctx)`, creado en el mismo punto del arranque; `sync.js` no se toca.
- Tests de módulos nuevos (2): datos dañados bloquean `save()` hasta decidir con respaldo del texto y preferencias con `calcOpen` conservado; sync-ui sin sesión es local, `runSync` no-op y errores 42501/404 clasificados. Un assert existente adaptado a la extracción (`corrupt.decisionPending`), mismo intent.
- `store.js` y `sync-ui.js` añadidos a `ASSETS` de ambos `sw.js` y al script `sync-aine-argent.sh`; `aine-data-v1` intacto. Caché `aine-v42`; 117/117 tests en verde en ambas copias y desde el zip limpio.

## Arquitectura Fase 1, Pasos 4 y 5 (aine-v41, 2026-12-11)

- Sin cambio visible ni de comportamiento: sigue la extracción incremental de `app.js` (de 3.354 a 2.774 líneas).
- Paso 4: `sheets.js` con el escudo anti-ghost-tap y open/close/chain/history + arrastre para cerrar, movidos verbatim sin mejorar nada en el mismo paso, como factory `createSheets(ctx)` con `render` y `consumeDayRefresh` inyectados; `chainToken` vive en el módulo y fuera solo se invalida con `bumpChainToken()`.
- Paso 5: `gestures.js` con la barra de pestañas y su cápsula, pulsación larga, filas deslizables y swipe de calendario (mes y semana), como factory `createGestures(ctx)`; de `sheets.js` solo depende por el escudo y `bumpChainToken` inyectados, la pestaña se lee/escribe con `getTab`/`setTab` y el swipe avisa con `onSwipeWeek`/`onSwipeMonth`, sin capturar estado.
- `currentTranslate` y `scrollTopSmooth`, puros y compartidos por hojas/gestos/app, pasan a `util.js` tal cual.
- Tests de módulos nuevos (2): el escudo de `sheets.js` consume solo el click fantasma tras abrir hoja y el toque real queda intacto; `gestures.js` sin DOM (swipeRow, supresión de click, swipe de calendario sin rejilla). Dos asserts existentes adaptados a la extracción con el mismo intent (límite del snippet del ghost-tap e indentación de la factory).
- `sheets.js` y `gestures.js` añadidos a `ASSETS` de ambos `sw.js` y al script `sync-aine-argent.sh`; `aine-data-v1` intacto. Caché `aine-v41`; 115/115 tests en verde en ambas copias y desde el zip limpio.

## Arquitectura Fase 1, Pasos 2 y 3 (aine-v40, 2026-12-11)

- Sin cambio visible ni de comportamiento: sigue la extracción incremental de `app.js` (de 3.493 a 3.354 líneas).
- Paso 2: `keypad.js` con el teclado de importe (HTML, rápidos aprendidos, repetición al borrar, teclado físico) como factory `createAmountKeypad({ getState, vibrate })`; los rápidos se leen del estado fresco en cada pintado, nunca de un objeto capturado.
- Paso 3: `toast.js` con toasts tipados y deshacer en cadena como factory `createToast(ctx)`, con `ctx = { getState, setState, save, render, closeSheet, bumpChain, vibrate }`; el círculo toast↔hojas/render se resuelve por inyección, sin imports circulares. `clearUndo()` sustituye a tocar la pila desde fuera (descarga de sync y evento `storage`); `snapshot`/`pushUndo` se exportan para importar/restaurar copia, que ya los usaban.
- Tests nuevos `tests/modules.test.mjs` (2) con DOM mínimo: deshacer tras reasignar el estado entero vuelve a la foto correcta y la cadena no resucita tras `clearUndo()`; los rápidos del teclado siguen al estado fresco. El temporizador del toast usa `unref` si existe para no retener Node en tests (en el navegador no cambia nada).
- `keypad.js` y `toast.js` añadidos a `ASSETS` de ambos `sw.js`; `aine-data-v1` intacto. Caché `aine-v40`; 112/112 tests en verde (los 110 anteriores más los 2 de módulos) en ambas copias y desde el zip limpio.

## Arquitectura Fase 1, Pasos 0 y 1 (aine-v39, 2026-12-11)

- Sin cambio visible ni de comportamiento: preparación y primera extracción de módulos, incremental y verificable.
- Paso 0: helper `tests/sources.mjs` que concatena las fuentes de interfaz (los tests ya no dependen de que todo viva en `app.js` ni de la disposición plana/con carpetas), test nuevo que cruza los imports reales contra `ASSETS` de `sw.js` y comprueba que todo asset existe, y script `sync-aine-argent.sh` (fuera del paquete) que sincroniza aine-plano → argent-pwa verificando cada archivo con `cmp`.
- Paso 1: `util.js` puro y sin estado con `$`, `esc`, `fmtDate`, `monthName`, `capFirst`, `reducedMotion`, `announce` e `ICON_PATHS`/`icon`, extraídos tal cual de `app.js`; import relativo válido en raíz y en `js/`, y `util.js` añadido a `ASSETS` de ambos `sw.js`.
- `aine-data-v1` intacto. Caché `aine-v39`; 110/110 tests en verde (los 109 anteriores más el de imports↔ASSETS) en ambas copias y desde el zip limpio.

## Meses con mayúscula inicial (aine-v38, 2026-12-11)

- Títulos de mes con la primera letra en mayúscula («Diciembre de 2026») en la navegación del Calendario y de Finanzas, en «El mes · …» de Hoy, en «Por categoría · …» y en las etiquetas/aria de la gráfica por meses. Dentro de frases sigue en minúscula por gramática («Turnos de diciembre», «El mes de diciembre, en claro»).
- Caché `aine-v38`; 109/109 tests en verde en ambas copias y desde el zip limpio.

## Pulido fino y perfeccionamiento (aine-v37, 2026-12-11)

- Hoy definitivo: cabecera con estado, bote de hoy/del mes, bolsa y vacaciones restantes, próximo pago como línea tocable, acciones rápidas jerarquizadas y empty cálido con salida clara.
- Feedback consistente: toast único con ✓ guardado / i aviso / ! revisar (nunca check verde en un error), duración por tipo y deshacer pausable.
- Semana útil: tipo, horario, horas, bote e impacto en bolsa, hoy evidente y acción rápida + para apuntar el bote de ese día sin salir de la semana.
- Menú Añadir contextual con frecuentes arriba y secundarias discretas («También puedes»).
- Listas: movimientos agrupados por día con ingreso/gasto/bote diferenciados (monedas ámbar para bote), swipe editar/borrar y vacíos con CTA.
- Sync transparente: píldora de estado visible en Hoy y Ajustes (sincronizado, en cola, sin conexión, problemas) con última sincronización en Ajustes.
- Precisión visual e interacciones: targets ≥44px, botones unificados, claro al nivel del oscuro, teclado numérico tabular y microcopy cercano sin textos técnicos.
- Caché `aine-v37`; 109/109 tests en verde en ambas copias y desde el zip limpio.

## Rediseño de interfaz (aine-v36, 2026-12-11)

- Hoy es dashboard del día: tipo de día con chip de estado, bote de hoy y del mes, bolsa, próximo pago y acciones rápidas visibles (Cerrar el día, Apuntar bote, Apuntar turno, Gasto); día en blanco con mensaje útil.
- Onboarding guiado en 3 pasos (dinero, jornada, vacaciones) con explicación de cada dato y campos limpios sin botones ±.
- Empty states humanos con CTA en Finanzas, Calendario, búsqueda y año; mes en blanco en Calendario con acciones directas.
- Finanzas: Entra/Sale diferenciados por color y punto, «sin fijar · toca para fijarlo» en píldora ámbar, movimientos agrupados por día con icono de tipo y swipe editar/borrar.
- Calendario: etiqueta de estado en cada celda (Libre, Vacac., Festivo…) más barra de estado, hoy con doble anillo reforzado, semana con chip de tipo denso y leyenda discreta.
- Navegación: pestaña activa con más peso, barra con contraste reforzado en claro, menú Añadir contextual según pestaña con frecuentes arriba, buscador en píldora menos invasivo y toasts con check de confirmación.
- Pulido: cards con más profundidad en claro, contraste tipográfico, radios y targets consistentes. Identidad intacta: dark principal, silver contenido, premium iOS.
- Caché `aine-v36`; 108/108 tests en verde en ambas copias y desde el zip limpio.

## Cuenta completa y pasada de detalle (aine-v35, 2026-12-11)

- «He olvidado mi contraseña» en Entrar: correo de recuperación, enlace que vuelve a Áine y hoja de contraseña nueva; el token de confirmación ya no se queda en la URL.
- Al volver a primer plano se comprueba la nube aunque no haya cambios locales (freno de 30 s): editar en otro aparato se descarga sin reabrir.
- «Borrar mis datos de la nube» en Ajustes: borra la fila de Supabase y cierra sesión; lo local queda intacto.
- Conflicto en ambos sentidos: si ambos aparatos editaron, lo que se pisa queda antes en la copia automática previa, también cuando gana lo local; un reloj adelantado ya no bloquea la sincronización. Refresco de sesión deduplicado y consciente de otras pestañas; peticiones con timeout.
- Interfaz: toast sobre las hojas, menú contextual arrastrable sin cancelación, descarga de sync cierra la hoja obsoleta, barra coherente al arrastrar a Añadir, detalle apilado en Hoy/Añadir, nombres accesibles en pagos, importe anunciado, semántica de pestañas válida, contraste de gráfica/etiqueta, deshabilitados visibles, foco en búsqueda, festivo local escapado y cifras que no se truncan.
- Modelo: previsión respeta «el bote cuenta como ingreso» apagado, editar el bote no mueve la pata de cuenta, una colección dañada no vacía el resto del estado y los enlaces colgantes se sueltan al importar.
- Caché `aine-v35`; 107/107 tests en verde en ambas copias y desde el zip limpio.

## Ghost tap del botón Añadir (aine-v34, 2026-12-11)

- Al soltar en el + la hoja «¿Qué apuntas?» se abría en pointerup y el click sintético posterior caía sobre la fila bajo el dedo (Ingreso/Transferencia), encadenando otra hoja sin tocarla. Escudo anti-ghost-tap en captura: consume solo ese primer click si llega pronto y cerca del punto de suelta; el siguiente toque real funciona.
- Mismo escudo para hojas abiertas con el dedo aún abajo (pulsación larga), arrastre de hoja capturado y cambio de pestaña desde la barra; encadenar desde una fila no hereda escudo.
- Modal desde el primer instante: raíz de hojas a pantalla completa, fondo sin toques e inerte también durante la salida de la hoja.
- Caché `aine-v34`; 101/101 tests en verde en ambas copias y desde el zip limpio, con simulación del escenario del vídeo.

## Permiso de tabla Supabase (aine-v33, 2026-12-11)

- La tabla aine_data existía pero sin grant para el rol authenticated: PostgREST devolvía 42501 «permission denied» y Áine lo clasificaba como tabla ausente. SQL actualizado con grant select/insert/update/delete a authenticated y recarga de esquema; el error 42501 ahora se muestra como falta de permiso.

## Cuenta y sincronización con Supabase (aine-v32, 2026-12-11)

- Cuenta opcional por correo y contraseña (API REST de Supabase Auth, sin SDK): sesión persistente, refresco de token, cerrar sesión en Ajustes y «Entrar con mi cuenta» en la bienvenida para recuperar datos en otro aparato. Sin cuenta, Áine sigue local como siempre.
- Tabla `public.aine_data` (una fila por usuario, `data` jsonb) con RLS: cada persona solo lee/escribe su fila (`auth.uid() = user_id`). SQL de creación en `aine-supabase.sql` (fuera del paquete).
- Sincronización: al entrar, nube más nueva se descarga y nube vacía recibe lo local; cada guardado sube con debounce de 1,5 s; sin conexión queda en cola con reintento creciente y al volver la red. Conflictos: gana el `updated_at` más reciente, avisando y guardando antes copia automática de lo local.
- CSP permite solo el dominio del proyecto Supabase; el service worker no cachea la API. Importación/exportación intactas.
- Caché `aine-v32`; 99/99 tests en verde en ambas copias y desde el zip limpio (6 nuevos de auth/sync simulados).

## Importación de la copia real de Argent (aine-v31, 2026-12-11)

- La exportación real de Argent trae `settings` como tabla de una sola fila (`[{...}]`), no como objeto: el importador acepta esa forma exacta sin aflojar la validación (lista vacía, varias filas o filas no-objeto se siguen rechazando enteras).
- Campos propios de Argent reconocidos tal cual: `refMinutesPerDay`, `salaryNetCents`, `boteCountsAsIncome` (1/0) y `vacationDaysYear`; colección `horas`; cuentas con `kind`; turnos con `kind` seguido/partido/vacaciones, `planned` y `start1/end1`; movimientos enlazados con `boteEntryId`/`recurringId`+`recurringPeriod`; pagos fijos con `endsOn` y `createdAt` en epoch ms.
- Verificado importando la copia real de Adri: Banco 1.115,15 €, bote 2026 11.232,80 € en 190 días, bolsa −1 h, vacaciones 2027 49 días, previstos 12–13 dic sin confirmar e invariantes en verde.
- Caché `aine-v31`; 93/93 tests en verde en ambas copias y desde el zip limpio.

## Legibilidad fina y documentación (aine-v30, 2026-12-11)

- Textos secundarios +1 px: tira de semana (letra 13 px, meta 12 px), «sin fijar», detalles de fila, leyenda, etiquetas de mini-estadísticas y gráficas, ayudas de campo y contadores. Sin tocar cifras ni bloques de Inicio, que sigue cabiendo de un vistazo, y sin solapes nuevos.
- Asomo bajo la barra flotante intencional: el contenido se funde hacia el fondo (scroll-edge tipo iOS) en vez de cortarse contra la barra; sin capturar toques, respetando transparencia reducida y colores forzados.
- README al día (92 pruebas) y este CHANGELOG ordenado de más reciente a más antiguo, sin secciones repetidas.
- Caché `aine-v30`; 92/92 tests en verde en ambas copias y desde el zip limpio.

## Auditoría completa contra Argent (aine-v29)

- Solapes de Ajustes corregidos: título/detalle de fila en bloque sin `<br>` fantasma, detalle que envuelve sin pisar importe ni interruptor, barra compacta opaca, margen inferior 224px como Argent, interruptor 64×32 con pomo 28 y recorrido 28, sin filas de cuenta en Ajustes (viven en Hoy/Finanzas).
- iPhone: fila de pago envuelve a ≤430px, chips de categorías a 44px, papelera 44×44, etiquetas de gráfica y cifras sin partirse, toast bajo las hojas, pie de hoja fijo.
- Modelo: bote pendiente suelta patas conservando el dinero, IDs duplicados desambiguados, normalize no vacía estados grandes, import rechaza colecciones no-lista y `accounts:[{}]`, numéricos en texto coherentes, método desde cuentas reales, categorías deduplicadas normalizadas, topes y tipos validados, filas sin fecha toleradas, sin cero negativo.
- 92/92 tests en verde en ambas copias.

## Auditoría de modelo y datos (2026-12-11)

- La versión actual (schemaVersion 2) ya no se marcaba como «datos dañados» al recargar, que bloqueaba todos los guardados; solo una versión futura de verdad conserva el texto original y espera decisión.
- Importación reconciliada sin tocar el saldo: patas de bote que no suman (manda el dinero en cuentas), gasto u otro día enlazado como pata, un movimiento apuntando dos pagos, transferencia huérfana o descuadrada, copia con BOM y céntimos con decimales en texto.
- Pago fijo con meses apuntados ya no puede cambiar de gasto a ingreso (al recargar se desapuntaba solo y se podía apuntar dos veces); la lista de pagos del mes sale del modelo y respeta el ancla; Efectivo/Banco son papeles únicos al cambiar el tipo de cuenta.
- Sin sitio en el almacenamiento, deshacer y los ajustes directos revierten en memoria en vez de fingir guardado; lo guardado en otra pestaña manda y limpia el deshacer viejo.
- `pendingPayments` ya no entra en bucle infinito en diciembre de 9999 ni inventa vencidos del año 0000; service worker acotado a su propia caché (`aine-v28`) y watchdog de arranque sin bucle de recarga.
- 82/82 tests en verde en ambas copias.

## Auditoría interfaz, animaciones y accesibilidad (2026-12-11)

- Celda del calendario con horas y bote a la vez ya no recorta el importe; importes largos (112,5 €, 112,55 €) caben enteros en la celda y en la tira de semana.
- Bote pendiente en la vista de semana con contraste real sobre el pastel (antes ámbar sobre rosa: 1,1:1 en oscuro).
- Gestos: toque en la cabecera de una hoja sin desplazamiento residual, menú contextual arrastrable hacia abajo, filas deslizables con flick tipo Mail, cierre al tocar fuera y sin filas muertas al salir el ratón.
- Foco: al guardar desde una hoja vuelve a la celda/fila equivalente tras el repintado; barra de pestañas con flechas/Home/End; segmentados y chips como grupos con nombre; teclado de importe etiquetado y sin anuncios por dígito.
- Barra compacta con la lupa a la derecha, salida deslizándose y estado correcto al cargar con scroll restaurado; semana, Finanzas, vista Mes/Semana y salto de mes con animación en la dirección correcta.
- Pantallas estrechas/anchas y texto grande: cifras que no desbordan su tarjeta, rejillas `minmax(0,1fr)`, pagos que envuelven sin salirse y barra compacta alineada en ancho grande. CSS `color-mix` dentro de `@supports` (había una llave suelta).
- Caché `aine-v28`; regresión UI nueva en ambas copias.

## Hojas fijas sin desplazamiento horizontal (2026-12-11)

- Todas las hojas y menús contextuales anclados con `left:0;right:0;margin-inline:auto` y ancho `min(672px,100%)`, sin depender de `left:50%`, `translateX(-50%)` ni `100vw` (que en el webview de iPhone desplazaba la hoja y cortaba título y etiquetas).
- Entrada, salida y arrastre para cerrar solo con `translateY`; al asentarse la hoja queda exactamente centrada.
- Sin desbordamiento lateral: `overflow-x:clip` en html/body, hoja con `overflow-x:hidden` y scroll vertical propio, fondo bloqueado, rejillas e inputs con `minmax(0,1fr)`/`min-width:0`.
- Caché `aine-v27`; 77/77 tests en verde en ambas copias.

## Animaciones igualadas a la especificación de Argent (2026-12-11)

- Curvas exactas de Argent: spring `cubic-bezier(.32,.72,0,1)` (asienta sin rebotar), spring-soft `cubic-bezier(.34,1.25,.4,1)` (pelín de muelle) y ease-out `cubic-bezier(.22,.9,.3,1)`.
- Hojas y menús emergen 72 px con fundido en 0,55 s y salen en 0,3 s; arrastre para cerrar con umbrales de Argent (110 px o 45 px con velocidad) y vuelta con muelle de 0,45 s.
- Swipe de mes/semana sin seguir al dedo (umbral 42 px, entrada de 26 px), filas con clamp duro y asentamiento por mitad, toast 4 s/7 s con Deshacer, gráficas 0,85 s en cascada de 35/45 ms, teclado con hundido 0,92 y latido de cifra 1,022, cascada de tarjetas solo en la primera apertura de cada pestaña.
- Caché `aine-v26`; 76/76 tests en verde en ambas copias y desde el zip limpio.

## Animaciones premium iOS (2026-12-10)

- Muelles con rebote sutil y asentamiento suave en barra, segmentados, interruptor, hojas, menús, toast, filas y calendario; curvas iOS (`cubic-bezier(.32,.72,0,1)`) en páginas y hojas, que ahora entran deslizando desde abajo del todo.
- Continuidad gesto→animación: cierre de hoja según velocidad del dedo, vuelta con muelle, rubber-band en filas deslizables, cápsula siguiendo el dedo sin transición y viajando con muelle al soltar.
- Sin cascada de tarjetas al cambiar de pestaña (cifras inmediatas), gráficas en cascada leve, importe del teclado con micro-muelle. Solo transform/opacity, `will-change` solo durante el gesto y reduced-motion respetado. Caché `aine-v25`.

## Paridad barra y Finanzas con Argent (2026-12-10)

- Barra: cápsula activa a 11 px del borde (6 de padding + 5 dentro de la pista de 58), ya no se ve el óvalo desplazado; cálculo de ancho/posición contra la pista real (`clientWidth` menos padding, origen en 6), escala 1,05 al arrastrar y muelle de 560 ms `cubic-bezier(.34,1.25,.4,1)`. Pestañas con gap 4, etiquetas 11 px/1 y Añadir de 35 px como en Argent.
- Finanzas: sin botón Hoy en la navegación de mes (Calendario lo conserva), mes capitalizado a 16 px semibold con chevron y salto de mes al tocarlo. Tarjeta del mes radio 30 sin barras Entra/Sale: detalle «Ingresos apuntados · bote cobrado (aparte de tu nómina)» con variantes si el bote está apagado o sin cobrar, Sale atenuado, Queda con separador y previsión de bote (media por día trabajado × previstos restantes + bote actual) solo cuando hay datos.
- Cuentas: total 48 px, filas de 56 radio 16 y «+ Otra cuenta» centrada de 48 px; botones Gasto/Ingreso/Mover de 64 px radio 24.
- Vista previa sembrada v4 con los datos de diciembre de Argent (Banco 1.115,15 € confirmado, Efectivo 0,00 € sin fijar, bote histórico 210,60 € sin patas, Coche 327,35 € apuntado el día 5 sin descuadrar el saldo) y arranque en Finanzas; la PWA real sigue vacía.
- Caché del service worker subida a `aine-v24`; 75/75 tests en verde en ambas copias.

## Sombra de la barra igual a Argent (2026-12-10)

- Sombra del contenedor flotante idéntica en oscuro y claro (`0 18px 44px rgba(0,0,0,.52)` + filete interior), como en el Argent del espacio; fuera la sombra clara más suave que la diferenciaba.
- Velo de la cápsula activa en claro exacto `rgba(60,60,67,.13)`; cápsula sin sombra exterior, solo realce interior; márgenes laterales de 12 px y sombra del botón Añadir a .35.
- Caché del service worker subida a `aine-v23`.

## Paridad con Argent guardado y recalibración (aine-v22, 2026-12-10)

- Medidas y colores tomados del espacio Argent como fuente de verdad: márgenes de 16 px, título de 34 px, lupa y navegación de mes de 44 px, segmentado de 50 px, tarjeta de calendario radio 28, celdas de 56 px radio 16 con número de 24 px/14 px y meta de 11–12 px, pastel trabajado `#dbb3a9` y libre `#b1c9b4`, celda sin estado `surface2` al 40 %, barra con cápsula de 32 px solo tras el icono, iconos Lucide de 22 px, etiquetas de 11 px y Añadir de 35 px.
- Caché del service worker subida a `aine-v22`; 74/74 tests en verde en ambas copias.
- Adri vio la vista previa «súper grande»: proporciones recalibradas a la captura real de Argent en iPhone (~393 pt): cabecera 34 px, segmentado de 44 px, flechas/Hoy de 48 px con título de 17 px, celdas de 68 px radio 17 con número de 17 px y meta de 12,5–13 px, leyenda de 12,5 px, barra radio 34 con iconos de 23 px, etiquetas de 11,5 px, Añadir de 42 px y cápsula de 34 px solo tras el icono.
- Caché del service worker subida a `aine-v22`; 74/74 tests en verde en ambas copias.

## Calendario igual a Argent (2026-12-10)

- Consolidado el CSS del calendario en una sola definición (fuera las capas contradictorias de 66 px): celdas de 84 px radio 20, número 19 px, horas/importe/Libre a 14–15 px legibles, navegación con flechas de 54 px y título de 19 px, leyenda «Día libre» a 14 px.
- Barra inferior con proporciones de Argent: más alta (radio 38), iconos de 26 px, etiquetas de 13 px, Añadir de 46 px y cápsula de 40 px solo tras el icono, sin sombra cuadrada.
- Vista previa (`aine-preview.html`) sembrada con los datos de diciembre de la captura de Argent para comparar en igualdad; la PWA real sigue arrancando vacía.
- Caché del service worker subida a `aine-v19`; 74/74 tests en verde.

- Navegación de mes fuera de la tarjeta (flechas circulares, «diciembre de 2026» en minúscula, Hoy píldora) y leyenda también fuera.
- Solo días del mes actual, con huecos vacíos: sin días de meses vecinos.
- Celdas altas muy redondeadas teñidas enteras en pastel, con horas e importe dentro («8 h», «58,9 €») o la palabra «Libre»; días sin estado oscuros con punto discreto.
- Hoy con número blanco en círculo negro y doble anillo; previsto rayado oscuro con borde discontinuo.

## Lo mejor de Grok, ChatGPT y Claude (2026-12-10)

### Hecho
- Festivos nacionales + Comunitat Valenciana 2026–2030 por reglas (2028–2030 estimados hasta el DOGV), locales editables en Ajustes con municipio y aviso de año no cargado. Las Fiestas de Benidorm ya no vienen hardcodeadas sin verificar: añádelas como festivos locales si quieres.
- Copia de seguridad fiable en iPhone: compartir archivo con `navigator.share`, fallback de descarga, `persist()`, aviso en Hoy si la copia tiene más de 30 días e input de importación fuera de Ajustes.
- Datos corruptos: no se sobrescribe nada hasta decidir; respaldo con marca de tiempo y exportación del texto original.
- Service worker atómico versionado (`aine-v16`), cache-first, aviso de nueva versión con actualización controlada y sin borrar cachés ajenas.
- Pantalla de rescate ante errores, watchdog de arranque y CSP por meta.
- Modelo: `crypto.randomUUID`, constantes centralizadas, `schemaVersion` 2 con migraciones, `assertInvariants`, interruptor de bote como ingreso sin descuadre, metadatos de turno conservados, cerrar el día sin pisar vacaciones/baja/festivo, vacaciones por rango con confirmación y modo laborables/naturales, pagos fijos con frecuencia e importe real al apuntar, cambio de día, historial de hojas, pestañas múltiples, búsqueda ordenada con «ver más», rendimiento y formato es-ES.
- UX/accesibilidad: semana navegable, pagos accesibles sin swipe, bolsa editable, resumen por categoría con filtro, renombrar/reasignar categorías, ajustes con guardado inmediato, contraste y textos revisados, manifest con shortcuts, deshacer de 8 s pausable e indicador de almacenamiento.
- Tests del modelo y de UI en el paquete (`tests/` dentro del zip): 72/72 en verde en ambas copias, verificados en limpio con `node --test tests/model.test.mjs tests/ui.test.mjs` (sin navegador ni DOM; los de UI leen los archivos del proyecto).
- README 100 % Áine: sin rutas `argent-pwa`, con `theme-boot.js`/`boot.js`/`CHANGELOG.md`, festivos 2026–2030 con locales editables, comandos reales de local y tests, publicación Áine y checklist QA de iPhone.
- Accesibilidad residual: cápsula con `tablist`/`tab`/`aria-selected` y panel `tabpanel`, hojas con focus trap y devolución de foco, teclado de importes con `aria-label` por tecla, y `#announcer` al cambiar de mes y en import/export/ajuste de cuenta.
- Copy de previsión visible en Hoy: el cierre es estimación (media de bote del mes × turnos previstos restantes), no dato contable.
- Festivos: aviso claro fuera de 2026–2030 y 2028–2030 marcados como estimados pendientes del DOGV.

### Parcial
- Barra de estado en modo claro y Dynamic Type de iOS: limitaciones conocidas de la PWA.
- Pendiente de probar en el iPhone de Adri: compartir copia, actualización del service worker, gesto atrás con hojas encadenadas, modo avión y sensación visual fina.

### No hecho (a propósito)
- Presupuestos, objetivos, notificaciones, estadísticas nuevas e IndexedDB (propuestas de ChatGPT): romperían la sencillez y la paridad con Argent. Plan documentado: si el uso de almacenamiento supera el 70 % de forma sostenida, migrar a IndexedDB con migración verificada; presupuestos/objetivos solo si Adri los pide.
- Refactor de `app.js` en módulos: riesgo alto sin beneficio visible; se hará por partes si el archivo sigue creciendo.
