import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
const ios=readFileSync(new URL('../ios.css',import.meta.url),'utf8');
test('[texto] v183 texto grande sin recortes',()=>{
 // El mínimo en rem del clamp crecía con Dynamic Type y cortaba el € a raíz 23px.
 assert.match(ios,/\.home-tile strong\{font-size:min\(1\.0625rem,4\.2vw\)/);
 assert.doesNotMatch(ios,/\.home-tile strong\{font-size:clamp\(\.94rem/);
 assert.match(ios,/\.set-label\{[^}]*overflow-wrap:anywhere/);
 assert.match(ios,/\.row \.detail,\.home-coming-row \.detail\{overflow-wrap:anywhere;overflow:visible/);
});
