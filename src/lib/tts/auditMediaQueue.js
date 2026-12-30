// One Azure request at a time in the audit. A queued manual operation always
// runs before the next background stage. A running request is not cancelled.
export class AuditBatchPaused extends Error {
  constructor(){super('Background batch paused');this.name='AuditBatchPaused';}
}
export function createAuditMediaQueue(){
  const pending=[];let running=false,timer;
  const wake=()=>{
    if(running||timer)return;
    timer=setTimeout(()=>{timer=null;pump();},0);
  };
  function pump(){
    for(let i=pending.length-1;i>=0;i--){
      const job=pending[i];
      if(job.paused?.()){pending.splice(i,1);job.reject(new AuditBatchPaused());}
    }
    if(running)return;
    const index=pending.findIndex(j=>j.priority==='manual');
    let job=index>=0?pending.splice(index,1)[0]:undefined;
    if(!job){
      const available=pending.findIndex(j=>!j.canRun||j.canRun());
      if(available>=0)job=pending.splice(available,1)[0];
    }
    if(!job){
      if(pending.length){for(const j of pending)j.onWait?.();timer=setTimeout(()=>{timer=null;pump();},250);}
      return;
    }
    running=true;
    Promise.resolve().then(job.work).then(job.resolve,job.reject).finally(()=>{running=false;wake();});
  }
  return {run:(work,options={})=>new Promise((resolve,reject)=>{
    pending.push({work,resolve,reject,priority:'manual',...options});
    if(running&&options.priority==='background')options.onWait?.();
    wake();
  })};
}
