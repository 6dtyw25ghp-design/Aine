<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v256

## Finanzas: ingresos en detalle, mes y año (Adri)

- Hecho: nuevo apartado «Ingresos en detalle» en Finanzas, tras el resumen del mes: mes visto y año completo con desglose Nóminas / Bote cobrado / Otros ingresos y total, más «Mes a mes» plegable con el total de cada mes del año. El total es el mismo «Entra» de siempre (misma fórmula, solo se clasifica: nómina por categoría/nota, bote enlazado o histórico que ya sumaba, resto otros; transferencias fuera y bote pendiente aparte sin sumar). Test primero en rojo (`tests/v256.test.mjs`, 4 casos); expectativas históricas de versión actualizadas explicándolo, sin borrar cobertura. v248 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande. Nada declarado «verificado en iPhone».
- No hecho: Supabase, SQL, formato de datos, sync, cifrado y barra inferior sin tocar; cifras y fórmulas existentes intactas; dinero en céntimos enteros.

# Cambios · aine-v255

## Hoy «Puedes gastar» destacada y Semana ordenada (Adri)

- Hecho: (1) en Hoy, «Puedes gastar» se destaca de un vistazo dentro de «Mi dinero» —fondo suave (verde, o rojo si va en negativo), aire y cifra mayor acotada por ancho de pantalla— sin quitar el total ni el desglose por cuentas y con la misma cifra del forecast; (2) en Semana la etiqueta «Vencido» va debajo del texto del día, así el detalle usa todo el ancho en vez de compartir fila con la pastilla; (3) «Copiar esta semana a la siguiente» pasa al final de la lista, tras la tarjeta de la semana, con su aire de 12px encima; (4) en «Turno o día» el campo Fin (21:00 en su captura) ya no sale con el borde derecho cuadrado: fecha/hora nativas sin apariencia de Safari y radio de 14px como Inicio. Test primero en rojo (`tests/v255.test.mjs`, 6 casos, en rojo antes de cada cambio); expectativas históricas actualizadas explicándolo: versión/caché en 46 archivos y el aire de «Copiar semana» en v254 (antes debajo, ahora encima al ir al final), sin borrar cobertura. v247 archivada (≤8 entradas).
- Hecho (paso manual preparado): `docs/ci-workflow.yml` y `docs/pages-workflow.yml` revisados y al día —fuera un fragmento duplicado y corrupto que había quedado en el de Pages, guardia de suite subida a ≥1013 en ambos, tsc 5.9.3— y el `deploy` preparado sigue dependiendo de `build` y del job `e2e`: sin E2E en verde no se despliega. Copiarlos a `.github/workflows/` sigue siendo paso manual de Adri (403 a la integración); guía paso a paso en la entrega.
- Parcial: suite Node 1013/1013, tsc 5.9.3 limpio, build `dist/` aine-v255 y capturas Hoy/Semana/Turno 320/390/430 claro+oscuro raíz 23px sin desborde. E2E Chromium 58/60: los 2 rojos (v75 Finanzas filas accionables a 320 y v75 Hoy «Lo que viene» alto 112) ya salen igual en v254 hoy, comprobado corriendo esos 2 escenarios sobre el zip v254; no son de este cambio. WebKit no se pudo lanzar en este entorno (no instalado). Falta el veredicto de Adri en su iPhone con su texto grande de estos 4 puntos. Nada declarado «verificado en iPhone».
- No hecho: Supabase, SQL, formato de datos, sync, cifrado y barra inferior sin tocar; C2 sin activar; ledger, tombstones y scripts como están. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v254

## iPhone texto grande: fecha/hora, Semana, Movimientos y separadores (Adri)

- Hecho: Adri, tras probar en iPhone: (1) campos de fecha y hora nativos acotados dentro de la hoja (ancho completo, sin ancho intrínseco de Safari y letra acotada por pantalla), para que no se salgan en Bote ni en «Cerrar el día» (ni en Turno); (2) en Semana, «Toca para marcar el día» solo en días sin marcar —un día marcado sin detalle ya no lo enseña— y título/detalle en bloque; (3) en Movimientos el nombre usa todo el ancho de la fila (rejilla: nombre arriba a todo ancho, detalle e importe debajo); (4) separadores más visibles en oscuro y claro, 12px de aire bajo «Copiar esta semana a la siguiente» y borde de Buscar dentro del campo (sombra interior), sin cortarse contra la hoja. Test primero en rojo (`tests/v254.test.mjs`, 5 casos); expectativas históricas de versión actualizadas explicándolo, sin borrar cobertura. v246 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande de estos 4 puntos. Nada declarado «verificado en iPhone».
- No hecho: C2 sin activar; ledger, tombstones, workflows y scripts como están por decisión de Adri; registro público abierto; espejo localStorage intacto; SCHEMA/formato, SQL y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v253

