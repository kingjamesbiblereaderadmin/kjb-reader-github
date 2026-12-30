import {markVerse,markOccurrence,passVerse,passAll,markReviewLater} from './wordAudit.js';
import {auditEventTime} from './auditReviewTime.js';

// Append-only events: retries of the same operation and simultaneous browser
// tabs cannot overwrite an older word-wide record with a stale snapshot.
export function applyReviewEvent(marks,event,mutable=false) {
  if(!event?.word|| !['verse','occurrence','versePass','all','import','later'].includes(event.action))return marks;
  const prev=marks[event.word];
  let next;
  const time=auditEventTime(event);
  if(event.action==='verse')next=markVerse(prev,event.verse,event.result,event.ipa,time);
  if(event.action==='occurrence')next=markOccurrence(prev,event.verse,event.result,event.ipa,time);
  if(event.action==='versePass')next=passVerse(prev,event.verse,time);
  if(event.action==='all')next=passAll(prev,time);
  if(event.action==='later')next=markReviewLater(prev,event.verse,event.later===true);
  if(event.action==='import'){
    const old=event.mark;
    if(!old)return marks;
    if(!prev)next=old;
    else if(old.verses)next={allPassed:!!(prev.allPassed||old.allPassed),allPassedReview:prev.allPassed?prev.allPassedReview:old.allPassedReview,verses:{...old.verses,...prev.verses},occurrences:{...old.occurrences,...prev.occurrences},...(old.laterReviews||prev.laterReviews?{laterReviews:{...old.laterReviews,...prev.laterReviews}}:{})};
    else next=prev;
  }
  if(mutable){marks[event.word]=next;return marks;}
  return {...marks,[event.word]:next};
}
// Decisions apply in the order they were made, so one that reached the account
// late (queued offline) cannot override a newer decision.
const madeAt=event=>Date.parse(event.reviewedAt||event.accountSavedAt||'')||0;
export function replayReviewEvents(events,upgrade=event=>[event]) {
  let marks={};
  const seen=new Set();
  // Import older browser marks before explicit account events regardless of
  // arrival order. An existing explicit decision always takes precedence.
  const imports=events.filter(e=>e.action==='import');
  const decisions=events.filter(e=>e.action!=='import').sort((a,b)=>madeAt(a)-madeAt(b));
  for(const event of [...imports,...decisions]){
    if(!event.id||seen.has(event.id))continue;
    seen.add(event.id);
    for(const current of upgrade(event))marks=applyReviewEvent(marks,current,true);
  }
  return {marks,seen};
}
