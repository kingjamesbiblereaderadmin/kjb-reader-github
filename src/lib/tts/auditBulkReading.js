import {verseMark} from './wordAudit.js';

// Exact canonical occurrence inventory, independent of all UI filters.
// Already-published matching fixes need not be purchased a second time.
export function bulkReadingPlan(row,marks,reading){
  if(!row||!reading||row.word!==reading.word||!['ipa','direct'].includes(reading.mode))return null;
  const value=String(reading.value??'');
  const normalized=reading.mode==='ipa'?value.trim().replace(/^\/([^/]+)\/$/,'$1').replace(/^\[([^\]]+)\]$/,'$1').trim().normalize('NFC'):value;
  if(reading.mode==='ipa'?!/^[a-zæðøɐ-ʯʰ-˿̀-ͯβθχ. ]{1,120}$/u.test(normalized):!normalized.trim()||!/^[A-Za-z0-9 '‘’ʼ‐-―-]{1,120}$/u.test(normalized))return null;
  const expected=reading.mode==='ipa'?normalized:'direct:'+normalized;
  const byRef=new Map(),events=[];
  let done=0,previouslyReviewed=0,conflictingFixes=0;
  for(const v of row.refs){
    const decision=verseMark(marks[row.word],v.ref,v.occurrence);
    if(!byRef.has(v.ref))byRef.set(v.ref,{ref:v.ref,targets:[],total:0});
    const group=byRef.get(v.ref);group.total++;
    if(decision?.result==='fix'&&decision.ipa===expected){done++;continue;}
    group.targets.push(v);
    if(['pass','fix'].includes(decision?.result))previouslyReviewed++;
    if(decision?.result==='fix')conflictingFixes++;
    // Reopen as deferred, keeping the previous saved reading/audio recoverable.
    if(!decision?.later)events.push({word:row.word,action:'later',payload:{verse:{ref:v.ref,label:v.label,book:v.book,chapter:v.chapter,verse:v.verse,occurrence:v.occurrence,occurrenceCount:v.occurrenceCount},later:true}});
  }
  return {reading:{word:row.word,mode:reading.mode,value:normalized},total:row.refs.length,done,previouslyReviewed,conflictingFixes,recordings:byRef.size,remaining:[...byRef.values()].filter(g=>g.targets.length),events};
}
