// Audit categories overlap: a rare ordinary word may also be contextual.
export const auditCategoryOptions = [
  ['all','All words'], ['names','Bible name inventory'], ['candidates','Possible names (review needed)'],
  ['ordinary','Ordinary words'], ['archaic','Archaic words & verb endings (-eth / -est / -st)'], ['contextual','Contextual / heteronym review candidates'],
  ['rare','Rare words (1–3 occurrences)'], ['hyphenated','Hyphenated words'], ['custom','Custom word or name list'],
];
export const exclusionOptions = auditCategoryOptions.filter(([key])=>key!=='all'&&key!=='custom');
export const validExcludedCategories = value=>Array.isArray(value)
  ? [...new Set(value.filter(key=>exclusionOptions.some(([id])=>id===key)))] : [];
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
  return (word,include='all',exclude=[],list=new Set())=>
    matches(word,include,list)&&!exclude.some(category=>matches(word,category,list));
}
