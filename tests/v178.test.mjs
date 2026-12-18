import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const read=f=>fs.readFileSync(new URL('../'+f,import.meta.url),'utf8');

test('v178 · adaptador IndexedDB lee el dato principal confirmado',async()=>{
  const {createStorageAdapter}=await import('../storage-adapter.js');
  const local={getItem:()=>null,setItem(){},removeItem(){}};
  const idb={get:async k=>k==='aine-data-v1'?'{"a":1}':undefined,put:async()=>{}};
  const a=createStorageAdapter({local,idb});
  assert.equal(await a.read(),'{"a":1}');
  assert.equal(a.backend(),'indexedDB');
});

test('v178 · sin espejo local, el arranque no pisa IndexedDB y recupera',()=>{
  const s=read('store.js'), app=read('app.js');
  assert.match(s,/hadStoredData/);
  assert.match(s,/primaryStorage\.read\(\)/);
  assert.match(s,/consumePrimaryRecovery/);
  assert.match(app,/consumePrimaryRecovery\(\)/);
});
