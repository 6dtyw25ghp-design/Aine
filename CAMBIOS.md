<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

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

# Cambios · aine-v248

## Tanda P0 auditoría externa: fusión sin borrar pagos, código E2E y mensaje honesto

- Hecho (P0-1): la fusión entre aparatos ya no borra pagos. `paidPeriods`/`skippedPeriods` se fusionan periodo a periodo, `paidMovementId` de scheduled como entrada única y las patas de bote como conjunto de la fila ganadora; una entrada solo desaparece si su movimiento tiene tombstone (desapuntado de verdad). Meses distintos en cada aparato se unen (saldo −400 € en el caso reproducido, antes −200 €), mismo mes en ambos deja un solo movimiento (importes distintos = conflicto), apuntar manda sobre omitir y pagar en un aparato sobrevive a editar el nombre en el otro.
- Hecho (P0-3): el código de recuperación E2E ya no se puede perder por cerrar la hoja. Nada se activa hasta confirmar que se ha guardado tecleando el primer grupo del código; cerrar (X/gesto) o «Cancelar la activación» cancela sin tocar la nube. «Exportar el código» usa el mismo camino que las copias (`shareOrDownload`, `navigator.share` con archivo en iPhone). El sobre de recuperación persiste en metadatos locales hasta la primera subida cifrada: recargar antes de subir ya no lo pierde ni sale «Tu nube ha dejado de estar cifrada».
- Hecho (P0-4): desactivar el cifrado ya no se revierte solo. La intención (`pendingEncryptUpload`) persiste en los metadatos locales de sync hasta confirmar la subida en el nuevo formato; ver la nube aún cifrada no reactiva `e2e:true` y la intención no se limpia antes de que la subida confirme.
- Hecho (P0-5): `localHolidays`, `budgets` y `categories` se fusionan por entrada (añadir en cada aparato une ambos; misma entrada con valores distintos manda la marca y se cuenta). La fusión cuenta ediciones coincidentes (`discarded`, ambas marcas tras la última sync común) y el aviso ya no dice «sin perder nada» cuando mandó la edición más reciente. Tests primero en rojo (`tests/v248.test.mjs`, 11 casos, 10 en rojo antes; desapuntar con tombstone ya pasaba); expectativas históricas actualizadas explicándolo: v168 (desapuntar sin tombstone ya no borra la entrada ajena), v172 (categorías por entrada), presupuesto de líneas de model.js (2200 → 2500: la fusión por entrada vive junto a mergeStates) y de versión, sin borrar cobertura. v240 archivada (≤8 entradas).
- Parcial: quitar una omisión, borrar/renombrar un festivo, presupuesto o categoría no deja rastro en el formato actual, así que ese borrado puede resucitar desde el otro aparato; arreglarlo exige tombstones por entrada (campo nuevo en datos): propuesta para Adri, no activada. P0-2 (movimientos futuros cuentan hoy) sin tocar: pendiente de la decisión de Adri. Verificación: suite Node 959/959 (0 fail/cancelled/skipped), tsc 5.9.3 limpio, E2E Chromium 60/60 y build dist/ aine-v248; falta el veredicto de Adri en su iPhone (activar/desactivar cifrado con el código y aviso de fusión). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; SCHEMA/formato de datos, SQL y producción Supabase sin tocar (la intención E2E vive en metadatos locales, no en el formato sincronizado); barra y trisquel intactos. Dinero en céntimos enteros.

# Cambios · aine-v247

## Confirmación de correo sin 404 (Adri)

- Hecho: Adri («Cuando voy a confirmar el correo la página da error 404»). Causa: el alta no pasaba `redirect_to` (la recuperación sí), así que el enlace de confirmación caía en la Site URL del panel de Supabase; si esa no es la URL pública de Áine, 404. Ahora `signUp` pide volver a la página actual (`location.origin + location.pathname`), igual que `recoverPassword`, y `SUPABASE.md` deja la configuración exacta del panel (Site URL y Redirect URLs = `https://6dtyw25ghp-design.github.io/Aine/`), el síntoma y la cura, incluido que el enlace ya enviado seguirá dando 404 y hay que reenviar la confirmación. Test primero en rojo (`tests/v247.test.mjs`, 2 casos); expectativas históricas de versión actualizadas explicándolo, sin borrar cobertura. v239 archivada (≤8 entradas).
- Parcial: falta que Adri compruebe en el panel de Supabase (Authentication → URL Configuration) que Site URL y Redirect URLs son exactamente la URL de Áine, y que un alta nueva confirme sin 404; el código no puede cambiar la configuración del panel. C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v246

## Iconos de la barra como iOS (Adri)

- Hecho: Adri («Mismo iconos que iOS»): la cápsula YouTube de v245 se queda, pero los glifos pasan a los de iOS en contorno SF —house, calendar, creditcard y slider.horizontal.3— con trazo 1.8 a 26px, fijos al seleccionarse (v237: solo cambian pastilla y color). Fuera la casa maciza de YouTube de v243 y los puntos de día del calendario; trisquel intacto en su círculo. Test primero en rojo (`tests/v246.test.mjs`, 2 casos); expectativas históricas de icono/trazo/versión actualizadas explicándolo, sin borrar cobertura. v238 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (iconos como iOS en la barra YouTube y fluidez al cambiar de pestaña). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.

# Cambios · aine-v245

## Barra YouTube: pastilla ancha y cristal ligero (Adri)

- Hecho: Adri probó la v244 y la barra seguía sin estar como la de YouTube o no iba fluida. Medida fina de su captura (515×1120, escalada a 402pt): cápsula inset ~21, alto ~51 y pastilla ancha (~80×39, casi todo el segmento); la nuestra era inset 16, alto 56 y pastilla estrecha de 64×48, y ahí estaba la diferencia. Ahora inset 20, alto 52, radio 26, pastilla de segmento+4 × 40 centrada en el icono (v240) y cristal más translúcido y ligero: `rgba(15,15,15,.48)` con blur 18px/saturate 160% en oscuro y `.55` en claro, un solo material en reposo, arrastre y asentamiento. Fluidez: el blur de 28px obligaba a Safari a repintar el cristal cada frame; baja a 18px, la pastilla ya no transiciona opacidad y el muelle pasa de k=340 a k=520 (asentamiento corto, sin flotar), todo en transform/WAAPI como siempre. Test primero en rojo (`tests/v245.test.mjs`, 2 casos); expectativas históricas de barra/versión actualizadas explicándolo, sin borrar cobertura. v237 archivada (≤8 entradas).
- Parcial: verificación en Node/Chromium; falta el veredicto de Adri en su iPhone con su texto grande (barra como YouTube: cápsula baja, pastilla ancha, translucidez y fluidez al cambiar de pestaña). Nada declarado «verificado en iPhone». C5 sigue sin desplegar: faltan variable `AINE_PAGES_ACTIONS=true` y Source=GitHub Actions.
- No hecho: C2 sin activar; ledger en observación; registro público abierto sin tocar; espejo localStorage intacto; sync, cifrado, formato/SCHEMA y producción Supabase sin tocar. Cifras y fórmulas intactas; dinero en céntimos enteros.