## C5 activado: Pages despliega solo dist/ (Adri)

- Hecho: Adri completó el 2026-12-23, guiado paso a paso, los pasos manuales que faltaban de C5: creó la variable `AINE_PAGES_ACTIONS=true` en GitHub y cambió Settings → Pages → Source a «GitHub Actions». Desde este push, el workflow Pages corre los tests, construye `dist/` y despliega solo eso en la URL de siempre; `tests/`, `docs/` y `experimental/` dejan de servirse en la web (404, lo buscado). En la misma sentada dejó Supabase Authentication → URL Configuration correcto: la Site URL ya era `https://6dtyw25ghp-design.github.io/Aine/` y añadió la misma URL a Redirect URLs, así que el enlace de confirmación de correo ya no cae en 404 (el correo viejo seguirá dando 404; hay que reenviar la confirmación).
- Hecho: documentación al estado real (README, `docs/pages-workflow.yml`, `docs/bloque-c-diseno.md`, `SUPABASE.md`, comentario de `scripts/build.mjs`): C5 activado, rollback intacto (Source otra vez a la rama `main` raíz y borrar la variable). Test primero en rojo (`tests/v253.test.mjs`, 4 casos); expectativas históricas de C5 en curso (v204/v205/v210/v226/v227) y de versión actualizadas explicándolo, sin borrar cobertura. v245 archivada (≤8 entradas).
- Parcial: el workflow real sigue siendo el anterior (build + deploy, sin job e2e ni tsc 5.9.3): copiar los cuerpos preparados de `docs/ci-workflow.yml` y `docs/pages-workflow.yml` a `.github/workflows/` sigue siendo paso manual de Adri cuando quiera (403 a la integración). Falta su veredicto en iPhone de v252/v253 (saldo sin futuros, «Programado», barra fluida y sincronizar ahora tras C3/C5). Nada declarado «verificado en iPhone».
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; SCHEMA/formato de datos, SQL y producción Supabase sin tocar (solo su configuración de URL, hecha por Adri). Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v252

## Punto 2 auditoría externa: futuros como Programado (decisión de Adri)

- Hecho (P0-2): Adri decidió «Futuros no cuentan hoy, como Programado». El saldo de cada cuenta, el total y el disponible son los de la fecha efectiva de hoy: un movimiento con fecha futura no cuenta hasta que llega su fecha y se enseña como «Programado» en Finanzas (fila y cuenta), Hoy (desglose), búsqueda y hoja de saldo. Un ingreso futuro ya no sube hoy el saldo ni «Puedes gastar».
- Hecho: un gasto programado dentro del horizonte sí resta en «Puedes gastar», aunque aún no baje el saldo de hoy. Apuntar por adelantado un pago fijo lo pasa de pendiente a programado y resta una sola vez, sin inflar la cifra ni descontarlo dos veces. Una transferencia interna futura no castiga; el neto programado del mes entra en el cierre previsto y un CSV con filas futuras tampoco mueve el saldo de hoy al importar.
- Hecho: tests primero en rojo (`tests/v252.test.mjs`, 6 casos). Expectativas históricas actualizadas explicándolo: saldo a fecha explícita en el total de años de datos (model) y en el scheduled del 31 (v248), y de versión, sin borrar cobertura. v244 archivada (≤8 entradas).
- Parcial: verificación suite Node 998/998 (0 fail/cancelled/skipped), tsc 5.9.3 limpio, E2E Chromium 60/60, build `dist/` aine-v252 y capturas 320/390/430 oscuro+claro raíz 23px (24, sin desborde); falta el veredicto de Adri en su iPhone con su texto grande (saldo de hoy sin futuros, «Programado» visible y «Puedes gastar» restando el gasto del horizonte). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; SCHEMA/formato de datos, SQL y producción Supabase sin tocar; barra YouTube sin nombres, iconos iOS fijos, burbuja centrada y trisquel intactos. Dinero en céntimos enteros.

# Cambios · aine-v251

## Tanda P3 auditoría externa: derivaciones, estimación, docs y capturas

