import React, {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {buildWordClock,wordClockTokens} from '@/lib/tts/wordClock';
import watchWordHighlight from '@/lib/tts/watchWordHighlight';
import {printedText,displayRef,auditDisplayText,auditNotePilcrow} from '@/lib/tts/wordAudit';
import { Loader2, Square, SkipForward } from 'lucide-react';
import AuditIpaWord from './AuditIpaWord';
import AuditPilcrows from './AuditPilcrows';

export default function RecordedVersePlayer({ player, selectedRow, reviewSelection, ipaPreview, reviewActions, inline=false, children }) {
  const { audioRef, state, rate, stop, changeRate, mediaError, ended, queue, next } = player;
  const [elapsed,setElapsed]=useState(0);
  useEffect(()=>{
    setElapsed(0);
    if(state.phase!=='loading'||!state.trial||!state.startedAt)return;
    const update=()=>setElapsed(Math.max(0,Math.floor((Date.now()-state.startedAt)/1000)));
    update();const timer=setInterval(update,1000);return()=>clearInterval(timer);
  },[state.phase,state.trial,state.startedAt]);
  const row=selectedRow||state.row;
  const isCurrent=!!state.row&&state.row.ref===row?.ref;
  const text = row ? printedText(row.text) : '';
  const displayText=row?auditDisplayText(row.text):'';
  const clock=useMemo(()=>isCurrent&&state.timing ? buildWordClock(text,state.timing) : null,[text,state.timing,isCurrent]);
  const verseTextRef=useRef(null);
  useLayoutEffect(()=>{
    const audio=audioRef.current;
    const words=verseTextRef.current?.querySelectorAll('[data-audit-word]');
    if(!audio||!clock||!words?.length)return;
    return watchWordHighlight(audio,clock,index=>{
      for(const node of verseTextRef.current?.querySelectorAll('[data-audit-word][data-current-word]')||[])node.removeAttribute('data-current-word');
      if(index>=0){
        const [first,last]=clock.groups?.[index]||[index,index];
        for(let word=first;word<=last;word++)words[word]?.setAttribute('data-current-word','');
      }
    });
  },[clock,audioRef,text]);
  const parts=useMemo(()=>{
    let offset=0;const result=[];
    for(const match of wordClockTokens(text)){
      result.push({before:displayText.slice(offset,match.index),word:match[0],start:match.index,end:match.index+match[0].length});offset=match.index+match[0].length;
    }
    return {result,tail:displayText.slice(offset)};
  },[text,displayText]);
  const options=reviewSelection?.ref===row?.ref?reviewSelection:null;
  const bySpan=useMemo(()=>new Map((options?.candidates||[]).map(c=>{
    const v=c.row.refs[c.index];return [v.start+':'+v.end,c];
  })),[options?.candidates]);
  const verseDisplay=row && <p ref={verseTextRef} className={inline?"audit-verse-text":"font-serif text-base leading-relaxed text-foreground"}>{auditNotePilcrow(row,displayText)&&<AuditPilcrows text="¶" annotated={inline&&!!ipaPreview}/>}{parts.result.map((part,i)=>{
        const candidate=bySpan.get(part.start+':'+part.end),chosen=candidate&&options?.existingKeys.has(candidate.key);
        const word=<span data-audit-word={i} className={'data-[current-word]:rounded data-[current-word]:bg-yellow-200 data-[current-word]:text-black'+(chosen?' rounded bg-primary/15':'')}>{candidate&&!chosen?<button type="button" className="inline cursor-pointer rounded-sm underline decoration-dotted underline-offset-2 hover:bg-muted focus-visible:ring-2 focus-visible:ring-primary" title={'Add '+candidate.label+' to review'} aria-label={'Add '+candidate.label+' to review'} onClick={()=>options.onAdd(candidate)}>{part.word}</button>:part.word}</span>;
        return <React.Fragment key={i}><AuditPilcrows text={part.before} annotated={inline&&!!ipaPreview}/>{inline&&ipaPreview?<AuditIpaWord reading={ipaPreview.get(part.start+':'+part.end)}>{word}</AuditIpaWord>:word}</React.Fragment>;
      })}<AuditPilcrows text={parts.tail} annotated={inline&&!!ipaPreview}/></p>;
  const transportControls=<div className="flex items-center gap-2">
          <label className="text-xs text-muted-foreground">
            Speed <select value={rate} onChange={e => changeRate(Number(e.target.value))}
              className="rounded border border-border bg-background p-1 text-foreground">
              {[0.5, 0.6, 0.65, 0.75, 0.9, 1, 1.15, 1.3].map(v => <option key={v} value={v}>{v}×</option>)}
            </select>
          </label>
          {queue?.active && !queue.reviewGate && queue.index + 1 < queue.total && <button type="button" onClick={next}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm"><SkipForward className="w-3.5 h-3.5" /> Next</button>}
          <button type="button" onClick={stop} disabled={state.phase === 'idle'}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-40">
            <Square className="w-3.5 h-3.5" /> Stop
          </button>
        </div>;
  return (
    <section className={inline?"min-w-0 space-y-2":"rounded-xl border border-border bg-secondary/40 p-4 space-y-3"}>
      {inline&&verseDisplay}
      {inline&&reviewActions}
      <div className={inline?"audit-player-panel":"space-y-2"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className={inline?"audit-player-title":"font-medium text-sm text-foreground"}>
            {inline?(state.trial?'Trial recording':state.playbackKind==='original'?'Original saved recording':state.playbackKind==='published'?'Updated reader recording':'Saved reader recording'):(row ? displayRef(row) : 'Recording player')}
          </h3>
          {inline&&state.playbackKind==='original'&&<p className="text-xs text-muted-foreground">Playing the existing reader take for comparison, not the trial.</p>}
          {queue && <p role="status" className="text-xs text-muted-foreground">{queue.active ? `Verse ${queue.index + 1} of ${queue.total}${queue.awaitingReview?' · awaiting review':''}` : `End of queue (${queue.total} verses)`}</p>}
          {!inline&&state.recording?.ref && <p className="text-xs text-muted-foreground break-all">Stored clip: {state.recording.ref}</p>}
        </div>
        {!inline&&transportControls}
      </div>
      {!inline&&verseDisplay}
      {isCurrent && <p className="text-xs text-muted-foreground">{clock?(state.timing?.alignment_source==='manual_review'?'Manually checked word highlighting':state.timing?.alignment_source==='azure_reference'?'Reference-aligned word highlighting':clock.groups?.some(Boolean)?(inline?'Measured word highlighting':'Measured highlighting · numbers or compounds recognised together share one measured span'):(inline?'Measured word highlighting':'Measured word highlighting · listen and check synchronisation')):state.timing?'Word timestamps could not be matched reliably to the printed text.':'Word timestamps not available yet.'}</p>}
      {state.phase === 'loading' && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="w-4 h-4 animate-spin" /> {state.trial ? (state.stage||'Preparing trial…')+' ('+elapsed+'s)' : 'Finding saved MP3…'}</p>}
      <audio ref={audioRef} data-audit-audio-key={state.row?[state.row.ref,state.row.auditWord||'',state.row.occurrence||''].join('|'):undefined} controls preload="none" onError={mediaError} onEnded={ended} className="block w-full max-w-full"
        aria-label="Recorded Bible verse audio" />
      {inline&&transportControls}
      {children}
      {state.message && <p role="status" className="text-sm text-muted-foreground">{state.message}</p>}
      {state.trial && !inline&&<p className="text-xs text-muted-foreground">Pronunciation trial · Azure Ryan Dragon HD</p>}
      {state.phase === 'ready' && state.recording && !inline&&<a href={state.recording.url} target="_blank" rel="noreferrer"
        className="text-xs text-primary underline break-words">Open the stored MP3</a>}
      {inline&&state.phase==='ready'&&state.recording&&<details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Recording details</summary><a href={state.recording.url} target="_blank" rel="noreferrer" className="text-primary underline break-words">Open stored MP3</a> · {state.recording.ref}</details>}
      </div>
    </section>
  );
}
