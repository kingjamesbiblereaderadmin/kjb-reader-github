import {wordClockTokens,buildWordClock} from './wordClock.js';
import {printedText,printedWordRoot,wordTokens,verseMark,reviewCounts,compareAuditUnits} from './wordAudit.js';
import {alignPhonemeTokens} from './phonemeDecode.js';

export const AUDIT_SECTIONS=[['all','All sections'],['notes','All headings and notes'],['verse','Bible verses'],['title','Testament title pages'],['book-full','Full book names'],['chapter','Chapter announcements'],['sub','Subscripts / superscriptions'],['stanza','Stanza headings'],['col','Colophons'],['end','End notes']];
export function auditSection(ref){
  const part=String(ref).split(':')[2];
  return /^\d+$/.test(part)?'verse':/^h\d+$/.test(part)?'stanza':part;
}
export function collectAuditUnits(words,books){
  const byRef=new Map();
  for(const w of words)for(const r of w.refs)if(!byRef.has(r.ref)) {
    const {ref,label,book,chapter,verse,text}=r;
    byRef.set(ref,{ref,label,book,chapter,verse,text});
  }
  return [...byRef.values()].sort(compareAuditUnits(books));
}
export function matchesAuditReference(unit,query,books){
  if(!query.trim())return true;
  const ref=unit.ref.toLowerCase(),book=books.find(b=>b.abbr===unit.ref.split(':')[0]);
  return query.toLowerCase().split(/[,;]+/).map(s=>s.trim()).filter(Boolean).some(s=>{
    if(ref===s)return true;
    const m=s.match(/^(.+?)(?:\s+(\d+)(?::(\d+)(?:\s*[-–]\s*(\d+))?)?)?$/);
    if(!m)return false;
    const [,name,ch,first,last]=m;
    return [unit.book,book?.abbr,book?.apiName,book?.name].some(n=>String(n).toLowerCase()===name)&&(!ch||Number(ch)===unit.chapter)&&(!first||(unit.verse>=Number(first)&&unit.verse<=Number(last||first)));
  });
}
// Only display detected sounds for independently measured word intervals.
// Merged groups share a measured span; never attribute their sounds to one word.
export function alignedVerseIpa(text,timing,tokens,duration){
  const plain=printedText(text), words=wordClockTokens(plain);
  const clock=buildWordClock(plain,timing);
  const attributed=clock?alignPhonemeTokens(clock,tokens,duration):new Map();
  return words.map((m,i)=>{
    if(!clock||clock.groups?.[i]||!Number.isFinite(clock.starts?.[i])||clock[i]<=clock.starts[i]||clock[i]>duration+0.15)return {word:m[0],offset:m.index,endOffset:m.index+m[0].length,ipa:null};
    const start=clock.starts[i],end=Math.min(duration,clock[i]);
    const estimate=attributed.get(i);
    return {word:m[0],offset:m.index,endOffset:m.index+m[0].length,start,end,ipa:estimate?.tokens.map(t=>t.token).join('').replace(/\s+/g,'')||null,uncertain:!!estimate?.uncertain,boundaryAdjusted:!!estimate?.boundaryAdjusted};
  });
}

// A single status predicate for search dropdowns, occurrence navigation and
// reading-order pages. Preserve the inventory's word-level Fully passed /
// Partly reviewed semantics while filtering unreviewed and Fix occurrences.
export function createAuditReviewMatcher(marks={},counts=new Map(),show='all',readingOrder=true){
  const tallies=new Map();
  const tallyFor=row=>{
    if(!tallies.has(row.word))tallies.set(row.word,counts.get(row.word)||reviewCounts(row,marks[row.word]));
    return tallies.get(row.word);
  };
  return (row,v)=>{
    if(show==='all')return true;
    const decision=verseMark(marks[row.word],v.ref,v.occurrence)?.result;
    if(show==='later')return !!verseMark(marks[row.word],v.ref,v.occurrence)?.later;
    if(show==='attention')return !!verseMark(marks[row.word],v.ref,v.occurrence)?.later|| (decision!=='pass'&&decision!=='fix');
    if(show==='unmarked')return decision!=='pass'&&decision!=='fix';
    if(show==='fix')return decision==='fix';
    if(show==='passed')return readingOrder?decision==='pass':tallyFor(row).passed===row.count;
    if(show==='partial'){const tally=tallyFor(row);return tally.remaining>0&&tally.passed+tally.fixes>0;}
    return true;
  };
}
// All requested words must have at least one eligible printed occurrence in
// the SAME unit. A reviewed Joshua cannot leave a God-only result in a
// Joshua, God search under Not fully reviewed. The empty/single-word scope
// keeps the existing per-occurrence and category behavior.
export function auditReviewRefs(rows,scope,matches,terms=[],exact=true){
  if(scope===null)return null;
  if(!scope.size)return new Set();
  if(terms.length>1){
    let eligible=new Set(scope);
    for(const term of terms){
      const found=new Set();
      for(const row of rows){
        if(!matchesAuditWord(row,[term],exact))continue;
        for(const v of row.refs)if(eligible.has(v.ref)&&matches(row,v))found.add(v.ref);
      }
      eligible=found;
      if(!eligible.size)break;
    }
    return eligible;
  }
  const refs=new Set();
  for(const row of rows)for(const v of row.refs){
    if(scope.has(v.ref)&&!refs.has(v.ref)&&matches(row,v))refs.add(v.ref);
  }
  return refs;
}

