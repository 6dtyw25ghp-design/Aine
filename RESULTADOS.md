# RESULTADOS · aine-v237 (histórico)

> Informe de aquella tanda. No es el estado actual de la app; para
> eso, `CHANGELOG.md` y la versión en Ajustes.

- Checkout confirmado en aine-v236 pese al aviso de ejecución; suite base 925/925 antes de editar y remoto `main` en `5efa90a`.
- Adri pidió: «Que los iconos de la barra no cambien cuando estén seleccionados». Test primero en rojo: `tests/v237.test.mjs`, 2 casos.
- Hecho: un solo icono por pestaña, siempre el mismo outline iOS (house, calendar, trisquel intacto, creditcard, slider.horizontal.3). Fuera el crossfade outline→`.fill` (`.ico-stack`/`icoFill`) y el cambio de grosor al activarse: 1.8 en las cuatro pestañas y 1.6 en el trisquel, igual que en reposo. La activa se marca solo con el indicador pastilla y el color.
- Conservado: barra flotante Material de v236 (etiquetas visibles, indicador 64×32, ripple, fondo 100% opaco sin cristal, muelle WAAPI en el compositor con arrastre con el dedo).
- Expectativas históricas v213/v232/v236/ios-reference y de versión actualizadas explicándolo, sin borrar cobertura; v229 archivada (≤8 entradas), CAMBIOS regenerado.
- Suite final: 927 tests, 927 pasados, 0 fallados/cancelados/omitidos. TypeScript 5.9.3: 0 errores. E2E Chromium: 60/60. WebKit no ejecutado.
- Sonda Chromium raíz 23px a 320/390/402/430 oscuro y 402 claro: 1 SVG por pestaña, grosores computados 1.8/1.8/1.6/1.8/1.8 con Ajustes activa, indicador dentro de la barra, 5 etiquetas enteras, fondo opaco y `backdropFilter: none`, 0 fuera. Capturas en `~/workspace/aine-v237-capturas/`.
- Caché aine-v237, hash b810bce407105788, `check-cache-version` ok. Build `dist/`: 46 archivos, aine-v237, huella 99f7f064565d9a5e.
- Parcial: falta el veredicto de Adri en su iPhone (iconos iguales seleccionados o no, indicador y color marcando la activa, fluidez sin transparentarse con su texto grande); nada declarado «verificado en iPhone». C5 sigue sin desplegar (variable y Source pendientes). C2 sin activar; ledger en observación; registro público abierto; sync/cifrado/formato/producción Supabase sin tocar; cifras intactas, dinero en céntimos enteros.
