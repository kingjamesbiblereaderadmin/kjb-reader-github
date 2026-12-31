// Local, non-acoustic reference data from the same pure speech rules and
// Wiktionary inventory used by wordAuditEvidence. Never generate audio.
import {buildSsml} from '../../../base44/shared/speechSsml';
import {speechText,IPA_NAMES} from '../../../base44/shared/speechText';
import {WIKTIONARY_IPA} from '../../../base44/shared/wiktionaryIpa';
import {AUDIT_ORDINARY_IPA} from '../../../base44/shared/auditOrdinaryIpa';
import {WIKTIONARY_ARCHAIC} from '../../../base44/shared/wiktionaryArchaic';
import {WIKTIONARY_REVIEWED_NAMES} from '../../../base44/shared/wiktionaryReviewedNames';
import {WIKTIONARY_GREEK_NAMES} from '../../../base44/shared/wiktionaryGreekNames';
import {wordTokens,savedVerseMark,isReviewLater} from './wordAudit.js';
import {auditOverrideIndicator} from './auditOverrideIndicator.js';

const sources=[WIKTIONARY_ARCHAIC,WIKTIONARY_IPA,WIKTIONARY_REVIEWED_NAMES,WIKTIONARY_GREEK_NAMES,AUDIT_ORDINARY_IPA];
const root=(word:string)=>word.toLowerCase().replace(/æ/g,'ae').replace(/&apos;|&#39;|&#x27;/g,"'").replace(/[’‘ʼ]/g,"'").replace(/[^a-z'-]/g,'');
export function previewVerseIpa(unit,marks,overrideEvidence=null,trialCorrections=[]){
  const tokens=wordTokens(unit.text),totals=new Map(),seen=new Map(),explicit=new Map();
  for(const token of tokens)totals.set(token.word,(totals.get(token.word)||0)+1);
  // SSML may respell or combine words. Only assign explicit IPA if its
  // original spelling and repetition count match the printed inventory.
  try{
    const ssml=buildSsml(speechText(unit.text).text,'en-GB-Ryan:DragonHDLatestNeural',IPA_NAMES,unit.ref);
    for(const match of ssml.matchAll(/<phoneme\b[^>]*\bph="([^"]+)"[^>]*>([^<]+)<\/phoneme>/g)){
      const key=root(match[2]);const values=explicit.get(key)||[];values.push(match[1]);explicit.set(key,values);
    }
  }catch{}
  const result=new Map();
  for(const t of tokens){
    const n=(seen.get(t.word)||0)+1;seen.set(t.word,n);
    const decision=savedVerseMark(marks[t.word],unit.ref,n);
    const reviewLater=isReviewLater(marks[t.word],unit.ref,n);
    const override=auditOverrideIndicator(t.word,n,decision,overrideEvidence,trialCorrections);
    const saved=override?.reading||null;
    const engine=explicit.get(t.word);
    const dict=sources.map(source=>source[t.word]||source[t.word.replace(/-/g,'')]).find(Boolean);
    const reference=engine?.length===totals.get(t.word)?engine[n-1]:dict?.ipa;
    const referenceSource=engine?.length===totals.get(t.word)?'Current engine IPA (reference)':'Wiktionary IPA (reference)';
    const data=saved&&saved!=='original:'&&!saved.startsWith('direct:')?{ipa:saved,source:override?.description||'Saved audit IPA override'}:reference?{ipa:reference,source:referenceSource+(saved?' · recorded correction uses '+(saved==='original:'?'original spelling':'respell '+saved.slice(7)):'')}:{ipa:null,source:saved?'Saved correction uses '+(saved==='original:'?'original spelling':'respell '+saved.slice(7)):'No explicit IPA reference available'};
    result.set(t.start+':'+t.end,{...data,override,reviewLater});
  }
  return result;
}
