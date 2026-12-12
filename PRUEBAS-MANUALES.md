# Lista manual antes de alojar una copia

Realizar en un perfil de navegador de prueba; no importar aquí datos privados.

## Arranque, perfiles y tema

- [ ] Abrir la acogida, probar el perfil de ejemplo y terminar/cancelar el asistente del perfil personal.
- [ ] Cambiar entre ejemplo y perfil personal; confirmar nombre, tema, movimientos y copias independientes.
- [ ] Restablecer solo el ejemplo; confirmar que el perfil personal sigue intacto.
- [ ] Cambiar claro/oscuro/sistema y recargar.
- [ ] Activar en el sistema operativo “Reducir transparencia” y comprobar que la barra, las hojas y los menús pasan a fondos sólidos legibles.

## Dinero y turnos

- [ ] Introducir un gasto con teclado en pantalla y editar después su importe, cuenta, categoría, concepto y fecha.
- [ ] Cerrar una jornada futura y confirmar que un bote pendiente no se marca como cobrado.
- [ ] Apuntar un ingreso futuro y comprobar que no incrementa el saldo real antes de confirmarlo.
- [ ] En una jornada nocturna y en una partida, cambiar el día de cierre y editar las horas sin perder gastos, botes ni notas.
- [ ] Apuntar y deshacer un pago; comprobar que la fecha de vencimiento permanece separada de la fecha real.
- [ ] Probar con cifras grandes, fecha inválida y saldo negativo; no guardar valores rechazados.

## Interacción y navegación

- [ ] Cambiar de pestaña y volver; comprobar que la posición de desplazamiento se conserva. Volver a tocar la pestaña activa para subir al inicio.
- [ ] Deslizar la semana y el mes; probar pulsación larga en una fecha y deslizamiento de un movimiento.
- [ ] Desactivar gestos en Ajustes y confirmar que los controles visibles siguen funcionando.
- [ ] Abrir un formulario, cambiar su fecha, tocar fuera/cerrar/usar Escape y confirmar que los cambios no se descartan en silencio.
- [ ] Repetir con teclado y pantalla estrecha/teclado móvil visible; comprobar el foco y los botones de guardar/cancelar.

## Copias, conexión y entrega

- [ ] Exportar JSON y CSV, importar una copia válida en un perfil de prueba y rechazar un archivo JSON inválido.
- [ ] Editar en dos pestañas el mismo elemento y comprobar que el conflicto ofrece elegir entre la versión guardada y la propia.
- [ ] Cargar una vez con HTTPS o `localhost`, dejar que el service worker termine de instalarse y volver a cargar sin conexión.
- [ ] Probar anchos 320, 390, 431, 768, 1024 y 1440 px: sin desplazamiento horizontal accidental ni acciones inaccesibles.
- [ ] Verificar que la configuración de nube continúa vacía y que no se usa ningún dato personal real.

Estas pruebas manuales complementan `npm test`; no certificar conformidad normativa ni sustituyen una prueba en dispositivos reales.
