<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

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

# Cambios · aine-v324

## Riesgo 5: `rec` retirado ya se detecta

Hecho:
- Cada subida cifrada lleva dentro del cifrado la marca `e2eRec`
  (1 si el sobre debe llevar código de recuperación, 0 si no),
  como ya viajaba `syncSeq`. Retirar `rec` del sobre ya no pasa en
  silencio: la siguiente sync abre «Falta tu código de
  recuperación» antes de subir o bajar nada.
- Con copia local de `rec` (sesión/sobre/pendiente) se ofrece
  restaurarlo tal cual y resubir; sin copia, seguir sin código
  queda registrado para ese sobre exacto y la próxima subida marca
  `e2eRec:0`, sin resucitar un código dado por perdido.
- Sobre viejo sin marca: compatible. Con `rec`, la próxima subida
  adopta la marca; sin `rec`, aviso suave una vez por sobre (no se
  puede distinguir de una retirada anterior a v324) sin bloquear.
- Sin cambio de formato de datos locales, SQL ni barra; la marca
  viaja solo dentro del sobre cifrado.

Parcial:
- Sustituir `rec` por otro válido no se detecta con la marca
  booleana; haría falta su huella dentro del cifrado.
- Veredicto iPhone de Adri pendiente.

# Cambios · aine-v323

## Riesgo 3: sesión y meta entre pestañas

Hecho:
- `setMeta` fusiona sobre lo guardado ahora conservando el diff
  local no persistido: dos pestañas ya no se pisan claves ajenas ni
  resucitan/borran la intención E2E, el sello de sync o el dueño.
- Antes de operar, la sesión guardada manda: logout o cambio de
  cuenta en otra pestaña cancela la operación nacida bajo la cuenta
  anterior (nunca subir datos de B a la nube de A); el token rotado
  de la misma cuenta se adopta en silencio.
- `signOut` de una pestaña vieja ya no borra la sesión nueva de
  otra cuenta.
- Evento `storage` de sesión/meta: la pestaña adopta lo guardado,
  cancela lo en vuelo si cambió el usuario y actualiza estado; un
  evento solo de meta no programa sync (sin ping-pong).
- Sin cambio de formato de datos, SQL ni barra.

Parcial:
- La misma clave de meta escrita a la vez en dos pestañas sigue
  siendo «último escritor gana» (sin lock no hay más); las claves
  ajenas ya sobreviven.
- Veredicto iPhone de Adri pendiente.

# Cambios · aine-v322

## Riesgo 2: el logout no borra la intención E2E

Hecho:
- Cerrar sesión ya solo limpia la memoria (frase, sesión E2E y sobre
  en memoria): la intención pendiente de activar/desactivar el
  cifrado, el sobre de recuperación y el verificador persisten en
  metadatos locales con su dueño sellado.
- Volver a entrar tras activar ya no muestra el falso «tu nube ha
  dejado de estar cifrada» ni deja el código guardado sin efecto;
  tras desactivar, la desactivación ya no se revierte sola.
- Borrar la nube o la cuenta con éxito sí retira la intención; si el
  borrado falla, se conserva. Cambiar de cuenta sigue limpiándola.
- Sin cambio de formato de datos, SQL ni barra. El material que
  persiste es el mismo cifrado que ya persistía al recargar.

Parcial:
- Veredicto iPhone de Adri pendiente.

# Cambios · aine-v321

## Riesgos 1 y 4: transferencia atómica y sync sin atasco

Hecho:
- Una transferencia se fusiona como unidad atómica: borrar la pareja
  en un aparato y editar la nota de una pata en otro, o tocar el
  importe de una sola pata contra la nota de la otra, ya no deja una
  pata suelta que cree o destruya dinero. Es conflicto explícito y el
  provisional conserva la pareja válida o su ausencia.
- Hash distinto con base común y sin dirty ya no queda atascado en
  «sin resolver»: se fusiona por registro y, si hay conflicto real,
  decide la persona.
- Copia importada pendiente con la nube vacía hace la primera subida
  y consume la marca, en vez de redecidir cada 300 ms sin subir.
- Sin cambio de formato de datos, cifrado, SQL ni barra.

Parcial:
- Veredicto iPhone de Adri pendiente.
