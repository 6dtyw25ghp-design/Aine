<!-- Generado desde CHANGELOG.md con `node scripts/build.mjs --cambios`: no editar a mano. -->

# Cambios · aine-v336

## Auditoría visual

Hecho:
- El desglose y el aviso en negativo incluyen lo apartado en metas.
- Metas: porcentaje con coma y aviso al retirar de más.
- Nota de día cerrado alineada en pantallas estrechas; región de festivos sin cortes.

# Cambios · aine-v335

## Meta en Hoy

Hecho:
- Hoy muestra la meta pendiente más urgente; filas de metas alineadas.

# Cambios · aine-v334

## Metas entre dispositivos

Hecho:
- La sincronización fusiona las metas una a una; tope de líneas del modelo a 3620.

# Cambios · aine-v333

## Metas: fecha límite y pruebas

Hecho:
- Fecha límite opcional con el importe mensual necesario.
- El porcentaje solo cuenta bote que ha entrado en las cuentas.
- Pruebas de cálculo, copia y sincronización de metas.

# Cambios · aine-v332

## Metas de ahorro

Hecho:
- Metas en Finanzas: a mano y con un porcentaje del bote; lo apartado se descuenta de «Puedes gastar».

# Cambios · aine-v331

## Pulido

Hecho:
- La píldora de sincronización ya no se queda girando al terminar.
- Hoy oculta el total si repite «Puedes gastar»; en día libre, «Cerrar el día» es secundario.
- Versión más legible en Ajustes; las pruebas la leen de constants.js.

# Cambios · aine-v330

## Animaciones fluidas

Hecho:
- Gesto atrás: la vista anterior se prepara al apoyar el dedo, el scroll no roba el gesto, sombra más ligera.
- Hojas: las animaciones ya no quedan vivas y la hoja vuelve a seguir al dedo al arrastrarla.
- Arranque de animaciones tras pintar el primer frame. Borrado sync-ui.js.orig.

# Cambios · aine-v329

## Despliegue Pages: CAMBIOS y etiqueta anual

Hecho:
- El relanzamiento de v328 editó CHANGELOG sin regenerar CAMBIOS y
  el job build de Pages falló; CAMBIOS regenerado desde CHANGELOG.
- Etiqueta del gráfico anual a 320 px ya no se recorta con las
  métricas de fuente de CI (Ene quedaba cortado 2 px): la etiqueta
  usa su ancho natural centrada en su columna.
- Sin cambio de datos, sync, cifrado, SQL ni barra.

Parcial:
- Veredicto iPhone de Adri pendiente.
