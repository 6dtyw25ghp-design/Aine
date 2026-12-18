<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v177

## barra de estado según tema

- Hecho: la barra de estado de iOS sigue el tema antes del primer pintado y al cambiarlo (`black-translucent` en oscuro, `default` en claro), para que hora y batería se lean también con tema claro. Test primero en rojo.
- Parcial: iOS puede aplicar el estilo solo al arrancar la PWA; queda verificarlo en el iPhone de Adri.
- No hecho: ledger sin activar; registro público de producción sin tocar; cifras visibles intactas.

# Cambios · aine-v176

## IndexedDB por etapas y Hoy

- Hecho: adaptador IndexedDB como almacén principal confirmado por lectura, con migración desde aine-data-v1, marcador aine-data-idb-v1, espejo localStorage de arranque/fallback y sin borrar el original; si IndexedDB falla se sigue en local. Hoy separa «Incluye …» en línea secundaria sin cambiar cifras. Tests primero en rojo (2 nuevos).
- Parcial: etapa segura de doble escritura; retirar el espejo local queda para una versión posterior tras verificar en iPhone.
- No hecho: ledger sin activar; registro público de producción sin tocar; iPhone real.

# Cambios · aine-v175

## Fase 5 auditoría v170: iOS e interfaz

- Hecho: 5.1 Dynamic Type: los font-size en px literales de styles.css/ios.css pasan a rem (mismo tamaño por defecto; suelo 16px en inputs y raíz) y hero/importe/etiquetas de barra acotados con min/clamp para no desbordar. 5.2 el interruptor de vibración ya solo se pinta si `'vibrate' in navigator` (inerte en iPhone), fijado con test. 5.5 festivos extraídos a `holidays.js` (datos puros, reexportados desde model.js sin cambio de API) y aviso en Diagnóstico desde el 1 de diciembre si falta la tabla oficial del año siguiente. Tests primero en rojo (3 nuevos).
- Parcial: 5.3 barra de estado en tema claro sin verificar en iPhone real; háptica switch opcional no aplicada.
- No hecho: 5.4 texto de Hoy sin OK de Adri; cifras visibles; iPhone real (Dynamic Type XXL, barra de estado, gestos); ledger sin activar, sin migración ni grants.

# Cambios · aine-v174

## Fase 4 auditoría v170: calidad del modelo y pruebas

- Hecho: 4.1 fuzz con semilla fija en CI (`AINE_FUZZ_SEED` para explorar): 400 operaciones aleatorias (bote, cerrar día, mover, ingreso del bote, pagos fijos y con fecha, borrar, ajustar cuenta) con `assertInvariants` vacío tras cada paso; fusión idempotente, conmutativa sin conflicto y sin resucitar borrados sellados; ida y vuelta parseEUR/fmtEUR y fmtEURCell bajo 1.000 € (por encima es compacto con pérdida, «1,2 k €», fijado en el test). 4.4 `repeatShiftWeeks` crea previsto como `copyWeek` (antes copiaba trabajado y la bolsa subía sola: +240 min en el caso reproducido) y no pisa días con bote; `parseEUR('-0')` es 0; `scripts/unused-exports.mjs` lista 7 de 120 exports de model.js sin importadores. 4.5 aviso global de errores filtrado por mismo origen, deduplicado y máximo uno por minuto (`createErrorNoticeGate` en diagnostics.js); el registro en diagnóstico sigue completo. Tests primero en rojo (7 nuevos).
- Parcial: 4.3 cobertura verificada en local (`node --test --experimental-test-coverage`) pero sin añadir a CI: la integración de GitHub sigue sin poder escribir en `.github/workflows/` (403, fase 3); comando y recuento de tests [texto] (108) en `docs/fase4-cobertura.md`, sin conversión en bloque.
- No hecho: 4.2 campo `mode` para el bote sin OK de Adri (el fuzz no encontró combinaciones inválidas); cifras visibles; iPhone real; ledger sin activar, sin migración ni grants.

# Cambios · aine-v173

## Fase 3 auditoría v170: estructura, ledger y despliegue

