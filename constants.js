// Constantes compartidas de interfaz: se importan
// directamente en vistas y hojas. Nunca pasan por late() de app.js,
// que solo envuelve funciones: una constante envuelta como función
// se indexaba como TYPE_LABEL[tipo] y daba undefined en pantalla.
export const TYPE_LABEL = Object.freeze({
  trabajado: 'Trabajado', libre: 'Libre', vacaciones: 'Vacaciones',
  baja: 'Baja', festivo: 'Festivo', previsto: 'Previsto',
});
// Palabra corta para la celda de mes y la tira de semana de Hoy
// (v10: el tipo no se distingue solo por color; ver dayCell). Máximo 5 letras:
// a 12px (suelo v9) es lo que cabe sin recorte en la celda de
// un móvil de 320px; el nombre completo va en el aria-label.
export const TYPE_SHORT = Object.freeze({
  trabajado: 'Trab.', libre: 'Lib.', vacaciones: 'Vac.',
  baja: 'Baja', festivo: 'Fest.', previsto: 'Prev.',
});
export const LEGEND = Object.freeze([
  ['trabajado', 'Trabajado', 'var(--p-trab)'], ['previsto', 'Previsto', 'var(--p-prev)'],
  ['libre', 'Día libre', 'var(--p-libre)'], ['vacaciones', 'Vacaciones', 'var(--p-vac)'],
  ['baja', 'Baja', 'var(--p-baja)'], ['festivo', 'Festivo', 'var(--p-fest)'],
].map(row => Object.freeze(row)));

// Nombre visible de la app.
export const APP_NAME = 'Áine';
// Identificador de build / caché del service worker: debe coincidir con CACHE en sw.js.
// Súbelo (aine-2, aine-3…) cada vez que publiques archivos nuevos; si no, el SW puede servir la copia vieja.
export const VERSION = 'aine-3';
