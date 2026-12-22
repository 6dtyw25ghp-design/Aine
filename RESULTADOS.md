# RESULTADOS · aine-v236

- Checkout confirmado en aine-v235 pese al aviso de ejecución; suite base 923/923 antes de editar y remoto `main` en `bb9f99e`.
- Adri pidió «Iconos de iOS en la barra y hazla flotante» justo después de la v235 Android. Interpretación aplicada: se conserva Material (etiquetas visibles, indicador pastilla 64×32, ripple, colores tonales, fondo 100% opaco sin cristal, muelle WAAPI en el compositor con arrastre con el dedo) y solo cambian las dos cosas pedidas. Test primero en rojo: `tests/v236.test.mjs`, 2 casos.
- Hecho: la barra flota como cápsula separada de los bordes —12px laterales con safe-area, hueco inferior `max(12px, safe-area)`, 72px de alto, radio 36, sombra, máximo 560px— anclada por `100dvh` para no moverse entre pestañas.
- Hecho: iconos estilo iOS/SF Symbols con `.fill` en la activa (house, calendar, creditcard nuevo en Finanzas, slider.horizontal.3), precargados outline/fill con crossfade; trisquel de Añadir intacto.
- Expectativas históricas de barra/versión y E2E actualizadas explicándolo, sin borrar cobertura; v228 archivada (≤8 entradas), CAMBIOS regenerado.
- Suite final: 925 tests, 925 pasados, 0 fallados/cancelados/omitidos. TypeScript 5.9.3: 0 errores. E2E Chromium: 60/60. WebKit no ejecutado.
- Sonda Chromium raíz 23px a 320/390/402/430 oscuro y 402 claro: barra flotante (izquierda 12, alto 72, hueco inferior 12), fondo computado `rgb(27,27,33)` / `rgb(240,244,249)`, `backdropFilter: none`, indicador 64×32 (51×32 a 320) dentro de la barra en Ajustes, 5 etiquetas enteras sin desbordar, 0 fuera.
- Caché aine-v236, hash 30a4770655181d02, `check-cache-version` ok. Build `dist/`: 46 archivos, aine-v236, huella 483593cc2f4ae0e9.
- Parcial: falta el veredicto de Adri en su iPhone (flotante, iconos iOS, etiquetas enteras y fluidez sin transparentarse con su texto grande); nada declarado «verificado en iPhone». C5 sigue sin desplegar (variable y Source pendientes). C2 sin activar; ledger en observación; registro público abierto; sync/cifrado/formato/producción Supabase sin tocar; cifras intactas, dinero en céntimos enteros.