// Paginate individual printed occurrences, not a list of unique word types.
// A repeated word must appear at every printed position in reading-order
// mode. Only materialize the current page even for a full-Bible selection.
export function readingAuditPage(rows,units,{refs=null,marks={},counts=new Map(),show='all',page=0,pageSize=20,keepUnitsTogether=false,reviewReadingOrder=true,matchOccurrence=()=>true}={}){
  const byWord=new Map(rows.map(w=>[w.word,w]));
  const matchesReview=createAuditReviewMatcher(marks,counts,show,reviewReadingOrder);
  let total=0,unitPage=0,unitPageSize=0;
  const visible=[];
  const first=page*pageSize,last=first+pageSize;
  for(const unit of units){
    if(refs&&!refs.has(unit.ref))continue;
    const seen=new Map(),unitMatches=[];
    for(const token of wordTokens(unit.text)){
      const n=(seen.get(token.word)||0)+1;seen.set(token.word,n);
      const row=byWord.get(token.word);
      if(!row)continue;
      if(!matchOccurrence(row,{...unit,occurrence:n,start:token.start,end:token.end})||!matchesReview(row,{ref:unit.ref,occurrence:n}))continue;
      if(keepUnitsTogether)unitMatches.push({row,n,start:token.start});
      else if(total>=first&&total<last){
        const index=row.refs.findIndex(v=>v.ref===unit.ref&&v.occurrence===n&&v.start===token.start);
        if(index>=0)visible.push({row,index,key:unit.ref+'|'+row.word+'#'+n});
      }
      total++;
    }
    if(keepUnitsTogether&&unitMatches.length){
      if(unitPageSize&&unitPageSize+unitMatches.length>pageSize){unitPage++;unitPageSize=0;}
      if(unitPage===page)for(const {row,n,start} of unitMatches){
        const index=row.refs.findIndex(v=>v.ref===unit.ref&&v.occurrence===n&&v.start===start);
        if(index>=0)visible.push({row,index,key:unit.ref+'|'+row.word+'#'+n});
      }
      unitPageSize+=unitMatches.length;
    }
  }
  const pageCount=keepUnitsTogether?unitPage+1:Math.max(1,Math.ceil(total/pageSize));
  if(page>=pageCount)return readingAuditPage(rows,units,{refs,marks,counts,show,page:pageCount-1,pageSize,keepUnitsTogether,reviewReadingOrder,matchOccurrence});
  return {total,visible,page,pageCount};
}

