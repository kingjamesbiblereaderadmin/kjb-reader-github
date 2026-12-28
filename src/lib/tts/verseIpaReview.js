import {wordClockTokens,buildWordClock} from './wordClock.js';
import {printedText} from './wordAudit.js';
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
