# Áine

Una aplicación web instalable (PWA), en español, para organizar turnos, botes, gastos, ingresos y pagos. La dirección visual es editorial y casi monocroma: papel, tinta y grises con un único acento azul pizarra (el calendario añade tintes suaves solo para distinguir el tipo de día); sin ilustración en la tarjeta principal ni materiales de vidrio. La jerarquía tipográfica, las líneas finas y los espacios sustituyen los degradados, sombras y colores decorativos. La navegación se adapta a móvil y escritorio.

## Probarla

- **Vista previa ahora:** abre la vista previa de Áine disponible en esta conversación.
- **En el ordenador:** desde esta carpeta ejecuta `python3 -m http.server 8000` y abre `http://localhost:8000`. No requiere `npm install` ni compilación.
- **Instalar en iPhone/iPad:** publica esta carpeta en un alojamiento HTTPS propio y ábrela en Safari; usa **Compartir → Añadir a pantalla de inicio**. En Android, abre la versión HTTPS en Chrome y elige **Instalar aplicación** o **Añadir a pantalla de inicio**. El servidor local del ordenador no basta para instalarla desde un iPhone.

> Es una PWA web: no es un binario nativo de Xcode ni una app publicada en App Store. La publicación en producción no se ha tocado.

## Perfiles y almacenamiento

En la bienvenida puedes elegir **Explorar con datos de ejemplo** o **Empezar** con un perfil personal vacío. El ejemplo editable (Álex García) y el perfil personal se guardan por separado en este navegador; cambiar de perfil no mezcla sus movimientos. El perfil de ejemplo se puede restablecer desde los ajustes. Los datos de esta entrega permanecen en el almacenamiento del navegador; no se envían a un servicio en la nube. La sincronización remota está deliberadamente sin configurar.

Áine puede trabajar sin conexión después de la primera carga en un origen compatible con service workers. Antes de borrar los datos del navegador o cambiar de dispositivo, exporta una copia desde **Ajustes → Copias** y guárdala fuera del dispositivo. Las copias automáticas del navegador ayudan a recuperarse de errores locales, pero no son una copia externa ni una sincronización.

## Recorrido breve

1. En **Hoy**, toca **Gasto** para introducir un importe, o **Turno** para editar la jornada.
2. Arrastra un día de la semana para desplazarte y desliza un movimiento para mostrar acciones.
3. En **Calendario**, cambia entre mes, botes y bolsa de horas; desliza horizontalmente para avanzar o retroceder de mes.
4. En **Finanzas**, consulta movimientos, pagos programados, cuentas y presupuestos.
5. En **Ajustes**, cambia el tema, preferencias, perfil y copias. Puedes activar o desactivar los gestos.

Los gestos son complementarios: también hay controles visibles y acciones de teclado. En campos numéricos, confirma el importe antes de guardar. Los pagos futuros conservan por separado su fecha prevista y la fecha en que se apuntan como cobrados o pagados.

## Comprobaciones

Las pruebas del modelo requieren Node.js 20 o posterior:

```sh
npm test
```

Comprueban diez reglas financieras y de turnos (horizonte diario, bote pendiente, saldos y jornadas nocturnas/partidas), sin dependencias adicionales. Para la suite real de interfaz necesitas Python 3.10 o posterior, Chromium y Playwright:

```sh
python3 -m pip install -r tests/requirements.txt
python3 -m playwright install chromium
npm run test:ui
```

La suite de navegador arranca Áine en `localhost` y verifica navegación, tema, búsqueda, guardado de un gasto, invariantes, foco modal, política CSP, sincronía de versión/precache, recarga sin conexión y contraste mínimo 3:1 de las marcas de los gráficos en tema claro y oscuro. Ejecuta axe-core 4.14.1 —incluido solo en `tests/vendor/` con su licencia MPL-2.0— sobre las cuatro vistas y la hoja de acciones. Comprueba también el flujo de `tests/PRUEBAS-MANUALES.md` antes de alojar una copia.

La edición se comprobó en automatización de Chromium y WebKit para navegación, formularios, almacenamiento, perfiles, importación/exportación, copias, modo oscuro, gestos y carga sin conexión; y en anchos de 320 a 1440 píxeles. En las cuatro vistas principales y la hoja de acciones no se detectaron infracciones axe-core en los estados probados. Eso no equivale a probar un iPhone físico, una auditoría WCAG, ni una verificación con VoiceOver y otros lectores de pantalla.

## Privacidad y configuración

El `Content-Security-Policy` limita scripts, estilos, fuentes, imágenes y conexiones al propio origen. Los campos de URL y clave de Supabase están vacíos en `sync.js`; no añadas credenciales a esta copia. Para habilitar una nube harían falta configuración, políticas de acceso y una revisión de seguridad propias. No está habilitada en esta entrega.

## Contenido

- `index.html`, módulos JavaScript y hojas de estilo: aplicación completa, sin dependencias de ejecución.
- `manifest.webmanifest`, iconos y `sw.js`: instalación y funcionamiento PWA.
- `assets/`: avatar, icono de marca monocromo y fuente Inter con su licencia.
- `tests/regresion-modelo.mjs`: regresiones locales del modelo.
- `tests/test_ui.py`: pruebas de Chromium de flujos de interfaz y accesibilidad.
- `tests/vendor/axe.min.js`: motor de pruebas accesible; no forma parte de la app en ejecución.

Al crear una versión nueva, cambia el mismo identificador en `constants.js` y en la primera línea de `sw.js`, para que el service worker descargue la caché actualizada.

## Publicar en GitHub Pages
1. Sube **el contenido** de este directorio a la raíz del repo (no el `.zip`).
2. Pages: rama `main`, carpeta `/`.
3. Comprueba: `https://…/constants.js` debe mostrar `VERSION = 'aine-2'`.
4. Nube: ver `SUPABASE.md` y `schema.sql`.

