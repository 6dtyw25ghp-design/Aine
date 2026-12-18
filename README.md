# Áine (PWA)

Tus finanzas y tu calendario laboral en una web instalable. Cada persona la usa
con **sus propios datos**. Sin cuenta viven solo en su dispositivo
(localStorage); con cuenta opcional (correo y contraseña) se sincronizan
en la nube vía Supabase, con una fila por persona protegida por RLS.

## Qué contiene

- `index.html` — entrada de la app.
- `theme-boot.js` — aplica el tema guardado antes del primer pintado.
- `boot.js` — watchdog de arranque y pantalla de rescate si algo falla.
- `styles.css` — diseño premium iOS, oscuro principal y claro opcional, azul iOS.
  Variables con nombre de uso (`--overdue-dot`, `--tabbar-shadow`) o de
  escala (`--radius-16`, `--fs-34`): nada de nombres hash. Un test impide
  variables sin definir o sin usar y fija el contraste AA de los pares de
  texto y estado en ambos temas. Medidor sobre lo pintado:
  `tests/e2e/contrast.mjs`.
- `ios.css` — capa iOS nativa, cargada después de `styles.css` y sin `@layer`:
  gana por orden de fuente a igual especificidad. Los colores de sistema
  (rojo, naranja, verde, azul, morado, gris) son tokens `--sys-*`, definidos
  una vez en oscuro y otra en claro; las reglas los usan con `var()` y no
  repiten hex. Ojo: `--switch-on` se redefine también en su bloque claro,
  porque `styles.css` lo fija en el suyo con mayor especificidad que `:root`.
  Si algo falla, quitar su `<link>` de `index.html` devuelve el diseño anterior.
  Desde v94 también es la fuente efectiva de los estados (`--ok`, `--danger`, `--amber` y sus
  tintes, a partir de `--sys-*`), de los materiales (`--material-blur`, `--bar-shadow`) y del
  aspecto del calendario: `data-cal` en `<html>` (`puntos` por defecto, `relleno` devuelve las
  casillas de color), según la preferencia local `calStyle` de Ajustes → Apariencia.
  `tests/v94.test.mjs` mide el contraste de los valores efectivos.
  `tests/v87-ios.test.mjs` mide el contraste con los valores efectivos
  (los de `ios.css` pisan a los de `styles.css`) y ata los `theme-color`.
  Ajustes (`view-ajustes.js`, desde v88) usa las clases `.set-*` de `ios.css`:
  título de grupo fuera de la tarjeta, filas con icono, campo con la etiqueta a
  la izquierda y el valor a la derecha, y el texto de apoyo como pie. Sigue
  siendo una sola página sin subpantallas; los `id` y `data-action` no cambian
  (`tests/v88-ajustes.test.mjs` los fija).
- `model.js` — modelo de datos y reglas (bote, pagos sin duplicar, previsión
  sin salario medio, copia de seguridad). Sin DOM, testeable con Node.
- `app.js` — raíz de composición: arranque en orden, cabecera,
  `renderInner` + binding de eventos y listeners globales; compone los
  módulos extraídos con un único contexto inyectado.
- `util.js` — utilidades puras de interfaz sin estado (`$`, `esc`, formatos
  de fecha/mes, iconos SVG, anuncios accesibles), extraídas de `app.js`.
- `keypad.js` — teclado de importe con rápidos aprendidos; factory con
  `getState` inyectado, sin capturar el estado.
- `toast.js` — toasts tipados y deshacer en cadena; factory `createToast(ctx)`
  con contexto inyectado (`getState`/`setState`/`save`/`render`/`closeSheet`/
  `bumpChain`/`vibrate`).
- `sheets.js` — hojas: escudo anti-ghost-tap, open/close/chain/history y
  arrastre para cerrar; factory `createSheets(ctx)` con `render` y
  `consumeDayRefresh` inyectados. `chainToken` vive aquí.
- `gestures.js` — barra de pestañas con cápsula, pulsación larga, filas
  deslizables y swipe de calendario; factory `createGestures(ctx)`, de
  `sheets.js` solo depende por el escudo y `bumpChainToken` inyectados.
