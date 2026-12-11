# Áine (PWA)

Tus finanzas y tu calendario laboral en una web instalable. Cada persona la usa
con **sus propios datos**. Sin cuenta viven solo en su dispositivo
(localStorage); con cuenta opcional (correo y contraseña) se sincronizan
en la nube vía Supabase, con una fila por persona protegida por RLS.

## Qué contiene

- `index.html` — entrada de la app.
- `theme-boot.js` — aplica el tema guardado antes del primer pintado.
- `boot.js` — watchdog de arranque y pantalla de rescate si algo falla.
- `styles.css` — diseño premium iOS, oscuro principal y claro opcional, acento silver.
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
  de nube y píldora de estado; factory `createSyncUI(ctx)`. `sync.js` intacto.
- `dispatch.js` — capa de comandos `dispatch({ msg, mutate, undo, … })`
  envolviendo `withUndo`: mutación -> save -> render -> toast/deshacer.
- `view-hoy.js`, `view-calendario.js`, `view-finanzas.js`,
  `view-ajustes.js` — renders por pestaña (constructores HTML; el binding
  sigue en `app.js`), factories con contexto inyectado.
- `sheets-dia.js`, `sheets-dinero.js`, `sheets-misc.js` — hojas de acción
  agrupadas (día, dinero y misceláneas: Añadir, búsqueda y copia).
- `manifest.webmanifest` + `sw.js` + iconos — PWA instalable. El service worker
  es atómico y versionado: la versión nueva entra entera o no entra, y la app
  avisa («Nueva versión · Actualizar») para actualizar cuando tú decidas.
- `sync.js` — cuenta y sincronización con Supabase (Auth + PostgREST, sin SDK).
- `tests/` — pruebas automáticas (163): modelo, interfaz, sync, módulos e interacción (DOM mínimo propio, sin jsdom ni dependencias), con `tests/sources.mjs` como helper que lee las fuentes en cualquiera de las dos disposiciones (plana o con carpetas).
- `SUPABASE.md` — contrato de la tabla `aine_data`, SQL, RLS y claves.
- `CHANGELOG.md` — qué se ha hecho, qué está parcial y qué no, con motivos.

## Probar en local

```bash
cd aine-plano
python3 -m http.server 8080
# abre http://localhost:8080
```

Pruebas (solo necesitan Node; los tests de UI leen los archivos del proyecto,
sin navegador ni DOM):

```bash
node --test tests/*.mjs
```

> La PWA necesita HTTPS (o localhost) para instalarse y para el service worker.

## Publicar (elige una, todas gratuitas para esto)

### GitHub Pages
1. Sube los archivos de Áine a un repositorio de GitHub (en plano, sin carpetas,
   si subes desde el móvil). El paquete `aine-plano.zip` lleva **41 archivos**
   (31 de la app en la raíz + 10 en `tests/`): desde el iPhone hay que
   seleccionar **todos los sueltos de la raíz**; la carpeta `tests/` no hace
   falta para que la app funcione, pero si la subes, que sea entera. Si falta
   un solo módulo JS, la caché atómica no activa la versión nueva y la
   anterior sigue sirviendo (fallo seguro, pero silencioso: comprueba en
   Ajustes que la versión ha cambiado tras tocar «Actualizar»).
2. «Settings» → «Pages» → Source: rama `main`, carpeta raíz.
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

### Android (Chrome)
1. Abre la URL en Chrome.
2. Menú ⋮ → «Añadir a pantalla de inicio» o «Instalar aplicación».
3. Confirma. Queda como una app más.

## Datos y copia de seguridad

- Todo se guarda en el dispositivo de cada persona (`localStorage`, clave
  `aine-data-v1`); nada sale de ahí. Sin servidor, sin cuentas, sin analítica.
- En **Ajustes → Copia de seguridad** puedes exportar un JSON: en iPhone se
  comparte como archivo (Guardar en Archivos, WhatsApp, correo…) y en el resto
  se descarga. Áine avisa en Hoy si tu última copia tiene más de 30 días.
- Antes de importar se guarda una copia automática de lo que había, restaurable
  desde Ajustes. Una copia irreconocible se rechaza sin tocar tus datos.
- La copia que exporta **Argent en Muse** se puede importar aquí para migrar
  los datos (cuentas, bote, turnos, pagos fijos y con fecha exacta). Es la
  única relación con Argent: Áine funciona por su cuenta.

## Festivos

- Nacionales y de la Comunitat Valenciana **2026–2030** por reglas; los de
  2028–2030 son estimados hasta que salga el DOGV oficial, y Áine lo indica.
