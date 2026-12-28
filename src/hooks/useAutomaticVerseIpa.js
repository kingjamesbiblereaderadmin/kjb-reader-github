import {useEffect,useRef,useState} from 'react';
import {loadStoredIpaEvidence,recognizeStoredIpa,cancelPhonemeDetection} from '@/lib/tts/phonemeDetect';
import {alignedVerseIpa} from '@/lib/tts/verseIpaReview';

// Only the currently reviewed verse automatically runs the audio model.
// The same stored/timestamped recording is used, never Azure synthesis.
export default function useAutomaticVerseIpa({unit,enabled,scope,revision,take,busy,setBusy}){
  const key='auto-ipa|'+scope;
  const target=take?.trial?('trial|'+(take.url||'pending')+'|'+(take.timing?'timed':'pending')):'saved|'+unit.ref+'|'+(revision||'');
  const [result,setResult]=useState(null),[status,setStatus]=useState('');
  const running=useRef(null),attempted=useRef('');
  function cancel(){
    const task=running.current;
    if(!task)return;
    task.controller.abort();
    if(task.recognizing)cancelPhonemeDetection();
    running.current=null;
    setBusy(old=>old===key?'':old);
  }
  useEffect(()=>{
    setResult(null);setStatus('');attempted.current='';
    return cancel;
  },[target,enabled]);
  useEffect(()=>{
    if(!enabled||busy||running.current||attempted.current===target||take?.trial&&!take.url)return;
    attempted.current=target;
    const task={controller:new AbortController(),recognizing:false};
    running.current=task;
    setBusy(key);setStatus('Loading audio IPA…');
    const signal=task.controller.signal;
    const notify=value=>{if(!signal.aborted)setStatus(value);};
    (async()=>{
      try{
        let recording,timing;
        if(take?.trial){recording={url:take.url};timing=take.timing;}
        else if(take?.url&&take.timing){recording={url:take.url};timing=take.timing;}
        else{
          const loaded=await loadStoredIpaEvidence(unit,null,notify,signal);
          recording=loaded.recording;timing=loaded.evidence.timing;
        }
        if(signal.aborted)return;
        if(!timing){setStatus('No measured word timestamps; audio IPA cannot be aligned safely.');return;}
        task.recognizing=true;
        const detected=await recognizeStoredIpa(recording,notify,signal);
        if(signal.aborted)return;
        setResult({target,rows:alignedVerseIpa(unit.text,timing,detected.tokens,detected.duration)});
        setStatus('');
      }catch(e){if(!signal.aborted)setStatus(e.response?.data?.error||e.message||'Audio IPA unavailable.');}
      finally{if(running.current===task){running.current=null;setBusy(old=>old===key?'':old);}}
    })();
  },[enabled,busy,target,take?.url,take?.timing]);
  return {rows:result?.target===target?result.rows:null,status,working:busy===key};
}