- `store.js` — almacén local: carga/guardado de `aine-data-v1`, flujo de
  datos dañados (respaldo y `save()` bloqueado hasta decidir), preferencias
  y el estado con `getState`/`setState`; factory `createStore(ctx)` con
  `onLocalChange`/`notify` enlazados tarde.
- `sync-ui.js` — pegamento de cuenta/sync con la interfaz: `runSync` con
  conflictos y copia automática previa, hojas de auth/recuperación/borrado
  de nube y texto de estado (`syncStatusText`); factory `createSyncUI(ctx)`. `sync.js` intacto.
- `dispatch.js` — capa de comandos `dispatch({ msg, mutate, undo, … })`
  envolviendo `withUndo`: mutación -> save -> render -> toast/deshacer.
- `home-model.js` — modelo puro de Hoy (secciones, estados, orden y
  elevación contextual; compone el modelo, sin DOM ni cálculos nuevos).
- `import-csv.js` — importador del CSV del banco, funciones puras sin DOM:
  lectura (UTF-8 o Windows-1252, separador y comillas), importes y fechas
  sin float, columnas adivinadas, duplicados, categoría sugerida y aplicación
  al estado. La hoja de revisión vive en `sheets-misc.js`.
- `view-hoy.js`, `view-calendario.js`, `view-finanzas.js`,
  `view-ajustes.js` — renders por pestaña (constructores HTML; el binding
  sigue en `app.js`), factories con contexto inyectado.
- `sheets-dia.js`, `sheets-dinero.js`, `sheets-misc.js` — hojas de acción
  agrupadas (día, dinero y misceláneas: Añadir, búsqueda y copia).
- `manifest.webmanifest` + `sw.js` + iconos — PWA instalable. El service worker
  es atómico y versionado: la versión nueva entra entera o no entra, y la app
  avisa («Nueva versión · Actualizar») para actualizar cuando tú decidas.
- `sync.js` — cuenta y sincronización con Supabase (Auth + PostgREST, sin SDK).
- `crypto.js` — cifrado de extremo a extremo opcional de lo que sube a la nube (WebCrypto).
- `diagnostics.js` — registro local circular de errores sin datos financieros e interruptor de gestos avanzados.
- `tests/` — pruebas automáticas sin dependencias (DOM mínimo propio, sin
  jsdom). El conteo no se escribe a mano: lo genera el runner con
  `node tests/count-tests.mjs`, que separa los de comportamiento de los
  marcados `[texto]` (solo regex/copys sobre fuentes en `ui.test.mjs` y
  `fase4.test.mjs`; no cuentan como cobertura). Incluye el seed desde el
  modelo (`tests/seed.mjs`, el mismo de E2E y preview), la fixture de
  copia antigua (`tests/fixture-v3.json`, compatibilidad v3→v10) y la
  suite E2E en `tests/e2e/` (solo tests: fuera de ASSETS y del zip).
- `SUPABASE.md` — contrato de la tabla `aine_data`, RLS, claves y endurecimiento.
- `schema.sql` — SQL real del proyecto Supabase, en la raíz (no en una
  carpeta `supabase/`) para que la subida plana desde el iPhone no dependa
  de carpetas; es el que se pega en SQL Editor.
- `CHANGELOG.md` — única fuente de cambios: qué se ha hecho, qué está
  parcial y qué no, con motivos. `CAMBIOS.md` se genera desde él con
  `node scripts/build.mjs --cambios` (no editar a mano) y el histórico
  anterior vive en `CHANGELOG-archive.md`.
- `scripts/build.mjs` — build de despliegue sin dependencias: calcula
  los archivos de runtime desde el grafo de imports, copia solo eso a
  `dist/` e inyecta VERSION/ASSETS/huella. Sin bundler ni minificación.
  El árbol de runtime de abajo sale de `node scripts/build.mjs
  --readme-tree`; `tests/reachability.test.mjs` fija que ningún módulo
  muerto entra en ASSETS, modulepreload ni dist.

### Archivos de runtime (generado por scripts/build.mjs)

