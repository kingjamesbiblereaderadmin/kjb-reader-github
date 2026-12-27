import {markVerse,passAll} from './wordAudit.js';

// Append-only events: retries of the same operation and simultaneous browser
// tabs cannot overwrite an older word-wide record with a stale snapshot.
export function applyReviewEvent(marks,event,mutable=false) {
  if(!event?.word|| !['verse','all','import'].includes(event.action))return marks;
  const prev=marks[event.word];
  let next;
  if(event.action==='verse')next=markVerse(prev,event.verse,event.result,event.ipa);
  if(event.action==='all')next=passAll(prev);
  if(event.action==='import'){
    const old=event.mark;
    if(!old)return marks;
    if(!prev)next=old;
    else if(old.verses)next={allPassed:!!(prev.allPassed||old.allPassed),verses:{...old.verses,...prev.verses}};
    else next=prev;
  }
  if(mutable){marks[event.word]=next;return marks;}
  return {...marks,[event.word]:next};
}
export function replayReviewEvents(events) {
  let marks={};
  const seen=new Set();
  // Import older browser marks before explicit account events regardless of
  // arrival order. An existing explicit decision always takes precedence.
  for(const event of [...events.filter(e=>e.action==='import'),...events.filter(e=>e.action!=='import')]){
    if(!event.id||seen.has(event.id))continue;
    seen.add(event.id);
    marks=applyReviewEvent(marks,event,true);
  }
  return {marks,seen};
}
