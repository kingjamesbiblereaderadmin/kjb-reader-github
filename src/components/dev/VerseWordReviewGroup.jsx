import React from 'react';
import {displayRef,printedText} from '@/lib/tts/wordAudit';

// One verse review area, with responsive side-by-side editors. Only the
// per-occurrence inputs and marks are repeated; all audio actions are shared.
export default function VerseWordReviewGroup({unit,cards,shared,playback,picker,regeneration,renderEditor}){
  const text=printedText(unit.text);
  const spans=[...new Map(cards.map(c=>{
    const v=c.row.refs[c.index];
    return [v.start+':'+v.end,v];
  })).values()].sort((a,b)=>a.start-b.start);
  let offset=0;
  const highlighted=spans.map(v=>{
    const part=<React.Fragment key={v.start+':'+v.end}>{text.slice(offset,v.start)}<mark className="rounded bg-yellow-200 px-0.5 text-black">{text.slice(v.start,v.end)}</mark></React.Fragment>;
    offset=v.end;
    return part;
  });
  return <section aria-label={displayRef(unit)+' word review'} className={shared?'min-w-0 space-y-3 border-t border-border pt-3':'min-w-0 space-y-3 rounded-xl border border-border p-3'}>
    {!shared&&<>
      <h3 className="text-sm font-semibold text-foreground">{displayRef(unit)}</h3>
      <p className="text-sm text-foreground">{highlighted}{text.slice(offset)}</p>
      {playback}
    </>}
    {picker}
    {cards.length>0?<div className={cards.length>1?'grid grid-cols-1 gap-3 lg:grid-cols-2':'grid grid-cols-1 gap-3'}>{cards.map(renderEditor)}</div>:<p className="text-sm text-muted-foreground">No matching word occurrences remaining in this view.</p>}
    <div className="border-t border-border pt-3">{regeneration}</div>
  </section>;
}