- `actions.js`
- `app.js`
- `boot.js`
- `constants.js`
- `crypto.js`
- `diagnostics.js`
- `dispatch.js`
- `gestures.js`
- `home-model.js`
- `icon-180.png`
- `icon-192.png`
- `icon-512.png`
- `icon-maskable-512.png`
- `import-csv.js`
- `index.html`
- `ios.css`
- `keypad.js`
- `ledger-capabilities.js`
- `ledger-observe.js`
- `ledger-queue.js`
- `ledger-rollout-store.js`
- `ledger-rollout.js`
- `ledger-sync-observer.js`
- `manifest.webmanifest`
- `migrations.js`
- `model.js`
- `sheets-dia.js`
- `sheets-dinero.js`
- `sheets-misc.js`
- `sheets.js`
- `store.js`
- `styles.css`
- `sw.js`
- `sync-ui.js`
- `sync.js`
- `theme-boot.js`
- `toast.js`
- `util.js`
- `view-ajustes.js`
- `view-calendario.js`
- `view-finanzas.js`
- `view-hoy.js`

Todo lo demás del repo (tests, docs, ledger experimental apagado y
UI heredada sin enlazar) no es runtime y queda fuera de `dist/`.

## Probar en local

```bash
python3 -m http.server 8080
# abre http://localhost:8080
```

Pruebas (solo necesitan Node; sin navegador ni DOM):

```bash
node --test tests/*.test.mjs
node tests/count-tests.mjs   # conteo generado: comportamiento vs [texto]
```

Tipos en desarrollo (opcional, no entra en la app): con TypeScript
5.6.3 instalado, `tsc --noEmit --checkJs` usando `jsconfig.json`
pasa en verde sobre todos los módulos (aine-v73) y es puerta en CI
(`.github/workflows/ci.yml`, con la versión fijada).

E2E con Playwright (opcional, solo tests; si no está instalado se salta
con aviso y código 0, sin tocar la app ni la suite de Node):

```bash
cd tests/e2e
npm install
npx playwright-core install chromium   # o AINE_E2E_EXECUTABLE=/ruta/a/chromium
npm test
```

Con el motor de Safari: `npx playwright-core install webkit` y
`AINE_E2E_BROWSER=webkit npm test` (los arrastres táctiles por CDP, solo
Chromium, se saltan con aviso).

Cubre arranque sembrado, barrido sin `undefined`/`NaN`, tipos de turno,
importes con teclado, cerrar día, pagar un vencido (también desde Hoy),
persistencia tras recarga, offline con service worker, decisión de
sincronización sin base común (Supabase interceptado, nunca el real),
primer uso sin saldo y franja de trabajo elevada. Hoy se estructura:
aviso crítico si lo hay, hero «Puedes gastar» con evolución del mes,
tres datos enlazados, «Lo que viene», «Este mes», franja de trabajo
con semana plegable y aviso suave de copia al final.

> La PWA necesita HTTPS (o localhost) para instalarse y para el service worker.

## Publicar (elige una, todas gratuitas para esto)

### GitHub Pages
1. Sube los archivos de Áine a un repositorio de GitHub (en plano, sin carpetas,
   si subes desde el móvil). El paquete `aine-plano.zip` lleva los archivos de la raíz más
   `tests/` (sin `tests/e2e/` ni `.github/`): desde el iPhone hay que
   seleccionar **todos los sueltos de la raíz**; la carpeta `tests/` no hace
   falta para que la app funcione, pero si la subes, que sea entera. Si falta
   un solo módulo JS, la caché atómica no activa la versión nueva y la
   anterior sigue sirviendo (fallo seguro, pero silencioso: comprueba en
   Ajustes que la versión ha cambiado tras tocar «Actualizar»).
2. «Settings» → «Pages» → Source: rama `main`, carpeta raíz. Es el
   modo vigente y el fallback: la raíz del repo es la app completa.
   Pipeline nuevo listo pero sin activar (`docs/pages-workflow.yml`,
   a crear como `.github/workflows/pages.yml`): construye `dist/` con
   `scripts/build.mjs` tras los tests y solo despliega con GitHub
   Actions si Adri cambia Source a «GitHub Actions» y pone la
   variable `AINE_PAGES_ACTIONS=true`; para volver,
   Source otra vez a la rama `main` y borrar la variable.
