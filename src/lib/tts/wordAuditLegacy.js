// Before this moment a possessive was counted under its root word ("Aaron’s"
// was recorded as "aaron"). Decisions saved then are re-addressed to the
// printed word they were made on. Saved events are never rewritten.
export const POSSESSIVE_SPLIT_AT=Date.parse('2026-12-28T13:05:04Z');
// Events carrying this number were recorded with the current word identities.
export const WORD_IDENTITY_VERSION=2;
const legacyRoot=word=>word.replace(/'s$/,'');

export function createReviewUpgrader(words) {
  let byRef,known;
  const index=()=>{
    if(byRef)return;
    byRef=new Map();known=new Set();
    for(const row of words){
      known.add(row.word);
      for(const v of row.refs){
        if(!byRef.has(v.ref))byRef.set(v.ref,[]);
        byRef.get(v.ref).push({word:row.word,occurrence:v.occurrence,count:v.occurrenceCount,start:v.start});
      }
    }
    for(const tokens of byRef.values())tokens.sort((a,b)=>a.start-b.start);
  };
  // The printed tokens which were counted as `word` under the old rule.
  const legacyTokens=(ref,word)=>(byRef.get(ref)||[]).filter(t=>legacyRoot(t.word)===word);
  const idFor=(event,word)=>word===event.word?event.id:event.id+'~'+word;

  function upgradeImport(event) {
    const old=event.mark,word=event.word;
    if(!old?.verses&&!old?.occurrences&&!old?.allPassed)return [event];
    const marks=new Map();
    const target=name=>{
      if(!marks.has(name))marks.set(name,{allPassed:false,verses:{},occurrences:{}});
      return marks.get(name);
    };
    for(const [ref,decision] of Object.entries(old.verses||{})){
      const names=new Set(legacyTokens(ref,word).map(t=>t.word));
      for(const name of names.size?names:[word])target(name).verses[ref]=decision;
    }
    for(const [key,decision] of Object.entries(old.occurrences||{})){
      const [ref,n]=key.split('#'),token=legacyTokens(ref,word)[Number(n)-1];
      target(token?.word||word).occurrences[token?ref+'#'+token.occurrence:key]=decision;
    }
    if(old.allPassed){
      for(const name of [word,word+"'s"]){
        if(name!==word&&!known.has(name))continue;
        Object.assign(target(name),{allPassed:true,allPassedReview:old.allPassedReview});
      }
    }
    return Array.from(marks,([name,mark])=>({...event,id:idFor(event,name),word:name,mark}));
  }

  return function upgrade(event) {
    if(!event?.word||event.tokens>=WORD_IDENTITY_VERSION||event.word.endsWith("'s"))return [event];
    index();
    const time=Date.parse(event.reviewedAt||event.accountSavedAt||'');
    const old=!Number.isFinite(time)||time<POSSESSIVE_SPLIT_AT;
    if(event.action==='import')return old?upgradeImport(event):[event];
    if(event.action==='all'){
      const possessive=event.word+"'s";
      return old&&known.has(possessive)?[event,{...event,id:idFor(event,possessive),word:possessive}]:[event];
    }
    const ref=event.verse?.ref,tokens=ref?legacyTokens(ref,event.word):[];
    if(!tokens.some(t=>t.word!==event.word))return [event];
    // A newer decision that names a word printed here means exactly that word.
    // One that names a word not printed here came from a tab still on the old rule.
    if(!old&&tokens.some(t=>t.word===event.word))return [event];
    if(event.action==='occurrence'){
      const token=tokens[(event.verse.occurrence||1)-1];
      if(!token)return [event];
      return [{...event,id:idFor(event,token.word),word:token.word,verse:{...event.verse,occurrence:token.occurrence,occurrenceCount:token.count}}];
    }
    return [...new Set(tokens.map(t=>t.word))].map(word=>({...event,id:idFor(event,word),word}));
  };
}
