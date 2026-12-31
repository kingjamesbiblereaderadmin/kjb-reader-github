import React,{useEffect,useRef,useState} from 'react';
import AuditWaveform from './AuditWaveform';
import {validBoundary} from '@/lib/tts/auditWaveform';
import {seedTimingDraft,numericTimingDraft,endsFromOnsets} from '@/lib/tts/auditManualTiming';

const button='audit-button';
export default function AuditTimingEditor({unit,trial,busy,dirty,onDirty,onPause,onReplay,onReference,onSave}){
  const audio=useRef(null),[open,setOpen]=useState(false),[duration,setDuration]=useState(NaN),[position,setPosition]=useState(0);
  const [rows,setRows]=useState(()=>seedTimingDraft(unit.text,trial.referenceSuggestions?.length?trial.referenceSuggestions:trial.timing?.words)),[target,setTarget]=useState(0),[confirmed,setConfirmed]=useState(false);
  const previewEnd=useRef(null);
  const pause=()=>{previewEnd.current=null;audio.current?.pause();};
  const seek=time=>{if(!audio.current||!Number.isFinite(time))return;pause();audio.current.currentTime=time;setPosition(time);};
  const playWord=i=>{
    const r=rows[i],a=audio.current;
    if(!a||!validBoundary(r?.start)||!validBoundary(r?.end)||Number(r.end)<=Number(r.start))return;
    onPause();setTarget(i);a.currentTime=Number(r.start);setPosition(Number(r.start));previewEnd.current=Number(r.end);
    a.play().catch(()=>{previewEnd.current=null;});
  };
  useEffect(()=>{
    if(!open)return;
    let frame;
    const tick=()=>{const a=audio.current;if(a&&!a.paused){if(previewEnd.current!==null&&a.currentTime>=previewEnd.current){const end=previewEnd.current;a.pause();a.currentTime=end;previewEnd.current=null;setPosition(end);}else setPosition(a.currentTime);}frame=requestAnimationFrame(tick);};
    frame=requestAnimationFrame(tick);return()=>{cancelAnimationFrame(frame);previewEnd.current=null;};
  },[open]);
  const change=(i,field,value)=>{setRows(old=>old.map((row,index)=>index===i?{...row,[field]:value}:row));setConfirmed(false);onDirty(true);};
  const capture=(i,field='start')=>{if(!audio.current||!Number.isFinite(duration)||!rows[i])return;change(i,field,audio.current.currentTime.toFixed(3));setTarget(field==='start'?Math.min(i+1,rows.length-1):i);};
  const loadSuggestions=()=>{setRows(seedTimingDraft(unit.text,trial.referenceSuggestions?.length?trial.referenceSuggestions:trial.timing?.words));setTarget(0);setConfirmed(false);onDirty(true);};
  const parsed=numericTimingDraft(rows,duration);
  return <div className="rounded-lg border border-border p-3 space-y-2">
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className={button+' audit-action-try'} disabled={busy||dirty} onClick={()=>{audio.current?.pause();onPause();onReference();}}>Align to printed text (Azure)</button>
      <button type="button" className={button+' audit-action-play'} disabled={busy} onClick={()=>{audio.current?.pause();onReplay();}}>Replay trial{trial.token?' with checked timings':''}</button>
      <button type="button" className={button} disabled={busy} onClick={()=>{pause();onPause();setOpen(v=>!v);}} aria-expanded={open}>{open?'Close manual editor':'Visual timestamp editor'}</button>
    </div>
    <p className="text-xs text-muted-foreground">Same MP3. Azure reference alignment sends one assessment request (up to 30 seconds). Manual editing makes no Azure request.</p>
    {dirty&&<div className="flex flex-wrap items-center gap-2 text-xs"><span>Unsaved manual timing edits.</span><button type="button" className={button} disabled={busy} onClick={()=>{loadSuggestions();onDirty(false);}}>Discard manual edits</button></div>}
    {open&&<>
      <audio ref={audio} controls preload="metadata" src={trial.url} className="w-full" onPlay={onPause} onPause={()=>{previewEnd.current=null;}} onLoadedMetadata={e=>{if(Number.isFinite(e.currentTarget.duration))setDuration(e.currentTarget.duration);e.currentTarget.playbackRate=0.75;}} onTimeUpdate={e=>setPosition(e.currentTarget.currentTime)}/>
      <AuditWaveform trial={trial} rows={rows} target={target} position={position} duration={duration} busy={busy} onSelect={setTarget} onChange={change} onSeek={seek} onPlayWord={playWord} onPause={pause}/>
      <div className="flex flex-wrap gap-2 items-center">
        <label className="text-xs">Speed <select className="audit-input" defaultValue="0.75" onChange={e=>{if(audio.current)audio.current.playbackRate=Number(e.target.value);}}><option value="0.5">0.5×</option><option value="0.75">0.75×</option><option value="1">1×</option></select></label>
        <button type="button" className={button+' audit-action-play'} disabled={!Number.isFinite(duration)||busy} onClick={()=>capture(target)}>Mark onset: {rows[target]?.text}</button>
        <button type="button" className={button} disabled={busy} onClick={()=>{setRows(old=>endsFromOnsets(old,duration));setConfirmed(false);onDirty(true);}}>Fill empty ends from next onset</button>
        <button type="button" className={button} onClick={loadSuggestions} disabled={busy}>Load timing suggestions</button>
        <button type="button" className={button} disabled={busy} onClick={()=>{setRows(seedTimingDraft(unit.text));setTarget(0);setConfirmed(false);onDirty(true);}}>Clear timestamps</button>
        <span className="text-xs tabular-nums">{position.toFixed(3)}s / {Number.isFinite(duration)?duration.toFixed(3)+'s':'loading'}</span>
      </div>
      <p className="text-xs text-muted-foreground">Play slowly and click each word at its onset, or mark the next word. Edit starts and ends directly. Filled ends include any intervening silence; adjust them by ear for accurate word clips.</p>
      <div className="max-h-80 overflow-auto border rounded-md divide-y divide-border">
        {rows.map((row,i)=><div key={i} className={'grid sm:grid-cols-[minmax(80px,1fr)_90px_90px_auto] grid-cols-2 gap-2 items-center p-2 '+(i===target?'bg-primary/10':'')}>
          <button type="button" className="text-left font-medium underline underline-offset-2" disabled={busy||!Number.isFinite(duration)} onClick={()=>capture(i)} title="Set this word’s start to current playback position">{i+1}. {row.text}</button>
          <label className="text-xs">Start (s)<input className="audit-input w-full" type="number" step="0.001" min="0" value={row.start} onChange={e=>change(i,'start',e.target.value)} disabled={busy}/></label>
          <label className="text-xs">End (s)<input className="audit-input w-full" type="number" step="0.001" min="0" value={row.end} onChange={e=>change(i,'end',e.target.value)} disabled={busy}/></label>
          <div className="flex flex-wrap gap-1"><button type="button" className={button} disabled={busy||row.start===''||!Number.isFinite(duration)} onClick={()=>{seek(Math.max(0,Number(row.start)-0.1));setTarget(i);}}>Seek</button><button type="button" className={button} disabled={busy||!Number.isFinite(duration)} onClick={()=>capture(i,'end')}>Mark end</button><button type="button" className={button+' audit-action-play'} disabled={busy||!validBoundary(row.start)||!validBoundary(row.end)||Number(row.end)<=Number(row.start)} onClick={()=>playWord(i)}>Play word</button></div>
        </div>)}
      </div>
      <p className="text-xs text-muted-foreground">{rows.filter(w=>w.start!==''&&w.end!=='').length}/{rows.length} intervals entered. {parsed?'All intervals valid.':'Complete every start/end in strictly increasing onset order, within the audio duration.'}</p>
      <label className="audit-check"><input type="checkbox" checked={confirmed} disabled={!parsed||busy} onChange={e=>setConfirmed(e.target.checked)}/> I listened and checked the word boundaries against this exact recording.</label>
      <button type="button" className={button+' audit-action-approve'} disabled={!parsed||!confirmed||busy} onClick={()=>{audio.current?.pause();onSave(parsed,duration);}}>Save checked timestamps</button>
    </>}
  </div>;
}
