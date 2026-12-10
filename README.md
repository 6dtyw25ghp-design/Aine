# Áine (PWA)

Tus finanzas y tu calendario laboral en una web instalable. Cada persona la usa
con **sus propios datos, guardados solo en su dispositivo** (localStorage):
sin servidor, sin cuentas y sin coste de alojamiento.

## Qué contiene

- `index.html` — entrada de la app.
- `styles.css` — diseño premium iOS, oscuro principal y claro opcional, acento silver.
- `model.js` — modelo de datos y reglas (bote a Efectivo, pagos sin duplicar,
  previsión sin salario medio, copia de seguridad). Sin DOM, testeable.
- `app.js` — interfaz: Hoy, Calendario, Añadir, Finanzas y Ajustes, búsqueda
  global, hojas, gestos blindados y pulsación larga.
- `manifest.webmanifest` + `sw.js` + `` — PWA instalable con caché offline.
- `tests/model.test.mjs` — pruebas automáticas del modelo.

## Probar en local

```bash
cd argent-pwa
python3 -m http.server 8080
# abre http://localhost:8080
```

Pruebas:

```bash
node --test tests/model.test.mjs
```

> La PWA necesita HTTPS (o localhost) para instalarse y para el service worker.

## Publicar (elige una, todas gratuitas para esto)

### Netlify
1. Crea una cuenta en netlify.com.
2. «Add new site» → «Deploy manually» y arrastra la carpeta `argent-pwa`
   (o el `argent-pwa.zip`).
3. Netlify te da una URL `https://….netlify.app`. Si el proyecto nace privado,
   pulsa «Make public» para que cualquiera con el enlace pueda abrir Áine.
4. Opcional: renombra el proyecto («Rename») o conecta tu propio dominio en
   «Domain settings».

#### Actualizar una versión ya publicada (conservar la misma URL)
No crees un sitio nuevo: abre el proyecto existente en Netlify, entra en
«Deploys» y arrastra el nuevo `argent-pwa.zip` a la zona de despliegue manual.
La URL no cambia y los datos de cada persona se quedan en su dispositivo.

#### Quitar la insignia «Powered by Netlify»
La insignia no está en el código de Áine: la inyecta Netlify y puede tapar la
barra inferior en el móvil. Para desactivarla en ese proyecto:

1. Abre el proyecto en Netlify.
2. Ve a **Project configuration → General → Powered by Netlify badge**.
3. Apaga el interruptor. El cambio se aplica en la siguiente visita, sin
   volver a desplegar.

En algunos planes gratuitos ese interruptor puede venir bloqueado; en ese caso
Netlify solo permite quitarla pasando a un plan de pago. Mientras tanto, Áine
deja espacio inferior extra para que la insignia no tape el contenido, y cada
visitante puede ocultarla en su propio navegador.

### Vercel
1. Crea una cuenta en vercel.com.
2. «Add New» → «Project» e importa la carpeta (o el repositorio si lo subes a GitHub).
3. Sin ajustes de build: es HTML/CSS/JS estático. «Deploy».

### GitHub Pages
1. Sube la carpeta a un repositorio de GitHub.
2. «Settings» → «Pages» → Source: rama `main`, carpeta raíz (o `/argent-pwa` si va dentro).
3. La URL será `https://tu-usuario.github.io/tu-repo/`.

## Añadirla a la pantalla de inicio

### iPhone (Safari)
1. Abre la URL publicada en **Safari** (importante: no Chrome).
2. Toca el botón Compartir (cuadrado con flecha).
3. «Añadir a pantalla de inicio» → «Añadir».
4. Áine se abre a pantalla completa, con su icono de luna plateada.

### Android (Chrome)
1. Abre la URL en Chrome.
2. Menú ⋮ → «Añadir a pantalla de inicio» o «Instalar aplicación».
3. Confirma. Queda como una app más.

## Datos y copia de seguridad

- Todo se guarda en el dispositivo de cada persona; nada sale de ahí.
- En **Ajustes → Copia de seguridad** puedes exportar un JSON e importarlo en
  otro móvil. Antes de importar se guarda una copia automática de lo que había.
- La copia que exporta Argent en Muse se puede importar aquí para migrar
  los datos (cuentas, bote, turnos, pagos fijos y con fecha exacta).

## Notas

- Festivos de Benidorm 2027 incluidos.
- La barra inferior es la cápsula plateada deslizable; el Liquid Glass original
  de iOS solo existe en apps nativas.
- En iPhone la web no puede vibrar; el ajuste de vibración solo actúa donde
  la plataforma lo permite.
