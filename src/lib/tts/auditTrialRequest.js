// A stopped player does not cancel an already submitted paid synthesis.
// Never retry synthesis automatically. Keep the exact audio before measuring.
export async function auditStage(work, label, timeout=45000) {
  let timer;
  try {
    return await Promise.race([
      Promise.resolve().then(work),
      new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label+' timed out. The remote request may still be finishing. Check the connection before retrying.')),timeout);}),
    ]);
  } finally {clearTimeout(timer);}
}

export async function prepareAuditTrial({invoke,request,cached,validate,save,onStage,timeout=45000}) {
  let trial=cached?.pendingToken?cached:null;
  if(!trial){
    onStage('Generating Ryan Dragon HD audio…');
    const result=await auditStage(()=>invoke({...request,action:'synthesize'}),'Azure audio generation',timeout);
    trial=save(validate(result));
    // Recognise a fully measured response too, for backward compatibility.
    if(trial.token)return trial;
  }
  onStage('Audio generated · measuring word timestamps…');
  try{
    const result=await auditStage(()=>invoke({...request,action:'measure',audio:trial.audio,token:trial.pendingToken,parent:trial.parent}),'Word timestamp measurement',timeout);
    return save(validate(result,trial));
  }catch(error){
    const message=error.response?.data?.error||error.message||'Timestamp measurement failed.';
    // A stale parent is not retryable. The old audio remains replayable, but a
    // fresh take is required to include the newer canonical corrections.
    const stale=error.response?.status===409;
    return save({...trial,pendingToken:stale?undefined:trial.pendingToken,timingError:message+(stale?' Regenerate to include the latest saved changes.':' Audio retained; retry timestamps without regenerating.')});
  }
}
