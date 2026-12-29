// Audit categories overlap: a rare ordinary word may also be contextual.
export const auditCategoryOptions = [
  ['all','All words'], ['names','Bible name inventory'], ['candidates','Possible names (review needed)'],
  ['ordinary','Ordinary words'], ['archaic','Archaic words & verb endings (-eth / -est / -st)'], ['contextual','Contextual / heteronym review candidates'],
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
export function createAuditCategoryMatcher(categories) {
  const sets=Object.fromEntries(Object.entries(categories).map(([key,values])=>[key,new Set(values.map(normalCategoryKey))]));
  const has=(key,word)=>sets[key]?.has(word)??false;
  function matches(w,category,list) {
    const key=normalCategoryKey(w.word);
    if(category==='all')return true;
    if(category==='custom')return list.has(key);
    if(category==='rare')return w.count<=3;
    if(category==='hyphenated')return w.word.includes('-');
    if(category==='ordinary')return !has('names',key)&&!has('candidates',key);
    return has(category,key);
  }
  return (word,include='all',exclude=[],list=new Set(),exceptions={})=>
    matches(word,include,list)&&!exclude.some(category=>matches(word,category,list)&&!exceptions[category]?.has(word.word));
}

// An excluded word blocks its entire spoken unit. Build the mask from the
// complete canonical inventory, not the search text/category/review filters:
// a hidden or already-approved name must still exclude its verse.
export function auditExcludedUnitRefs(words,excluded,matchCategory){
  const refs=new Set();
  if(!excluded.length)return refs;
  for(const row of words){
    if(matchCategory(row,'all',excluded))continue;
    for(const v of row.refs)refs.add(v.ref);
  }
  return refs;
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

