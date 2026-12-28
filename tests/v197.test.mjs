// Fase 5 de la auditoría v192 (aine-v197): CSS y tipografía.
// 1) styles.css + ios.css consolidados: sin reglas duplicadas dentro de
//    cada archivo (mismo contexto y selector), una sola declaración de
//    --font, hex literales solo dentro de tokens y !important reducido
//    a los imprescindibles. La capa iOS (ios.css sin @layer) sigue
//    ganando a la base (styles.css en @layer aine): ese override entre
//    archivos es la arquitectura, no duplicación accidental.
// 2) Inter fuera: Adri pidió aspecto nativo iOS (SF Pro del sistema);
//    inter.woff2 no se usaba (sin @font-face ni referencias).
// 3) Manifest con screenshots y orientation; arranque sin destello
//    blanco (theme/background #000 y meta apple coincidiendo).
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');
const styles = read('styles.css');
const ios = read('ios.css');
const html = read('index.html');
const sw = read('sw.js');
const manifest = JSON.parse(read('manifest.webmanifest'));

// Parser mínimo: reglas con su contexto (@layer/@media/@supports).
function rules(css) {
  const src = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const out = [];
  const walk = (text, ctx) => {
    let i = 0;
    while (i < text.length) {
      const open = text.indexOf('{', i);
      const semi = text.indexOf(';', i);
      if (open === -1) break;
      if (semi !== -1 && semi < open) { i = semi + 1; continue; }
      const prelude = text.slice(i, open).trim().replace(/\s+/g, ' ');
      let depth = 1, j = open + 1;
      while (j < text.length && depth) {
        if (text[j] === '{') depth++;
        else if (text[j] === '}') depth--;
        j++;
      }
      const body = text.slice(open + 1, j - 1);
      if (/^@(layer|media|supports)/.test(prelude)) walk(body, [...ctx, prelude]);
      else if (!prelude.startsWith('@keyframes') && !prelude.startsWith('@-webkit-keyframes'))
        out.push({ ctx: ctx.join(' '), sel: prelude, body });
      i = j;
    }
  };
  walk(src, []);
  return out;
}
const decls = body => body.split(';').map(s => s.trim()).filter(Boolean)
  .map(s => { const k = s.indexOf(':'); return [s.slice(0, k).trim(), s.slice(k + 1).trim()]; })
  .filter(([p]) => p);

test('v197 · sin reglas duplicadas dentro de cada hoja', () => {
  for (const [name, css] of [['styles.css', styles], ['ios.css', ios]]) {
    const seen = new Map();
    for (const r of rules(css)) {
      const key = `${r.ctx} :: ${r.sel}`;
      seen.set(key, (seen.get(key) || 0) + 1);
    }
    const dups = [...seen].filter(([, n]) => n > 1).map(([k, n]) => `${k} ×${n}`);
    assert.deepEqual(dups, [], `${name}: duplicadas ${dups.join(' | ')}`);
  }
  // .segmented: una sola regla pelada por hoja (contextuales aparte).
  for (const css of [styles, ios])
    assert.equal(rules(css).filter(r => r.sel === '.segmented').length, 1);
});

test('v197 · una sola declaración de --font y fuente del sistema', () => {
  const both = styles + ios;
  assert.equal((both.match(/--font\s*:/g) || []).length, 1);
  const font = both.match(/--font\s*:\s*([^;]+);/)[1];
  assert.match(font, /-apple-system/);
  assert.match(font, /SF Pro/);
  assert.doesNotMatch(font, /Inter/i);
  // Todo font-family sale del token (o inherit): nada de pilas sueltas.
  for (const css of [styles, ios])
    for (const r of rules(css))
      for (const [prop, value] of decls(r.body))
        if (prop === 'font-family')
          assert.ok(value === 'var(--font)' || value === 'inherit',
            `${r.sel}: font-family ${value}`);
});

test('v197 · hex literales solo dentro de tokens', () => {
  for (const [name, css] of [['styles.css', styles], ['ios.css', ios]])
    for (const r of rules(css))
      for (const [prop, value] of decls(r.body))
        // v288: única excepción, el color literal de página de la
        // banda #top-edge y la compacta (WebKit hit-testea el borde
        // y no debe depender de var(--bg)); el resto, tokens.
        if (!prop.startsWith('--') &&
            !(/^(html\[data-theme="light"\] )?#(top-edge|compact-bar)$/.test(r.sel) &&
              (value === '#000' || value === '#f2f2f7')))
          assert.doesNotMatch(value, /#[0-9a-fA-F]{3,8}\b/,
            `${name} ${r.sel} ${prop}: ${value}`);
});

test('v197 · !important solo los imprescindibles (15 → 5)', () => {
  const count = css => (css.replace(/\/\*[\s\S]*?\*\//g, '')
    .match(/!important/g) || []).length;
  assert.equal(count(ios), 0, 'ios.css sin !important');
  assert.equal(count(styles), 5, 'styles.css: reduced-motion (2), '
    + 'sheet-open pointer-events (1), pressing (1) y reduced-motion '
    + 'transform (1)');
});

test('v197 · Inter fuera: sin @font-face ni referencias servidas', () => {
  for (const src of [styles, ios, html, sw, JSON.stringify(manifest)]) {
    assert.doesNotMatch(src, /@font-face/);
    assert.doesNotMatch(src, /inter\.woff2|inter-LICENSE/i);
  }
  assert.doesNotMatch(sw, /inter/);
});

test('v197 · manifest: screenshots reales, orientation y arranque #000', () => {
  // La app se usa también en horizontal (hoja de día a 844×390):
  // orientation any, no portrait bloqueado.
  assert.equal(manifest.orientation, 'any');
  assert.equal(manifest.theme_color.toLowerCase(), '#000000');
  assert.equal(manifest.background_color.toLowerCase(), '#000000');
  // v216 F7: sin screenshots en el manifiesto. Chrome ignora SVG en la
  // UI de instalación y el conector de GitHub solo sube texto UTF-8,
  // así que un PNG binario no puede viajar en el push; la auditoría
  // externa daba quitar la clave como alternativa válida.
  assert.equal(manifest.screenshots, undefined);
  // Meta de arranque iOS coincidiendo con el fondo oscuro.
  assert.match(html, /<meta name="theme-color" content="#000000">/);
  assert.match(html, /apple-mobile-web-app-status-bar-style" content="default"/);
  assert.match(html, /apple-mobile-web-app-capable" content="yes"/);
  assert.match(html, /<html lang="es" data-theme="dark">/);
});

test('v197 · versión aine-v197 en constants y caché del SW', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v305'/);
  assert.match(sw, /const CACHE = 'aine-v305'/);
});
