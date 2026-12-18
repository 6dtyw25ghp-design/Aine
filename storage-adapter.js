// Almacén principal por etapas (v176): IndexedDB guarda y confirma la
// lectura; localStorage queda como espejo síncrono de arranque y fallback.
// Nunca se borra el original en esta etapa.
export function createStorageAdapter({local,idb,key='aine-data-v1',marker='aine-data-idb-v1'}){
  let backend='localStorage';
  const write=async text=>{
    try{local.setItem(key,text);}catch{}
    try{
      await idb.put(key,text);
      if(await idb.get(key)!==text)throw new Error('lectura no confirmada');
      try{local.setItem(marker,'1');}catch{}
      backend='indexedDB';
    }catch{backend='localStorage';}
    return backend;
  };
  const read=async()=>{
    try{
      const text=await idb.get(key);
      if(typeof text!=='string'||!text)return null;
      backend='indexedDB';
      return text;
    }catch{backend='localStorage';return null;}
  };
  const migrate=async()=>{
    let text=null;
    try{text=local.getItem(key);}catch{}
    if(!text)return backend;
    return write(text);
  };
  return {write,read,migrate,backend:()=>backend};
}
