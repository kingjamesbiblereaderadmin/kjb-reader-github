import React,{useMemo,useRef,useState} from 'react';
import useAuditWaveform from '@/hooks/useAuditWaveform';
import {clampTime,draggedBoundary,timelineTime,timingWindow,validBoundary,wordAtTime} from '@/lib/tts/auditWaveform';

const W=1000,H=172,button='audit-button';
export default function AuditWaveform({trial,rows,target,position,duration,busy,onSelect,onChange,onSeek,onPlayWord,onPause}){
  const wave=useAuditWaveform(trial.audio),[zoom,setZoom]=useState(1),[center,setCenter]=useState(0),drag=useRef(null);
  const total=Number.isFinite(duration)&&duration>0?duration:wave.duration;
  const {span,start}=timingWindow(total||1,zoom,center);
  const x=t=>(Number(t)-start)/span*W, row=rows[target], active=wordAtTime(rows,position);
  const visible=t=>validBoundary(t)&&Number(t)>=start&&Number(t)<=start+span;
  const path=useMemo(()=>{
    if(!wave.peaks.length||!wave.duration)return '';
    const from=Math.max(0,Math.floor(start/wave.duration*wave.peaks.length)),to=Math.min(wave.peaks.length,Math.ceil((start+span)/wave.duration*wave.peaks.length));
    let d='';
    const step=Math.max(1,Math.floor((to-from)/600));
    for(let i=from;i<to;i+=step){
      let low=0,high=0;
      for(let j=i;j<Math.min(i+step,to);j++){low=Math.min(low,wave.peaks[j][0]);high=Math.max(high,wave.peaks[j][1]);}
      const px=(i/wave.peaks.length*wave.duration-start)/span*W;
      d+='M'+px.toFixed(1)+' '+(88-high*49).toFixed(1)+'V'+(88-low*49).toFixed(1);
    }
    return d;
  },[wave.peaks,wave.duration,start,span]);
  const seek=e=>{const rect=e.currentTarget.getBoundingClientRect();return clampTime(timelineTime((e.clientX-rect.left)/rect.width,start,span),0,total||0);};
  const handleDown=(e,field)=>{e.stopPropagation();if(busy)return;onPause();drag.current={field,pointer:e.pointerId};e.currentTarget.ownerSVGElement.setPointerCapture(e.pointerId);};
  const move=e=>{if(!drag.current||drag.current.pointer!==e.pointerId)return;const value=draggedBoundary(rows,target,drag.current.field,seek(e),total);if(value!==null)onChange(target,drag.current.field,value);};
  const handleUp=e=>{if(drag.current?.pointer===e.pointerId)drag.current=null;};
  const selectedTime=validBoundary(row?.start)?Number(row.start):position;
  const focusWord=i=>{onSelect(i);const t=rows[i].start;if(validBoundary(t)){onSeek(Number(t));setCenter(Number(t));}};
  const setHere=field=>{const value=draggedBoundary(rows,target,field,position,total);if(value!==null)onChange(target,field,value);};
  return <div className="border rounded-md p-2 space-y-2 bg-muted/20">
    <div className="flex flex-wrap gap-2 items-center justify-between">
      <span className="font-medium text-sm">Audio waveform · {row?.text||'Select a word'}</span>
      <div className="flex items-center gap-2"><label className="text-xs">Zoom <select className="audit-input" value={zoom} onChange={e=>{setCenter(selectedTime);setZoom(Number(e.target.value));}}>{[1,2,4,8,16].map(z=><option key={z} value={z}>{z}×</option>)}</select></label><button className={button} type="button" onClick={()=>setCenter(position)}>Follow cursor</button></div>
    </div>
    {wave.loading&&<p className="text-xs text-muted-foreground">Decoding the retained recording…</p>}
    {wave.error&&<p role="alert" className="text-xs text-destructive">{wave.error}</p>}
    {total>0&&<>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-40 bg-background rounded border select-none" style={{touchAction:'none'}} aria-label="Audio waveform and draggable selected word boundaries" onPointerDown={e=>{if(busy||!total)return;const time=seek(e);onSeek(time);}} onPointerMove={move} onPointerUp={handleUp} onPointerCancel={handleUp} onLostPointerCapture={handleUp}>
        {Array.from({length:11},(_,i)=><g key={i}><line x1={i*100} x2={i*100} y1="18" y2="148" stroke="currentColor" opacity=".12"/><text x={i*100} y="13" textAnchor={i===0?'start':i===10?'end':'middle'} fontSize="15" fill="currentColor">{(start+span*i/10).toFixed(2)}s</text></g>)}
        {rows.map((r,i)=>{if(!validBoundary(r.start)||!validBoundary(r.end)||Number(r.end)<=start||Number(r.start)>=start+span)return null;const left=Math.max(0,x(r.start)),right=Math.min(W,x(r.end));return <g key={i}><rect x={left} y="24" width={Math.max(0,right-left)} height="123" fill={i===target?'#818cf8':i===active?'#22c55e':'#64748b'} opacity={i===target ? .27 : .13}/><line x1={left} x2={left} y1="24" y2="148" stroke="currentColor" opacity=".25"/>{right-left>35&&<text x={(left+right)/2} y="164" fontSize="15" textAnchor="middle" fill="currentColor">{r.text}</text>}</g>;})}
        <line x1="0" x2={W} y1="88" y2="88" stroke="currentColor" opacity=".25"/>
        <path d={path} stroke="#38bdf8" strokeWidth="1.3" fill="none" opacity=".9"/>
        {visible(position)&&<line x1={x(position)} x2={x(position)} y1="20" y2="150" stroke="#facc15" strokeWidth="2" pointerEvents="none"/>}
        {['start','end'].map(field=>visible(row?.[field])&&<g key={field} onPointerDown={e=>handleDown(e,field)} style={{cursor:'ew-resize'}}><rect x={x(row[field])-12} width="24" y="20" height="130" fill="transparent"/><line x1={x(row[field])} x2={x(row[field])} y1="20" y2="149" stroke={field==='start'?'#34d399':'#fb7185'} strokeWidth="3"/><rect x={x(row[field])-9} y="20" width="18" height="19" rx="3" fill={field==='start'?'#34d399':'#fb7185'}/></g>)}
      </svg>
      {zoom>1&&<label className="flex gap-2 items-center text-xs">Scroll timeline <input type="range" className="flex-1" min="0" max={Math.max(0,total-span)} step="0.01" value={start} onChange={e=>setCenter(Number(e.target.value)+span/2)}/></label>}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="font-medium">Selected: {row?.text} · {row?.start||'—'}–{row?.end||'—'}s</span>
        <button type="button" className={button+' audit-action-play'} disabled={busy||!validBoundary(row?.start)||!validBoundary(row?.end)||Number(row.end)<=Number(row.start)} onClick={()=>onPlayWord(target)}>Play selected word</button>
        <button type="button" className={button} disabled={busy} onClick={()=>setHere('start')}>Set start at cursor</button>
        <button type="button" className={button} disabled={busy} onClick={()=>setHere('end')}>Set end at cursor</button>
      </div>
      <p className="text-xs text-muted-foreground">Click the waveform to seek. Drag the green start and pink end handles; yellow is playback. Blank boundaries can be set at the cursor. Listen to confirm; peaks alone cannot identify words.</p>
      <div className="flex flex-wrap gap-1" aria-label="Select a word for alignment">
        {rows.map((r,i)=><button key={i} type="button" disabled={busy} aria-pressed={i===target} onClick={()=>focusWord(i)} className={'px-2 py-1 rounded border text-xs '+(i===target?'border-indigo-400 bg-indigo-500/20 font-semibold':i===active?'border-emerald-400 bg-emerald-500/20':!validBoundary(r.start)||!validBoundary(r.end)?'border-amber-400/70 text-amber-500':'border-border')}>{r.text}</button>)}
      </div>
    </>}
  </div>;
}
