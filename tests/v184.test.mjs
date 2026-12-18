import test from 'node:test';
import assert from 'node:assert/strict';
import { clampPillX } from '../gestures.js';

// La lente al arrastrar escala 1,24 en X (ios.css): su borde visual crece
// pw*0,12 por lado. Al deslizar hasta los extremos, la burbuja entera debe
// quedar dentro de la barra, sin goma que la saque.
test('v184 · la burbuja de la barra no se sale al deslizar a los extremos', () => {
  const barW = 370, pw = 70.4, scaleX = 1.24, inset = 2;
  const growth = pw * (scaleX - 1) / 2;
  const left = clampPillX(-500, barW, pw);
  const right = clampPillX(5000, barW, pw);
  assert.ok(left - growth >= inset, `borde izquierdo ${left - growth} < ${inset}`);
  assert.ok(right + pw + growth <= barW - inset,
    `borde derecho ${right + pw + growth} > ${barW - inset}`);
  // En el centro sigue 1:1 con el dedo, sin recorte.
  assert.equal(clampPillX(150, barW, pw), 150);
});
