<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v186

## texto grande: título de hoja sin elipsis

- Hecho: sonda a 402px con raíz 23px en hojas Añadir: «Nuevo gasto» y «Nuevo ingreso» salían «Nuevo …» entre Cancelar y Guardar (nowrap + ellipsis en `.sheet-nav h2`). El título ahora envuelve con `overflow-wrap:anywhere` y la rejilla de la cabecera acota la columna central (`minmax(0,1fr)`), sin tocar cifras. Test primero en rojo.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

# Cambios · aine-v185

## texto grande: «Este mes» y tabla oculta

- Hecho: sonda a 402px con raíz 20/23px en pestañas y hojas Añadir/Gasto. A 23px el importe de Ingresos de «Este mes» («+1.508,60 €») se cortaba: rem + nowrap en columna estrecha; ahora acotado por ancho `min(1rem,4vw)`, como los tiles de v183. La tabla `visually-hidden` de Finanzas ignoraba `width:1px` y ensanchaba el body a 482px; contenida con `table-layout:fixed;max-width:1px` (sigue legible para lector de pantalla). Test primero en rojo; sonda repetida sin desbordes y body a 402px en las cuatro pestañas.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

# Cambios · aine-v184

## burbuja de la barra dentro de la barra

- Hecho: al deslizar el dedo hasta Hoy/Ajustes la burbuja ya no se sale de la barra inferior. La goma de 14px en los extremos se sustituye por un tope seco que cuenta el crecimiento de la lente (escala 1,24 en X): la burbuja entera queda dentro, también al formarse la lente tocando la primera/última pestaña. En el centro sigue 1:1 con el dedo. Test de comportamiento primero en rojo.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

# Cambios · aine-v183

## texto grande sin recortes

- Hecho: el importe de los tiles de Hoy pasa de clamp con mínimo en rem (crecía con Dynamic Type y cortaba el € a raíz 23px) a min(1.0625rem,4.2vw); etiquetas de Ajustes y detalle de fila envuelven con overflow-wrap:anywhere en vez de cortarse. Sonda a 402px con raíz 20/23px en las cuatro pestañas. Test primero en rojo.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

# Cambios · aine-v182

## barra inferior como WhatsApp

- Hecho: en oscuro, barra gris oscuro, iconos y texto blancos y pestaña activa en óvalo negro, como la captura de WhatsApp de Adri. Test primero en rojo.
- Parcial: falta verificar en su iPhone.
- No hecho: ledger sin activar; cifras intactas.

# Cambios · aine-v181

## euros sin cortar en iPhone

- Hecho: importe del calendario en px acotado por ancho (Dynamic Type ya no lo agranda hasta cortar el €) y sin espacio antes del € en la celda; «Cierre previsto» y demás tiles de Hoy con importe en px acotado. Hoja «Ir a un mes»: años a ancho completo centrados con chips simétricos y recuadro del mes sin apariencia nativa, redondeado igual por ambos lados. Vista relleno: hoy sin borde azul de celda, número en círculo azul como iOS. Test primero en rojo.
- Parcial: falta verificar en el iPhone de Adri.
- No hecho: ledger sin activar; registro público sin tocar; cifras intactas.

# Cambios · aine-v180

## importe del calendario legible

- Hecho: el importe de cada día del calendario sube a 12px sin el tracking negativo heredado que aplastaba el € contra el borde de la celda (captura de Adri); la tarjeta del calendario cede padding lateral (12→8px) y la celda el suyo para que «41,20 €» quepa con aire. A ≤360px se mantiene 11px para no desbordar. Test primero en rojo. Hoja «Ir a un mes»: años centrados y recuadro del mes entero, redondeado igual a izquierda y derecha. Vista relleno: hoy con un solo borde azul sobre el pastel, sin círculo azul ni doble anillo; importe a plena opacidad y previsto sólido sin rayas.
- Parcial: a 320px el importe sigue a 11px por ancho de celda.
- No hecho: ledger sin activar; registro público de producción sin tocar; cifras visibles intactas; iPhone real.

# Cambios · aine-v179

## escrituras IndexedDB en orden

- Hecho: las escrituras del almacén principal se serializan; dos guardados seguidos ya no pueden terminar desordenados en IndexedDB ni resucitar el texto antiguo al recuperar sin espejo local. La lectura espera a que acabe la cola. Test primero en rojo y espera determinista en el test de Deshacer que fallaba por carga en la suite completa.
- Parcial: el espejo local sigue como arranque/fallback; retirarlo queda para tras verificar en iPhone.
- No hecho: ledger sin activar; registro público de producción sin tocar; cifras visibles intactas; iPhone real.

# Cambios · aine-v178

## recuperación desde IndexedDB

- Hecho: si falta el espejo local al arrancar, Áine lee el dato principal confirmado en IndexedDB y lo recupera antes de escribir; el guardado de arranque ya no puede pisarlo con un estado vacío. Si el texto de IndexedDB no es válido, no se sobrescribe. Tests primero en rojo (2 nuevos).
- Parcial: el espejo local sigue existiendo como arranque/fallback; retirarlo queda para tras verificar en iPhone.
- No hecho: ledger sin activar; registro público de producción sin tocar; cifras visibles intactas; iPhone real.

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
