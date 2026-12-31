// PCE proper-name occurrence rules. The spelling inventory is only the
// starting point; these exceptions were checked against the printed corpus.
import {printedText} from './wordAudit.js';
import {normalCategoryKey} from './auditCategoryFilters.js';

const titleOnly=new Set('acts chronicles judges lamentations numbers proverbs revelation kings'.split(' '));
const notNames=new Set('alleluia alamoth altaschith eloi ephphatha godhead godward gittith higgaion hosanna maranatha maschil mene michtam muthlabben neginah neginoth nehiloth rabbi rabboni raca shibboleth sibboleth shigionoth talitha tekel thummim upharsin urim outcast'.split(' '));
const exact={
 mark:'MRK:0:book-full ACT:12:12 ACT:12:25 ACT:15:37 ACT:15:39 2TI:4:11',
 no:'JER:46:25 EZK:30:14 EZK:30:15 EZK:30:16 NAM:3:8',
 on:'GEN:41:45 GEN:41:50 GEN:46:20 NUM:16:1',
 lot:'GEN:11:27 GEN:11:31 GEN:12:4 GEN:12:5 GEN:13:1 GEN:13:5 GEN:13:7 GEN:13:8 GEN:13:10 GEN:13:11 GEN:13:12 GEN:13:14 GEN:14:12 GEN:14:16 GEN:19:1 GEN:19:5 GEN:19:6 GEN:19:9 GEN:19:10 GEN:19:12 GEN:19:14 GEN:19:15 GEN:19:18 GEN:19:23 GEN:19:29 GEN:19:30 GEN:19:36 DEU:2:9 DEU:2:19 PSA:83:8 LUK:17:28 LUK:17:29 LUK:17:32 2PE:2:7',
 ram:'RUT:4:19 1CH:2:9 1CH:2:10 1CH:2:25 1CH:2:27 JOB:32:2',
 sin:'EXO:16:1 EXO:17:1 NUM:33:11 NUM:33:12 EZK:30:15 EZK:30:16',
 ephah:'GEN:25:4 1CH:1:33 1CH:2:46 1CH:2:47 ISA:60:6',
 ephod:'NUM:34:23', hen:'ZEC:6:14', iron:'JOS:19:38', salt:'JOS:15:62', straight:'ACT:9:11',
 shamed:'1CH:8:12', shittim:'NUM:25:1 JOS:2:1 JOS:3:1 JOL:3:18 MIC:6:5',
 selah:'2KI:14:7', mahalath:'GEN:28:9 2CH:11:18', legion:'MRK:5:9 LUK:8:30',
 wormwood:'REV:8:11', jealous:'EXO:34:14', forsaken:'ISA:62:4', desolate:'ISA:62:4',
 pavement:'JHN:19:13', psalms:'PSA:0:book-full LUK:20:42 ACT:1:20',
};
const byRef=Object.fromEntries(Object.entries(exact).map(([k,v])=>[k,new Set(v.split(' '))]));
const extras=new Set([...Object.keys(exact),'olives','kings','praetorium']);
export function isPceNameOccurrence(row,v,inventory){
  if(!v||typeof v.text!=='string'||!Number.isInteger(v.start)||!Number.isInteger(v.end))return false;
  const key=normalCategoryKey(row.word), text=printedText(v.text), token=text.slice(v.start,v.end);
  if(!/^[A-ZÆ]/.test(token)||/:h\d+$/.test(v.ref)||notNames.has(key))return false;
  if(byRef[key])return byRef[key].has(v.ref);
  if(titleOnly.has(key))return v.ref.endsWith(':book-full');
  if(key==='red')return /^\s+sea\b/i.test(text.slice(v.end));
  if(key==='olives')return /\bmount of\s+$/i.test(text.slice(0,v.start));
  return inventory.has(key)||extras.has(key);
}
export function planPceNameReview(words,categories){
  const inventory=new Set([...categories.names,...categories.candidates].map(normalCategoryKey));
  const entries={};let occurrences=0;
  for(const row of words){
    const key=normalCategoryKey(row.word);
    if(!inventory.has(key)&&!extras.has(key))continue;
    const keys=row.refs.filter(v=>isPceNameOccurrence(row,v,inventory)).map(v=>v.ref+'#'+v.occurrence);
    if(keys.length){entries[row.word]=keys;occurrences+=keys.length;}
  }
  return {entries,occurrences,words:Object.keys(entries).length};
}
