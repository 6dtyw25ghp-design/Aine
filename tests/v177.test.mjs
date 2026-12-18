import test from 'node:test'; import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const boot=readFileSync(new URL('../theme-boot.js',import.meta.url),'utf8');
const app=readFileSync(new URL('../app.js',import.meta.url),'utf8');
test('barra de estado iOS sigue el tema antes del primer pintado y al cambiarlo',()=>{
 for(const src of [boot,app]){
  assert.match(src,/apple-mobile-web-app-status-bar-style/);
  assert.match(src,/black-translucent/);
  assert.match(src,/'default'/);
 }
});
