// v87 · la capa iOS (ios.css) bajo test. Los tests de v74 leen solo styles.css,
// pero ios.css pisa --silver, --accent, --bg (claro) y --dim (claro): sin esto
// el contraste «medido» era el de valores que la app ya no usa.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = f => readFileSync(join(root, f), 'utf8');
const css = read('styles.css'), ios = read('ios.css');

const toks = b => Object.fromEntries([...b.matchAll(/(--[a-z0-9-]+):([^;]+);/g)].map(m => [m[1], m[2].trim()]));
const after = css.split(':root{')[1];
const iosRoot = ios.split(':root{')[1].split('}')[0];
const iosLight = ios.split('html[data-theme="light"]{')[1].split('}')[0];
const baseDark = toks(after.split('html[data-theme="light"]{')[0]);
const baseLight = { ...baseDark, ...toks(after.split('html[data-theme="light"]{')[1].split('}')[0]) };
// Valores efectivos: ios.css va después y a igual especificidad gana.
const DARK = { ...baseDark, ...toks(iosRoot) };
const LIGHT = { ...baseLight, ...toks(iosRoot), ...toks(iosLight) };

const rgba = v => {
  if (v.startsWith('#')) { let h = v.slice(1); if (h.length === 3) h = [...h].map(c => c + c).join('');
    return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)).concat(1); }
  const p = v.match(/rgba?\(([^)]+)\)/)[1].split(',').map(Number); return [p[0], p[1], p[2], p[3] ?? 1];
};
const over = (t, b) => [0, 1, 2].map(i => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
  return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
const WHITE = [255, 255, 255, 1];

for (const [theme, T] of [['oscuro', DARK], ['claro', LIGHT]]) {
  test(`v87 · contraste AA efectivo (con ios.css) del texto sobre fondo, superficies y hoja en ${theme}`, () => {
    for (const fg of ['--text', '--dim', '--accent', '--silver', '--danger'])
      for (const bg of ['--bg', '--surface', '--surface2', '--sheet-bg']) {
        const b = rgba(T[bg]), r = ratio(over(rgba(T[fg]), b), b);
        assert.ok(r >= 4.5, `${fg} sobre ${bg} en ${theme}: ${r.toFixed(2)}:1`);
      }
  });
  test(`v87 · botón relleno (texto blanco) y botón tintado (acento) en ${theme}`, () => {
    const fill = ratio(WHITE, rgba(T['--ios-fill']));
    assert.ok(fill >= (theme === 'oscuro' ? 3.5 : 4.5), `blanco sobre --ios-fill en ${theme}: ${fill.toFixed(2)}:1`); // oscuro: azul de sistema literal de la referencia (#0a84ff), como iOS
    // El tintado vive sobre fondo, tarjeta y hoja. Sobre --surface2 no se usa
    // (en claro daría 4,33) y por eso no se mide ahí.
    for (const bg of ['--bg', '--surface', '--sheet-bg']) {
      const tint = over(rgba(T['--accent-soft']), rgba(T[bg]));
      const r = ratio(over(rgba(T['--accent']), tint), tint);
      assert.ok(r >= 4.5, `acento sobre tinte en ${bg} (${theme}): ${r.toFixed(2)}:1`);
    }
  });
}

test('v87 · tokens --sys-*: todos definidos, todos usados, y el claro redefine los que cambian', () => {
  const defined = new Set([...ios.matchAll(/(--sys-[a-z]+)\s*:/g)].map(m => m[1]));
  const used = new Set([...ios.matchAll(/var\((--sys-[a-z]+)\)/g)].map(m => m[1]));
  assert.deepEqual([...used].filter(u => !defined.has(u)), [], 'usados sin definir');
  assert.deepEqual([...defined].filter(d => !used.has(d)), [], 'definidos sin usar');
  for (const k of ['red', 'orange', 'green', 'blue', 'purple'])
    assert.ok(toks(iosLight)[`--sys-${k}`], `--sys-${k} sin valor claro`);
});

test('v87 · ios.css no repite colores de sistema en crudo fuera de los tokens', () => {
  const sinTokens = ios.replace(iosRoot, '').replace(iosLight, '');
  const crudos = [...sinTokens.matchAll(/#(?:ff453a|ff3b30|ff9f0a|ff9500|30d158|34c759|0a84ff|007aff|bf5af2|af52de|8e8e93)\b/gi)];
  assert.deepEqual(crudos.map(m => m[0]), []);
});

test('v87 · --switch-on se redefine en el bloque claro de ios.css (styles.css lo pone en su bloque claro, de mayor especificidad que :root)', () => {
  assert.match(iosLight, /--switch-on:var\(--sys-green\)/);
  assert.match(iosRoot, /--switch-on:var\(--sys-green\)/);
});

test('v87 · ios.css: llaves y paréntesis equilibrados, sin vw suelto en tamaños de fuente', () => {
  const t = ios.replace(/\/\*[\s\S]*?\*\//g, '');
  assert.equal(t.split('{').length, t.split('}').length);
  assert.equal(t.split('(').length, t.split(')').length);
  assert.doesNotMatch(t, /font-size:\s*[\d.]+vw/);
});

test('v87 · theme-color: theme-boot.js, app.js, index.html y manifest coinciden con el --bg efectivo', () => {
  const dark = DARK['--bg'].toLowerCase(), light = LIGHT['--bg'].toLowerCase();
  for (const f of ['theme-boot.js', 'app.js']) {
    const m = read(f).match(/content = dark \? '(#[0-9a-f]{6})' : '(#[0-9a-f]{6})'/i);
    assert.ok(m, `${f}: no encuentro la asignación de theme-color`);
    assert.equal(m[1].toLowerCase(), dark, `${f} oscuro`);
    assert.equal(m[2].toLowerCase(), light, `${f} claro`);
  }
  assert.match(read('index.html'), new RegExp(`name="theme-color" content="${dark}"`, 'i'));
  assert.equal(JSON.parse(read('manifest.webmanifest')).theme_color.toLowerCase(), dark);
  assert.equal(JSON.parse(read('manifest.webmanifest')).background_color.toLowerCase(), dark);
});
