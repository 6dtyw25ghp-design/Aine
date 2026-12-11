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
- `app.js` — interfaz: Hoy, Calendario, Añadir, Finanzas y Ajustes, búsqueda
  global, hojas, gestos y pulsación larga.
- `manifest.webmanifest` + `sw.js` + iconos — PWA instalable. El service worker
  es atómico y versionado: la versión nueva entra entera o no entra, y la app
  avisa («Nueva versión · Actualizar») para actualizar cuando tú decidas.
- `sync.js` — cuenta y sincronización con Supabase (Auth + PostgREST, sin SDK).
- `tests/model.test.mjs`, `tests/ui.test.mjs` y `tests/sync.test.mjs` — pruebas automáticas (99).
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
node --test tests/model.test.mjs tests/ui.test.mjs tests/sync.test.mjs
```

> La PWA necesita HTTPS (o localhost) para instalarse y para el service worker.

## Publicar (elige una, todas gratuitas para esto)

### GitHub Pages
1. Sube los archivos de Áine a un repositorio de GitHub (en plano, sin carpetas,
   si subes desde el móvil).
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
