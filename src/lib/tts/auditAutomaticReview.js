import {savedVerseMark,isReviewLater,occurrenceKey} from './wordAudit.js';
import {auditOverrideIndicator} from './auditOverrideIndicator.js';

// Supplement the selected/search cards with exact printed occurrences that
// have noteworthy saved state. This is UI-only; no review event is created.
export function automaticAuditReviewCards(cards,candidates,marks,evidence,trialCorrections=[],draftModes={}){
  const present=new Set(cards.map(({row,index})=>row.word+'|'+occurrenceKey(row.refs[index])));
  const extra=[];
  for(const card of candidates){
    if(present.has(card.key))continue;
    const {row,index}=card,v=row.refs[index];
    const decision=savedVerseMark(marks[row.word],v.ref,v.occurrence);
    const later=isReviewLater(marks[row.word],v.ref,v.occurrence);
    const override=auditOverrideIndicator(row.word,v.occurrence,decision,evidence,trialCorrections);
    const entered=Object.hasOwn(draftModes,card.key);
    if(!later&&!override&&decision?.result!=='fix'&&!entered)continue;
    present.add(card.key);
    extra.push({...card,extra:true,automatic:true});
  }
  return [...cards,...extra];
}
