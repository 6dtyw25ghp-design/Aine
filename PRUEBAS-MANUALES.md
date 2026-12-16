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

## Cuenta, sincronización y cifrado (requiere proyecto Supabase de prueba)

Estas comprobaciones no quedan certificadas por los tests automatizados. Ejecutarlas
solo con cuentas y datos ficticios. Antes, pegar y ejecutar el SQL actualizado de
`schema.sql` en el proyecto de prueba; comprobar que la función
`aine_delete_account()` existe. No usar la cuenta ni los datos personales reales.

- [ ] Crear una cuenta de prueba, confirmar el correo si está habilitado y entrar.
- [ ] Guardar un cambio y comprobar que aparece en un segundo dispositivo al sincronizar.
- [ ] Editar registros distintos en dos dispositivos sin conexión; reconectar y comprobar que se fusionan ambos cambios.
- [ ] Editar el mismo registro en ambos dispositivos; comprobar que se ofrece resolver el conflicto y que se conserva una copia previa.
- [ ] En un dispositivo, borrar la fila de la nube desde el panel; en el otro, comprobar que Áine pregunta y no la resube silenciosamente.
- [ ] Activar el cifrado E2E, guardar el código de recuperación fuera del dispositivo y comprobar que la fila de Supabase contiene un sobre cifrado, no el estado legible.
- [ ] Recargar la app, desbloquear con la frase y sincronizar; repetir el desbloqueo con el código de recuperación en un perfil/dispositivo de prueba.
- [ ] Desactivar el cifrado con la frase disponible y comprobar que la siguiente subida vuelve a ser legible en el proyecto de prueba.
- [ ] Borrar solo los datos de la nube; comprobar que la cuenta sigue existiendo y los datos locales permanecen.
- [ ] Con otra cuenta de prueba, usar «Borrar mi cuenta»; comprobar que la cuenta desaparece de Auth y su fila de `aine_data` se elimina, mientras los datos locales de ese dispositivo permanecen.
- [ ] Repetir el borrado de cuenta sin haber desplegado la función SQL y comprobar que la app muestra el error sin cerrar la sesión ni borrar datos locales.

No marcar estas casillas por el mero hecho de que CI esté en verde: requieren
un proyecto Supabase configurado y, para los escenarios entre dispositivos,
dos perfiles/dispositivos independientes.

