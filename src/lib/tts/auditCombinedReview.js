import {occurrenceKey} from './wordAudit.js';

// Only include explicitly edited occurrences currently in the same review
// group, including temporary cards. Saved-but-unedited readings are supplied
// by the backend's canonical override map rather than resent as drafts.
export function combinedReviewCorrections(cards,ref,drafts,respells,modes,preferred=null){
  const corrections=new Map();
  for(const card of cards){
    const v=card.row.refs[card.index];
    if(v?.ref!==ref)continue;
    const word=card.row.word,key=word+'|'+occurrenceKey(v),mode=modes[key];
    const item={word,occurrence:v.occurrence};
    if(mode==='original')item.original=true;
    else if(mode==='ipa'&&drafts[key]?.trim())item.ipa=drafts[key].trim();
    else if(mode==='direct'&&respells[key]?.trim())item.directRespell=respells[key];
    else if(mode==='convert'&&respells[key]?.trim())item.respell=respells[key];
    else continue;
    corrections.set(word+'#'+v.occurrence,item);
  }
  if(preferred)corrections.set(preferred.word+'#'+preferred.occurrence,preferred);
  return [...corrections.values()].sort((a,b)=>a.word.localeCompare(b.word)||a.occurrence-b.occurrence);
}
export const combinedRequest=corrections=>corrections.length?{corrections}:{regenerate:true};
export const changedVerse=(previous,next)=>!!previous&&!!next&&previous!==next;
