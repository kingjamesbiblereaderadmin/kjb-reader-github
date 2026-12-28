// Brief, in-memory cache of *current saved take lookups*, never synthesized audio.
// A background lookup and the Play click share the same in-flight request.
export function createRecordingPreloader(lookup,{ttl=45000,limit=80,now=Date.now}={}){
  const entries=new Map();
  const invalidate=ref=>entries.delete(ref);
  const get=ref=>{
    const prior=entries.get(ref);
    if(prior&&(!prior.expires||prior.expires>now()))return prior.promise;
    const entry={expires:0};
    entry.promise=Promise.resolve().then(()=>lookup(ref)).then(recording=>{
      if(entries.get(ref)===entry){
        if(recording)entry.expires=now()+ttl;
        else invalidate(ref); // Missing clips must be retried on a deliberate Play.
      }
      return recording;
    },error=>{
      if(entries.get(ref)===entry)invalidate(ref);
      throw error;
    });
    entries.set(ref,entry);
    if(entries.size>limit){
      // Do not discard a pending lookup just to make room for completed ones.
      for(const [key,value] of entries){
        if(value.expires&&key!==ref){entries.delete(key);break;}
      }
    }
    return entry.promise;
  };
  return {get,invalidate};
}
