<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v271

## 2026-12-26

- **Hecho:** el bote pendiente de hoy ya no se cuenta dos veces en el
  cierre previsto ni en la previsión de bote de Finanzas: un turno
  previsto con bote apuntado no suma la media encima de su importe real.
- **Hecho:** IndexedDB reconoce un cambio solo de ajustes más nuevo que
  el espejo local (las marcas por clave no se leían) y ya no lo pisa al
  arrancar.
- **Hecho:** el estado de sincronización ya no promete «se reintentará
  solo» en errores permanentes (permiso, cuenta, tamaño).
- **Hecho:** fuera texto y acciones muertas (modo de vacaciones que ya
  no existe, dos exportaciones sin uso) y el contador
  de vacaciones usadas coincide con la bolsa si un día tiene bote.
- **Parcial:** verificado con tests de comportamiento y suite; el
  veredicto en iPhone sigue pendiente.
- **No hecho:** sin tocar formato de datos, Supabase/SQL, cifrado,
  ledger, tombstones, scripts viejos ni workflows reales.

# Cambios · aine-v270

## Revisión exhaustiva: hoja de dinero, búsqueda, Añadir y gestos de barra (Adri)

- Hecho: auditoría completa (448 estados Chromium) destapó que en gasto/ingreso/transferencia la segunda fila de campos (Fecha/Nota) quedaba recortada e inalcanzable a texto grande y que el importe se cortaba con cinco cifras (clamp en rem que nunca acotaba por ancho); hijos de la hoja sin encoger e importe acotado por vw, € entero. Búsqueda con título y detalle en bloque (antes «Nóminajue, 17 dic»), tiles de Añadir visibles en oscuro y «Transferencia» entera a 320, objetivos ≥44 (cabecera Mi dinero, importes rápidos, campos, meses del gráfico), mes del gráfico con activo visual y aria-controls en filtros, nombre de cuenta sin truncar.
- Hecho: gestos —mover el dedo tras la pulsación larga ya no arrastra ni corrompe la barra, la larga se cancela también en vertical, feedback de presión con el selector real, sin proyección por velocidad al soltar (manda la posición del dedo, como YouTube; era la causa del E2E intermitente), thumb de segmentados centrado y cristal de la barra apagado con hoja abierta o plegable en movimiento. Test primero en rojo (tests/v270.test.mjs, 7 casos). v262 archivada (≤8 entradas).
- Parcial: falta el veredicto de Adri en su iPhone con texto grande; WebKit no arranca en esta VM (faltan librerías del sistema). Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

# Cambios · aine-v269

## Despliegue Pages: suben los módulos que faltaban en main (Adri)

- Hecho: Pages servía aine-v260 con main en aine-v268. Causa: los pushes v262–v268 no incluyeron `gestures.js`, `home-model.js`, `sheets-misc.js`, `view-ajustes.js` ni `view-finanzas.js`; en main los tests v261/v263 esperaban ese código, el paso de tests del job `build` de Pages fallaba (runs 38–44) y `deploy` se omitía. Esta versión sube esos cinco módulos tal cual están en local y el resto del árbol de texto completo para que no vuelva a faltar ninguno. Rojo reproducido con los archivos remotos de v268 (10/13 en v261+v263) y test nuevo `tests/v269.test.mjs` (3 casos). v261 archivada (≤8 entradas).
- Parcial: falta confirmar el run de Pages en verde y qué versión sirve tras el despliegue; falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar; la variable AINE_PAGES_ACTIONS y el Source no se tocaron (el run de v260 desplegó con ellos).

# Cambios · aine-v268

## Correcciones del E2E de la tanda (Adri)

- Hecho: el E2E completo destapó tres cosas y se corrigen por la causa: el detalle futuro de «Lo que viene» ya no repite «· Pendiente» (envuelve sin recortarse y la fila sigue compacta), la tira de Tu semana recupera celdas de al menos 44px a 320px y los locators E2E del índice de Ajustes distinguen la fila de estado tocable de la del índice. Test primero en rojo (`tests/v268.test.mjs`, 3 casos). v260 archivada (≤8 entradas).
- Parcial: E2E en repetición tras esta corrección; falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

# Cambios · aine-v267

## Pasada de sistema de diseño (Adri)

- Hecho: «Añade esa pasada de diseño». Tokens compartidos de tarjeta/radio/margen en todas las páginas y hojas, cifras tabulares en importes con decimales un pelo menores solo en la cifra héroe de Hoy (mismo valor mostrado y accesible, € entero), color con significado fijo (verde entra, rojo suave sale/vencido, azul acción/hoy), iconos en contorno con el mismo trazo en tarjetas y hojas, micro-respuesta al tocar tarjetas tocables respetando movimiento reducido y barras de gráfico redondeadas con el mismo trazo. Paleta, trisquel y barra YouTube intactos. Test primero en rojo (`tests/v267.test.mjs`, 4 casos). v259 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/tsc/build/E2E/capturas comparativas de la tanda; falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras y fórmulas, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

# Cambios · aine-v266

## Modo claro completo y accesibilidad (Adri)

- Hecho: «Rediseña y arregla todo», punto 5. Foco visible con el azul de acción en claro y oscuro, cabeceras de plegables con objetivo de al menos 44px, tiles y sugerencias con fondo propio en modo claro y movimiento reducido respetado; nombres accesibles, aria-pressed en segmentados y estado de plegables nativo conservados. Test primero en rojo (`tests/v266.test.mjs`, 3 casos). v258 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/E2E/capturas claro/oscuro de esta tanda; VoiceOver real solo se confirma en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

# Cambios · aine-v265

## Estados vacíos y búsqueda cuidados (Adri)

- Hecho: «Rediseña y arregla todo», punto 4. Búsqueda sin resultados con sugerencias tocables (Bote, Vacaciones, Días libres) además del consejo de importe/categoría/fecha; Hoy dice «Este mes aún está en blanco» cuando no hay nada apuntado, sin botones que dupliquen el +; vacíos de Finanzas, Calendario y Ajustes con el mismo lenguaje visual centrado. Test primero en rojo (`tests/v265.test.mjs`, 4 casos). v257 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/E2E/capturas de esta tanda; falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.

# Cambios · aine-v264

## Hojas de apuntar con lenguaje común (Adri)

- Hecho: «Rediseña y arregla todo», punto 3. Todas las hojas (gasto, ingreso, transferencia, bote, turno, cerrar día, ajuste de bolsa y hoja de día) comparten radio, aire y filas de al menos 52px; fecha y hora con caja acotada que no desborda con texto grande; el botón de guardar de cada hoja queda pegado abajo y visible sin duplicarse, y el arrastre para cerrar sigue fluido sin romper el scroll interno. Test primero en rojo (`tests/v264.test.mjs`, 3 casos). v256 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/E2E/capturas de esta tanda; falta el veredicto de Adri en su iPhone con teclado y texto grande. Nada declarado «verificado en iPhone».
- No hecho: cifras, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.
