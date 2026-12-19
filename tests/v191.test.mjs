import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { settlePillX } from '../gestures.js';

// Captura de Adri (v190): al soltar en Ajustes la burbuja se salía por
// la derecha. El arrastre ya limitaba (v184), pero al asentarse place()
// iba directo a la posición de reposo (borde a 5px de la barra) mientras
// la lente aún estaba crecida (scale 1,24 → +8,5px por lado): asomaba.
test('v191 · al asentarse en un extremo, la burbuja no se sale mientras la lente se encoge', () => {
  const barW = 370, pw = 70.4, scaleX = 1.24;
  const growth = pw * (scaleX - 1) / 2;
  const restingRight = barW - 5 - pw; // reposo: borde derecho a 5px
  const xRight = settlePillX(restingRight, barW, pw, scaleX);
  assert.ok(xRight + pw + growth <= barW - 2,
    `borde derecho ${xRight + pw + growth} > ${barW - 2}`);
  const restingLeft = 5;
  const xLeft = settlePillX(restingLeft, barW, pw, scaleX);
  assert.ok(xLeft - growth >= 2, `borde izquierdo ${xLeft - growth} < 2`);
  // Sin lente (scale 1) la posición de reposo no se toca: alineada al tab.
  assert.equal(settlePillX(restingRight, barW, pw, 1), restingRight);
  assert.equal(settlePillX(restingLeft, barW, pw, 1), restingLeft);
  // En el centro tampoco se recorta con lente.
  assert.equal(settlePillX(150, barW, pw, scaleX), 150);
});

test('v191 · place() asienta limitado y luego relaja a reposo; la barra recorta solo en X', () => {
  const gestures = readFileSync(new URL('../gestures.js', import.meta.url), 'utf8');
  const ios = readFileSync(new URL('../ios.css', import.meta.url), 'utf8');
  assert.match(gestures, /settlePillX\(resting, bar\.clientWidth, pw, scale\)/);
  assert.match(gestures, /relaxTimer = setTimeout/);
  // Garantía lateral sin recortar la lente por arriba/abajo.
  assert.match(ios, /#tabbar\{[^}]*overflow-x:clip;overflow-y:visible/);
});

// Causa raíz medida en Chromium: con transform:translate3d(289px) y la
// propiedad scale:1,24 de la lente, el navegador multiplica también la
// traslación (289×1,24): la burbuja asomaba 67px por Ajustes y viajaba
// por delante del dedo. Con la propiedad individual translate la
// traslación no se escala (289px exactos, lente centrada en su sitio).
test('v191 · la cápsula se mueve con un solo transform (v192: sin propiedades individuales)', () => {
  const gestures = readFileSync(new URL('../gestures.js', import.meta.url), 'utf8');
  const util = readFileSync(new URL('../util.js', import.meta.url), 'utf8');
  const ios = readFileSync(new URL('../ios.css', import.meta.url), 'utf8');
  assert.doesNotMatch(gestures, /pill\.style\.translate/);
  assert.match(gestures, /pill\.style\.transform = `translate3d\(\$\{lensLeft\}px,0,0\)`/);
  // currentTranslate lee también la propiedad translate (posición visual
  // a mitad de la transición del muelle, para re-agarrar sin salto).
  assert.match(util, /cs\.translate/);
  // El muelle anima translate, no transform.
  assert.match(ios, /#tabbar \.pill-bg\{[^}]*transition:transform 250ms var\(--spring\)/);
});