- Hecho (P3-25): con cifrado, cada sync ya no deriva la clave PBKDF2 600k dos veces. `unlockState` deriva una vez y la clave que descifra es la de la sesión; con sesión viva de la misma sal, iteraciones y frase (y mismo dueño) descifra con ella: 0 derivaciones. Medido contando `deriveKey` en test: desbloqueo con frase 2→1, syncs siguientes 2→0, código de recuperación 4→3. La sesión se invalida al teclear frase/código nuevo, al activar cifrado, al cambiar de cuenta y al cerrar sesión; si la sal cambia no se reutiliza. Misma sal y frase de sesión, sin debilitar seguridad.
- Hecho (P3-26): fuera la sonda que llenaba `localStorage` con varios MB en búsqueda binaria. El límite práctico se estima sin escribir: `min(5M caracteres, quota/2)` con `navigator.storage.estimate()` si está, 5M de fallback seguro, heurística documentada en `store.js`; las claves de la sonda antigua se limpian.
- Hecho (P3-27): borrado el `autoAt` muerto de Ajustes (`Number()` sobre fecha ISO, siempre 0). La tarjeta dice «Última copia exportada» y solo cuenta exportaciones: la copia automática, que vive en el mismo aparato, no cuenta como exportada.
- Hecho (P3-28): `PRUEBAS-MANUALES.md` reescrito fiel a v251: sin datos de ejemplo en la bienvenida, aviso de que la app publicada apunta a Supabase producción, dos pestañas adoptan la última guardada (sin hoja de elegir versión) y pendientes reales de iPhone/VoiceOver/WebKit sin declarar hechos.
- Hecho (P3-29, en `docs/`): TypeScript unificado a 5.9.3 en README, `docs/ci-workflow.yml` y `docs/pages-workflow.yml`; el `deploy` preparado depende de `build` y de un job `e2e` nuevo. Paso manual exacto de Adri en README y en la cabecera de `docs/pages-workflow.yml` para copiar ambos a `.github/workflows/` (403 a la integración).
- Hecho (P3-31, parcial): `tests/e2e/capturas-version.mjs` parametrizado (`--version/--out/--widths/--themes/--tabs/--font`, parseo y plan probados sin navegador) y documentado en README como sustituto de los `capturas-vNNN.mjs`. Lote de tests [texto] convertido a comportamiento: 9 casos nuevos en `tests/v251.test.mjs` (onboarding, nombre, cero sin signo, Hoy, teclado aria-live, iconos, cuenta/borrado, media de bote, Calendario) y 7 [texto] retirados de `ui`/`fase4` por estar sustituidos: [texto] 100→93 sin borrar cobertura real.
- Hecho: tests primero en rojo (`tests/v251.test.mjs`, 17 casos, 8 en rojo antes y 9 convertidos que ya pasaban). Expectativas históricas actualizadas explicándolo: versión, descifrado con sesión (v12), límite estimado (v172), docs de Pages divergentes a propósito (v227) y README ≤150 líneas, sin borrar cobertura. v243 archivada (≤8 entradas).
- Parcial (P3-29): el CI y el despliegue reales no han cambiado: `.github/workflows/ci.yml` sigue con tsc 5.6.3 y `pages.yml` sin job E2E hasta que Adri copie los cuerpos de `docs/` (paso manual exacto en README). C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- Parcial (P3-31): los 29 `capturas-vNNN.mjs` (97.841 bytes) y los 93 [texto] restantes quedan: el snapshot no borra archivos remotos. Borrar los 29 scripts serían 29 borrados (una tarjeta por archivo si se hace por la herramienta de borrado; o un commit manual de Adri en GitHub) y exige su OK; convertir los 93 [texto] restantes va por tandas. Verificación: suite Node 992/992 (899 comportamiento + 93 [texto]), tsc 5.9.3 limpio, build `dist/` aine-v251, E2E Chromium 60/60 y capturas parametrizadas 320/390/430 oscuro+claro raíz 23px (24, sin desborde); falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone».
- No hecho (P3-30, propuesta): retirar los módulos `ledger-*` del runtime queda como propuesta en `docs/ledger-runtime-propuesta.md` (67.231 bytes medidos, ≈16.717 gzip; qué sale, cómo volver y qué observación/diagnóstico se pierde), pendiente del OK de Adri. Ledger sigue en observación, sin activar; C2 sin activar; registro público abierto sin tocar; espejo localStorage intacto; SCHEMA/formato, SQL y producción Supabase sin tocar; barra YouTube, iconos iOS, burbuja centrada y trisquel intactos. Dinero en céntimos enteros.

# Cambios · aine-v250

## Tanda P2 auditoría externa: hojas, teclado, leyendas y confirmaciones

