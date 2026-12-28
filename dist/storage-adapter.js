// Almacén principal por etapas (v176): IndexedDB guarda y confirma la
// lectura; localStorage queda como espejo síncrono de arranque y fallback.
// Nunca se borra el original en esta etapa.
//
// D1 (v219): debounce de IndexedDB de 275 ms para ráfagas de guardado
// (tecleo, gestos): el espejo localStorage se escribe síncrono en cada
// write() como siempre, la primera escritura de una ráfaga va inmediata
// a IndexedDB y las siguientes dentro de la ventana se coalescen: solo
// viaja el último texto. La promesa de cada write() se resuelve cuando
// su texto (o uno posterior que lo sustituye) queda confirmado, así el
// aviso de «no se ha podido guardar» de store.js sigue siendo honesto.
// flush() fuerza lo pendiente (read() lo usa antes de leer).
export function createStorageAdapter({local,idb,key='aine-data-v1',marker='aine-data-idb-v1',debounceMs=275,timers={setTimeout:(fn,ms)=>globalThis.setTimeout(fn,ms),clearTimeout:id=>globalThis.clearTimeout(id)}}){
  let backend='localStorage';
  /** @type {Promise<unknown>} */
  let tail=Promise.resolve();
  let lastStartAt=0;
  let timer=null;
  /** @type {{text:string, waiters:Array<(b:string)=>void>}|null} */
  let pending=null;
  const enqueue=text=>{
    lastStartAt=Date.now();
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
  const flush=()=>{
    if(timer){timers.clearTimeout(timer);timer=null;}
    if(!pending)return tail;
    const {text,waiters}=pending;
    pending=null;
    const run=enqueue(text);
    void run.then(b=>{for(const resolve of waiters)resolve(b);});
    return run;
  };
  const write=text=>{
    let mirrorOk=true;
    try{local.setItem(key,text);}catch{mirrorOk=false;}
    // Sin espejo, IndexedDB es la única vía: nada de debounce.
    if(!mirrorOk){
      if(pending){pending.text=text;const run=flush();return run;}
      return enqueue(text);
    }
    const nowMs=Date.now();
    if(!pending&&nowMs-lastStartAt>=debounceMs)return enqueue(text);
    return new Promise(resolve=>{
      if(pending){pending.text=text;pending.waiters.push(resolve);}
      else pending={text,waiters:[resolve]};
      if(timer)timers.clearTimeout(timer);
      timer=timers.setTimeout(()=>{timer=null;void flush();},debounceMs);
    });
  };
  const read=async()=>{
    await flush();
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
  // Al ocultar/cerrar, lo coalescido sale ya: el espejo síncrono ya
  // tiene el texto, pero si no cupo por cuota IndexedDB es la única vía.
  try{
    if(typeof document!=='undefined'&&document?.addEventListener){
      document.addEventListener('visibilitychange',()=>{
        if(document.visibilityState==='hidden')void flush();
      });
      globalThis.addEventListener?.('pagehide',()=>{void flush();});
    }
  }catch{/* sin DOM: nada que enganchar */}
  return {write,read,migrate,flush,backend:()=>backend};
}
