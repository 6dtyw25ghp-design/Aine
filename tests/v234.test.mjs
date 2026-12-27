import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const { springFrames } = await import('../gestures.js');

// Adri (2026-12-22): en v233 la barra «sigue transparentándose o sin
// ir fluida». El parche .97 no bastaba: el material seguía cambiando
// entre reposo (blur + .90) y viaje (sin blur + .97), y ese cambio de
// material en Safari se ve como transparencia/flash; además el
// muelle corría en rAF en el hilo principal, compitiendo con el
// render completo de la pestaña nueva. Replanteo v234: material
// único opaco sin backdrop-filter en ningún estado (nada que
// encender/apagar, nada que se transparente) y muelle muestreado a
// keyframes WAAPI que corre en el compositor, arrancado ANTES del
// render de la vista para que el hilo principal no lo frene.
const tabbarRules = css => [...css.matchAll(/([^{}]*#tabbar[^{}]*)\{([^}]*)\}/g)]
  .map(m => ({ sel: m[1].trim(), body: m[2] }));

test('v234/v243 barra: un solo material de cristal en todo estado', () => {
  for (const file of ['styles.css', 'ios.css']) {
    const css = read(file);
    for (const { sel, body } of tabbarRules(css)) {
      if (!/prefers-reduced-transparency/.test(sel) && /backdrop-filter/.test(body))
        assert.match(body, /backdrop-filter:blur\(18px\) saturate\(160%\)|backdrop-filter:none/,
          `${file} ${sel}: cristal único v243`);
      // Fondo de la barra (no cápsula ni pestaña): ninguna capa con
      // alfa < 1; opaco de verdad, no .97.
      if (!/\.pill-bg|\.tab\b|\.tabs\b|\.ico/.test(sel)) {
        for (const m of body.matchAll(/background:([^;}]+)/g)) {
          for (const a of m[1].matchAll(/rgba\(\d+,\d+,\d+,(\.?\d+)\)/g))
            assert.ok([.48,.55,.94].includes(Number(a[1])), `${file} ${sel}: cristal YouTube (${m[1]})`);
          assert.doesNotMatch(m[1], /var\(--bar-bg\)/,
            `${file} ${sel}: sin --bar-bg translúcido`);
        }
      }
    }
  }
  // La cápsula también sólida: sobre barra opaca no debe leerse el
  // contenido a través de ella al viajar.
  const ios = read('ios.css');
  const v234 = ios.slice(ios.indexOf('v234'));
  assert.ok(v234.length > 0, 'bloque v234 en ios.css');
  for (const { sel, body } of tabbarRules(v234))
    for (const m of body.matchAll(/background:([^;}]+)/g))
      for (const a of m[1].matchAll(/rgba\(\d+,\d+,\d+,(\.?\d+)\)/g))
        assert.ok([.20,.08,.48,.55,.94].includes(Number(a[1])), `v243 ${sel}: cristal (${m[1]})`);
  // Sin clase de material que cambie al moverse.
  assert.doesNotMatch(read('gestures.js'), /classList\.(add|remove)\('moving'\)/);
});

test('v234 muelle: keyframes WAAPI en compositor, interrumpible, antes del render', () => {
  const g = read('gestures.js');
  assert.match(g, /\.animate\(/); // WAAPI: corre en el compositor
  assert.doesNotMatch(g, /requestAnimationFrame\(frame\)/); // sin rAF de muelle
  // Arranca antes de renderizar la vista nueva: el render completo
  // en el hilo principal ya no frena el primer tramo del viaje.
  const select = g.slice(g.indexOf('const selectTab'), g.indexOf('bar.onpointerdown'));
  assert.ok(select.indexOf('springTo(') >= 0 &&
    select.indexOf('springTo(') < select.indexOf('render()'),
    'springTo antes que render() en selectTab');
  // Muestreo puro del muelle físico: termina en destino, dentro del
  // clamp, duración acotada y con la velocidad del dedo heredada.
  assert.equal(typeof springFrames, 'function');
  const { frames, duration } = springFrames(10, 900, 300, 2, 320);
  assert.ok(duration >= 150 && duration <= 700, `duración ${duration}`);
  assert.ok(frames.length >= 8, 'keyframes suficientes');
  const xs = frames.map(f => Number(f.transform.match(/translate3d\((-?[\d.]+)px/)[1]));
  assert.ok(xs.every(x => x >= 2 && x <= 320), `dentro del clamp (${xs})`);
  assert.equal(xs[xs.length - 1], 300);
  assert.equal(frames[frames.length - 1].offset, 1);
  // Sin velocidad y ya en destino: viaje mínimo, sin keyframes locos.
  const still = springFrames(100, 0, 100, 2, 320);
  assert.ok(still.duration <= 700);
  assert.equal(Number(still.frames[still.frames.length - 1]
    .transform.match(/translate3d\((-?[\d.]+)px/)[1]), 100);
});

test('v234 versión aine-v300', () => {
  assert.match(read('constants.js'), /VERSION = 'aine-v300'/);
  assert.match(read('sw.js'), /CACHE = 'aine-v300'/);
  assert.match(read('CAMBIOS.md'), /^# Cambios · aine-v300$/m);
});