- Hecho (P2-13): Gasto/Ingreso/Transferencia con un solo guardar, el de abajo en el pie; arriba solo Cancelar. El teclado se pega al pie, sin hueco vacío debajo.
- Hecho (P2-14): teclado propio también en pago fijo, fecha exacta, apuntar pago y sobre mensual.
- Hecho (P2-15, propuesta): recuerda última categoría y cuenta por tipo en pref local del aparato (sin tocar formato sincronizado) e importes rápidos visibles en Gasto/Ingreso.
- Hecho (P2-17): Finanzas ya no repite el mes en cabecera y selector.
- Hecho (P2-18): leyenda del calendario solo con lo presente en el mes, en rejilla alineada.
- Hecho (P2-19): «Este mes» enseña la media del bote desde 2 días, no con uno.
- Hecho (P2-20): Tombstones, Sincronización ledger y copia antigua de Argent tras «Modo diagnóstico» en Avanzado; «Gestos avanzados» pasa a Apariencia. Ledger sigue en observación, sin activar.
- Hecho (P2-21, propuesta): «¿Qué datos mandan?» enseña en cada lado fecha, nº de movimientos y saldo, con lo ya descargado; sync y producción sin tocar.
- Hecho (P2-22): «Cerrar sesión en todos los aparatos» pide confirmación antes.
- Hecho (P2-23): «Copiar esta semana a la siguiente» vive en la vista Semana y copia la semana visible; fuera de la bolsa de horas.
- Hecho (P2-24): leyenda del gráfico «Ingresos / Gastos» (antes «Gastos (punta)»).
- Hecho: tests primero en rojo (`tests/v250.test.mjs`, 12 casos, 12 en rojo antes). Expectativas históricas actualizadas explicándolo: versión, un solo guardar (v217/v219), cabecera de Finanzas (ios-reference), Gestos en Apariencia (v195) y pref local `lastMovement` (modules), sin borrar cobertura. v242 archivada (≤8 entradas).
- Parcial (P2-16): degradado inferior tras la barra para que el texto de detrás no compita, sin cambiar su forma ni opacarla: Adri pidió translúcida exactamente como YouTube (v244-245), así que la cápsula sigue igual y solo se vela el fondo bajo ella; su veredicto en iPhone manda. Parcial (P2-14): saldo de cuenta (con signo), saldo inicial de cuenta nueva, efectivo del bote mixto y gasto del día siguen con teclado del sistema: son importes secundarios o con signo y el teclado propio no encaja sin romper esas hojas.
- Parcial: verificación suite Node 982/982, tsc 5.9.3 limpio, E2E Chromium 60/60, build dist/ aine-v250 y capturas 320/390/430 raíz 23px; falta el veredicto de Adri en su iPhone. Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; SCHEMA/formato de datos, SQL y producción Supabase sin tocar; barra YouTube sin nombres, iconos iOS fijos, burbuja centrada y trisquel intactos. Dinero en céntimos enteros.

# Cambios · aine-v249

## Tanda P1 auditoría externa: búsqueda, nombres, mes visto, vencidos, CSV y fecha efectiva

- Hecho (P1-6): buscar una categoría lleva a Finanzas → «Por categoría» (`#fin-categorias`) con su tipo (gasto/ingreso), no a Ajustes raíz.
- Hecho (P1-7): privacidad ya no dice pedir al administrador que borre la cuenta; dice que está «Borrar mi cuenta» en «Cuenta y sincronización».
- Hecho (P1-8): un solo nombre, «Puedes gastar», también bajo Banco en Hoy (antes «Puedo gastar»); visible y aria unificados.
- Hecho (P1-9): Finanzas fuera del mes en curso oculta lo de hoy (banner «Puedes gastar», cuentas, vencidos de cualquier mes, cuotas y «Con fecha fija»); quedan resumen, pagos, categorías, gráfico y movimientos del mes visto.
- Hecho (P1-10): vencidos, el recuento cuenta lo mismo que la suma (gastos) en Hoy y Finanzas; un ingreso vencido sigue listado sin inflar el número.
- Hecho (P1-11): CSV del banco casa con pagos pendientes (importe exacto en céntimos, misma cuenta/tipo, vencimiento a ≤10 días, concepto parecido ordena). En revisión se sugiere «Este es tu pago X»: marcado solo si es único y claro; ambiguo, elige la persona o no enlaza. Al importar, el movimiento enlaza y el periodo queda apuntado sin duplicar ni descontar otra vez en la previsión.
- Hecho (P1-12): fecha efectiva también en la comparación mismo tramo (Calendario) y al fijar saldo de cuenta (Hoy y hoja de cuenta); los valores por defecto del modelo usan la hora de cambio de día.
- Hecho: tests primero en rojo (`tests/v249.test.mjs`, 11 casos, 10 en rojo antes; el guard «sin casar» ya pasaba). Expectativas históricas actualizadas explicándolo: nombre «Puedes gastar» (v10/v176/v183/v214/v215/v220/fase4/ui), privacidad (fase1), banner solo en mes en curso (v11-fase2) y de versión, sin borrar cobertura. v241 archivada (≤8 entradas).
- Parcial: verificación suite Node 970/970, tsc 5.9.3 limpio, E2E Chromium 60/60, build dist/ aine-v249 y capturas 320/390/430 raíz 23px; falta el veredicto de Adri en su iPhone (buscar categoría, Finanzas en mes pasado, revisión CSV con enlace). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; SCHEMA/formato de datos, SQL y producción Supabase sin tocar (el enlace CSV usa el `link` de siempre); barra YouTube sin nombres y trisquel intactos. Dinero en céntimos enteros.
