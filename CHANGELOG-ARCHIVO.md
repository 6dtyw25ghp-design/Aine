## aine-v293 · Fluidez arquitectónica: vistas retenidas/precalentadas y diagnóstico (Adri: «Las animaciones siguen sin ir fluidas»)

Hecho:
- Causa medida (Chromium, 402×874, raíz 23px, CPU ×6, datos
  realistas +900 movimientos): cada apertura reconstruía la
  página entera con innerHTML en el tap. Hoy→Calendario
  218 ms síncronos y 984 nodos; Calendario→Finanzas 311 ms y
  2.057 nodos (120 filas swipe ≈15 nodos cada una); Ajustes
  construía las seis subpantallas aunque solo se viera una;
  el título compacto escribía variables CSS por frame de
  scroll y un render de sync podía caer en mitad de la
  animación.
- Vistas retenidas y precalentadas en reposo (nav-cache.js):
  pestañas y subpantallas de Ajustes se preparan en idle, una
  por slice y solo sin interacción reciente; abrir intercambia
  el nodo ya pintado. Invalidación por época al guardar datos
  y por firma de UI por pestaña: nunca resucita cifras viejas.
- Ajustes construye solo la subpantalla visible; Finanzas abre
  con 30 filas (amplía de 60 en 60) y gráfico/categorías/
  resúmenes plegados se montan al abrir el plegable, igual que
  el Resumen del año de Calendario. Índice día→turno/bote una
  vez por pintado en vez de buscar por celda.
- Durante la animación: cero render de datos (sync diferido y
  coalescido sin perder el guardado durable), cero variables
  CSS por frame (título compacto con opacity/transform
  directos y dedupe), cristal de la barra apagado también al
  hacer scroll, blur del menú contextual apagado mientras la
  hoja se mueve y will-change solo durante el movimiento.
- Diagnóstico «Fluidez» en Ajustes → Avanzado → Diagnóstico:
  toque→primer frame, frames >16/>34 ms y peor frame por
  ruta técnica, solo en este aparato y sin datos personales.
- Medido después (mismo perfil): Calendario 396 nodos,
  Finanzas 758 nodos/49 KB de HTML (antes 2.057/126 KB),
  trabajo síncrono del tap reducido en todas las aperturas.
  Chromium con CPU ×6 no certifica el iPhone: queda el
  veredicto de Adri y, si sigue mal, la fila «Fluidez».
- app.js vuelve bajo su límite extrayendo nav-cache.js,
  chrome.js y el cableado del probe; test en rojo primero
  (`tests/v293.test.mjs`, 6 casos). v285 archivada (≤8).

Parcial:
- Veredicto en iPhone pendiente. El cristal de la barra sobre
  scroll y el degradado inferior aprobado siguen siendo el
  coste de composición restante; cambiarlos sería cambiar el
  aspecto que Adri fijó, no una optimización invisible.

No hecho:
- Datos, formato, cifras, sync, Supabase/SQL, ledger,
  workflows y degradado superior sin tocar.

## aine-v267 · Pasada de sistema de diseño (Adri)

- Hecho: «Añade esa pasada de diseño». Tokens compartidos de tarjeta/radio/margen en todas las páginas y hojas, cifras tabulares en importes con decimales un pelo menores solo en la cifra héroe de Hoy (mismo valor mostrado y accesible, € entero), color con significado fijo (verde entra, rojo suave sale/vencido, azul acción/hoy), iconos en contorno con el mismo trazo en tarjetas y hojas, micro-respuesta al tocar tarjetas tocables respetando movimiento reducido y barras de gráfico redondeadas con el mismo trazo. Paleta, trisquel y barra YouTube intactos. Test primero en rojo (`tests/v267.test.mjs`, 4 casos). v259 archivada (≤8 entradas).
- Parcial: pendiente de cerrar suite/tsc/build/E2E/capturas comparativas de la tanda; falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone».
- No hecho: cifras y fórmulas, formato, sync, Supabase, SQL, cifrado, ledger, tombstones, scripts y workflows reales sin tocar.
