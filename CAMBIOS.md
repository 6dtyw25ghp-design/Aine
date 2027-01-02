<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v332

## Metas de ahorro

Hecho:
- Metas en Finanzas: a mano y con un porcentaje del bote; lo apartado se descuenta de «Puedes gastar».

# Cambios · aine-v331

## Pulido

Hecho:
- La píldora de sincronización ya no se queda girando al terminar.
- Hoy oculta el total si repite «Puedes gastar»; en día libre, «Cerrar el día» es secundario.
- Versión más legible en Ajustes; las pruebas la leen de constants.js.

# Cambios · aine-v330

## Animaciones fluidas

Hecho:
- Gesto atrás: la vista anterior se prepara al apoyar el dedo, el scroll no roba el gesto, sombra más ligera.
- Hojas: las animaciones ya no quedan vivas y la hoja vuelve a seguir al dedo al arrastrarla.
- Arranque de animaciones tras pintar el primer frame. Borrado sync-ui.js.orig.

# Cambios · aine-v329

## Despliegue Pages: CAMBIOS y etiqueta anual

Hecho:
- El relanzamiento de v328 editó CHANGELOG sin regenerar CAMBIOS y
  el job build de Pages falló; CAMBIOS regenerado desde CHANGELOG.
- Etiqueta del gráfico anual a 320 px ya no se recorta con las
  métricas de fuente de CI (Ene quedaba cortado 2 px): la etiqueta
  usa su ancho natural centrada en su columna.
- Sin cambio de datos, sync, cifrado, SQL ni barra.

Parcial:
- Veredicto iPhone de Adri pendiente.

# Cambios · aine-v328

## Ghost click al navegar y push/pop sin saltos

Hecho:
- La navegación actúa en pointerdown y el click sintético al soltar
  caía sobre la fila que la pantalla nueva dejaba bajo el dedo
  («Datos y copia» pulsaba solo «CSV bote»). Escudo compartido que
  consume ese click caiga donde caiga cerca del dedo; un toque
  nuevo lo desarma y teclado/VoiceOver no se toca.
- Mismo escudo en el resto de actores en pointerdown/gesto:
  plegables, swipe de fila (el click podía caer en Borrar/Editar
  revelado), swipe de calendario, gesto de borde y pulsación larga.
  Barra y hojas ya tenían el suyo.
- Push/pop sin saltos: el scroll anterior ya no se restaura un
  frame en la pantalla entrante, una animación superada por otra
  navegación ya no pisa la viva y el reloj de push/pop y hojas
  arranca en el primer frame pintado, no durante el render.
- Hoy usa la fecha efectiva inyectada en el modelo (los tests de
  media de bote caducaban al cambiar de mes).
- Sin cambio de datos, sync, cifrado, SQL ni barra.

Parcial:
- Veredicto iPhone de Adri pendiente.
- Despliegue Pages relanzado: el primer run no sirvió v328.

# Cambios · aine-v327

## Auditoría: zoom Safari y contraste

Hecho:
- Controles de hoja (fecha/hora/categoría/cuenta/nota) ya no bajan
  de 16 px en pantallas estrechas: sin zoom de Safari al tocarlos.
- Botón «Hoy» de Calendario y filas presionadas cumplen contraste
  AA en claro y oscuro.
- Fuzz de fusión concurrente y contraste en reposo sin defectos.
- Sin cambio de datos, sync, SQL ni barra.

Parcial:
- Veredicto iPhone de Adri pendiente.

# Cambios · aine-v326

## Auditoría: fusión atómica, E2E, turnos, copias y UI

Hecho:
- Bote y pago apuntado fusionan como unidades atómicas: borrar o
  desapuntar contra editar ya no crea ni destruye dinero; conflicto
  explícito con provisional íntegro.
- Intención E2E vieja contra nube movida abre hoja de decisión en
  vez de aplicarse en silencio.
- Turno movido de fecha contra edición en la fecha vieja ya no
  duplica el día.
- Rotación de copias automáticas entre pestañas en una transacción
  IndexedDB; no borra la copia previa de otra pestaña.
- Tanda UI: cabecera keepalive, menú contextual desplazable, foco
  Buscar/categoría y toast, aviso de actualización sin tirar lo
  tecleado, selects CSV sin zoom, validación accesible, rescate,
  animación de hojas, descanso de turno y Calendario futuro.
- Sin cambio de formato de datos, SQL ni barra.

Parcial:
- Veredicto iPhone de Adri pendiente.

# Cambios · aine-v325

## Auditoría: importación, rec en meta, meta entre pestañas y bote

Hecho:
- Importar/restaurar marca la decisión pendiente antes de sustituir
  el estado: un sync en la ventana del guardado durable ya no sube
  la copia vieja sin hoja de decisión.
- `rec` que solo vive en meta se reengancha a la sesión demostrada
  y se resube; meta solo se limpia si el sobre subido lleva `rec`.
- Logout en otra pestaña + login en esta conserva la intención E2E
  pendiente (sin falso «dejó de estar cifrada» ni desactivación
  revertida).
- Diff de meta no persistido por cuota ya no pisa claves nuevas de
  otra pestaña: sellos/limpiezas rancios se descartan si storage
  cambió fuera; marcas de seguridad se conservan.
- Previsión de bote suma el cobrado futuro conocido; vista Semana
  corta el bote a hoy; Informes no muestra días junto a 0 € si el
  bote no suma en Entra; borrar bote no borra horario manual ni
  bolsa; desglose «Puedes gastar» en modo cobro etiqueta el
  horizonte real (antes del cobro).
- Sin cambio de formato de datos, SQL ni barra.

Parcial:
- Veredicto iPhone de Adri pendiente.
