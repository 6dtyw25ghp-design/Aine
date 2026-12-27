import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = f => readFileSync(new URL('../'+f, import.meta.url), 'utf8');

test('v298 iOS motion tokens (sustituye Pixel v296)', () => {
  const motion = read('motion.js');
  assert.match(motion, /nav: 'cubic-bezier\(0\.32, 0\.72, 0, 1\)'/);
  assert.doesNotMatch(motion, /emphasized|sharedAxis|fadeThrough|containerTransform|predictiveBack|ripple/);
  assert.match(read('gestures.js'), /NAV_MS = 350/);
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
