// Every printed word token, including one-letter words and repeats in a verse.
import { verseAudioRef } from './recordedVerseLookup.js';

export const occurrenceKey=(row)=>row.ref+'#'+(row.occurrence||1);
export const displayRef = row => row.label || row.book + ' ' + row.chapter + ':' + row.verse;
export const occurrenceLabel=row=>displayRef(row)+(row.occurrenceCount>1?' · occurrence '+row.occurrence+'/'+row.occurrenceCount:'');
const normalizeAuditText=(text,paragraphMark)=>text.replace(/[[\]]/g,'').replace(/([A-Za-z])[¶\uFFFD\u000F](?=[A-Za-z]|[^A-Za-z]|$)/g,"$1'").replace(/(^|[\s(])[¶\uFFFD\u000F](?=[a-z])/g,'$1Æ').replace(/[¶\uFFFD\u000F]/g,paragraphMark).replace(/[\u2019\u2018\u02bc]/g,"'");
export const printedText=text=>normalizeAuditText(text,' ');
// Presentation-only: paragraph marks occupy the same offsets as the spaces in
// printedText. They are never included in the review index or timing tokens.
export const auditDisplayText=text=>normalizeAuditText(text,'¶');
export const auditNotePilcrow=(unit,text=auditDisplayText(unit.text))=>/:(sub|col)$/.test(unit.ref)&&!text.trimStart().startsWith('¶');
export const printedWordRoot=word=>word.toLowerCase().replace(/[\u2019\u2018\u02bc]/g,"'").replace(/æ/g,'ae');
export function wordTokens(text) {
  const plain=printedText(text);
  return Array.from(plain.matchAll(/[A-Za-zÆæ]+(?:[-'][A-Za-zÆæ]+)*/g),m=>({word:printedWordRoot(m[0]),start:m.index,end:m.index+m[0].length}));
}
// One spoken unit's words are added to the inventory. A verse and a note (a
// chapter announcement, superscription, stanza name, colophon…) are counted the
// same way, so every unit's words are reviewed and re-voiced alike.
function addUnit(words,unit){
  const {ref,label,book,chapter,verse,text}=unit;
  const tokens=wordTokens(text), totals=new Map(), seen=new Map();
  for(const t of tokens)totals.set(t.word,(totals.get(t.word)||0)+1);
  for(const t of tokens){
    const occurrence=(seen.get(t.word)||0)+1;seen.set(t.word,occurrence);
    const entry=words.get(t.word)||{word:t.word,count:0,verseCount:0,refs:[]};
    if(occurrence===1)entry.verseCount++;
    entry.refs.push({ref,label,book,chapter,verse,text,auditWord:t.word,occurrence,occurrenceCount:totals.get(t.word),verseIndex:entry.verseCount,start:t.start,end:t.end});
    entry.count++;words.set(t.word,entry);
  }
}
// All views and occurrence counters use the same canonical spoken order.
// A book's title precedes its chapters; headings precede their stanza, and
// closing notes follow the last printed verse.
export function compareAuditUnits(books){
  const order=new Map(books.map((b,i)=>[b.abbr,i]));
  const position=unit=>{
    const part=unit.ref.split(':')[2];
    return part==='title'?-3:part==='book-full'?-2:part==='chapter'?-2:part==='sub'?-1:/^h\d+$/.test(part)?2*Number(part.slice(1))-1:/^\d+$/.test(part)?2*Number(part):part==='col'?1000:1001;
  };
  return (a,b)=>(order.get(a.ref.split(':')[0])??999)-(order.get(b.ref.split(':')[0])??999)||a.chapter-b.chapter||position(a)-position(b);
}
export function buildWordList(books,bible,versesForChapter,noteUnits){
  const words=new Map(),units=[...(noteUnits||[])];
  for(const book of books){
    const chapters=bible[book.apiName]||{};
    for(const chapter of Object.keys(chapters).map(Number).filter(n=>Number.isInteger(n)&&n>0).sort((a,b)=>a-b)){
      for(const {verse,text} of (versesForChapter?.(book.apiName,chapter)??chapters[chapter])){
        if(!Number.isInteger(Number(verse))||Number(verse)<1)continue;
        units.push({ref:verseAudioRef(book.abbr,chapter,Number(verse)),book:book.shortName,chapter,verse:Number(verse),text});
      }
    }
  }
  for(const unit of units.sort(compareAuditUnits(books)))addUnit(words,unit);
  return [...words.values()].sort((a,b)=>a.word.localeCompare(b.word));
}
export function migrateMarks(marks,words){
  const index=new Map(words.map(row=>[row.word,row]));
  return Object.fromEntries(Object.entries(marks).map(([word,mark])=>{
    if(!mark?.result||mark.verses)return [word,mark];
    const verse=index.get(word)?.refs.find(r=>r.ref===mark.ref||displayRef(r)===mark.ref);
    if(!verse)return [word,mark];
    return [word,{allPassed:false,verses:{[verse.ref]:{result:mark.result,ipa:mark.ipa||'',label:displayRef(verse),...(mark.reviewedAt?{reviewedAt:mark.reviewedAt,timeSource:mark.timeSource}: {})}}}];
  }));
}
export function verseMark(mark,ref,occurrence=1){
  return mark?.occurrences?.[ref+'#'+occurrence]??mark?.verses?.[ref]??(mark?.allPassed?{result:'pass',...mark.allPassedReview}:undefined);
}
// A verse is Passed only once every occurrence of the word in it has passed.
export function verseStatus(row,mark,ref){
  const results=row.refs.filter(v=>v.ref===ref).map(v=>verseMark(mark,ref,v.occurrence)?.result);
  const total=results.length, fixes=results.filter(r=>r==='fix').length;
  const done=fixes+results.filter(r=>r==='pass').length;
  if(!done)return '';
  if(done<total)return done+'/'+total+' done';
  return fixes?'Fix':'Passed';
}
export function markVerse(mark,verse,result,ipa='',time={}){
  const next={...mark,allPassed:!!mark?.allPassed,verses:{...mark?.verses}};
  next.verses[verse.ref]={result,ipa,label:displayRef(verse),...time};
  // A legacy verse-wide decision precedes the new granular decisions in replay.
  if(mark?.occurrences)next.occurrences=Object.fromEntries(Object.entries(mark.occurrences).filter(([key])=>!key.startsWith(verse.ref+'#')));
  return next;
}
export function markOccurrence(mark,verse,result,ipa='',time={}){
  return {...mark,allPassed:!!mark?.allPassed,verses:{...mark?.verses},occurrences:{...mark?.occurrences,[occurrenceKey(verse)]:{result,ipa,label:occurrenceLabel(verse),...time}}};
}
export function passVerse(mark,verse,time={}){
  const next={...mark,allPassed:!!mark?.allPassed,verses:{...mark?.verses},occurrences:{...mark?.occurrences}};
  // Keep existing fixes AND the dates of previously approved occurrences.
  // A bulk approval timestamps newly passed items, not older decisions.
  const prior=next.verses[verse.ref];
  if(prior?.result!=='fix'&&prior?.result!=='pass'&&(!next.allPassed||prior)){
    next.verses[verse.ref]={result:'pass',label:displayRef(verse),...time};
  }
  for(const [k,m] of Object.entries(next.occurrences)){
    if(!k.startsWith(verse.ref+'#')||m.result==='fix'||m.result==='pass')continue;
    next.occurrences[k]={...m,result:'pass',ipa:'',reviewedAt:undefined,timeSource:undefined,...time};
  }
  return next;
}
export function passAll(mark,time={}){
  const verses={},occurrences={};
  for(const [key,m] of Object.entries(mark?.verses||{})){
    verses[key]=m.result==='fix'||m.result==='pass'?m:{...m,result:'pass',ipa:'',reviewedAt:undefined,timeSource:undefined,...time};
  }
  for(const [key,m] of Object.entries(mark?.occurrences||{})){
    occurrences[key]=m.result==='fix'||m.result==='pass'?m:{...m,result:'pass',ipa:'',reviewedAt:undefined,timeSource:undefined,...time};
  }
  return {allPassed:true,allPassedReview:mark?.allPassed?mark.allPassedReview:time,verses,occurrences};
}
export function reviewCounts(row,mark){
  if(!mark?.allPassed&&!mark?.verses&&!mark?.occurrences)return {passed:0,fixes:0,remaining:row.count};
  let passed=0,fixes=0;
  for(const verse of row.refs){
    const result=verseMark(mark,verse.ref,verse.occurrence)?.result;
    if(result==='pass')passed++;
    if(result==='fix')fixes++;
  }
  return {passed,fixes,remaining:row.count-passed-fixes};
}
export function fixLines(marks){
  return Object.entries(marks).sort(([a],[b])=>a.localeCompare(b)).flatMap(([word,mark])=>{
    if(mark?.result==='fix'&&!mark.verses)return [word+' | '+mark.ref+' | '+(mark.ipa||'no IPA yet')];
    return [...Object.entries(mark?.verses||{}),...Object.entries(mark?.occurrences||{})].filter(([,m])=>m.result==='fix')
      .map(([ref,m])=>word+' | '+(m.label||ref)+' | '+(m.ipa||'no IPA yet'));
  });
}
// Review badges are derived from every printed token in this exact stored
// recording, independent of search filters and the Bible-wide word tally.
// The same decision precedence handles old verse passes, per-occurrence
// fixes, pass-all, and explicit cleared marks.
export function unitReviewProgress(unit,marks={}){
  const empty=()=>({total:0,passed:0,fixes:0,remaining:0});
  const progress=empty(),byWord=new Map(),seen=new Map(),decisions=new Map();
  if(!unit)return {...progress,byWord,decisions};
  for(const {word} of wordTokens(unit.text)){
    const occurrence=(seen.get(word)||0)+1;seen.set(word,occurrence);
    const result=verseMark(marks[word],unit.ref,occurrence)?.result;
    const local=byWord.get(word)||empty(),bucket=result==='pass'?'passed':result==='fix'?'fixes':'remaining';
    for(const tally of [progress,local]){tally.total++;tally[bucket]++;}
    byWord.set(word,local);decisions.set(word+'#'+occurrence,result);
  }
  return {...progress,byWord,decisions};
}

// Build a complete, reference-scoped approval from the canonical inventory,
// never the currently searched/filtered rows. Existing fixes are retained
// through the ordinary versePass event; other references are untouched.
export function planUnitApproval(words,unit,marks={}){
  if(!unit)return null;
  const counts=new Map();
  for(const token of wordTokens(unit.text))counts.set(token.word,(counts.get(token.word)||0)+1);
  const byWord=words instanceof Map?words:new Map(words.map(w=>[w.word,w]));
  const events=[];
  let total=0,remaining=0;
  for(const [word,count] of counts){
    const occurrences=byWord.get(word)?.refs.filter(v=>v.ref===unit.ref)||[];
    if(occurrences.length!==count||occurrences.some((v,i)=>v.occurrence!==i+1))return null;
    total+=count;
    const pending=occurrences.filter(v=>!['pass','fix'].includes(verseMark(marks[word],unit.ref,v.occurrence)?.result)).length;
    remaining+=pending;
    if(pending)events.push({word,action:'versePass',payload:{verse:{ref:unit.ref,label:unit.label,book:unit.book,chapter:unit.chapter,verse:unit.verse}}});
  }
  return {total,remaining,events};
}

// Batch approval is scoped to recordings that actually ended and are not
// awaiting a correction. Index the matching occurrences once for long books.
export function planListenedApproval(words,units,heard,flagged,marks={}){
  const eligible=units.filter(u=>heard.has(u.ref)&&!flagged.has(u.ref));
  const refs=new Set(eligible.map(u=>u.ref)),byUnit=new Map(eligible.map(u=>[u.ref,new Map()]));
  for(const row of words instanceof Map?words.values():words){
    for(const v of row.refs){
      if(!refs.has(v.ref))continue;
      const index=byUnit.get(v.ref);
      if(!index.has(row.word))index.set(row.word,{word:row.word,refs:[]});
      index.get(row.word).refs.push(v);
    }
  }
  const plans=eligible.map(unit=>planUnitApproval(byUnit.get(unit.ref),unit,marks));
  if(plans.some(p=>!p))return null;
  return {recordings:eligible.length,remaining:plans.reduce((n,p)=>n+p.remaining,0),events:plans.flatMap(p=>p.events)};
}

// Temporary review cards resolve from the full canonical inventory rather
// than search/category filters. The key contains the exact printed occurrence.
export function unitReviewCandidates(words,unit){
  if(!unit)return [];
  const byWord=words instanceof Map?words:new Map(words.map(row=>[row.word,row]));
  const plain=printedText(unit.text), seen=new Map(), result=[];
  for(const token of wordTokens(unit.text)){
    const occurrence=(seen.get(token.word)||0)+1;seen.set(token.word,occurrence);
    const row=byWord.get(token.word);
    const index=row?.refs.findIndex(v=>v.ref===unit.ref&&v.occurrence===occurrence&&v.start===token.start)??-1;
    if(index<0)continue;
    const verse=row.refs[index];
    result.push({row,index,key:row.word+'|'+occurrenceKey(verse),label:plain.slice(token.start,token.end)+(verse.occurrenceCount>1?' ('+occurrence+'/'+verse.occurrenceCount+')':'')});
  }
  return result;
}
