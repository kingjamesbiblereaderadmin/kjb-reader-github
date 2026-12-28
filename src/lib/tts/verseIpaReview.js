import {wordClockTokens,buildWordClock} from './wordClock.js';
import {printedText,wordTokens,verseMark,reviewCounts} from './wordAudit.js';
import {phonemesInRange} from './phonemeDecode.js';

export const AUDIT_SECTIONS=[['all','All sections'],['verse','Bible verses'],['title','Testament title pages'],['book-full','Full book names'],['chapter','Chapter announcements'],['sub','Subscripts / superscriptions'],['stanza','Stanza headings'],['col','Colophons'],['end','End notes']];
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
  const order=new Map(books.map((b,i)=>[b.abbr,i]));
  const position=r=>{
    const kind=auditSection(r.ref);
    return kind==='title'?-3:kind==='book-full'?-2:kind==='chapter'?-2:kind==='sub'?-1:kind==='stanza'?2*Number(r.ref.split(':')[2].slice(1))-1:kind==='verse'?2*r.verse:kind==='col'?1000:1001;
  };
  return [...byRef.values()].sort((a,b)=>(order.get(a.ref.split(':')[0])??999)-(order.get(b.ref.split(':')[0])??999)||a.chapter-b.chapter||position(a)-position(b));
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
  return words.map((m,i)=>{
    if(!clock||clock.groups?.[i]||!Number.isFinite(clock.starts?.[i])||clock[i]<=clock.starts[i]||clock[i]>duration+0.15)return {word:m[0],ipa:null};
    const start=clock.starts[i],end=Math.min(duration,clock[i]);
    return {word:m[0],start,end,ipa:phonemesInRange(tokens,start,end).replace(/\s+/g,'')||null};
  });
}

// Paginate individual printed occurrences, not a list of unique word types.
// A repeated word must appear at every printed position in reading-order
// mode. Only materialize the current page even for a full-Bible selection.
export function readingAuditPage(rows,units,{refs=null,marks={},counts=new Map(),show='all',page=0,pageSize=20}={}){
  const byWord=new Map(rows.map(w=>[w.word,w]));
  const partial=new Map();
  let total=0;
  const visible=[];
  const first=page*pageSize,last=first+pageSize;
  for(const unit of units){
    if(refs&&!refs.has(unit.ref))continue;
    const seen=new Map();
    for(const token of wordTokens(unit.text)){
      const n=(seen.get(token.word)||0)+1;seen.set(token.word,n);
      const row=byWord.get(token.word);
      if(!row)continue;
      const decision=verseMark(marks[row.word],unit.ref,n)?.result;
      if(show==='unmarked'&&(decision==='pass'||decision==='fix'))continue;
      if(show==='fix'&&decision!=='fix')continue;
      if(show==='passed'&&decision!=='pass')continue;
      if(show==='partial'){
        if(!partial.has(row.word)){
          const tally=counts.get(row.word)||reviewCounts(row,marks[row.word]);
          partial.set(row.word,tally.remaining>0&&tally.passed+tally.fixes>0);
        }
        if(!partial.get(row.word))continue;
      }
      if(total>=first&&total<last){
        const index=row.refs.findIndex(v=>v.ref===unit.ref&&v.occurrence===n&&v.start===token.start);
        if(index>=0)visible.push({row,index,key:unit.ref+'|'+row.word+'#'+n});
      }
      total++;
    }
  }
  const pageCount=Math.max(1,Math.ceil(total/pageSize));
  if(page>=pageCount)return readingAuditPage(rows,units,{refs,marks,counts,show,page:pageCount-1,pageSize});
  return {total,visible,page,pageCount};
}
