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

export async function prepareAuditTrial({invoke,request,cached,validate,save,onStage,timeout=45000,schedule=null}) {
  const call=(payload,label)=>schedule?schedule(()=>invoke(payload),payload,label):auditStage(()=>invoke(payload),label,timeout);
  let trial=cached?.pendingToken?cached:null;
  if(!trial){
    onStage('Generating Ryan Dragon HD audio…');
    const result=await call({...request,action:'synthesize'},'Azure audio generation');
    trial=save(validate(result));
    // Recognise a fully measured response too, for backward compatibility.
    if(trial.token)return trial;
  }
  onStage('Audio generated · measuring word timestamps…');
  try{
    const result=await call({...request,action:'measure',audio:trial.audio,token:trial.pendingToken,parent:trial.parent},'Word timestamp measurement');
    return save(validate(result,trial));
  }catch(error){
    const message=error.response?.data?.error||error.message||'Timestamp measurement failed.';
    // A stale parent is not retryable. The old audio remains replayable, but a
    // fresh take is required to include the newer canonical corrections.
    const stale=error.response?.status===409;
    const rejected=error.response?.status===422&&/repeated phrase/i.test(message);
    return save({...trial,pendingToken:stale||rejected?undefined:trial.pendingToken,alignmentToken:rejected?undefined:trial.alignmentToken,timingError:message+(rejected?' Audio retained for comparison only.':stale?' Regenerate to include the latest saved changes.':' Audio retained; retry timestamps without regenerating.')});
  }
}

// Replaying an identical experiment must not synthesize or measure again.
// Explicit regeneration and timestamp retry remain independent actions.
export function matchingReplayableTrial(cached,requestKey){
  return cached?.url&&cached.requestKey===requestKey?cached:null;
}
export function replayOrGenerateAuditTrial({cached,requestKey,replay,generate}){
  const trial=matchingReplayableTrial(cached,requestKey);
  return trial?replay(trial):generate();
}


// Retain multiple exact experiments for a recording. Switching from a
// respelling to original spelling must not replace the earlier paid take.
export function retainedTrialVariant(variants,ref,requestKey){
  return matchingReplayableTrial(variants.get(ref)?.get(requestKey),requestKey);
}
export function rememberTrialVariant(variants,ref,trial,maxVariants=4){
  if(!trial?.url||!trial.requestKey)return [];
  const list=variants.get(ref)||new Map(),evicted=[];
  const prior=list.get(trial.requestKey);
  if(prior?.url!==trial.url&&prior?.url)evicted.push(prior);
  list.delete(trial.requestKey);
  list.set(trial.requestKey,trial);
  while(list.size>maxVariants){
    const oldest=list.keys().next().value;
    evicted.push(list.get(oldest));list.delete(oldest);
  }
  variants.set(ref,list);
  return evicted;
}
export function forgetTrialVariants(variants,ref){
  const list=[...(variants.get(ref)?.values()||[])];
  variants.delete(ref);
  return list;
}

// The occurrence and method are exact: a repeated word in the same verse
// never replays the respelling saved for a different occurrence.
export function latestTrialForReading(variants,ref,word,occurrence,method){
  const trials=[...(variants.get(ref)?.values()||[])].reverse();
  for(const trial of trials){
    if(!trial.url)continue;
    const correction=trial.request?.corrections?.find(c=>c.word===word&&c.occurrence===occurrence&&
      (method==='respell'?Object.hasOwn(c,'directRespell')||Object.hasOwn(c,'respell'):method==='ipa'?Object.hasOwn(c,'ipa'):method==='original'?c.original===true:false));
    if(correction)return {trial,correction};
  }
  return null;
}
