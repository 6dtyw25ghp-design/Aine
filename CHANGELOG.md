# Áine — cambios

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
