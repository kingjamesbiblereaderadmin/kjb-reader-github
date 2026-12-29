import {occurrenceKey,wordTokens} from './wordAudit.js';

// Only include explicitly edited occurrences currently in the same review
// group, including temporary cards. Saved-but-unedited readings are supplied
// by the backend's canonical override map rather than resent as drafts.
export function combinedReviewCorrections(cards,ref,drafts,respells,modes,preferred=null){
  const corrections=new Map();
  for(const card of cards){
    const v=card.row.refs[card.index];
    if(v?.ref!==ref)continue;
    const word=card.row.word,key=word+'|'+occurrenceKey(v),mode=modes[key];
    const item={word,occurrence:v.occurrence};
    if(mode==='original')item.original=true;
    else if(mode==='ipa'&&drafts[key]?.trim())item.ipa=drafts[key].trim();
    else if(mode==='direct'&&respells[key]?.trim())item.directRespell=respells[key];
    else if(mode==='convert'&&respells[key]?.trim())item.respell=respells[key];
    else continue;
    corrections.set(word+'#'+v.occurrence,item);
  }
  if(preferred)corrections.set(preferred.word+'#'+preferred.occurrence,preferred);
  return [...corrections.values()].sort((a,b)=>a.word.localeCompare(b.word)||a.occurrence-b.occurrence);
}
// Collect all draft keys for this exact recording, even when a word editor
// has closed or a filter/paging change means its card is not rendered.
export function combinedUnitEdits(unit,drafts={},respells={},modes={},preferred=null){
  const counts=new Map();
  for(const token of wordTokens(unit.text))counts.set(token.word,(counts.get(token.word)||0)+1);
  const entries=new Map(),marker='|'+unit.ref+'#';
  const ordered=(a,b)=>a.word.localeCompare(b.word)||a.occurrence-b.occurrence;
  for(const [key,mode] of Object.entries(modes)){
    const at=key.indexOf(marker);
    if(at<1)continue;
    const word=key.slice(0,at),occurrence=Number(key.slice(at+marker.length));
    const item={word,occurrence};
    if(mode==='original')item.original=true;
    else if(mode==='ipa')item.ipa=String(drafts[key]??'').trim();
    else if(mode==='direct')item.directRespell=String(respells[key]??'');
    else if(mode==='convert')item.respell=String(respells[key]??'').trim();
    entries.set(key,{key,word,occurrence,mode,item});
  }
  if(preferred){
    const key=preferred.word+marker+preferred.occurrence;
    entries.set(key,{key,word:preferred.word,occurrence:preferred.occurrence,mode:preferred.original?'original':Object.hasOwn(preferred,'ipa')?'ipa':Object.hasOwn(preferred,'directRespell')?'direct':'convert',item:preferred});
  }
  const rows=[...entries.values()].sort(ordered),corrections=[],issues=[];
  for(const entry of rows){
    const {word,occurrence,item,mode}=entry;
    const ipa=String(item.ipa??'').trim().replace(/^\/(.+)\/$/,'$1').replace(/^\[(.+)\]$/,'$1').trim().normalize('NFC');
    const respell=String(item.respell??'').trim().replace(/[‘’ʼ]/g,"'").replace(/[\s‐-―-]+/g,'-').replace(/^-|-$/g,'');
    const validReading=mode==='original'||mode==='ipa'&&/^[a-zæðøɐ-ʯʰ-˿̀-ͯβθχ. ]{1,120}$/u.test(ipa)||mode==='direct'&&!!item.directRespell?.trim()&&/^[A-Za-z0-9 '‘’ʼ‐-―-]{1,120}$/u.test(item.directRespell)||mode==='convert'&&/^[A-Za-z][A-Za-z'-]{0,79}$/.test(respell);
    entry.valid=Number.isInteger(occurrence)&&occurrence>0&&occurrence<=(counts.get(word)||0)&&validReading;
    if(entry.valid)corrections.push(item);else issues.push(entry);
  }
  return {rows,corrections,issues,blocked:issues.length>0||corrections.length>40};
}
export const combinedRequest=corrections=>corrections.length?{corrections}:{regenerate:true};
export const matchesCombinedTrial=(trial,edits)=>!!trial&&!edits.blocked&&trial.requestKey===JSON.stringify(combinedRequest(edits.corrections));
export const changedVerse=(previous,next)=>!!previous&&!!next&&previous!==next;


// Temporary editors belong to their original review panel, even if the
// main word is temporarily hidden by the review-status filter.
export function groupReviewCards(cards,selectedUnit=null,groupByRef=false){
  if(selectedUnit)return [{key:'shared|'+selectedUnit.ref,unit:selectedUnit,cards}];
  const groups=new Map();
  for(const card of cards){
    const unit=card.row.refs[card.index];
    if(!unit)continue;
    const key=groupByRef?'unit|'+unit.ref:card.extra?card.temporaryScope:card.key+'|'+unit.ref;
    if(!groups.has(key))groups.set(key,{key,unit,cards:[]});
    const group=groups.get(key);
    if(!card.extra){const firstExtra=group.cards.findIndex(c=>c.extra);if(firstExtra>=0)group.cards.splice(firstExtra,0,card);else group.cards.push(card);}
    else group.cards.push(card);
  }
  return [...groups.values()];
}
