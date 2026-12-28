import React,{useEffect,useMemo,useRef,useState} from 'react';
import {printedWordRoot} from '@/lib/tts/wordAudit';
import {alignedVerseIpa} from '@/lib/tts/verseIpaReview';
import {cancelPhonemeDetection,loadStoredIpaEvidence,recognizeStoredIpa} from '@/lib/tts/phonemeDetect';

const button='rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40';
const reading=value=>!value?'—':value==='original:'?'Original spelling':value.startsWith('direct:')?'Respell: '+value.slice(7):'/'+value+'/';

export default function VerseIpaPanel({unit: selected,busy,setBusy,onReviewWord,reviewState,revision,scope,autoInspect=false}){
  const selectedRef=selected?.ref;
  const [status,setStatus]=useState('');
  const [error,setError]=useState('');
  const [loaded,setLoaded]=useState(null);
  const [acoustic,setAcoustic]=useState(null);
  const pending=useRef(null);
  const key='verse-ipa|'+scope;
  const cancel=()=>{
    const task=pending.current;
    if(!task)return;
    task.controller.abort();
    if(task.acoustic)cancelPhonemeDetection();
    pending.current=null;
    setBusy(previous=>previous===task.key?'':previous);
  };
  useEffect(()=>{
    setLoaded(null);setAcoustic(null);setError('');setStatus('');
    return cancel;
  },[selectedRef,revision]);
  const inspect=async(withAcoustic)=>{
    if(!selected||pending.current||(withAcoustic&&busy))return;
    const controller=new AbortController();
    const task={controller,key,acoustic:withAcoustic};pending.current=task;
    if(withAcoustic)setBusy(key);setStatus('Finding saved recording…');setError('');
    const notify=value=>{if(!controller.signal.aborted)setStatus(value);};
    try{
      const evidence=await loadStoredIpaEvidence(selected,null,notify,controller.signal);
      if(controller.signal.aborted)return;
      setLoaded(evidence);setAcoustic(null);
      if(withAcoustic){
        if(!evidence.evidence.timing){setStatus('No measured word timestamps for this recording. Listen or inspect the saved instructions.');return;}
        const result=await recognizeStoredIpa(evidence.recording,notify,controller.signal);
        if(controller.signal.aborted)return;
        setAcoustic(result);
      }
      setStatus('');
    }catch(e){if(!controller.signal.aborted){setError(e.response?.data?.error||e.message||'IPA inspection failed.');setStatus('');}}
    finally{if(pending.current===task){pending.current=null;setBusy(previous=>previous===key?'':previous);}}
  };
  const detected=useMemo(()=>{
    if(!acoustic||!loaded||!selected)return new Map();
    const seen=new Map(),map=new Map();
    for(const row of alignedVerseIpa(selected.text,loaded.evidence.timing,acoustic.tokens,acoustic.duration)){
      const word=printedWordRoot(row.word),n=(seen.get(word)||0)+1;seen.set(word,n);map.set(word+'#'+n,row);
    }
    return map;
  },[acoustic,loaded,selected]);
  if(!selected)return null;
  return <section className="rounded-lg border border-border p-3 space-y-2" aria-label="Verse IPA">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-medium text-sm mr-1">{selected.verse>0?'Verse IPA':'Section IPA'}</h3>
        <button className={button} disabled={!!status} onClick={()=>inspect(false)}>{loaded?'Refresh IPA instructions':'Show IPA instructions'}</button>
        {!autoInspect&&<button className={button} disabled={!!busy||!!status} onClick={()=>inspect(true)}>Detect recorded IPA by word</button>}
        {!!status&&pending.current&&<button className={button} onClick={()=>{cancel();setStatus('Inspection cancelled.');}}>Cancel</button>}
      </div>
      {!loaded&&<p className="text-xs text-muted-foreground">Instructions and dictionary references are read-only. Acoustic detection runs locally and is approximate; the first use downloads about 355 MB. No Azure synthesis.</p>}
      {status&&<p className="text-xs text-muted-foreground" role="status">{status}</p>}
      {error&&<p className="text-xs text-destructive" role="alert">{error}</p>}
    {loaded&&<div className="space-y-2">
      <p className="text-xs text-muted-foreground break-all">Stored clip: {loaded.evidence.ref} · {loaded.evidence.voice||'Voice not recorded'}</p>
      <p className="text-xs text-muted-foreground">Saved instructions are actual overrides, not a transcription. Current engine IPA and dictionary IPA are references only. A dash means no explicit IPA was found. Detected IPA is an uncertain estimate, not an approval.</p>
      {acoustic&&!Array.from(detected.values()).some(x=>x.ipa)&&<p className="text-xs text-amber-700 dark:text-amber-300">No reliable per-word phoneme alignment. Listen to the saved recording instead of guessing.</p>}
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-left text-xs">
          <thead className="bg-muted"><tr><th className="p-2">Printed word</th><th className="p-2">Saved override</th><th className="p-2">Current engine</th><th className="p-2">Dictionary</th><th className="p-2">Detected sounds</th></tr></thead>
          <tbody>{loaded.evidence.readings.map((row,i)=>{
            const measured=detected.get(row.key+'#'+row.occurrence),state=reviewState(row.key,row.occurrence);
            return <tr key={i} className="border-t border-border align-top"><td className="p-2 font-medium">{state==='available'?<button type="button" className="underline decoration-dotted underline-offset-2" title={'Add '+row.word+' to review'} aria-label={'Add '+row.word+' occurrence '+row.occurrence+' to review'} onClick={()=>onReviewWord(row.key,row.occurrence)}>{row.word}{row.occurrence>1?' · '+row.occurrence:''}</button>:<span>{row.word}{row.occurrence>1?' · '+row.occurrence:''}{state==='editing'&&<span className="block text-muted-foreground font-normal">In review</span>}</span>}</td><td className="p-2">{reading(row.saved)}</td><td className="p-2">{reading(row.current)}</td><td className="p-2">{row.dictionary?<a href={row.dictionary.url} target="_blank" rel="noreferrer" className="underline" title={row.dictionary.accent}>{reading(row.dictionary.ipa)}</a>:'—'}</td><td className="p-2">{measured?.ipa?<><span>[{measured.ipa}]</span><span className="block text-muted-foreground">{measured.start.toFixed(2)}–{measured.end.toFixed(2)}s</span></>:acoustic?'Uncertain / unavailable':'—'}</td></tr>;
          })}</tbody>
        </table>
      </div>
    </div>}
  </section>;
}