- Hecho: 3.1 `tests/reachability.test.mjs` recorre el grafo de imports desde app.js (+ boot/theme-boot/sw, sin JSDoc) y fija que todo .js/.css de la raíz o es runtime o está en la lista explícita de no-runtime (UI heredada demo/design/interactions/navigation/overview/profile/search/symbols + views/forms.css, ocho ledger experimentales y types.js solo-tipos); ASSETS y modulepreload cuadran con el grafo. 3.3 `scripts/build.mjs` (Node sin dependencias, sin bundler) calcula el runtime desde el grafo + hojas enlazadas + manifest/iconos, copia solo eso a `dist/` (42 archivos) e inyecta VERSION, ASSETS y huella en `build-manifest.json`; el workflow de Pages queda preparado en `docs/pages-workflow.yml` (la integración de GitHub devuelve 403 al escribir en `.github/workflows/`, así que crearlo ahí es paso manual de Adri al activarlo). 3.4 `CHANGELOG.md` única fuente: `CAMBIOS.md` se genera con `node scripts/build.mjs --cambios`, README sin «acento silver» ni `cd aine-plano`, con árbol de runtime generado y publicación documentada. Tests primero en rojo (5 de 6; el de lista explícita ya cuadraba).
- Parcial: 3.1 los archivos muertos (225.585 bytes con inter.woff2/aine.svg) siguen en el repo: borrarlos exige una aprobación de GitHub por archivo; quedan fuera de ASSETS, modulepreload y dist, y la lista explícita impide que crezca en silencio. 3.3 el despliegue por GitHub Actions no está activado: Pages sigue publicando desde la rama main (fallback vigente) hasta que Adri cree `.github/workflows/pages.yml` desde `docs/pages-workflow.yml`, cambie Source a «GitHub Actions» y ponga la variable `AINE_PAGES_ACTIONS=true`; el job de despliegue además se salta sin fallar si la variable no está.
- No hecho: 3.2 retirar/congelar el ledger del bundle sin OK de Adri (propuesta con diff y costes en `docs/fase3-ledger-bundle-propuesta.md`; los seis módulos de observación, 67.231 bytes, siguen en ASSETS/modulepreload y el ledger sigue sin activar, sin migración ni grants); cifras visibles; iPhone real.

# Cambios · aine-v172

## Fase 2 auditoría v170: almacenamiento y rendimiento

- Hecho: 2.1 tope real de localStorage medido una vez con clave temporal y cacheado, `navigator.storage.estimate()` consultado y avisos al 60 % y 80 % en Ajustes > Datos. 2.3 guardado sin reparsear lo último guardado y contenido canónico de filas cacheado en WeakMap con validación profunda (una mutación no queda oculta). 2.4 tema en clave local `aine-theme` con migración desde el estado antiguo; ya no se sella ni se fusiona desde la nube. 2.5 Diagnóstico muestra recuento/tamaño de tombstones, test del comportamiento actual de categorías como una clave y propuesta sin aplicar en `docs/fase2-tombstones-presupuestos.md`. Tests primero en rojo (4 nuevos).
- Parcial: objetivo de guardado <30 ms con 20.000 movimientos no afirmado sin medición en iPhone; la caché evita recalcular filas intactas pero serializar el estado sigue siendo O(n).
- No hecho: 2.2 IndexedDB como almacén principal sin OK de Adri; purga de tombstones y fusión por categoría/presupuesto sin OK; iPhone real; ledger/SQL/grants/RLS de producción.

# Cambios · aine-v171

## Fase 1 auditoría v170: integridad y seguridad

- Hecho: 1.1 nube en claro con E2E local o sobre con `syncSeq` menor que el mayor visto abre hoja de decisión (aceptar/desactivar, volver a cifrar y subir lo mío, cancelar), siempre con copia automática previa; cada subida cifrada lleva `syncSeq` monótono dentro del texto cifrado y el mayor visto vive en sync-meta. 1.2 mutadores del modelo atómicos sobre borrador y `dispatch` sin deshacer restaura y relanza si la mutación lanza. 1.3 guardar ya no borra `argent-data-v1`; borrado manual confirmado en Ajustes > Datos. 1.4 cerrar sesión usa `scope=local` y existe acción aparte global. 1.5 frase mínima 12, generador de 5 palabras, medidor y NFKC en sobres nuevos (`norm:1`) con apertura compatible de sobres antiguos NFC/NFD. Tests primero en rojo (5 nuevos).
- Parcial: 1.6 verificado sin tocar producción: registro público abierto (`disable_signup:false`), confirmación por correo activa (`mailer_autoconfirm:false`); desactivarlo o exigir invitación/CAPTCHA necesita OK de Adri porque la app también es para otra persona con sus datos.
- No hecho: cambios visibles de cifras, ledger/SQL/grants/RLS de producción, iPhone real.