- Los festivos locales de tu municipio se añaden y quitan en **Ajustes**
  (nombre de municipio configurable). No vienen hardcodeados: por ejemplo,
  las Fiestas de Benidorm las añades tú si las quieres ver marcadas.
- Si navegas a un año fuera de 2026–2030, Áine avisa de que no hay calendario
  oficial cargado para ese año y muestra solo tus festivos locales.

## Notas

- La barra inferior es la cápsula plateada deslizable; el Liquid Glass original
  de iOS solo existe en apps nativas.
- En iPhone la web no puede vibrar; el ajuste de vibración solo actúa donde
  la plataforma lo permite.
- El cierre previsto de Hoy es una estimación (media de bote del mes × turnos
  previstos que quedan), no un dato contable, y la app lo dice donde lo muestra.
- Cambios y estado honesto de cada mejora: ver [`CHANGELOG.md`](CHANGELOG.md).

## QA manual en iPhone (pendiente de probar en dispositivo)

- [ ] Compartir copia desde la PWA instalada y guardarla en Archivos.
- [ ] Importar esa copia y comprobar saldos, bote y calendario.
- [ ] Actualización: publicar versión nueva, ver el aviso, aceptar y recargar limpio.
- [ ] Hojas encadenadas y gesto atrás sin salir de la app.
- [ ] Modo avión tras instalar: la app abre y funciona sin conexión.
- [ ] Tema claro: contraste de chips y textos secundarios, barra de estado legible.

## Arquitectura (Fase 1, cerrada)

Vanilla JS con módulos ES, sin framework ni bundler. `app.js` (~870 líneas)
es solo la raíz de composición: arranque en orden sagrado, cabecera,
`renderInner` + binding y listeners globales. Todo lo demás vive en módulos
factory con contexto inyectado y **sin capturar el estado** (deshacer,
importar y la descarga de sync reasignan el estado entero; cada módulo lo
pide fresco con `getState()`):

- Puros/sin DOM: `model.js` (reglas y céntimos), `util.js`, `sync.js`.
- Interfaz: `sheets.js` (anti-ghost-tap, chain/history), `gestures.js`,
  `toast.js`, `keypad.js`, `dispatch.js`, `store.js`, `sync-ui.js`.
- Vistas: `view-hoy/calendario/finanzas/ajustes.js`; hojas de acción:
  `sheets-dia/dinero/misc.js` (constructores HTML; el binding sigue en
  `app.js` a propósito, hasta que una vista demuestre necesitar el suyo).

La copia `argent-pwa/` es la misma app con carpetas (`js/`, `css/`,
`icons/`); se sincroniza desde la plana con `sync-aine-argent.sh` (fuera del
paquete) y se verifica archivo a archivo con `cmp`.

## Rendimiento (Fase 5)

Medido con estado sintético de 10.000 movimientos: el modelo filtra en
~3 ms y los resúmenes en <1 ms; el cuello real es pintar filas DOM. Por eso
Finanzas pinta como mucho **120 filas** de movimientos/pendientes y amplía
de 120 en 120 con «Mostrar más» (el rango «Todo» ya no ahoga el iPhone).
No hay virtualización de listas: rompería swipe, pulsación larga y
restauración de foco por un beneficio que el límite de pintado ya da.
`renderInner` repinta la pestaña entera por diseño (simple y predecible);
con las listas acotadas y el calendario fijo, no es el cuello en uso real.

## Deudas conscientes (lo que se deja fuera y por qué)

- **Sin virtualización ni render parcial**: ver Rendimiento; se revisará
  solo si una lista real lo pide en el iPhone.
- **Binding de eventos centralizado en `app.js`**: moverlo por vista sin
  necesidad arriesga foco y ghost-tap, ya pagados con fallos reales.
- **Cascada CSS por capas históricas**: ~150 selectores repetidos con
  overrides posteriores; consolidarla arriesga regresión visual sin
  ganancia para el uso diario. Se borra solo lo probadamente muerto
  cuando se toca el archivo (auditoría v54).
- **Sin TypeScript real**: sin bundler el navegador no lo ejecuta; JSDoc
  donde aporta y tests como red.
- **Sin selección múltiple en Finanzas** (Fase 3): swipe/editar por fila ya
  lo resuelve sin complicar la lista.
- **Háptica en iPhone web**: `navigator.vibrate` no existe; se dice en
  Ajustes sin fingirla. Ídem Liquid Glass: solo nativo.
- **QA en dispositivo pendiente**: la lista de abajo sigue sin marcar
  hasta probarla en el iPhone; los tests no reproducen gestos iOS.
