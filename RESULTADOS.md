# RESULTADOS · aine-v235

- Checkout confirmado en aine-v234 pese al aviso de ejecución; suite base 921/921 antes de editar.
- Adri pidió la barra inferior «igual que android nativo». Test primero en rojo: `tests/v235.test.mjs`, 2 casos.
- Hecho: Navigation Bar de Material 3 —a todo ancho pegada al borde inferior, 80px + safe-area, fondo surface-container 100% opaco sin cristal en ningún estado, indicador pastilla 64×32 tras el icono activo, icono 24px, etiqueta visible de 12px bajo cada icono (acotada por ancho para que «Calendario» quepa entera a 320px con texto grande) y ripple Material al tocar desde el punto de contacto—. Sustituye a la cápsula flotante iOS (v231-v234), al «sin nombres» de v211 y al círculo de acento de Añadir de v218; el trisquel va como icono, sin tocar. Colores tonales azules tipo Google en claro y oscuro.
- Hecho: el indicador sigue viajando con el muelle WAAPI en el compositor y con el dedo (fluidez y opacidad de v234 intactas, solo transform/opacity, interrumpible, clamp dentro); ya no crece como lente ni se apaga tras Añadir.
- Expectativas históricas de la barra y de versión actualizadas explicándolo, sin borrar cobertura; v227 archivada (≤8 entradas), CAMBIOS regenerado.
- Suite final: 923 tests, 923 pasados, 0 fallados/cancelados/omitidos. TypeScript 5.9.3: 0 errores. E2E Chromium: ver informe de entrega. WebKit no ejecutado.
- Sonda Chromium raíz 23px a 320/390/402/430 oscuro y 402 claro: barra de borde a borde, 80px de alto, fondo computado `rgb(27,27,33)` / `rgb(240,244,249)`, `backdropFilter: none`, indicador 64×32 (56×32 a 320) dentro de la barra en Ajustes, 5 etiquetas enteras sin desbordar, 0 fuera.
- Caché aine-v235, hash 925cff3527a39076, `check-cache-version` ok. Build `dist/`: 46 archivos, aine-v235, huella e219f419c4469d1c.
- Parcial: falta el veredicto de Adri en su iPhone (aspecto Material, etiquetas enteras y fluidez del indicador con su texto grande); nada declarado «verificado en iPhone». C5 sigue sin desplegar (variable y Source pendientes). C2 sin activar; ledger en observación; registro público abierto; sync/cifrado/formato/producción Supabase sin tocar; cifras intactas, dinero en céntimos enteros.
