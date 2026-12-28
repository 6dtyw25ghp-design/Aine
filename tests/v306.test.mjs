// v306 · CI WebKit: content-visibility:auto sobre contenido principal
// bajo el pliegue lo salta en WebKit y su innerText sale vacío aunque
// checkVisibility lo da por visible (Chromium sí lo incluye). Síntomas
// en CI: «Lo que viene» y «Resumen del año» ausentes del texto de la
// página activa y button.backup-export («Exportar») sin nombre
// accesible en Hoy. La causa es la hoja, no lazy folds (el summary y
// las filas ya están en el DOM), keep-alive (la página activa va
// primero y sin inert) ni idle/IntersectionObserver (no hay ninguno
// rellenando esas secciones). Solo los paneles laterales del
// calendario —duplicados aria-hidden + inert— pueden saltarse.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = f => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
// Reglas CSS planas selector{...}: basta para las hojas de la app
// (sin anidamiento; los @media quedan como selector con llaves dentro
// y no casan con la búsqueda de content-visibility de abajo si se
// quitan primero los comentarios).
function cvRules(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, '');
  return [...clean.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, , body]) => /content-visibility\s*:/.test(body))
    .map(([, selector, body]) => ({
      selector: selector.trim().replace(/\s+/g, ' '),
      body: body.trim(),
    }));
}

test('v306 · content-visibility solo en duplicados inertes, no en contenido principal', () => {
  for (const sheet of ['styles.css', 'ios.css']) {
    for (const rule of cvRules(read(sheet))) {
      assert.match(rule.selector, /^\.cal-panel\.side$|^#app \.cal-panel\.side$/,
        `${sheet}: «${rule.selector}» salta contenido principal en WebKit ` +
        '(innerText vacío bajo el pliegue: Lo que viene / Resumen del año / Exportar)');
    }
  }
  // El panel lateral sigue saltándose: es el duplicado aria-hidden+inert.
  assert.ok(cvRules(read('ios.css')).some(r => r.selector.includes('.cal-panel.side')),
    'cal-panel.side conserva content-visibility:auto');
  assert.match(read('view-calendario.js'),
    /cal-panel\$\{side \? ` side \$\{side\}` : ' current'\}"\$\{side \? ' aria-hidden="true" inert'/,
    'el panel lateral es aria-hidden + inert');
});

test('v306 · las secciones afectadas se pintan en el DOM (no dependen de lazy/idle)', () => {
  // Lo que viene y el aviso de copia (con «Exportar») salen en el
  // render de Hoy; el summary «Resumen del año» también, solo su
  // cuerpo es lazy. Si el texto falta en WebKit es la hoja, no el DOM.
  const hoy = read('view-hoy.js');
  assert.match(hoy, /<h2>Lo que viene<\/h2>/);
  assert.match(hoy, /<button class="backup-export" data-action="export">Exportar<\/button>/,
    'Exportar lleva su nombre como texto visible, sin aria-label de parche');
  assert.match(read('view-calendario.js'), /<summary>Resumen del año/);
});
