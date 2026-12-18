import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const ios=readFileSync(new URL('../ios.css',import.meta.url),'utf8');
test('[texto] v182 barra como WhatsApp',()=>{
 assert.match(ios,/html:not\(\[data-theme="light"\]\) #tabbar\{background:rgba\(42,42,44,\.82\)/);
 assert.match(ios,/html:not\(\[data-theme="light"\]\) #tabbar \.tab\{color:rgb\(255,255,255\)\}/);
 assert.match(ios,/html:not\(\[data-theme="light"\]\) #tabbar \.tab\.active\{color:rgb\(255,255,255\)\}/);
 assert.match(ios,/html:not\(\[data-theme="light"\]\) #tabbar \.pill-bg\{background:rgb\(0,0,0\);border-radius:28px\}/);
});
