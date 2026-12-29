import React,{useEffect,useState,useRef} from 'react';
import {displayRef,occurrenceLabel} from '@/lib/tts/wordAudit';
import {loadWordAudio,cutWord,spliceWord,wordClipWav} from '@/lib/tts/auditWordAudioClip';

function useTake(unit){
  const [state,setState]=useState(null);
  useEffect(()=>{
    if(!unit){setState(null);return;}
    const controller=new AbortController();
    setState({unit,loading:true});
    loadWordAudio(unit,controller.signal).then(take=>{if(!controller.signal.aborted)setState({unit,take,start:take.range.start,end:take.range.end});},error=>{if(!controller.signal.aborted)setState({unit,error:error.message||'Recording unavailable.'});});
    return ()=>controller.abort();
  },[unit]);
  return [state?.unit===unit?state:null,setState];
}
function useBlobUrl(blob){
  const [url,setUrl]=useState('');
  useEffect(()=>{if(!blob){setUrl('');return;}const next=URL.createObjectURL(blob);setUrl(next);return()=>URL.revokeObjectURL(next);},[blob]);
  return url;
}
function TakeEditor({label,unit,state,setState}){
  const [blob,setBlob]=useState(null),[error,setError]=useState('');
  const url=useBlobUrl(blob);
  useEffect(()=>{setBlob(null);setError('');},[state?.take,state?.start,state?.end]);
  if(!unit)return null;
  return <div className="space-y-2 border rounded-lg p-3">
    <p className="font-semibold">{label}: {occurrenceLabel(unit)}</p>
    {!state||state.loading?<p role="status">Loading saved audio and measured timestamps…</p>:state.error?<p role="alert" className="text-destructive">{state.error}</p>:<>
      <div className="flex flex-wrap items-end gap-2">
        <label className="audit-field">Start (seconds)<input className="audit-input" type="number" step="0.005" min={state.take.range.min} max={state.end-0.025} value={Number(state.start.toFixed(4))} onChange={e=>setState(s=>({...s,start:Number(e.target.value)}))}/></label>
        <label className="audit-field">End (seconds)<input className="audit-input" type="number" step="0.005" min={state.start+0.025} max={state.take.range.max} value={Number(state.end.toFixed(4))} onChange={e=>setState(s=>({...s,end:Number(e.target.value)}))}/></label>
        <button type="button" className="audit-button" onClick={()=>{try{setBlob(wordClipWav(cutWord(state.take,state.start,state.end),state.take.rate));setError('');}catch(e){setError(e.message);}}}>Preview word</button>
        <button type="button" className="audit-button" onClick={()=>setState(s=>({...s,start:s.take.range.start,end:s.take.range.end}))}>Reset boundaries</button>
      </div>
      {error&&<p role="alert" className="text-destructive">{error}</p>}
      {url&&<><audio controls src={url} className="w-full"/><a className="text-sm underline" href={url} download={unit.auditWord+'-word.wav'}>Download word WAV</a></>}
    </>}
  </div>;
}
export default function WordAudioClipPanel({selection,onClose}){
  const [source,setSource]=useTake(selection?.source),[target,setTarget]=useTake(selection?.target);
  const [result,setResult]=useState(null),[error,setError]=useState('');
  const panel=useRef(null),audioUrl=useBlobUrl(result?.audio),timingUrl=useBlobUrl(result?.timing);
  useEffect(()=>{if(selection?.source)panel.current?.scrollIntoView({behavior:'smooth',block:'start'});},[selection]);
  useEffect(()=>{setResult(null);setError('');},[source?.take,source?.start,source?.end,target?.take,target?.start,target?.end,selection]);
  if(!selection?.source)return null;
  return <section ref={panel} className="audit-filter-card space-y-3" aria-label="Word audio clip editor">
    <div className="flex items-center justify-between gap-2"><h3 className="font-semibold">Copy word audio: {selection.source.auditWord}</h3><button type="button" className="audit-button" onClick={onClose}>Close</button></div>
    <p className="text-xs text-muted-foreground">Uses the existing recordings, not Azure synthesis. Adjust and listen to the isolated words before making an edited verse preview.</p>
    <TakeEditor label="Source (correct)" unit={selection.source} state={source} setState={setSource}/>
    {selection.target?<TakeEditor label="Destination (replace)" unit={selection.target} state={target} setState={setTarget}/>:<p className="text-sm">Go to another occurrence of this word and choose Paste word audio here.</p>}
    <button type="button" className="audit-button audit-action-try" disabled={!source?.take||!target?.take} onClick={()=>{try{
      const edited=spliceWord(source.take,source.start,source.end,target.take,target.start,target.end);
      setResult({audio:wordClipWav(edited.samples,edited.rate),timing:new Blob([JSON.stringify(edited.timing,null,2)],{type:'application/json'})});setError('');
    }catch(e){setError(e.message);}}}>Preview edited verse</button>
    {error&&<p role="alert" className="text-destructive">{error}</p>}
    {audioUrl&&result&&<div className="space-y-2"><p className="text-sm font-semibold">Edited {displayRef(selection.target)} (local preview)</p><audio controls src={audioUrl} className="w-full"/><div className="flex flex-wrap gap-3"><a className="underline" href={audioUrl} download={selection.target.ref.replaceAll(':','-')+'-edited.wav'}>Download edited WAV</a>{timingUrl&&<a className="underline" href={timingUrl} download={selection.target.ref.replaceAll(':','-')+'-timing.json'}>Download adjusted timestamps</a>}</div></div>}
    <p className="text-xs text-muted-foreground">Preview and export only. The signed reader publishing gate is unchanged; this does not approve or replace the live recording.</p>
  </section>;
}
