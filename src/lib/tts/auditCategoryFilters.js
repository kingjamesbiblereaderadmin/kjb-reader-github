import {printedText} from './wordAudit.js';

// Audit categories overlap: a rare ordinary word may also be contextual.
export const auditCategoryOptions = [
  ['all','All words'], ['names','Bible name inventory'], ['candidates','Possible names (review needed)'],
  ['ordinary','Ordinary words'], ['archaic','Archaic words & verb endings (-eth / -est / -st)'], ['contextual','Contextual / heteronym review candidates'], ['heteronyms','Heteronyms & syllable variants'],
  ['rare','Rare words (1–3 occurrences)'], ['hyphenated','Hyphenated words'], ['custom','Custom word or name list'],
];
export const exclusionOptions = auditCategoryOptions.filter(([key])=>key!=='all'&&key!=='custom');
export const validExcludedCategories = value=>Array.isArray(value)
  ? [...new Set(value.filter(key=>exclusionOptions.some(([id])=>id===key)))] : [];
export function validExclusionExceptions(value){
  if(!value||typeof value!=='object'||Array.isArray(value))return {};
  return Object.fromEntries(exclusionOptions.flatMap(([key])=>Array.isArray(value[key])?[[key,[...new Set(value[key].filter(word=>typeof word==='string'&&word.length>0))]]]:[]));
}
export const normalCategoryKey = word=>word.toLowerCase().replace(/[‘’ʼ]/g,"'").replace(/æ/g,'ae').replace(/-/g,'').replace(/'s$/,'');
// Capitalization alone is not a name. Curate the inventories from PCE
// spelling evidence, then distinguish actual name occurrences from ordinary
// homographs. Generic book-title words only qualify in the printed book name.
const titleWords=new Set('acts chronicles judges lamentations numbers proverbs psalms revelation'.split(' '));
const ambiguousNameRefs={
  no:new Set(['JER:46:25','EZK:30:14','EZK:30:15','EZK:30:16','NAM:3:8']),
  on:new Set(['GEN:41:45','GEN:41:50','GEN:46:20','NUM:16:1']),
  mark:new Set(['ACT:12:12','ACT:12:25','ACT:15:37','ACT:15:39','COL:4:10','2TI:4:11','PHM:1:24','1PE:5:13','MRK:0:book-full']),
};
function printedNameOccurrence(key,v){
  // Legacy fixtures without printed positions retain word-level membership.
  if(!v||typeof v.text!=='string'||!Number.isInteger(v.start)||!Number.isInteger(v.end))return true;
  const text=printedText(v.text),token=text.slice(v.start,v.end);
  if(!/^[A-ZÆ]/.test(token))return false;
  if(titleWords.has(key))return v.ref.endsWith(':book-full');
  if(ambiguousNameRefs[key])return ambiguousNameRefs[key].has(v.ref);
  if(key==='red')return /^\s+sea\b/i.test(text.slice(v.end));
  // Avoid mistaking the ordinary capitalized stanza label HE for a name.
  return true;
}
export function createAuditCategoryMatcher(categories) {
  const sets=Object.fromEntries(Object.entries(categories).map(([key,values])=>[key,new Set(values.map(normalCategoryKey))]));
  const has=(key,word)=>sets[key]?.has(word)??false;
  function matches(w,category,list,v) {
    const key=normalCategoryKey(w.word);
    if(category==='all')return true;
    if(category==='custom')return list.has(key);
    if(category==='rare')return w.count<=3;
    if(category==='hyphenated')return w.word.includes('-');
    if(category==='ordinary'||category==='names'||category==='candidates'){
      const known=has('names',key),possible=has('candidates',key);
      if(category==='ordinary'&&!known&&!possible)return true;
      if(category==='names'&&!known||category==='candidates'&&!possible)return false;
      const nameAt=occurrence=>printedNameOccurrence(key,occurrence);
      const relevant=category==='ordinary'?occurrence=>!nameAt(occurrence):nameAt;
      return v?relevant(v):w.refs?.length?w.refs.some(relevant):relevant(undefined);
    }
    return has(category,key);
  }
  return (word,include='all',exclude=[],list=new Set(),exceptions={},occurrence)=>
    matches(word,include,list,occurrence)&&!exclude.some(category=>matches(word,category,list,occurrence)&&!exceptions[category]?.has(word.word));
}

// An excluded word blocks its entire spoken unit. For name homographs, block
// only units containing the actual printed name, not every ordinary usage.
export function auditExcludedUnitRefs(words,excluded,matchCategory){
  const refs=new Set();
  if(!excluded.length)return refs;
  for(const row of words){
    if(!excluded.some(category=>matchCategory(row,category)))continue;
    for(const v of row.refs)if(!matchCategory(row,'all',excluded,new Set(),v))refs.add(v.ref);
  }
  return refs;
}

// Project a filter for book/history calculations without changing canonical
// occurrence keys, positions, review marks, or global inventory counts.
export function auditRowsForCategory(words,category,matchCategory,list=new Set()){
  if(category==='all')return words;
  return words.flatMap(row=>{
    if(!matchCategory(row,category,[],list))return [];
    const refs=row.refs.filter(v=>matchCategory(row,category,[],list,v));
    return refs.length?[refs.length===row.refs.length?row:{...row,refs,count:refs.length,verseCount:new Set(refs.map(v=>v.ref)).size}]:[];
  });
}

// Null denotes an unrestricted scope; an empty Set denotes no matches.
export function auditScopeWithoutExcludedUnits(units,scope,excludedRefs){
  if(!excludedRefs.size)return scope;
  const refs=new Set();
  for(const ref of scope??units.map(unit=>unit.ref))if(!excludedRefs.has(ref))refs.add(ref);
  return refs;
}

// History can project its display counts into the same allowed scope without
// modifying the inventory rows, occurrence identities or persisted marks.
export function auditRowsWithoutExcludedUnits(words,excludedRefs){
  if(!excludedRefs.size)return words;
  return words.flatMap(row=>{
    const refs=row.refs.filter(v=>!excludedRefs.has(v.ref));
    if(!refs.length)return [];
    return [{...row,refs,count:refs.length,verseCount:new Set(refs.map(v=>v.ref)).size}];
  });
}

