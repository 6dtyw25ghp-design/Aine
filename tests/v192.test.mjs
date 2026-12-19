import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { clampPillX, PILL_LENS_SCALE_X } from '../gestures.js';

// Vídeo de Adri en v191: la burbuja sigue saliendo por Ajustes en su
// iPhone aunque en Chromium quedaba dentro. La composición de la
// propiedad individual `translate` con `scale` no es fiable en Safari
// (la traslación puede salir multiplicada por la lente, como en v190),
// y `overflow-x:clip` tampoco garantiza el recorte allí. La lente debe
// crecer por ancho/alto reales y moverse con un único transform:
// nada que un motor pueda componer en otro orden.
test('v192 · sin scale ni translate individuales en la cápsula: un solo transform', () => {
  const gestures = readFileSync(new URL('../gestures.js', import.meta.url), 'utf8');
  const ios = readFileSync(new URL('../ios.css', import.meta.url), 'utf8');
  const styles = readFileSync(new URL('../styles.css', import.meta.url), 'utf8');
  assert.doesNotMatch(gestures, /pill\.style\.translate/);
  assert.match(gestures, /pill\.style\.transform = `translate3d\(\$\{lensLeft\}px,0,0\)`/);
  assert.doesNotMatch(ios, /#tabbar[^{]*\.pill-bg\{[^}]*scale:/);
  assert.doesNotMatch(ios, /transition:translate/);
  assert.doesNotMatch(styles, /#tabbar \.pill-bg\{[^}]*transition:translate/);
  // La lente crece por tamaño real (ancho en JS, alto en CSS), no por scale.
  assert.match(ios, /#tabbar\.dragging \.pill-bg\{[^}]*height:73px/);
  assert.match(gestures, /pillW\(\) \* PILL_LENS_SCALE_X/);
});

test('v192 · con la lente a tamaño real, el borde queda dentro de la barra', () => {
  const barW = 370, pw = 70.4, lensW = pw * PILL_LENS_SCALE_X;
  // Arrastrando al extremo derecho: x limitado contando el ancho real.
  const growth = (lensW - pw) / 2;
  const lensLeft = clampPillX(9999, barW, pw) - growth;
  assert.ok(lensLeft + lensW <= barW - 2 + 1e-9, `borde derecho ${lensLeft + lensW} > ${barW - 2}`);
  const lensLeftL = clampPillX(-9999, barW, pw) - growth;
  assert.ok(lensLeftL >= 2, `borde izquierdo ${lensLeftL} < 2`);
});
