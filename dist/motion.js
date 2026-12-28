// Sistema de movimiento iOS (v298). Tokens compartidos por
// navegación, hojas, plegables y controles. Solo transform/opacity.
export const MOTION = Object.freeze({
  nav: 'cubic-bezier(0.32, 0.72, 0, 1)',
  sheet: 'cubic-bezier(0.32, 0.72, 0, 1)',
  standard: 'cubic-bezier(0.25, 0.1, 0.25, 1)',
  decelerate: 'cubic-bezier(0, 0, 0.2, 1)',
  accelerate: 'cubic-bezier(0.4, 0, 1, 1)',
  navMs: 350,
  sheetMs: 350,
  sheetCloseMs: 300,
  contextMs: 300,
  contextCloseMs: 250,
  foldMs: 300,
  controlMs: 250,
});
