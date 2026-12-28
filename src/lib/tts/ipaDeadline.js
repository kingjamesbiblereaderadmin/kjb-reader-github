// Bound read-only metadata/download stages even when an SDK does not expose
// cancellation. Discard late results; never turn a timeout into synthesis.
export function ipaDeadline(label,ms,signal,work){
  const controller=new AbortController();
  if(signal?.aborted)return Promise.reject(new Error('Detection cancelled.'));
  return new Promise((resolve,reject)=>{
    let settled=false;
    const finish=(fn,value)=>{
      if(settled)return;settled=true;clearTimeout(timer);
      signal?.removeEventListener('abort',cancel);fn(value);
    };
    const cancel=()=>{controller.abort();finish(reject,new Error('Detection cancelled.'));};
    const timer=setTimeout(()=>{controller.abort();finish(reject,new Error(label+' timed out. Retry when your connection is ready.'));},ms);
    signal?.addEventListener('abort',cancel,{once:true});
    Promise.resolve().then(()=>work(controller.signal)).then(value=>finish(resolve,value),error=>finish(reject,error));
  });
}
