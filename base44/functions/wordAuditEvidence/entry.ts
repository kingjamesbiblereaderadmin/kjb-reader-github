import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import {readAuditMp3} from '../../shared/auditRecordingDownload.ts';
import { buildSsml } from '../../shared/speechSsml.ts';
import { speechText, IPA_NAMES } from '../../shared/speechText.ts';
import { WIKTIONARY_IPA } from '../../shared/wiktionaryIpa.ts';
import {AUDIT_ORDINARY_IPA} from '../../shared/auditOrdinaryIpa.ts';
import { WIKTIONARY_ARCHAIC } from '../../shared/wiktionaryArchaic.ts';
import { WIKTIONARY_REVIEWED_NAMES } from '../../shared/wiktionaryReviewedNames.ts';
import { WIKTIONARY_GREEK_NAMES } from '../../shared/wiktionaryGreekNames.ts';

const items = value => Array.isArray(value) ? value : value?.items || [];
const canonical = value => String(value || '').replace(/^JUD:/,'JDE:');
const sameRef = (value,ref) => canonical(value)===canonical(ref)||canonical(value).replace(/:[ph]\d+$/,'')===canonical(ref);
const root = value => String(value || '').toLowerCase().replace(/æ/g,'ae').replace(/&apos;|&#39;|&#x27;/g,"'").replace(/[\u2018\u2019\u02bc]/g,"'").replace(/[^a-z'-]/g,'');
const score = ref => {const suffix=String(ref).match(/:([ph])(\d+)$/);return suffix ? (suffix[1]==='p'?1000:0)+Number(suffix[2]):0;};
const escapeRegex = value => value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

// Inspect only the exact stored recording that the caller has looked up. Never
// call Azure, reconstruct a historical SSML, or infer acoustic IPA from text.
export default async function(req) {
  try {
    const client = createClientFromRequest(req);
    const user=await client.auth.me().catch(()=>null);
    if(user?.role!=='admin') return Response.json({error:'Forbidden'},{status:403});
    const {ref,word,text,recordingRef,url,mode='word',occurrence:requestedOccurrence=1}=await req.json().catch(()=>({}));
    if(typeof ref!=='string'|| !/^[A-Z0-9]{3}:\d{1,3}:(?:[1-9]\d{0,2}|title|book-full|chapter|sub|col|h\d+|end)$/.test(ref) ||
      (mode!=='verse'&&mode!=='overrides'&&mode!=='audio'&&(typeof word!=='string'|| !/^[a-z][a-z'-]{0,79}$/i.test(word))) ||
      (mode!=='audio'&&(typeof text!=='string'|| !text.trim()||text.length>1500))||
      typeof recordingRef!=='string'||!sameRef(recordingRef,ref)||
      typeof url!=='string'||url.length>1024||!/^https:\/\//.test(url))
      return Response.json({error:'Invalid verse or stored recording'},{status:400});
    const db=client.asServiceRole;
    const candidates = [...new Set([ref,ref.startsWith('JDE:')?'JUD:'+ref.slice(4):ref.startsWith('JUD:')?'JDE:'+ref.slice(4):ref])];
    const pages=await Promise.all(candidates.map(v=>db.entities.TtsClip.filter({ref:{$regex:'^'+escapeRegex(v)+'(:[ph]\\d+)?$'}},{sort:'-created_date',limit:20})));
    const rows=pages.flatMap(items).filter(r=>r.url);
    rows.sort((a,b)=>(canonical(b.ref)===canonical(ref)?0:score(b.ref))-(canonical(a.ref)===canonical(ref)?0:score(a.ref))||String(b.created_date).localeCompare(String(a.created_date)));
    const clip=rows[0];
    if(!clip||clip.url!==url||canonical(clip.ref)!==canonical(recordingRef))
      return Response.json({error:'The recording has changed. Detect IPA again.'},{status:409});
    if(mode==='audio'){
      try{
        const audioBase64=await readAuditMp3(clip.url);
        return Response.json({ref:clip.ref,url:clip.url,audioBase64},{headers:{'Cache-Control':'no-store'}});
      }catch(error){return Response.json({error:String(error.message||error).slice(0,240)},{status:502});}
    }
    // Only the exact stored take's override metadata can establish that a
    // custom reading was used. Current engine rules are references, not proof.
    let overrides={},metadataAvailable=false;
    try{
      const parsed=JSON.parse(clip.audit_ipa||'null');
      if(parsed&&typeof parsed==='object'&&!Array.isArray(parsed)){
        overrides=Object.fromEntries(Object.entries(parsed).filter(([,reading])=>typeof reading==='string'));
        metadataAvailable=true;
      }
    }catch{}
    if(mode==='overrides')return Response.json({ref:clip.ref,url:clip.url,voice:clip.voice||null,createdAt:clip.created_date||null,timingVersion:clip.timing_version??null,overrides,metadataAvailable});
    const timingPages=await Promise.all(candidates.map(candidate=>db.entities.AudioTiming.filter({ref:candidate,audio_url:clip.url,voice:clip.voice},{sort:'-created_date',limit:10})));
    const timings=timingPages.flatMap(items);
    const timing=timings.find(r=>sameRef(r.ref,ref) && Array.isArray(r.words));
    const allPrinted=Array.from(text.replace(/[[\]]/g,'').replace(/([A-Za-z])[¶\uFFFD\u000F]/g,"$1'").replace(/(^|[\s(])[¶\uFFFD\u000F](?=[a-z])/g,'$1Æ').replace(/[¶\uFFFD\u000F]/g,' ').replace(/[\u2019\u2018\u02bc]/g,"'").matchAll(/[A-Za-zÆæ]+(?:[-'][A-Za-zÆæ]+)*/g));
    const ssml=buildSsml(speechText(text).text,'en-GB-Ryan:DragonHDLatestNeural',IPA_NAMES,ref);
    const explicit=Array.from(ssml.matchAll(/<phoneme\b[^>]*\bph="([^"]+)"[^>]*>([^<]+)<\/phoneme>/g)).map(m=>({word:m[2],ipa:m[1]}));
    const sources=[WIKTIONARY_ARCHAIC,WIKTIONARY_IPA,WIKTIONARY_REVIEWED_NAMES,WIKTIONARY_GREEK_NAMES,AUDIT_ORDINARY_IPA];
    const dictionaryFor=lookup=>{
      const source=sources.map(s=>s[lookup]||s[lookup.replace(/-/g,'')]).find(Boolean);
      return source?{ipa:source.ipa,entry:source.entry,accent:source.accent||'English (accent not asserted here)',url:'https://en.wiktionary.org/w/index.php?title='+encodeURIComponent(source.entry)+'&oldid='+source.revision+'#English'}:null;
    };

    if(mode==='verse'){
      const seen=new Map(), totals=new Map();
      for(const m of allPrinted)totals.set(root(m[0]),(totals.get(root(m[0]))||0)+1);
      const readings=allPrinted.map(m=>{
        const word=root(m[0]), occurrence=(seen.get(word)||0)+1;seen.set(word,occurrence);
        const saved=overrides[word+'#'+occurrence]||overrides[word]||null;
        const matches=explicit.filter(x=>root(x.word)===word);
        return {word:m[0],key:word,occurrence,saved,current:matches.length===totals.get(word)?matches[occurrence-1]?.ipa||null:null,dictionary:dictionaryFor(word)};
      });
      return Response.json({ref:clip.ref,voice:clip.voice,readings,timing:timing?{words:timing.words}:null});
    }
    const printed=allPrinted.filter(m=>root(m[0])===root(word));
    const target= (timing?.words || []).filter(w=>root(w.text)===root(word)&&Number.isFinite(w.start)&&Number.isFinite(w.end)&&w.end>w.start&&w.start>=0)
      .map(w=>({word:w.text,start:w.start,end:w.end}));
    // Do not silently identify the wrong repeated occurrence if the existing
    // alignment transcribed one of them as a different word.
    const ranges=printed.length && target.length===printed.length?target:[];
    if(!Number.isInteger(requestedOccurrence)||requestedOccurrence<1||requestedOccurrence>printed.length)return Response.json({error:'Invalid occurrence.'},{status:400});
    const savedIpa=overrides[word.toLowerCase()+'#'+requestedOccurrence]||overrides[word.toLowerCase()]||null;
    const current=explicit.filter(m=>root(m.word)===root(word));
    const dictionary=dictionaryFor(word.toLowerCase());
    const savedRespell=typeof savedIpa==='string'&&savedIpa.startsWith('direct:')?savedIpa.slice(7):null;
    return Response.json({ref:clip.ref,voice:clip.voice,ranges,occurrence:requestedOccurrence,printedCount:printed.length,savedIpa:savedRespell!==null||savedIpa==='original:'?null:savedIpa,savedOriginal:savedIpa==='original:',savedRespell,current,dictionary,timingAvailable:!!timing});
  } catch(error) {return Response.json({error:'Evidence lookup failed: '+String(error.message||error).slice(0,200)},{status:500});}
}
