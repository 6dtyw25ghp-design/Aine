// Constantes compartidas de interfaz (Fase 0 P0): se importan
// directamente en vistas y hojas. Nunca pasan por late() de app.js,
// que solo envuelve funciones: una constante envuelta como función
// se indexaba como TYPE_LABEL[tipo] y daba undefined en pantalla.
export const TYPE_LABEL = Object.freeze({
  trabajado: 'Trabajado', libre: 'Libre', vacaciones: 'Vacaciones',
  baja: 'Baja', festivo: 'Festivo', previsto: 'Previsto',
});
// Palabra corta para la celda de mes y la tira de semana de Hoy
// (v10: el tipo no se distingue solo por color; ver dayCell). Máximo 5 letras:
// a 12px (suelo Fase 3 v9) es lo que cabe sin recorte en la celda de
// un móvil de 320px; el nombre completo va en el aria-label.
export const TYPE_SHORT = Object.freeze({
  trabajado: 'Trab.', libre: 'Libre', vacaciones: 'Vac.',
  baja: 'Baja', festivo: 'Fest.', previsto: 'Prev.',
});
// v230 (Adri: «día libre también previsto»): un libre futuro es un
// libre previsto. No hay tipo nuevo en los datos (sigue «libre», sync
// y formato intactos): lo previsto se deriva de la fecha y al llegar
// el día pasa a libre a secas, sin confirmación. Confirmado por Adri
// el 2026-12-22: automático está bien.
export const isPlannedOff = (type, date, today) =>
  type === 'libre' && typeof date === 'string' && typeof today === 'string' && date > today;
export const typeLabelFor = (type, date, today) =>
  isPlannedOff(type, date, today) ? 'Libre previsto' : (TYPE_LABEL[type] || '');
export const LEGEND = Object.freeze([
  ['trabajado', 'Trabajado', 'var(--p-trab)'], ['previsto', 'Previsto', 'var(--p-prev)'],
  ['libre', 'Libre', 'var(--p-libre)'], ['vacaciones', 'Vacaciones', 'var(--p-vac)'],
  ['baja', 'Baja', 'var(--p-baja)'], ['festivo', 'Festivo', 'var(--p-fest)'],
].map(row => Object.freeze(row)));

// Versión única de la app (v11 Fase 5.11): la misma que la caché del
// service worker (sw.js la lleva literal porque se registra como
// worker clásico; un test compara ambas) y la que se ve en Ajustes.
export const VERSION = 'aine-v245';

// Orden único de pestañas de la barra (v193): app.js lo usaba repetido
// en tres arrays literales y gestures.js definía el suyo; ahora ambos
// salen de aquí y no pueden desordenarse entre sí.
export const TAB_ORDER = Object.freeze(['hoy', 'calendario', 'anadir', 'finanzas', 'ajustes']);
