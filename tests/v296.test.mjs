import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../'+f, import.meta.url), 'utf8');

test('v296 Pixel motion tokens and patterns', () => {
  const motion = read('motion.js');
  assert.match(motion, /cubic-bezier\(0\.2, 0, 0, 1\)/);
  assert.match(motion, /emphasizedDecelerate.*cubic-bezier\(0\.05, 0\.7, 0\.1, 1\)/s);
  assert.match(motion, /emphasizedAccelerate.*cubic-bezier\(0\.3, 0, 0\.8, 0\.15\)/s);
  assert.match(motion, /sharedAxisX|fadeThrough|containerTransform|predictiveBack/);
  assert.match(read('gestures.js'), /fade-through|shared-axis/);
  assert.match(read('sheets.js'), /container-transform|originRect/);
});

test('v296 keep-alive in app, no shadow warm pages', () => {
  const nav = read('nav-cache.js');
  assert.doesNotMatch(nav, /attachShadow/);
  assert.match(nav, /keepalive|visibility.*hidden|inert/);
  assert.match(nav, /prefetch|deadline/);
  assert.match(read('app.js'), /active-page|keepalive/);
});

test('v296 folds composite only and lazy premounted', () => {
  const util = read('util.js');
  assert.doesNotMatch(util, /animate\(\s*\[\{ height:/);
  assert.match(util, /clipPath|clip-path/);
  assert.match(read('nav-cache.js'), /fillLazyFold/);
});

test('v296 dispatch persist false has no snapshot', async () => {
  const { createDispatch } = await import('../dispatch.js');
  let snaps = 0, rendered = 0;
  const { dispatch } = createDispatch({ withUndo:()=>true, save:()=>true,
    render:()=>rendered++, toast:()=>{}, snapshot:()=>{snaps++; return '{}';}, setState:()=>{} });
  dispatch({ undo:false, persist:false, mutate:()=>{} });
  assert.equal(snaps, 0); assert.equal(rendered, 1);
});

test('v296 workElevation pure without homeModel in add menu', async () => {
  const hm = await import('../home-model.js');
  assert.equal(typeof hm.workElevation, 'function');
  assert.doesNotMatch(read('sheets-misc.js'), /homeModel\(/);
});
