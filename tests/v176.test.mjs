import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('v176 · Hoy separa el extra del horizonte en línea secundaria',()=>{
  const s=read('view-hoy.js');
  assert.match(s,/spend-sub">≈ .*\/día hasta el \$\{horizonLabel\}<\/p>/);
  assert.match(s,/spend-extra/);
  assert.doesNotMatch(s,/horizonLabel\}\$\{extra\}/);
});

test('v176 · adaptador IndexedDB migra, confirma lectura y cae a local',async()=>{
  const {createStorageAdapter}=await import('../storage-adapter.js');
  const mem=new Map([['aine-data-v1','{"a":1}']]);
  const local={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,String(v)),removeItem:k=>mem.delete(k)};
  const idbData=new Map();
  const idb={get:async k=>idbData.get(k),put:async(k,v)=>idbData.set(k,v)};
  const a=createStorageAdapter({local,idb});
  assert.equal(await a.migrate(),'indexedDB');
  assert.equal(idbData.get('aine-data-v1'),'{"a":1}');
  assert.equal(mem.get('aine-data-idb-v1'),'1');
  assert.equal(await a.write('{"a":2}'),'indexedDB');
  assert.equal(mem.get('aine-data-v1'),'{"a":2}'); // espejo/fallback, no se borra
  const bad=createStorageAdapter({local,idb:{get:async()=>{throw Error('x')},put:async()=>{throw Error('x')}}});
  assert.equal(await bad.write('{"a":3}'),'localStorage');
  assert.equal(mem.get('aine-data-v1'),'{"a":3}');
});
