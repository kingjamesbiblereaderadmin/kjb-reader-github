import React, {useCallback,useEffect,useRef,useState} from 'react';
import {base44} from '@/api/base44Client';
import {Play,RefreshCw,Loader2} from 'lucide-react';

const KEY='grouped-rp-20270101-v1', TOTAL=6126;
const formatter=new Intl.NumberFormat('en-GB');
const readJob=async()=>{
  const page=await base44.entities.GroupedRpBatchJob.filter({key:KEY},{limit:1});
  return (Array.isArray(page)?page:page.items||[])[0]||null;
};
const leased=job=>Boolean(job?.lease&&Date.parse(job.lease)>Date.now());
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
// Pauses the worker can recover from safely when an admin asks it to.
const resumable=job=>job?.status==='blocked'&&(/^(Previous synthesis response was lost|Paused|Outstanding recordings require)/.test(job.reason||'')||(!job.pending&&/^Synthesis did not return a signed recording: /i.test(job.reason||'')&&/timeout|timed out|aborted/i.test(job.reason||'')));

function OutstandingReview({disabled,onDone}){
  const [rows,setRows]=useState([]),[trial,setTrial]=useState(null),[bounds,setBounds]=useState([]),[duration,setDuration]=useState(0),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const audio=useRef(null);
  const run=async(fn)=>{setBusy(true);setError('');try{await fn();}catch(e){setError(e.response?.data?.error||e.message);}finally{setBusy(false);}};
  const list=async()=>{const p=await base44.entities.GroupedRpBatchResult.filter({key:KEY,status:'review'},{limit:100});setRows(Array.isArray(p)?p:p.items||[]);};
  const load=ref=>run(async()=>{const {data}=await base44.functions.invoke('runGroupedRpBatch',{reviewRef:ref,reviewAction:'load'});if(!data?.audio)throw Error(data?.error||'No retained audio');setTrial(data);setBounds([]);setDuration(0);setConfirmed(false);});
  const index=rows.findIndex(r=>r.ref===trial?.ref);
  const diagnostic=rows[index]?.reason||trial?.reason||'';
  const tokens=trial?.text.match(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)||[];
  const stamp=()=>{if(!audio.current||bounds.length>=tokens.length+1)return;const t=audio.current.currentTime;if(bounds.length&&t<=bounds[bounds.length-1]){setError('Move forward before marking the next boundary.');return;}setBounds([...bounds,t]);};
  const publish=()=>run(async()=>{const words=tokens.map((text,i)=>({text,start:bounds[i],end:bounds[i+1]}));const {data}=await base44.functions.invoke('runGroupedRpBatch',{reviewRef:trial.ref,reviewAction:'manual',confirmed:true,words,duration});if(data?.error||data?.busy)throw Error(data?.error||'Worker busy; recording retained.');setTrial(null);await list();await onDone();});
  return <div className="space-y-2 border-t pt-2"><button type="button" disabled={disabled||busy} onClick={()=>run(list)} className="rounded border px-3 py-2 text-xs">RP — Needs review · Load outstanding recordings</button>
  {rows.map(r=><button key={r.ref} type="button" disabled={disabled||busy} onClick={()=>load(r.ref)} className="block text-xs underline">{r.ref}</button>)}
  {trial&&<div className="space-y-2"><div className="flex items-center justify-between gap-2"><button type="button" disabled={disabled||busy||index<=0} onClick={()=>load(rows[index-1].ref)}>Previous verse</button><b>{trial.ref} · {index+1}/{rows.length}</b><button type="button" disabled={disabled||busy||index<0||index>=rows.length-1} onClick={()=>load(rows[index+1].ref)}>Next verse</button></div><p className="text-xs font-semibold">Printed text (PCE)</p><p>{trial.text}</p><audio key={trial.ref} ref={audio} controls src={'data:audio/mpeg;base64,'+trial.audio} onLoadedMetadata={e=>setDuration(e.currentTarget.duration)}/>
  <div className="rounded border p-2 space-y-1"><p className="text-xs font-semibold">Azure timestamp matching — saved diagnostic</p><p className="text-xs whitespace-pre-wrap break-words">{diagnostic||'No saved Azure transcription diagnostic is available.'}</p></div>
  <p className="text-xs">Seek or play the recording, then mark the start of each word and the end of the final word. No estimated timings are inserted.</p>
  <p>{bounds.length<tokens.length?'Mark start: '+tokens[bounds.length]:'Mark final end'} · {bounds.length}/{tokens.length+1}</p>
  <button type="button" disabled={disabled||busy||bounds.length>=tokens.length+1} onClick={stamp} className="border rounded px-2 py-1">Mark current time</button> <button type="button" onClick={()=>setBounds(bounds.slice(0,-1))}>Undo boundary</button>
  <label className="block text-xs"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/> I listened to the full recording and verified every word and boundary.</label>
  <button type="button" disabled={disabled||busy||!confirmed||bounds.length!==tokens.length+1||!duration} onClick={publish} className="border rounded px-3 py-2">Publish validated recording</button></div>}
  {error&&<p role="alert" className="text-xs text-destructive">{error}</p>}</div>;
}

