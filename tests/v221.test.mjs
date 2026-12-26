// v221 · A petición de Adri (2026-12-21): «Los números de los días
// del finde semana ponlos igual que el resto». Fuera el atenuado del
// numeral de sábado/domingo en el calendario (Mes y Semana; la tira
// de «Tu semana» en Hoy usa la misma clase .day.weekend). El resto de
// marcas del finde (borde en modo relleno, marcadores con forma) no
// cambia: solo el color del número deja de ser distinto.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const css = () => src('ios.css') + '\n' + src('styles.css');

test('v221 · el número del finde no va atenuado en Mes ni en Semana', () => {
  const all = css();
  // Ninguna regla pinta el numeral/fecha del finde con otro color.
  assert.doesNotMatch(all, /\.day\.weekend[^{]*\.num\s*\{[^}]*color/);
  assert.doesNotMatch(all, /\.week-day-row\.weekend[^{]*\.week-day-date\s*\{[^}]*color/);
  // La marca de finde en modo relleno (borde de celda) se conserva:
  // Adri pidió el número igual, no quitar la distinción de la celda.
  assert.match(all, /data-cal="relleno"\] #app \.day\.weekend:not\(\.today\)\{box-shadow/);
});

test('v221 · versión y caché aine-v230', () => {
  assert.match(src('constants.js'), /VERSION = 'aine-v282'/);
  assert.match(src('sw.js'), /CACHE = 'aine-v282'/);
  assert.match(src('CAMBIOS.md'), /^# Cambios · aine-v282$/m);
});
