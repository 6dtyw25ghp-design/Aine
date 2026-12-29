import test from 'node:test'; import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('v297 fold cierre sin salto y FLIP ancestros',()=>{const u=read('util.js');
 assert.match(u,/det\.style\.height/); assert.match(u,/ancestors|ancestros/); assert.match(u,/getComputedStyle\(wrap\)\.clipPath/);});
test('v297 keepalive misma caja y época validada al usar',()=>{const n=read('nav-cache.js'),c=read('ios.css');
 assert.match(c,/\.nav-keepalive\{position:absolute/); assert.doesNotMatch(n,/schedulePrewarm\(40\)/); assert.match(n,/dataset\.epoch !== String\(epoch\)/);});
test('v297 push saliente vuelve a keepalive',()=>{assert.match(read('app.js'),/onDone:.*navCache\.put/); assert.match(read('gestures.js'),/opts\.onDone/);});
test('v298 atrás iOS 1:1 sin predictive Pixel',()=>{const g=read('gestures.js'); assert.match(g,/NAV_PARALLAX = 0\.30/); assert.doesNotMatch(g,/width \/ 20 - 8/);});
test('v297 versión',()=>{assert.match(read('constants.js'),/aine-v313/);assert.match(read('sw.js'),/aine-v313/);});