export default function GroupedRpBatchControl({disabled=false,onReview}){
  const [job,setJob]=useState(null),[loaded,setLoaded]=useState(false),[running,setRunning]=useState(false),[error,setError]=useState(''),[requestError,setRequestError]=useState('');
  const working=useRef(false), mounted=useRef(false), sequence=useRef(0);
  const refresh=useCallback(async()=>{
    const id=++sequence.current;
    try{const next=await readJob();if(mounted.current&&id===sequence.current){setJob(next);setLoaded(true);setError('');}return next;}
    catch(e){if(mounted.current&&id===sequence.current)setError(e.message||'Unable to load the batch status.');throw e;}
  },[]);
  useEffect(()=>{mounted.current=true;const poll=()=>refresh().catch(()=>{});poll();const timer=setInterval(poll,5000);return()=>{mounted.current=false;clearInterval(timer);};},[refresh]);
  const run=async()=>{
    if(working.current||disabled)return;
    working.current=true;setRunning(true);setRequestError('');
    try{
      let stagnant=0, resume=true;
      // Process every remaining recording through the same durable worker, without waiting for the cron interval.
      while(mounted.current){
        const latest=await refresh();
        if((latest?.status==='complete'&&!(resume&&latest?.skipped>0)&&(latest?.backtrack_cursor||0)>=(latest?.cursor||0))||(latest?.status==='blocked'&&!(resume&&resumable(latest))))break;
        if(leased(latest)){await sleep(3000);continue;}
        // An expired synthesis lease will be reconciled by the server, never re-synthesised blindly.
        const before=(latest?.cursor||0)+(latest?.backtrack_cursor||0)+(latest?.published||0);
        const repairing=(latest?.cursor||0)>=TOTAL&&(latest?.skipped||0)>0;
        let result;
        try{result=await base44.functions.invoke('runGroupedRpBatch',resume?{resume:true}:{});}
        catch(e){
          const recovered=await refresh();
          if(leased(recovered)||((recovered?.cursor||0)+(recovered?.backtrack_cursor||0)+(recovered?.published||0))>before||recovered?.status==='complete'){await sleep(3000);continue;}
          throw e;
        }
        resume=false;
        if(result?.data?.error)throw new Error(result.data.error);
        const after=await refresh();
        if(after?.status==='blocked'){setRequestError(after.reason||'Worker returned blocked without progress.');break;}
        if((after?.status==='complete'&&(after.backtrack_cursor||0)>=after.cursor))break;
        if(result?.data?.busy||leased(after)){await sleep(3000);continue;}
        if(((after?.cursor||0)+(after?.backtrack_cursor||0)+(after?.published||0))>before){stagnant=0;await sleep(1000);continue;}
        // Back off only for actual no-progress responses, e.g. Azure rate limits or timing retries.
        if(repairing){await sleep(15000);continue;}
        if(++stagnant>=6)throw new Error('No progress after six attempts. The saved cursor and paid trials are preserved.');
        await sleep(Math.min(120000,15000*2**(stagnant-1)));
      }
    }catch(e){if(mounted.current)setRequestError((e.response?.data?.error||e.message||'Batch request failed.')+' Progress is checked automatically; do not retry while the worker is active.');}
    finally{working.current=false;if(mounted.current){setRunning(false);refresh().catch(()=>{});}}
  };
  const done=job?.cursor||0, published=job?.published||0, skipped=job?.skipped||0;
  const active=running||leased(job), complete=skipped===0&&job?.status==='complete'&&(job?.backtrack_cursor||0)>=(job?.cursor||0), blocked=job?.status==='blocked';
  const phase=complete?'Finished':done>=TOTAL&&skipped>0&&['complete','blocked'].includes(job?.status)?'Outstanding recordings need alignment review':blocked?'Blocked':active?(job?.status==='ready'?'Processing':job?.status||'Processing'):job?.status==='synthesizing'?'Waiting for worker reconciliation':loaded?'Background schedule active':'Loading…';
  return <section className="audit-progress-card space-y-2" aria-label="Grouped RP regeneration batch">
    <h3 className="text-sm font-semibold">Grouped RP regeneration batch</h3>
    <p className="text-xs tabular-nums" role="status"><b>{formatter.format(done)} / {formatter.format(TOTAL)}</b> recordings processed · {formatter.format(published)} replaced · {formatter.format(skipped)} need review</p>
    <p className="text-xs">Backtrack: {job?.backtrack_cursor||0} / {done} checked · {job?.backtrack_fixed||0} replaced</p>
    <progress className="audit-ipa-progress" max={TOTAL} value={published} aria-label="Grouped RP regeneration progress"/>
    <p className="text-xs text-muted-foreground capitalize">{phase}{job?.ref?' · '+job.ref:''}</p>
    {disabled&&<p role="status" className="text-xs">Batch controls are temporarily disabled while another audit operation is active.</p>}
    {job?.reason&&<p className="text-xs text-muted-foreground">{job.reason}</p>}
    {(error||requestError)&&<p role="alert" className="text-xs text-destructive">{error||requestError}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold bg-primary text-primary-foreground disabled:opacity-50" onClick={run} disabled={!loaded||disabled||active||complete||(blocked&&!resumable(job))}>{running?<Loader2 className="w-4 h-4 animate-spin"/>:<Play className="w-4 h-4"/>}{running?((job?.backtrack_cursor||0)<done?'Checking previous recordings':(done>=TOTAL?'Repairing outstanding recordings':'Regenerating remaining recordings')):complete?'Batch complete':'Backtrack and continue RP batch'}</button>
      <button type="button" className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs" onClick={()=>refresh().catch(()=>{})}><RefreshCw className="w-3.5 h-3.5"/>Refresh</button>
    </div>
    {done>=TOTAL&&skipped>0&&<button type="button" className="rounded border px-3 py-2 text-xs" disabled={disabled||active} onClick={onReview}>Review outstanding RP recordings ({skipped})</button>}
    <p className="text-xs text-muted-foreground">One press checks previously processed recordings for missing RP overrides, then continues the remaining recordings. If you close the page, the background schedule continues from the saved position. Validated recordings replace the reader audio; Conflicting earlier Word Audit marks are reopened on history reload; unrelated marks are retained.</p>
  </section>;
}
