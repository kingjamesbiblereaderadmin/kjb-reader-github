import React, {useEffect,useMemo,useState} from 'react';
import {buildWordClock,speakingWordAt} from '@/lib/tts/wordClock';
import {printedText} from '@/lib/tts/wordAudit';
import { Loader2, Square, SkipForward } from 'lucide-react';

export default function RecordedVersePlayer({ player }) {
  const { audioRef, state, rate, stop, changeRate, mediaError, ended, queue, next } = player;
  const text = state.row ? printedText(state.row.text) : '';
  const clock=useMemo(()=>state.timing ? buildWordClock(text,state.timing) : null,[text,state.timing]);
  const [speaking,setSpeaking]=useState(-1);
  useEffect(()=>{
    setSpeaking(-1);
    if(!clock)return;
    let frame;
    const tick=()=>{
      const audio=audioRef.current;
      setSpeaking(audio && !audio.ended ? speakingWordAt(clock,audio.currentTime) : -1);
      frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[clock,audioRef]);
  const parts=useMemo(()=>{
    let offset=0;const result=[];
    for(const match of text.matchAll(/[\p{L}\p{N}]+(?:['’\-][\p{L}\p{N}]+)*/gu)){
      result.push({before:text.slice(offset,match.index),word:match[0]});offset=match.index+match[0].length;
    }
    return {result,tail:text.slice(offset)};
  },[text]);
  return (
    <section className="rounded-xl border border-border bg-secondary/40 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-medium text-sm text-foreground">
            {state.row ? state.row.book + ' ' + state.row.chapter + ':' + state.row.verse : 'Recording player'}
          </h3>
          {queue && <p role="status" className="text-xs text-muted-foreground">{queue.active ? `Verse ${queue.index + 1} of ${queue.total}` : `End of queue (${queue.total} verses)`}</p>}
          {state.recording?.ref && <p className="text-xs text-muted-foreground break-all">Stored clip: {state.recording.ref}</p>}
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-muted-foreground">
            Speed <select value={rate} onChange={e => changeRate(Number(e.target.value))}
              className="rounded border border-border bg-background p-1 text-foreground">
              {[0.5, 0.6, 0.65, 0.75, 0.9, 1, 1.15, 1.3].map(v => <option key={v} value={v}>{v}×</option>)}
            </select>
          </label>
          {queue?.active && queue.index + 1 < queue.total && <button type="button" onClick={next}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm"><SkipForward className="w-3.5 h-3.5" /> Next</button>}
          <button type="button" onClick={stop} disabled={state.phase === 'idle'}
            className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-40">
            <Square className="w-3.5 h-3.5" /> Stop
          </button>
        </div>
      </div>
      {state.row && <p className="font-serif text-base leading-relaxed text-foreground">{parts.result.map((part,i)=><React.Fragment key={i}>{part.before}<span className={clock&&speaking===i?'rounded bg-yellow-200 text-black':''}>{part.word}</span></React.Fragment>)}{parts.tail}</p>}
      {state.row && <p className="text-xs text-muted-foreground">{clock?'Measured word highlighting · listen and check synchronisation':state.timing?'Word timestamps could not be matched reliably to the printed text.':'Word timestamps not available yet.'}</p>}
      {state.phase === 'loading' && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="w-4 h-4 animate-spin" /> {state.trial ? 'Generating and measuring trial…' : 'Finding saved MP3…'}</p>}
      <audio ref={audioRef} controls preload="none" onError={mediaError} onEnded={ended} className="block w-full max-w-full"
        aria-label="Recorded Bible verse audio" />
      {state.message && <p role="status" className="text-sm text-muted-foreground">{state.message}</p>}
      {state.trial && <p className="text-xs text-muted-foreground">Pronunciation trial · Azure Ryan Dragon HD</p>}
      {state.phase === 'ready' && state.recording && <a href={state.recording.url} target="_blank" rel="noreferrer"
        className="text-xs text-primary underline break-words">Open the stored MP3</a>}
    </section>
  );
}
