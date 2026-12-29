import {displayRef,reviewCounts,verseMark,occurrenceKey} from './wordAudit.js';
import {reviewTimeValue} from './auditReviewTime.js';

// Count every printed occurrence, including contextual fixes.
export function auditProgress(words, marks) {
  const result={words:words.length,complete:0,partial:0,untouched:0,occurrences:0,passed:0,fixes:0,remaining:0};
  for(const row of words){
    const count=reviewCounts(row,marks[row.word]), reviewed=count.passed+count.fixes;
    result.occurrences+=row.count;
    result.passed+=count.passed;
    result.fixes+=count.fixes;
    result.remaining+=count.remaining;
    if(reviewed && !count.remaining)result.complete++;
    else if(reviewed)result.partial++;
    else result.untouched++;
  }
  return result;
}

const normalize=value=>String(value||'').toLowerCase().trim().replace(/\s+/g,' ');
export const reviewMethod=decision=>decision?.result==='pass'?'pass':!decision?.ipa?'unspecified':decision.ipa==='original:'?'original':decision.ipa.startsWith('direct:')?'respell':'ipa';

// Date inputs use local calendar days, inclusive of the entire end date.
// Unknown dates always remain visible unless a date/availability filter is set.
const localDay=(value,next=false)=>{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value||''))return null;
  const [year,month,day]=value.split('-').map(Number);
  const date=new Date(year,month-1,day+(next?1:0));
  return date.getTime();
};
export function matchesReviewHistory(decision,{method='all',dateStatus='all',from='',to=''}={}){
  if(method!=='all'&&reviewMethod(decision)!==method)return false;
  const time=reviewTimeValue(decision);
  if(dateStatus==='known'&&time===null||dateStatus==='unknown'&&time!==null)return false;
  if(dateStatus==='review'&&(time===null||decision.timeSource!=='review'))return false;
  if(dateStatus==='account'&&(time===null||decision.timeSource!=='account'))return false;
  const start=localDay(from),end=localDay(to,true);
  if(start!==null&&(time===null||time<start))return false;
  if(end!==null&&(time===null||time>=end))return false;
  return true;
}
const compareTime=(a,b,ascending=false)=>{
  if(a===null)return b===null?0:1;
  if(b===null)return -1;
  return ascending?a-b:b-a;
};
function dateForSort(decision,sort){
  return sort.startsWith('fix-')&&decision.result!=='fix'?null:reviewTimeValue(decision);
}
function matchingTimes(refs,result=null){
  let latest=null,oldest=null;
  for(const ref of refs){
    if(result&&ref.decision.result!==result)continue;
    const time=reviewTimeValue(ref.decision);
    if(time===null)continue;
    if(!latest||time>latest.time)latest={time,decision:ref.decision};
    if(!oldest||time<oldest.time)oldest={time,decision:ref.decision};
  }
  return {latest,oldest};
}
const timeSort=sort=>['recent','oldest','fix-recent','fix-oldest'].includes(sort);
export function sortReviewOccurrences(rows,sort='recent'){
  const refs=[...rows];
  if(timeSort(sort))refs.sort((a,b)=>compareTime(dateForSort(a.decision,sort),dateForSort(b.decision,sort),sort.endsWith('oldest')));
  else if(sort==='az'||sort==='za')refs.sort((a,b)=>(a.word||'').localeCompare(b.word||'')*(sort==='za'?-1:1));
  return refs;
}
export function savedReviewRows(words,marks,query='',filter='all',options={}){
  const {sort='az'}=options;
  const q=normalize(query);
  const rows=[];
  for(const row of words){
    const mark=marks[row.word];
    if(!mark)continue;
    const counts=reviewCounts(row,mark);
    if(!counts.passed&&!counts.fixes)continue;
    const wordMatch=!q||normalize(row.word).includes(q);
    const refs=[];
    for(const verse of row.refs){
      const decision=verseMark(mark,verse.ref,verse.occurrence);
      if(!['pass','fix'].includes(decision?.result))continue;
      if(filter!=='all'&&decision.result!==filter)continue;
      if(!matchesReviewHistory(decision,options))continue;
      if(!wordMatch&&!normalize(displayRef(verse)).includes(q)&&!normalize(verse.ref).includes(q)&&!normalize(decision.ipa).includes(q))continue;
      refs.push({...verse,decision});
    }
    if(refs.length)rows.push({...row,counts,refs:sortReviewOccurrences(refs,sort),reviewTimes:matchingTimes(refs),fixTimes:matchingTimes(refs,'fix'),passTimes:matchingTimes(refs,'pass')});
  }
  if(timeSort(sort)){
    const direction=sort.endsWith('oldest')?'oldest':'latest';
    const field=sort.startsWith('fix-')?'fixTimes':'reviewTimes';
    rows.sort((a,b)=>compareTime(a[field][direction]?.time??null,b[field][direction]?.time??null,direction==='oldest')||a.word.localeCompare(b.word));
  }else if(sort==='count-desc')rows.sort((a,b)=>b.refs.length-a.refs.length||a.word.localeCompare(b.word));
  else if(sort==='count-asc')rows.sort((a,b)=>a.refs.length-b.refs.length||a.word.localeCompare(b.word));
  else if(sort==='za')rows.sort((a,b)=>b.word.localeCompare(a.word));
  else rows.sort((a,b)=>a.word.localeCompare(b.word));
  return rows;
}

// Keep historical references visible even if they no longer match the current
// inventory; they must not inflate the coverage denominator or numerator.
export function unmatchedReviewRows(words,marks){
  const lookup=new Map(words.map(row=>[row.word,row]));
  const result=[];
  for(const [word,mark] of Object.entries(marks)){
    if(!mark)continue;
    const row=lookup.get(word);
    const refs=new Set(row?.refs.map(v=>v.ref)||[]);
    const occurrences=new Set(row?.refs.map(occurrenceKey)||[]);
    if(!mark.verses&&['pass','fix'].includes(mark.result))result.push({word,ref:mark.ref||'Unknown reference',decision:mark});
    for(const [ref,decision] of Object.entries(mark.occurrences||{})){
      if(!occurrences.has(ref)&&['pass','fix'].includes(decision?.result))result.push({word,ref:decision.label||ref,decision});
    }
    for(const [ref,decision] of Object.entries(mark.verses||{})){
      if(!refs.has(ref)&&['pass','fix'].includes(decision?.result))result.push({word,ref:decision.label||ref,decision});
    }
  }
  return result;
}
