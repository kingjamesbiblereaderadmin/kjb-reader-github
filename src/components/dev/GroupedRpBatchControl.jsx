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

export default function GroupedRpBatchControl({disabled=false}){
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
      const latest=await refresh();
      if(leased(latest)||['complete','blocked','synthesizing'].includes(latest?.status))return;
      // The existing durable worker resumes its own cursor and lease; never create a second job.
      const result=await base44.functions.invoke('runGroupedRpBatch',{});
      if(result?.data?.error)throw new Error(result.data.error);
    }catch(e){if(mounted.current)setRequestError((e.response?.data?.error||e.message||'Batch request failed.')+' Progress is checked automatically; do not retry while the worker is active.');}
    finally{working.current=false;if(mounted.current){setRunning(false);refresh().catch(()=>{});}}
  };
  const done=job?.cursor||0, published=job?.published||0, skipped=job?.skipped||0;
  const active=running||leased(job), complete=job?.status==='complete', blocked=job?.status==='blocked';
  const phase=complete?'Finished':blocked?'Blocked':active?(job?.status==='ready'?'Processing':job?.status||'Processing'):job?.status==='synthesizing'?'Waiting for worker reconciliation':loaded?'Waiting for next scheduled batch':'Loading…';
  return <section className="audit-progress-card space-y-2" aria-label="Grouped RP regeneration batch">
    <h3 className="text-sm font-semibold">Grouped RP regeneration batch</h3>
    <p className="text-xs tabular-nums" role="status"><b>{formatter.format(done)} / {formatter.format(TOTAL)}</b> recordings processed · {formatter.format(published)} replaced · {formatter.format(skipped)} need review</p>
    <progress className="audit-ipa-progress" max={TOTAL} value={done} aria-label="Grouped RP regeneration progress"/>
    <p className="text-xs text-muted-foreground capitalize">{phase}{job?.ref?' · '+job.ref:''}</p>
    {job?.reason&&<p className="text-xs text-muted-foreground">{job.reason}</p>}
    {(error||requestError)&&<p role="alert" className="text-xs text-destructive">{error||requestError}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold bg-primary text-primary-foreground disabled:opacity-50" onClick={run} disabled={!loaded||disabled||active||complete||blocked||job?.status==='synthesizing'}>{active?<Loader2 className="w-4 h-4 animate-spin"/>:<Play className="w-4 h-4"/>}{active?'Batch running':complete?'Batch complete':'Run next batch now'}</button>
      <button type="button" className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs" onClick={()=>refresh().catch(()=>{})}><RefreshCw className="w-3.5 h-3.5"/>Refresh</button>
    </div>
    <p className="text-xs text-muted-foreground">The existing background schedule continues even if you close this page. Validated recordings replace the reader audio; Word Audit marks are not changed.</p>
  </section>;
}
