// Almacén principal por etapas (v176): IndexedDB guarda y confirma la
// lectura; localStorage queda como espejo síncrono de arranque y fallback.
// Nunca se borra el original en esta etapa.
export function createStorageAdapter({local,idb,key='aine-data-v1',marker='aine-data-idb-v1'}){
  let backend='localStorage';
  /** @type {Promise<unknown>} */
  let tail=Promise.resolve();
  const write=text=>{
    try{local.setItem(key,text);}catch{}
    // Serializar IndexedDB: dos guardados seguidos no pueden terminar
    // desordenados y dejar resucitado el texto antiguo al recuperar.
    const run=tail.then(async()=>{
      try{
        await idb.put(key,text);
        if(await idb.get(key)!==text)throw new Error('lectura no confirmada');
        try{local.setItem(marker,'1');}catch{}
        backend='indexedDB';
      }catch{backend='localStorage';}
      return backend;
    });
    tail=run.catch(()=>{});
    return run;
  };
  const read=async()=>{
    await tail;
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
