import {useCallback,useEffect,useRef,useState} from 'react';
import {loadRecordingForIpa,loadSavedOverrideEvidence,recognizeStoredIpa,cancelPhonemeDetection} from '@/lib/tts/phonemeDetect';
import {alignedVerseIpa} from '@/lib/tts/verseIpaReview';
import {auditIpaQueueCounts,nextAuditIpaJob,rememberAuditIpaResult} from '@/lib/tts/auditIpaQueue';

// A single queue per audit page. Finish the one active recording before
// starting another, and prioritise the currently focused/playing verse next.
// Navigation does not terminate the worker or discard the warm model.
export default function useAutomaticVerseIpa({jobs=[],enabled,busy,setBusy}){
  const queueKey='auto-ipa-queue';
  const [completed,setCompleted]=useState(()=>new Map());
  const [active,setActive]=useState(null);
  const [blocker,setBlocker]=useState('');
  const [elapsed,setElapsed]=useState(0);
  const taskRef=useRef(null),alive=useRef(true),jobsRef=useRef(jobs);
  jobsRef.current=jobs;
  useEffect(()=>{
    alive.current=true;
    return ()=>{
      alive.current=false;
      const task=taskRef.current;
      if(task){
        task.controller.abort();
        if(task.recognizing)cancelPhonemeDetection();
        taskRef.current=null;
        setBusy(old=>old===queueKey?'':old);
      }
    };
  },[setBusy]);
  useEffect(()=>{
    if(!active){setElapsed(0);return;}
    const update=()=>setElapsed(Math.floor((Date.now()-active.startedAt)/1000));
    update();const timer=setInterval(update,1000);return()=>clearInterval(timer);
  },[active?.startedAt]);
  useEffect(()=>{
    if(!enabled||busy||blocker||taskRef.current)return;
    const job=nextAuditIpaJob(jobs,completed);
    if(!job)return;
    const task={job,controller:new AbortController(),recognizing:false};
    taskRef.current=task;
    setBusy(queueKey);setActive({key:job.key,ref:job.unit.ref,status:'Finding saved recording…',startedAt:Date.now()});
    const signal=task.controller.signal;
    const notify=status=>{
      if(alive.current&&!signal.aborted&&taskRef.current===task)setActive(old=>old?.key===job.key?{...old,status}:old);
    };
    const store=result=>{
      if(alive.current&&!signal.aborted)setCompleted(old=>rememberAuditIpaResult(old,job.key,result,new Set(jobsRef.current.map(j=>j.key))));
    };
    (async()=>{
      let overrideEvidence=null;
      try{
        let recording,timing;
        if(job.take?.trial){recording={url:job.take.url};timing=job.take.timing;}
        else if(job.take?.url&&job.take.timing){recording={url:job.take.url,ref:job.take.recordingRef};timing=job.take.timing;}
        else{
          const loaded=await loadRecordingForIpa(job.unit,job.take?.url,notify,signal);
          recording=loaded.recording;timing=loaded.timing;
        }
        if(signal.aborted)return;
        if(!job.take?.trial){
          notify('Checking saved pronunciation overrides…');
          try{overrideEvidence=await loadSavedOverrideEvidence(job.unit,recording,signal);}catch{}
          if(alive.current&&!signal.aborted&&taskRef.current===task)setActive(old=>old?.key===job.key?{...old,overrideEvidence}:old);
        }
        if(signal.aborted)return;
        if(!timing){store({status:'No measured word timestamps; audio IPA cannot be aligned safely.',phase:'unavailable',rows:[],overrideEvidence});return;}
        task.recognizing=true;
        const detected=await recognizeStoredIpa(recording,notify,signal,job.take?.trial?undefined:job.unit);
        if(signal.aborted)return;
        const rows=alignedVerseIpa(job.unit.text,timing,detected.tokens,detected.duration);
        const count=rows.filter(row=>row.ipa).length;
        const uncertain=rows.filter(row=>row.ipa&&row.uncertain).length;
        store({rows,overrideEvidence,phase:count?'done':'unavailable',status:count?'Audio IPA estimated for '+count+'/'+rows.length+' '+(rows.length===1?'word':'words')+(uncertain?' · '+uncertain+' uncertain; listen to confirm.':'.'):'No reliable word-level IPA could be aligned.'});
      }catch(e){
        if(!signal.aborted&&alive.current){
          const message=e.response?.data?.error||e.message||'Audio IPA unavailable.';
          store({phase:'error',rows:[],status:message,overrideEvidence});
          // Do not attempt a failing 355 MB model download for every result.
          if(e.code==='IPA_MODEL_UNAVAILABLE')setBlocker(message);
        }
      }finally{
        if(taskRef.current===task){
          taskRef.current=null;
          if(alive.current){setActive(null);setBusy(old=>old===queueKey?'':old);}
        }
      }
    })();
  },[jobs,enabled,busy,blocker,completed,setBusy]);
  const retry=useCallback(key=>{
    setBlocker('');
    setCompleted(old=>{
      const next=new Map(old);
      if(key)next.delete(key);
      else for(const [id,result] of old)if(result.phase==='error')next.delete(id);
      return next;
    });
  },[]);
  const resultFor=job=>{
    if(!job)return {};
    if(active?.key===job.key)return {phase:'running',status:active.status+' ('+elapsed+'s)',rows:null,overrideEvidence:active.overrideEvidence};
    const result=completed.get(job.key);
    if(result)return result;
    if(!enabled)return {};
    if(job.waiting)return {phase:'queued',status:'Waiting for trial audio…'};
    return {phase:'queued',status:blocker?'Audio IPA queue paused.':'Queued for audio IPA…'};
  };
  return {resultFor,retry,blocker,active,counts:auditIpaQueueCounts(jobs,completed)};
}