3. La URL será `https://tu-usuario.github.io/tu-repo/`.
4. Para actualizar: vuelve a subir los archivos nuevos al mismo repositorio;
   la URL no cambia y los datos de cada persona se quedan en su dispositivo.

### Netlify
1. Crea una cuenta en netlify.com.
2. «Add new site» → «Deploy manually» y arrastra la carpeta de Áine
   (o el `aine-plano.zip`).
3. Netlify te da una URL `https://….netlify.app`. Si el proyecto nace privado,
   pulsa «Make public» para que cualquiera con el enlace pueda abrir Áine.
4. Para actualizar sin cambiar la URL: abre el proyecto existente, entra en
   «Deploys» y arrastra el nuevo `aine-plano.zip`.

#### Quitar la insignia «Powered by Netlify»
La insignia no está en el código de Áine: la inyecta Netlify y puede tapar la
barra inferior en el móvil. En **Project configuration → General → Powered by
Netlify badge** se puede apagar, pero en algunos planes gratuitos ese
interruptor viene bloqueado y solo se quita pasando a un plan de pago. Por eso
la publicación recomendada es GitHub Pages, que no pone insignia.

### Vercel
1. Crea una cuenta en vercel.com.
2. «Add New» → «Project» e importa la carpeta (o el repositorio de GitHub).
3. Sin ajustes de build: es HTML/CSS/JS estático. «Deploy».

## Añadirla a la pantalla de inicio

### iPhone (Safari)
1. Abre la URL publicada en **Safari** (importante: no Chrome).
2. Toca el botón Compartir (cuadrado con flecha).
3. «Añadir a pantalla de inicio» → «Añadir».
4. Áine se abre a pantalla completa, con su icono del trisquel plateado.

Sin imagen de arranque propia (`apple-touch-startup-image`): iOS exige
un PNG exacto por cada tamaño de pantalla y orientación, y este paquete
se sube plano desde el móvil, así que serían una docena de archivos
más para un instante de pantalla de arranque. En su lugar iOS muestra
el fondo negro del manifiesto (`background_color`) con el icono, que
es el mismo negro de la app: la transición queda limpia sin cargar el
paquete. Si algún día se publica desde un ordenador con carpetas, se
pueden generar las imágenes por tamaño y enlazarlas en `index.html`.

### Android (Chrome)
1. Abre la URL en Chrome.
2. Menú ⋮ → «Añadir a pantalla de inicio» o «Instalar aplicación».
3. Confirma. Queda como una app más.

## Privacidad y copia de seguridad

- **Sin cuenta**, tus datos no salen del aparato: viven en su
  `localStorage` (clave `aine-data-v1`) y Áine no los manda a ningún
  sitio. No hay publicidad ni rastreadores.
- **Con cuenta** (opcional), tus datos se guardan también en Supabase
  para sincronizar entre aparatos. **Por defecto sin cifrado de extremo a extremo**: quien administra el proyecto puede leerlos desde su
  panel. Las demás cuentas no pueden ver los tuyos (RLS: cada sesión
  solo accede a su fila). Puedes activar el **cifrado de extremo a
  extremo** en Ajustes con una frase tuya, distinta de la contraseña
  de la cuenta: lo de la nube va cifrado y ni quien administra el
  proyecto puede abrirlo. Al activarlo te da un código de recuperación
  que solo se muestra una vez; **sin frase ni código no se pueden
  recuperar los datos de la nube**.
- Puedes **exportar** tus datos cuando quieras (Ajustes → Copia de
  seguridad) y **borrar tus datos de la nube** desde Ajustes → Cuenta y
  sincronización. Borrar la nube no borra la cuenta de acceso: el correo
  y la contraseña siguen existiendo y, si vuelves a entrar, lo local se
  sube de nuevo. Para eliminar también la cuenta, usa **«Borrar mi cuenta»**
  en Ajustes → Cuenta y sincronización. La app elimina tu cuenta de acceso
  y su fila en Supabase; los datos locales de este dispositivo se conservan.
  Exporta una copia antes: el borrado de la cuenta no se puede deshacer.
