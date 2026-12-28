import React, {useEffect,useRef,useState} from 'react';
import {compareIpa,phonemesInRange} from '@/lib/tts/phonemeDecode';
import {cancelPhonemeDetection,detectStoredIpa} from '@/lib/tts/phonemeDetect';

const button='rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40';

export default function WordIpaDetection({verse,word,busy,setBusy,onUseIpa,revision}) {
  const key=word+'|'+verse.ref+'#'+(verse.occurrence||1);
  const [result,setResult]=useState(null);
  const [status,setStatus]=useState('');
  const [error,setError]=useState('');
  const [start,setStart]=useState('');
  const [end,setEnd]=useState('');
  const pending=useRef(null);
  const localBusy=busy===key;

  const stop=()=>{
    pending.current?.abort();
    pending.current=null;
    cancelPhonemeDetection();
    setBusy(old=>old===key?'':old);
  };
  useEffect(()=>()=>{
    if(pending.current)stop();
  },[key]);
  useEffect(()=>{if(pending.current)stop();setResult(null);setStatus('');setError('');},[revision]);

  const detect=async()=>{
    if(busy)return;
    const controller=new AbortController();
    pending.current=controller;
    setBusy(key);
    setError('');
    setResult(null);
    try{
      const detected=await detectStoredIpa(verse,word,msg=>{if(!controller.signal.aborted)setStatus(msg);},controller.signal);
      if(controller.signal.aborted)return;
      setResult(detected);
      const range=detected.evidence?.ranges?.[(verse.occurrence||1)-1];
      setStart(String(range?.start??0));
      setEnd(String((range?.end??Math.min(1,detected.duration)).toFixed(2)));
      setStatus('');
    }catch(e){if(!controller.signal.aborted){setError(e.response?.data?.error||e.message||'Detection failed.');setStatus('');}}
    finally{if(pending.current===controller){pending.current=null;setBusy(old=>old===key?'':old);}}
  };

  const e=result?.evidence;
  const selected=verse.occurrence||1;
  const expected=e?.savedOriginal||e?.savedRespell!=null?null:e?.savedIpa || (e&&e.current?.length===e.printedCount?e.current[selected-1]?.ipa:null);
  const fullIpa=result?phonemesInRange(result.tokens,0,result.duration):'';
  const manualStart=Number(start),manualEnd=Number(end);
  const manualValid=result&&start!==''&&end!==''&&Number.isFinite(manualStart)&&Number.isFinite(manualEnd)&&manualStart>=0&&manualEnd>manualStart&&manualEnd<=result.duration+0.02;
  const manualIpa=manualValid?phonemesInRange(result.tokens,manualStart,manualEnd):'';

  return <div className="space-y-2 rounded-lg border border-border p-2">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={button} onClick={detect} disabled={!!busy}>{result?'Detect again':'Detect IPA'}</button>
      {localBusy&&<button type="button" className={button} onClick={()=>{stop();setStatus('Detection cancelled.');}}>Cancel</button>}
      {!result&&!localBusy&&<span className="text-xs text-muted-foreground">Local analysis of saved audio · first use downloads ~355 MB · no Azure</span>}
    </div>
    {localBusy&&<p role="status" className="text-xs text-muted-foreground">{status||'Preparing audio…'}</p>}
    {!localBusy&&status&&<p role="status" className="text-xs text-muted-foreground">{status}</p>}
    {error&&<p role="alert" className="text-xs text-destructive">{error}</p>}
    {result&&<div className="space-y-2 text-xs">
      <p className="text-muted-foreground break-all">Saved take: {e.ref} · {e.voice || 'voice not recorded'}</p>
      {e.savedOriginal?<p><strong>Recorded instruction:</strong> original spelling (no IPA)</p>:e.savedRespell!==null&&e.savedRespell!==undefined?<p><strong>Recorded direct respelling:</strong> {e.savedRespell}</p>:e.savedIpa?<p><strong>Recorded IPA instruction (approved fix):</strong> /{e.savedIpa}/</p>:<p className="text-muted-foreground">Original synthesis IPA was not retained for this take.</p>}
      {e.current?.length>0?<div><strong>Current engine IPA (matching word readings):</strong> {e.current.map(x=>'/'+x.ipa+'/').join(' · ')}</div>:<p className="text-muted-foreground">No explicit current IPA was found for this word in this verse; the engine may use original spelling or a respelling.</p>}
      {e.dictionary&&<p><strong>Dictionary reference:</strong> /{e.dictionary.ipa}/ · {e.dictionary.accent} · <a className="underline" href={e.dictionary.url} target="_blank" rel="noreferrer">Wiktionary</a></p>}
      {expected&&<button type="button" className={button} onClick={()=>onUseIpa(expected)}>Use prescribed IPA in Try IPA</button>}
      {e.ranges?.length>0?e.ranges.map((r,i)=>{
        if(i+1!==selected)return null;
        const detected=phonemesInRange(result.tokens,r.start,r.end);
        const prescribed=expected;
        const hint=compareIpa(detected,prescribed);
        return <div key={i} className="space-y-1 rounded border border-border p-2">
          <p><strong>{r.word} · occurrence {i+1}/{e.ranges.length}</strong> · {r.start.toFixed(2)}–{r.end.toFixed(2)}s</p>
          <p><strong>Detected IPA (estimate):</strong> {detected?'['+detected.replace(/\s+/g,'')+']':'No phonemes detected in this interval'}</p>
          {prescribed&&<p><strong>Expected instruction:</strong> /{prescribed}/</p>}
          {hint!=='unknown'&&<p className={hint==='different'?'font-medium text-amber-700 dark:text-amber-300':'text-muted-foreground'}>{hint==='different'?'Possible mismatch — listen before deciding.':'Similar phoneme transcription — still requires listening.'}</p>}
        </div>;
      }):<p className="text-amber-700 dark:text-amber-300">No reliable word timestamps for this occurrence. The full-verse estimate is available; select a time range manually to isolate the word.</p>}
      <details className="rounded border border-border p-2">
        <summary className="cursor-pointer font-medium">Advanced: raw phonemes / manual range</summary>
        <p className="mt-2 break-words">[{fullIpa||'No phonemes detected'}]</p>

        <p className="text-muted-foreground">Use the shared recording player’s time to isolate the target word; duration {result.duration.toFixed(2)}s.</p>
        <div className="mt-2 flex flex-wrap items-end gap-2">
          <label>Start (seconds)<input type="number" min="0" step="0.01" value={start} onChange={ev=>setStart(ev.target.value)} className="block w-24 rounded border border-border bg-background px-2 py-1"/></label>
          <label>End (seconds)<input type="number" min="0" max={result.duration.toFixed(2)} step="0.01" value={end} onChange={ev=>setEnd(ev.target.value)} className="block w-24 rounded border border-border bg-background px-2 py-1"/></label>
        </div>
        <p className="mt-2"><strong>Selected range:</strong> {manualValid?(manualIpa?'['+manualIpa+']':'No phonemes in range'):'Enter a valid range'}</p>
      </details>
      <p className="text-muted-foreground">Acoustic phoneme recognition is approximate, especially for biblical names, short vowels, stress and connected speech. Detection never changes the recording or marks an occurrence as passed.</p>
    </div>}
  </div>;
}
