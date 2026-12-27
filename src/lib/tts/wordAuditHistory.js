import {displayRef,reviewCounts,verseMark,occurrenceKey} from './wordAudit.js';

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
export function savedReviewRows(words,marks,query='',filter='all'){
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
      if(!wordMatch&&!normalize(displayRef(verse)).includes(q)&&!normalize(verse.ref).includes(q)&&!normalize(decision.ipa).includes(q))continue;
      refs.push({...verse,decision});
    }
    if(refs.length)rows.push({...row,counts,refs});
  }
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