- En **Ajustes → Copia de seguridad** puedes exportar un JSON: en iPhone se
  comparte como archivo (Guardar en Archivos, WhatsApp, correo…) y en el resto
  se descarga. Áine avisa en Hoy si nunca has exportado una copia o si la
  última tiene más de 30 días. Una copia o un CSV contiene tus cifras:
  guárdalo donde guardarías un extracto del banco.
- **Importar el CSV del banco** (Ajustes → Datos): eliges el archivo, Áine
  adivina las columnas de fecha, concepto e importe (o cargo y abono) y te
  enseña cada movimiento antes de guardar. Lo que ya tienes apuntado sale sin
  marcar («Ya lo tienes»; «Parecido» si el importe coincide con días de
  diferencia), cada fila lleva categoría sugerida a partir de lo que ya has
  apuntado, y un solo «Deshacer» lo quita todo. Si el saldo de la cuenta ya
  estaba fijado, lo anterior a esa fecha no lo mueve. Solo entra EUR; las
  filas en otra divisa, sin fecha o sin importe se omiten y se avisa.
- Antes de importar se guarda una copia automática de lo que había, restaurable
  desde Ajustes. Una copia irreconocible se rechaza sin tocar tus datos.
- La copia que exporta **Argent en Muse** se puede importar aquí para migrar
  los datos (cuentas, bote, turnos, pagos fijos y con fecha exacta). Es la
  única relación con Argent: Áine funciona por su cuenta.

## Festivos

- Comunitat Valenciana: tablas oficiales `HOLIDAYS_OFFICIAL` para 2026
  (Decreto 100/2025, DOGV de 7 de julio de 2025) y 2027 (Decreto
  42/2026, DOGV de 25 de marzo de 2026), contrastadas fecha a fecha.
  De 2028 en adelante, heurística marcada **estimado** hasta que salga
  el DOGV oficial. En Ajustes puedes elegir «Solo nacionales»
  (`settings.region` opcional; ausente = Comunitat Valenciana).
- Los festivos locales de tu municipio se añaden y quitan en **Ajustes**
  (nombre de municipio configurable). No vienen hardcodeados: por ejemplo,
  las Fiestas de Benidorm las añades tú si las quieres ver marcadas.
- Si navegas a un año fuera de 2026–2030, Áine calcula los festivos por
  las mismas reglas y avisa de que no hay calendario oficial cargado para
  ese año; tus festivos locales se siguen mostrando.
- **Revisión anual (mantenimiento)**: cuando salga el DOGV con el
  calendario laboral del año siguiente, añadir fecha a fecha la tabla de ese año a `HOLIDAYS_OFFICIAL` en
  `model.js` con la referencia del decreto; solo entonces deja de
  marcarse como estimado. Los locales de tu municipio se revisan en Ajustes.

## Actualizar la app (service worker)

- Cada versión sube la caché (`aine-vNN` en `sw.js`) y la instalación es
  atómica: entra entera o no entra, y la anterior sigue sirviendo.
- Al abrir Áine con una versión nueva publicada, avisa («Nueva versión ·
  Actualizar»); no se actualiza sola a mitad de uso. Al aceptar, recarga
  limpio con la versión nueva y tus datos intactos (viven en
  `localStorage`/tu cuenta, no en la caché).
- Si tras publicar no llega el aviso: cierra la PWA del todo y ábrela de
  nuevo con conexión; comprueba en Ajustes que la versión ha cambiado.
  Si falta un archivo al subir, la versión nueva no entra (fallo seguro):
  vuelve a subir **todos** los archivos de la raíz.

## Copias en el iPhone (rutina)

1. Ajustes → Copia de seguridad → Exportar; en la hoja de compartir,
   «Guardar en Archivos» (o mándatela por correo/WhatsApp).
2. Hazlo al menos una vez al mes: Hoy avisa si nunca exportaste o si la
   última copia tiene más de 30 días («Recordármelo en 7 días» solo
   aplaza el aviso, no hace la copia).
3. Antes de importar una copia, Áine guarda una automática de lo que
   había; aun así, guarda la exportada fuera del móvil: es tu red si el
   aparato se pierde y no usas cuenta.
4. Una copia contiene tus cifras en claro: trátala como un extracto.

## Notas