# Cambios · aine-v170

## mover bote sin perder patas y aviso de inicio pasado

- Hecho: `moveBote` en el modelo mueve la entrada sin borrarla y recrearla (recrear devolvía las patas al Efectivo/Banco por defecto y convertía un bote incomeOff en histórico que cuenta como ingreso); la hoja de bote lo usa siempre al guardar un bote existente. `recurringAnchorWarning`: «Mes en que empieza» anterior a la creación avisa al guardar de que esos meses no vencen, sin cambiar ninguna cifra. Tests primero en rojo (6 nuevos).
- Parcial: honrar de verdad un inicio pasado (que esos meses venzan) cambiaría cifras visibles y espera OK de Adri; segmentado 32px nativo y Dynamic Type pleno siguen pendientes.
- No hecho: cambios visibles de dinero y downgrade E2E, que necesitan OK de Adri; iPhone real; ledger sin activar, sin migración ni grants.

# Cambios · aine-v169

## pulido seguro de la auditoría v168

- Hecho: CSV rechaza importes con miles mal agrupados («12.34.56», «1.23,45») y decimales incompletos; un toast sin deshacer ya no vacía la pila y el «Deshacer» pendiente reaparece al caducar el aviso o tras una acción como «Actualizar». Tests primero en rojo.
- Parcial: segmentado de 32px se mantiene como el nativo iOS de la referencia; Dynamic Type pleno y cluster muerto siguen pendientes.
- No hecho: cambios visibles de dinero y downgrade E2E, que necesitan OK de Adri; iPhone real; ledger sin activar, sin migración ni grants.

# Cambios · aine-v168

## auditoría exhaustiva (seguridad, dinero, UI, código)

- Hecho: Hoy con separación uniforme 14px (tiles pegados a «Lo que viene» y hueco 26px arriba); fila de Hoy a 320px sin solape; grupos de hoja Añadir/día redondeados 20px con separador; chevron del mes con aire; fold sin radio de píldora. Merge entre aparatos poda patas enlazadas no referenciadas por la fila ganadora: mismo bote en dos aparatos ya no suma (50+60=110) y desapuntar en uno no reabre el pago. tsc --checkJs limpio (7 errores del clon de fila v164). Formateadores Intl cacheados (util/model). Chevron AA en claro y blanco sobre azul en «Cerrar el día»; prefers-contrast/reduced-transparency/forced-colors redeclardos en la capa iOS que los anulaba; 75KB de módulos muertos fuera de modulepreload y de la caché SW (siguen en el repo).
- Parcial: downgrade E2E (nube en claro con cifrado activado local) y replay de sobre antiguo quedan documentados sin corregir: bloquearlos puede dejar fuera a quien desactive el cifrado en otro aparato; necesita decisión de Adri. Módulos muertos heredados (design/navigation/overview/forms/views) siguen en el repo sin ejecutarse.
- No hecho: iPhone real; ledger sin activar, sin migración ni grants.

# Cambios · aine-v167

## barra inferior Liquid Glass como la nativa de iOS

- Hecho: cápsula de 64pt inset 16 radio 32 sin borde lateral (solo hairlines especulares arriba/abajo); indicador en reposo plano y oscuro de 56pt ocupando un tab casi entero; al tocar se forma la lente de 73pt (scale 1.24x1.30, sobresale 4,5pt) con laterales oscuros y arrastre 1:1. Geometría de pista actualizada (padding 4). Test primero en rojo.
- Parcial: refracción/dispersión del cristal nativo no reproducibles en web; aproximación especular sin filtros por frame.
- No hecho: iPhone real; ledger sin activar, sin migración ni grants.

# Cambios · aine-v166

## barra inferior Liquid Glass, sin sombras en iconos y arrastre entre pestañas

- Hecho: Liquid Glass en barra y cápsula (gradiente especular + blur 24px saturate 1.8, solo transform/opacity al arrastrar); cápsula activa de 58px cubriendo icono+etiqueta (antes solo el icono, geometría heredada), sin sombra/borde/filtro en cápsula ni iconos y trazo activo 1.7 (antes 2.5 heredado); `touch-action:none` en barra y pestañas y `lostpointercapture` ya no cancela el arrastre, así mantener y deslizar selecciona al soltar. Test primero en rojo.
- No hecho: iPhone real; ledger sin activar, sin migración ni grants.
