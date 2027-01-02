import {markVerse,markOccurrence,passVerse,passAll,markReviewLater,savedVerseMark} from './wordAudit.js';
import {auditEventTime} from './auditReviewTime.js';

// Append-only events: retries of the same operation and simultaneous browser
// tabs cannot overwrite an older word-wide record with a stale snapshot.
export function applyReviewEvent(marks,event,mutable=false) {
  if(event?.action==='resetListening'&&event.word==='__listening_reset__'){
    const next=mutable?marks:{...marks};
    const reopen=entries=>Object.fromEntries(Object.entries(entries||{}).map(([key,m])=>[key,['pass','fix'].includes(m.result)?{...m,reviewReset:true}:m]));
    for(const [word,mark] of Object.entries(next)){
      next[word]={...mark,allPassed:false,verses:reopen(mark.verses),occurrences:reopen(mark.occurrences)};
    }
    return next;
  }
  // Narrow an earlier automated review batch, without rewriting history or
  // changing previous approvals. Later individual flags still replay normally.
  if(event?.action==='clearLaterBatch'&&event.word==='__pce_later_clear__'){
    const next=mutable?marks:{...marks};
    for(const [word,keys] of Object.entries(event.entries||{})){
      const old=next[word];
      if(!old?.laterReviews||!Array.isArray(keys))continue;
      const laterReviews={...old.laterReviews};
      for(const key of keys)if(typeof key==='string')delete laterReviews[key];
      next[word]={...old,laterReviews};
    }
    return next;
  }
  // One compact append-only event can defer many exact printed occurrences.
  // It never converts, deletes or overwrites an existing pronunciation fix.
  if((event?.action==='nameLaterBatch' && event.word==='__pce_names__')||(event?.action==='heteronymLaterBatch' && event.word==='__pce_heteronyms__')){
    const next=mutable?marks:{...marks};
    for(const [word,keys] of Object.entries(event.entries||{})){
      if(!Array.isArray(keys))continue;
      const old=next[word],laterReviews={...old?.laterReviews},occurrences={...old?.occurrences};
      for(const key of keys){
        if(typeof key!=='string'||!/^([A-Z0-9]+):[0-9]+:(?:[0-9]+|book-full|title|sub|col|end|chapter|h[0-9]+)#[1-9][0-9]*$/.test(key))continue;
        const [ref,n]=key.split('#'), prior=savedVerseMark(old,ref,Number(n));
        if(!laterReviews[key]&&!['pass','fix'].includes(prior?.result))occurrences[key]=prior||{result:'unmarked',ipa:'',label:ref};
        laterReviews[key]=true;
      }
      next[word]={...old,occurrences,laterReviews};
    }
    return next;
  }
  if(event?.action==='rpPublished'){
    const prior=savedVerseMark(marks[event.word],event.verse.ref,event.verse.occurrence);
    if(!prior||!['pass','fix'].includes(prior.result))return marks;
    const norm=v=>String(v||'').trim().replace(/^\/|\/$/g,'').normalize('NFC');
    if(prior.result==='fix'&&norm(prior.ipa)===norm(event.ipa))return marks;
    const next=markOccurrence(marks[event.word],event.verse,'unmarked','',auditEventTime(event));
    if(mutable){marks[event.word]=next;return marks;}
    return {...marks,[event.word]:next};
  }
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

// Yield between batches so large histories do not lock the browser UI.
export async function replayReviewEventsAsync(events,upgrade=event=>[event],progress=()=>{}) {
  let marks={};const seen=new Set();
  const ordered=[...events.filter(e=>e.action==='import'),...events.filter(e=>e.action!=='import').sort((a,b)=>madeAt(a)-madeAt(b))];
  for(let i=0;i<ordered.length;i++){
    const event=ordered[i];
    if(event.id&&!seen.has(event.id)){seen.add(event.id);for(const current of upgrade(event))marks=applyReviewEvent(marks,current,true);}
    if(i%100===0){progress(i,ordered.length);await new Promise(resolve=>setTimeout(resolve,0));}
  }
  return {marks,seen};
}