- La barra inferior es la cápsula plateada deslizable; el Liquid Glass original
  de iOS solo existe en apps nativas.
- En iPhone la web no puede vibrar; el interruptor de vibración solo
  aparece donde la plataforma lo permite (`'vibrate' in navigator`).
- El cierre previsto de Hoy es una estimación (media de bote del mes × turnos
  previstos que quedan), no un dato contable, y la app lo dice donde lo muestra.
- Cambios y estado honesto de cada mejora: ver [`CHANGELOG.md`](CHANGELOG.md)
  (v11) y [`CHANGELOG-archive.md`](CHANGELOG-archive.md) (histórico).

## QA manual en iPhone (pendiente de probar en dispositivo)

- [ ] Compartir copia desde la PWA instalada y guardarla en Archivos.
- [ ] Importar esa copia y comprobar saldos, bote y calendario.
- [ ] Actualización: publicar versión nueva, ver el aviso, aceptar y recargar limpio.
- [ ] Hojas encadenadas y gesto atrás sin salir de la app.
- [ ] Modo avión tras instalar: la app abre y funciona sin conexión.
- [ ] Tema claro: contraste de chips y textos secundarios, barra de estado legible.
- [ ] Hoy/Finanzas/Calendario/Ajustes en oscuro y claro: sin solapes, la
      cápsula de la barra desliza suave y el mes pagina sin desalinearse.
- [ ] Cerrar día y Apuntar bote con el teclado de importe: sin saltos y
      el botón de guardar no tapa el método.
- [ ] Con cuenta: sincronizar, cerrar y reabrir; «Sincronizar ahora» sin
      errores y sin que un aparato pise al otro sin preguntar.
- [ ] Cerrar hojas tirando del cuerpo y swipe de filas; si fallan, apagar
      «Gestos avanzados» en Diagnóstico y comprobar asa/cabecera/⋯.
- [ ] VoiceOver: pestañas, hoja del día, pagos y Ajustes sin nombres raros.
- [ ] Zoom 200 % y texto grande: sin solapes ni botones fuera de pantalla.
- [ ] Instalación nueva: el paso 3 pide vacaciones sin precargar 49.
- [ ] Festivos: Comunitat Valenciana frente a «Solo nacionales».
- [ ] v12: nube borrada desde otro aparato pregunta antes de resubir.
- [ ] v12: «Borrar mi cuenta» con el SQL nuevo pegado en Supabase.
- [ ] v12: cifrado ofrecido al crear la cuenta y desbloqueo tras recargar.
- [ ] v12: cerrar el día de madrugada con hora de cambio de día puesta.
- [ ] v12: contrato semanal en Calendario frente a tus horas reales.
- [ ] v13: Hoy nueva a 375×667 y 430×932 sin solapes; cifra principal
      entera en una línea.
- [ ] v13: puedes gastar a cero y en negativo se entienden.
- [ ] v13: primer uso sin saldo fijado no pinta ceros engañosos.
- [ ] v13: franja de trabajo elevada tras el turno, a las 20:00 sin
      hora de fin y de madrugada con ayer sin cerrar.
- [ ] v13: pagar un vencido desde Hoy y deshacer sin saltos.
- [ ] v13: tamaños de texto del sistema (Dynamic Type) en varios
      niveles, empezando por la cifra principal. Desde v89 revisado en
      Chromium forzando la raíz a 17/21/23/28/33 px: sin desbordes en las
      cuatro pestañas; a 40 px (AX3) quedan «2 vencidos · …» en Hoy y
      «Vacaciones por rango» en Calendario. En iPhone: Ajustes › Pantalla y
      brillo › Tamaño del texto, y Accesibilidad › Texto más grande.
- [ ] v89: Ajustes en iPhone: selector de fecha de Festivos y de próximo
      cobro (alineado a la derecha, sin salirse de la fila), «Opciones
      avanzadas» con sesión (dos filas rojas), interruptores.
- [ ] v13: copiar un importe y una nota con pulsación larga.
- [ ] v13: gestos (swipe de fila, tirar de hoja, larga en calendario)
      tras permitir selección de texto.
- [ ] v13: horizontal con Dynamic Island y en iPad (dos columnas).
- [ ] v13: VoiceOver en el hero y en «Lo que viene».