export function matchesAuditSection(ref,section){
  return section==='all'||(section==='notes'?auditSection(ref)!=='verse':auditSection(ref)===section);
}
const smallNumbers='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ');
const tens=['','','twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'];
function sayChapterNumber(n){
  if(n<20)return smallNumbers[n];
  if(n<100)return tens[Math.floor(n/10)]+(n%10?' '+smallNumbers[n%10]:'');
  if(n<1000)return smallNumbers[Math.floor(n/100)]+' hundred'+(n%100?' and '+sayChapterNumber(n%100):'');
  return String(n);
}
const searchPhrase=value=>String(value||'').toLowerCase().replace(/[\u2018\u2019\u02bc]/g,"'").replace(/æ/g,'ae').replace(/[^a-z0-9'-]+/g,' ').replace(/-+/g,' ').replace(/\s+/g,' ').trim();
const includesPhrase=(value,query)=>(' '+searchPhrase(value)+' ').includes(' '+searchPhrase(query)+' ');
export function sectionTextMatches(unit,query){
  if(!query.trim())return true;
  if(!searchPhrase(query))return false;
  if(includesPhrase(printedText(unit.text),query)||includesPhrase(unit.label,query))return true;
  return auditSection(unit.ref)==='chapter'&&includesPhrase('Chapter '+sayChapterNumber(unit.chapter),query);
}
// Never rearrange Scripture by relevance; phrase matching narrows the
// candidate set instead. All views retain the canonical spoken order.
export function matchesAuditPhrase(unit,query){
  return !!searchPhrase(query)&&includesPhrase(printedText(unit.text),query);
}
export function orderedAuditMatches(units,refs){
  return refs?units.filter(u=>refs.has(u.ref)):[];
}


// Word identity is based on the same normalization as the printed inventory.
// Do not use category normalization (which removes dashes and possessives).
export function auditWordSearchTerms(query){
  return [...new Set(printedWordRoot(String(query||'').trim()).split(/[\s,;]+/).filter(Boolean))];
}
export function matchesAuditWord(row,terms,exact=true){
  return !terms.length||terms.some(term=>exact?row.word===term:row.word.includes(term));
}
// A reference/section constraint must intersect the word search, including
// a single exact term. A word search finds every matching spoken unit;
// an empty search retains the ordinary per-word inventory browser.
export function auditWordSearchRefs(rows,terms,exact=true,scope=null){
  if(!terms.length)return scope;
  let refs=scope===null?null:new Set(scope);
  for(const term of terms){
    const found=new Set(rows.filter(row=>matchesAuditWord(row,[term],exact)).flatMap(row=>row.refs.map(v=>v.ref)));
    refs=refs===null?found:new Set([...refs].filter(ref=>found.has(ref)));
    if(!refs.size)break;
  }
  return refs;
}

// Default to all matching units when there are multiple. An explicitly
// selected unit still retains its existing single-verse review workflow.
export function selectedAuditUnit(units,pickedRef){
  if(pickedRef==='all')return null;
  return units.find(unit=>unit.ref===pickedRef)||(units.length===1?units[0]:null);
}

// The original canonical order breaks ties. Count printed words, not
// characters or matching words, so search/category filters cannot change rank.
export function longestAuditUnits(units){
  return units.map((unit,index)=>({unit,index,length:wordTokens(unit.text).length}))
    .sort((a,b)=>b.length-a.length||a.index-b.index).map(item=>item.unit);
}

// Report each searched term under the same category, unit and status filters
// as the review cards. Missing terms are represented as zero, never as
// unrelated results or already-reviewed filler.
export function auditSearchTermCounts(rows,terms,exact,scope,matches){
  return terms.map(term=>{
    let count=0;
    for(const row of rows){
      if(!matchesAuditWord(row,[term],exact))continue;
      for(const v of row.refs)if((!scope||scope.has(v.ref))&&matches(row,v))count++;
    }
    return {term,count};
  });
}

// The results heading counts the complete filtered search, independently
// of pagination or an explicitly selected verse. Count repeated printed
// occurrences separately and deduplicate recording references across words.
export function auditFilteredTotals(rows,scope,matches){
  let words=0,occurrences=0;
  const recordings=new Set();
  for(const row of rows){
    let found=false;
    for(const v of row.refs){
      if((scope&&!scope.has(v.ref))||!matches(row,v))continue;
      found=true;occurrences++;recordings.add(v.ref);
    }
    if(found)words++;
  }
  return {words,occurrences,recordings:recordings.size};
}


// Show actual reductions, not a generic list of filters to try. Evaluate the
// active filters in the same order as the search. Also surface later filters
// that independently block every original match when an earlier one hit zero.
export function diagnoseAuditFilters(initial,stages){
  let scope=new Set(initial);
  const reductions=[];
  for(const {label,apply} of stages){
    const before=scope.size;
    if(before){
      scope=apply(scope);
      if(scope.size<before)reductions.push({label,before,after:scope.size});
    }else if(initial.size&&!apply(new Set(initial)).size){
      reductions.push({label,before:initial.size,after:0,independent:true});
    }
  }
  return {initial:initial.size,remaining:scope.size,reductions};
}