## Arquitectura (Fase 1, cerrada)

Vanilla JS con módulos ES, sin framework ni bundler. `app.js` (682 líneas)
es solo la raíz de composición: arranque en orden sagrado, cabecera,
`renderInner` + binding y listeners globales. Todo lo demás vive en módulos
factory con contexto inyectado y **sin capturar el estado** (deshacer,
importar y la descarga de sync reasignan el estado entero; cada módulo lo
pide fresco con `getState()`):

- Puros/sin DOM: `model.js` (reglas y céntimos, ~2.000 líneas),
  `migrations.js` (importación heredada v3–v11/Argent/Muse), `util.js`,
  `sync.js`, `crypto.js` (cifrado E2E opcional).
- Interfaz: `sheets.js` (anti-ghost-tap, chain/history), `gestures.js`,
  `toast.js`, `keypad.js`, `dispatch.js`, `store.js`, `sync-ui.js`.
- Vistas: `view-hoy/calendario/finanzas/ajustes.js`; hojas de acción:
  `sheets-dia/dinero/misc.js` (constructores HTML; el binding sigue en
  `app.js` a propósito, hasta que una vista demuestre necesitar el suyo).

La misma app existe también en disposición con carpetas (`js/`, `css/`,
`icons/`); se sincroniza desde la plana con el script de sincronización
(fuera del paquete) y se verifica archivo a archivo con `cmp`.

## Rendimiento (Fase 5)

Medido con estado sintético de 10.000 movimientos: el modelo filtra en
~3 ms y los resúmenes en <1 ms; el cuello real es pintar filas DOM. Por eso
Finanzas pinta como mucho **120 filas** de movimientos/pendientes y amplía
de 120 en 120 con «Mostrar más» (el rango «Todo» ya no ahoga el iPhone).
No hay virtualización de listas: rompería swipe, pulsación larga y
restauración de foco por un beneficio que el límite de pintado ya da.
`renderInner` repinta la pestaña entera por diseño (simple y predecible);
con las listas acotadas y el calendario fijo, no es el cuello en uso real.

## Plan IndexedDB para el almacén principal (propuesta, sin hacer)

Hoy el estado vive en `localStorage` (`aine-data-v1`) y las copias
automáticas ya están en IndexedDB. Mover también el estado daría más
cuota y transacciones, pero el arranque pasaría a ser asíncrono y el
flujo de datos dañados/rescate habría que rehacerlo con cuidado.
Plan si se hace: 1) lectura dual (IndexedDB manda, localStorage de
respaldo una versión), 2) migración transaccional con copia previa
confirmada y verificación por hash, 3) escritura dual una versión,
4) retirada de localStorage solo tras una actualización limpia en
dispositivo. No se hace sin OK expreso: el riesgo es perder datos.

## Deudas conscientes (lo que se deja fuera y por qué)

- **Sin virtualización ni render parcial**: ver Rendimiento; se revisará
  solo si una lista real lo pide en el iPhone.
- **Binding de eventos centralizado en `app.js`**: moverlo por vista sin
  necesidad arriesga foco y ghost-tap, ya pagados con fallos reales.
- **Cascada CSS**: envuelta en `@layer aine`; consolidación fina hecha
  en aine-v73 sin cambio visual (mapa canónico idéntico y 30/30
  capturas idénticas). Quedan 65 selectores repetidos cuyos pares están
  bloqueados por reglas intermedias de igual especificidad: fusionarlos
  podría cambiar la cascada, así que se quedan.
- **TypeScript**: `tsc --checkJs` en verde en todos los módulos desde
  aine-v73 (sin `strict`: subir a strict sería otra pasada).
- **Sin selección múltiple en Finanzas** (Fase 3): swipe/editar por fila ya
  lo resuelve sin complicar la lista.
- **Háptica en iPhone web**: `navigator.vibrate` no existe; el
  interruptor ni siquiera aparece ahí. Ídem Liquid Glass: solo nativo.
- **QA en dispositivo pendiente**: la lista de abajo sigue sin marcar
  hasta probarla en el iPhone; los tests no reproducen gestos iOS.
