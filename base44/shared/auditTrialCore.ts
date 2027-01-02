

import { buildSsml } from './speechSsml.ts';
import { speechText, IPA_NAMES } from './speechText.ts';
import { respellToIpa } from './respellToIpa.ts';
import { measureRecordedWords } from './recordedWordTiming.ts';
import { storeOnGithub } from './rpGithubStore.ts';
import { checkedAuditIntervals, checkedAssessmentWav, assessAuditReference } from './auditReferenceTiming.ts';

// Admin-only word audit: voices one PCE verse with Ryan Dragon HD exactly as
// the shared engine would, optionally trying a different IPA on one word.
const VOICE = 'en-GB-Ryan:DragonHDLatestNeural';
const escapeXml = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
let lastRequest = 0;
const AUDIT_SUFFIX = ':p999999';
// A verse ("JHN:3:16") or one of a chapter's other spoken units: its
// announcement, a Psalm superscription, a stanza name, a colophon, a closing
// line, a testament title page or a book name. The audit voices both kinds.
const VERSE_REF = /^[A-Z0-9]{3}:[1-9]\d{0,2}:[1-9]\d{0,2}$/;
const AUDIT_REF = /^[A-Z0-9]{3}:\d{1,3}:[A-Za-z0-9-]{1,24}$/;
const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer) => [...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
async function sha(value: Uint8Array) { return hex(await crypto.subtle.digest('SHA-256', value)); }
async function proof(key: string, fields: unknown[]) {
  const secret = await crypto.subtle.importKey('raw', encoder.encode(key), {name:'HMAC',hash:'SHA-256'}, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', secret, encoder.encode(JSON.stringify(['kjb-verse-audit-v1', ...fields]))));
}
const rows = page => Array.isArray(page) ? page : page?.items || [];
async function latestAudit(db, ref) {
  return rows(await db.entities.TtsClip.filter({ref:ref + AUDIT_SUFFIX},{sort:'-created_date',limit:1}))[0] || null;
}

const root = (value: string) => value.replace(/&apos;|&#39;|&#x27;/gi,"'").replace(/[\u2019\u2018\u02bc\uFFFD\u000F]/g,"'").toLowerCase().replace(/æ/g,'ae');
const printedCount = (text: string, word: string) => Array.from(text.replace(/[[\]]/g,'').replace(/([A-Za-z])[¶\uFFFD\u000F]/g,"$1'").replace(/(^|[\s(])[¶\uFFFD\u000F](?=[a-z])/g,'$1Æ').replace(/[¶\uFFFD\u000F]/g,' ').replace(/[\u2019\u2018\u02bc]/g,"'").matchAll(/[A-Za-zÆæ]+(?:[-'][A-Za-zÆæ]+)*/g)).filter(m=>root(m[0])===word).length;
// Recognise complete spoken tokens, never a substring of a hyphenated name.
// Refuse ambiguous respellings rather than changing the wrong occurrence.
function overrideWord(ssml: string, word: string, ipa: string, occurrence: number|null, originalWord=word) {
  const token = /[A-Za-zÆæ]+(?:(?:-|'|&apos;|&#39;|&#x27;)[A-Za-zÆæ]+)*|&(?:[a-z]+|#\d+|#x[0-9a-f]+);/gi;
  const wrap = (w: string) => ipa === 'original:' ? escapeXml(w[0]===w[0].toUpperCase()?originalWord[0].toUpperCase()+originalWord.slice(1):originalWord) : ipa.startsWith('direct:')
    ? '<sub alias="' + escapeXml(ipa.slice(7)) + '">' + w + '</sub>'
    : '<phoneme alphabet="ipa" ph="' + escapeXml(ipa) + '">' + w + '</phoneme>';
  let hits=0;
  const select=(w: string)=>{if(root(w)!==word)return false;hits++;return occurrence===null||hits===occurrence;};
  const out=ssml.replace(/<(phoneme|sub)\b[^>]*>([^<]*)<\/\1>|<[^>]+>|[^<]+/g,(part,tag,inner)=>{
    if(tag)return select(inner)?wrap(inner):part;
    if(part.startsWith('<'))return part;
    return part.replace(token,w=>select(w)?wrap(w):w);
  });
  return {out,hits};
}

// Recognised consecutive repeated phrases are not pronunciation variants.
// Count each phrase in the printed text so intentional Biblical repetition is allowed.
function unexpectedRepeatedPhrase(text: string, words: {text:string}[]) {
  const tokenize=(value:string)=>value.toLowerCase().replace(/æ/g,'ae').match(/[a-z0-9]+(?:['’-][a-z0-9]+)*/g)||[];
  const expected=tokenize(text), heard=words.flatMap(w=>tokenize(w.text));
  const count=(tokens:string[],phrase:string[])=>tokens.reduce((n,_,i)=>n+Number(phrase.every((word,j)=>tokens[i+j]===word)),0);
  for(let length=Math.min(20,Math.floor(heard.length/2));length>=3;length--){
    for(let i=0;i+2*length<=heard.length;i++){
      const phrase=heard.slice(i,i+length);
      if(phrase.every((word,j)=>heard[i+length+j]===word)&&count(heard,phrase)>count(expected,phrase))return phrase.join(' ');
    }
  }
  return '';
}
const duplicateError=(phrase:string)=>Response.json({error:'The recognised words do not match the printed text: repeated phrase "'+phrase+'". Generate a new recording; do not adjust timestamps to hide extra speech.'},{status:422});
// Internal recording engine. The public handler above always checks the admin;
// the fixed-scope bulk worker authenticates its existing recording token first.
export async function runAuthorizedAuditTrial(req: Request, client: any, actorId: string, azureKey: string, githubToken?: string) {
  const user = {id: actorId};
  try {
    let {ref, text, word = '', ipa = '', respell = '', directRespell = '', original = false, regenerate = false, corrections, action = 'try', audio, timing, token, wav, manualWords, manualDuration, confirmed = false, parent = '', rpRecovery = false, rpSlowRecovery = false, rpDistinctRecovery = false, rpFinalRecovery = false, rpTimingHints = false, rpReference = false, occurrence: requestedOccurrence} = await req.json().catch(()=>({}));
    const combined=corrections!==undefined;
    if (combined&&(!Array.isArray(corrections)||corrections.length<1||corrections.length>40))return Response.json({error:'Choose between 1 and 40 individual word corrections.'},{status:400});
    if (typeof ref !== 'string' || !AUDIT_REF.test(ref) || typeof text !== 'string' || !text.trim() || text.length > 1000
      || typeof word !== 'string' || (regenerate===true||combined?word!=='':!/^[a-z][a-z'-]{0,79}$/i.test(word))
      || typeof original !== 'boolean' || typeof regenerate !== 'boolean' || typeof ipa !== 'string' || typeof respell !== 'string' || typeof directRespell !== 'string') {
      return Response.json({error:'Invalid verse or IPA'},{status:400});
    }
    // A reading may be given either as IPA or as an English respelling
    // ("mel-KIZ-uh-dek"). The respelling is converted here, by the same
    // function the trial and the approval use, so what is heard, what the field
    // shows and what gets published are one reading.
    const typedRespell = respell.trim().replace(/[\u2018\u2019\u02bc]/g, "'").replace(/[\s\u2010-\u2015-]+/g, '-').replace(/^-|-$/g, '');
    const combinedReadings: {word:string,occurrence:number,reading:string}[]=[];
    if (combined) {
      if (regenerate || ipa.trim() || respell.trim() || directRespell || original || requestedOccurrence!==undefined) return Response.json({error:'Choose a combined correction without a separate pronunciation method.'},{status:400});
      const seen=new Set<string>();
      for(const c of corrections){
        if(!c||typeof c.word!=='string'|| !/^[a-z][a-z'-]{0,79}$/i.test(c.word))return Response.json({error:'Invalid word in combined corrections.'},{status:400});
        const target=c.word.toLowerCase(), occurrence=c.occurrence, count=printedCount(text,target);
        if(!Number.isInteger(occurrence)||occurrence<1||occurrence>count)return Response.json({error:'Select a valid occurrence of '+target+'.'},{status:400});
        const id=target+'#'+occurrence;
        if(seen.has(id))return Response.json({error:'Duplicate combined correction for '+id+'.'},{status:400});
        seen.add(id);
        const methods=[c.ipa!==undefined,c.directRespell!==undefined,c.respell!==undefined,c.original===true].filter(Boolean);
        if(methods.length!==1)return Response.json({error:'Choose only one reading for '+target+'.'},{status:400});
        let reading='';
        if(c.original===true)reading='original:';
        else if(c.directRespell!==undefined){
          if(typeof c.directRespell!=='string'||!c.directRespell.trim()||!/^[A-Za-z0-9 '\u2018\u2019\u02bc\u2010-\u2015-]{1,120}$/u.test(c.directRespell))return Response.json({error:'Invalid direct respelling for '+target+'.'},{status:400});
          reading='direct:'+c.directRespell;
        }else{
          if(c.respell!==undefined){
            if(typeof c.respell!=='string')return Response.json({error:'Invalid respelling.'},{status:400});
            const spelling=c.respell.trim().replace(/[\u2018\u2019\u02bc]/g,"'").replace(/[\s\u2010-\u2015-]+/g,'-').replace(/^-|-$/g,'');
            if(!/^[A-Za-z][A-Za-z'-]{0,79}$/.test(spelling))return Response.json({error:'Invalid respelling for '+target+'.'},{status:400});
            reading=respellToIpa(spelling);
          }else{
            if(typeof c.ipa!=='string')return Response.json({error:'Invalid IPA.'},{status:400});
            reading=c.ipa.trim().replace(/^\/([^/]+)\/$/,'$1').replace(/^\[([^\]]+)\]$/,'$1').trim().normalize('NFC');
          }
          if(!/^[a-z\u00e6\u00f0\u00f8\u014b\u0250-\u02af\u02b0-\u02ff\u0300-\u036f\u03b2\u03b8\u03c7. ]{1,120}$/u.test(reading))return Response.json({error:'Invalid IPA for '+target+'.'},{status:400});
        }
        combinedReadings.push({word:target,occurrence,reading});
      }
      combinedReadings.sort((a,b)=>a.word.localeCompare(b.word)||a.occurrence-b.occurrence);
      ipa='combined:'+JSON.stringify(combinedReadings);
    } else if (regenerate === true) {
      if (ipa.trim() || respell.trim() || directRespell || original || requestedOccurrence!==undefined) return Response.json({error:'Regenerate the verse without selecting a new word reading.'},{status:400});
      ipa='regenerate:';
    } else if (original === true) {
      if (ipa.trim() || respell.trim() || directRespell) return Response.json({error:'Choose only one pronunciation method.'},{status:400});
      ipa='original:';
    } else if (directRespell) {
      // Preserve exactly the entered speech spelling, including dashes and capitals.
      if (ipa.trim() || respell.trim() || !directRespell.trim() || !/^[A-Za-z0-9 '\u2018\u2019\u02bc\u2010-\u2015-]{1,120}$/u.test(directRespell)) return Response.json({error:'Enter a direct respelling using letters, numbers, spaces, dashes or apostrophes.'},{status:400});
      ipa = 'direct:' + directRespell;
    } else if (!ipa.trim() && typedRespell) {
      if (!/^[A-Za-z][A-Za-z'-]{0,79}$/.test(typedRespell)) return Response.json({error:'Respellings can use only letters, hyphens, spaces and apostrophes, e.g. mel-KIZ-uh-dek.'},{status:400});
      ipa = respellToIpa(typedRespell);
      if (!ipa.trim()) return Response.json({error:'The respelling produced no reading. Try IPA instead.'},{status:400});
    }
    if (!combined && !regenerate && !directRespell && !original) ipa = ipa.trim().replace(/^\/([^/]+)\/$/, '$1').replace(/^\[([^\]]+)\]$/, '$1').trim().normalize('NFC');
    if (!combined && !regenerate && !directRespell && original!==true && (!ipa || !/^[a-z\u00e6\u00f0\u00f8\u014b\u0250-\u02af\u02b0-\u02ff\u0300-\u036f\u03b2\u03b8\u03c7. ]{1,120}$/u.test(ipa))) {
      return Response.json({error:'Enter valid IPA (up to 120 characters). Surrounding slashes or brackets are accepted.'},{status:400});
    }
    const targetWord=word.toLowerCase(), count=printedCount(text,targetWord);
    const occurrence=regenerate||combined?0:(requestedOccurrence===undefined&&count===1?1:requestedOccurrence);
    if(!combined&&!regenerate&&(!Number.isInteger(occurrence)||occurrence<1||occurrence>count))return Response.json({error:'Select a valid individual occurrence before trying IPA.'},{status:400});
    const key = azureKey;
    if (!key) return Response.json({error:'Configure the Azure backend secret first'},{status:503});
    const db = client.asServiceRole;
    const previous = await latestAudit(db, ref);
    const previousHash = previous?.hash || '';
    const overrides = { ...(previous?.audit_ipa ? JSON.parse(previous.audit_ipa) : {}) };
    // Full-unit revoicing preserves all existing word-specific decisions. The
    // signed proof below uses a distinct regeneration marker, not a fake word.
    if(combined){for(const c of combinedReadings)overrides[c.word+'#'+c.occurrence]=c.reading;}
    else if(!regenerate)overrides[targetWord+'#'+occurrence]=ipa;
    // A throttled aligner must not discard a paid synthesis. This pending
    // proof binds the exact bytes and pronunciation to this admin, verse
    // and parent revision. Retrying alignment cannot publish audio.
    const trialFields = (encoded, ssml = '') => ({audio:encoded,ssml,ipa:directRespell||original||regenerate||combined?'':ipa,corrections:combined?combinedReadings:undefined,regenerate:regenerate===true,original:original===true,directRespell:directRespell||undefined,parent:previousHash});
    const pendingTiming = async (encoded, digest, ssml = '', timingError = '') => {
      const pendingToken=await proof(key,['pending-timing',user.id,ref,text,word,occurrence,ipa,previousHash,digest]);
      return Response.json({...trialFields(encoded,ssml),pendingToken,timingPending:true,timingError});
    };
    const finishTiming = async (encoded, bytes, digest, ssml = '') => {
      const responseFields = trialFields(encoded,ssml);
      const started=Date.now();
      console.info('Audit timestamps started',ref);
      let measured;
      if(rpReference===true&&actorId.startsWith('grouped-rp-batch-')){
        let decoder:any;
        try{
          const {MPEGDecoder}=await import('npm:mpg123-decoder@1.0.3');
          decoder=new MPEGDecoder();
          let timer;try{await Promise.race([decoder.ready,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Decoder initialization timed out')),8000);})]);}finally{clearTimeout(timer);}
          const decoded=decoder.decode(bytes);
          const input=decoded.channelData[0], rate=decoded.sampleRate;
          if(!input?.length||!rate||decoded.errors?.length||input.length/rate>30)throw Error('Reference audio exceeds limits or decoding failed');
          const n=Math.floor(input.length*16000/rate), wav=new Uint8Array(44+n*2), v=new DataView(wav.buffer);
          for(const [offset,tag] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']] as const)wav.set(new TextEncoder().encode(tag),offset);
          v.setUint32(4,wav.length-8,true);v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,16000,true);v.setUint32(28,32000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);v.setUint32(40,n*2,true);
          for(let i=0;i<n;i++){const p=i*rate/16000,j=Math.floor(p),f=p-j;const x=input[j]*(1-f)+(input[Math.min(j+1,input.length-1)]||0)*f;v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,x))*32767),true);}
          const assessed=await assessAuditReference(text,{bytes:wav,duration:n/16000},key);
          if(assessed.words)measured={ref,chapter_key:ref.split(':').slice(0,2).join(':'),voice:VOICE,audio_hash:digest,audio_url:'',words:assessed.words,duration:n/16000,alignment_source:'azure_reference'};
        }catch(e){console.warn('RP reference recovery unavailable',String(e).slice(0,150));}
        finally{try{decoder?.free();}catch{}}
      }
      if(!measured)try {
        measured=await measureRecordedWords({ref:ref+AUDIT_SUFFIX,voice:VOICE,url:'data:audio/mpeg;base64,'+encoded},key,bytes.buffer,{maxAttempts:1,phrases:rpTimingHints===true&&actorId.startsWith('grouped-rp-batch-')?[...new Set((text.match(/[A-Za-zÆæ]+(?:[-'][A-Za-zÆæ]+)*/g)||[]).filter(w=>w.length>=5||/^(thou|thee|hath|doth|saith|yea)$/i.test(w)))].slice(0,100):[]});
      } catch (error) {
        console.warn('Audit timestamps failed',ref,Date.now()-started,error.status||error.name);
        // The split workflow retains usable audio even if ASR stalls or fails.
        // Keep legacy try's existing error behavior for non-throttling failures.
        if (error.status!==429 && action!=='measure')throw error;
        return await pendingTiming(encoded,digest,ssml,error.status===429?'Azure is temporarily limiting timestamp requests. Audio is ready; retry timestamps without generating the voice again.':'Timestamp measurement failed: '+String(error.message||error).slice(0,160)+'. Audio is ready; retry timestamps without generating the voice again.');
      }
      if(measured.audio_hash!==digest||!Number.isFinite(measured.duration)||measured.duration<=0)throw new Error('Alignment did not match the trial audio. Try again.');
      const duplicate=unexpectedRepeatedPhrase(text,measured.words); if(duplicate)return duplicateError(duplicate);
      const trialToken=await proof(key,[user.id,ref,text,word,occurrence,ipa,previousHash,digest,measured]);
      console.info('Audit timestamps completed',ref,Date.now()-started);
      const alignmentToken=await proof(key,['pending-timing',user.id,ref,text,word,occurrence,ipa,previousHash,digest]);
      return Response.json({...responseFields,timing:measured,token:trialToken,alignmentToken});
    };
    if(action==='align-reference'||action==='align-manual'){
      if(typeof audio!=='string'||!audio.length||audio.length>2000000||typeof token!=='string'||! /^[a-f0-9]{64}$/.test(token))return Response.json({error:'No valid retained audio trial.'},{status:400});
      if(parent!==previousHash)return Response.json({error:'The verse changed. Try again to preserve its latest fixes.'},{status:409});
      let bytes;
      try{bytes=Uint8Array.from(atob(audio),c=>c.charCodeAt(0));}catch{return Response.json({error:'Invalid trial recording'},{status:400});}
      const digest=await sha(bytes);
      const alignmentToken=await proof(key,['pending-timing',user.id,ref,text,word,occurrence,ipa,parent,digest]);
      const priorSigned=timing&&timing.audio_hash===digest?await proof(key,[user.id,ref,text,word,occurrence,ipa,parent,digest,timing]):null;
      if(token!==alignmentToken&&token!==priorSigned)return Response.json({error:'The audio or pronunciation does not match this trial.'},{status:400});
      let words,duration,source;
      if(action==='align-manual'){
        if(confirmed!==true)return Response.json({error:'Confirm that the manually entered boundaries were checked against this audio.'},{status:400});
        duration=manualDuration;
        words=checkedAuditIntervals(text,duration,manualWords);
        if(!words)return Response.json({error:'Every printed word needs a valid, strictly ordered start and end within the recording.'},{status:400});
        source='manual_review';
      }else{
        const decoded=checkedAssessmentWav(wav);
        if(!decoded)return Response.json({error:'Reference alignment requires a decoded 16 kHz mono WAV of no more than 30 seconds. Use manual alignment for longer recordings.'},{status:400});
        duration=decoded.duration;
        let assessed;
        try{assessed=await assessAuditReference(text,decoded,key);}catch(error){return Response.json({error:String(error.message||error).slice(0,180)+'; the MP3 is retained. Use manual alignment or retry.'},{status:502});}
        if(!assessed.words)return Response.json({...trialFields(audio),alignmentToken,referenceSuggestions:assessed.suggestions,referenceDuration:duration,timingError:'Reference alignment could not establish every word boundary. Check the suggestions using manual alignment.'});
        words=assessed.words;source='azure_reference';
      }
      const aligned={ref,chapter_key:ref.split(':').slice(0,2).join(':'),voice:VOICE,audio_hash:digest,audio_url:'',duration,words,alignment_source:source};
      const signed=await proof(key,[user.id,ref,text,word,occurrence,ipa,parent,digest,aligned]);
      return Response.json({...trialFields(audio),alignmentToken,timing:aligned,token:signed});
    }
    if(action==='measure'){
      if(typeof audio!=='string'||!audio.length||audio.length>2000000||typeof token!=='string'||! /^[a-f0-9]{64}$/.test(token))return Response.json({error:'No valid pending timing trial.'},{status:400});
      if(parent!==previousHash)return Response.json({error:'The verse has changed. Try the pronunciation again to preserve its latest fixes.'},{status:409});
      let bytes;
      try{bytes=Uint8Array.from(atob(audio),c=>c.charCodeAt(0));}catch{return Response.json({error:'Invalid trial recording'},{status:400});}
      const digest=await sha(bytes);
      const expected=await proof(key,['pending-timing',user.id,ref,text,word,occurrence,ipa,parent,digest]);
      if(token!==expected)return Response.json({error:'This recording does not match the pending timing trial.'},{status:400});
      return await finishTiming(audio,bytes,digest);
    }
    if (action === 'apply') {
      if (typeof audio !== 'string' || !audio.length || audio.length > 2000000 || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token))
        return Response.json({error:'Try IPA and listen to the generated verse first.'},{status:400});
      let bytes;
      try { bytes = Uint8Array.from(atob(audio), c=>c.charCodeAt(0)); } catch { return Response.json({error:'Invalid trial recording'},{status:400}); }
      const digest = await sha(bytes);
      if (!timing || timing.audio_hash !== digest || !Array.isArray(timing.words) || !timing.words.length || timing.words.length > 250 || !Number.isFinite(timing.duration) || timing.duration <= 0) return Response.json({error:'Try the pronunciation again to measure its word timestamps before publishing.'},{status:400});
      const duplicate=unexpectedRepeatedPhrase(text,timing.words); if(duplicate)return duplicateError(duplicate);
      const expected = await proof(key,[user.id,ref,text,word,occurrence,ipa,parent,digest,timing]);
      if (token !== expected) return Response.json({error:'Trial does not match this verse and IPA. Try IPA again.'},{status:400});
      const hash = await sha(encoder.encode(ref+'|'+digest+'|'+JSON.stringify(overrides)));
      if (previousHash === hash) return Response.json({ref,url:previous.url,recordingRef:previous.ref,voice:previous.voice||VOICE,createdAt:previous.created_date||null,timingVersion:previous.timing_version??null,hash,overrides,metadataAvailable:true});
      if (parent !== previousHash) return Response.json({error:'Another correction was published for this verse. Try IPA again to include it.'},{status:409});
      // Publish the very bytes the admin tested. No call to Azure here, and
      // previous library takes remain intact as restore points.
      // The bulk RP worker files on GitHub so it needs no integration credits.
      // All audit recordings use immutable GitHub assets, never Core.UploadPublicFile.
      const fileUrl = await storeOnGithub(db, 'rp-' + ref.split(':')[0], ref.replace(/:/g,'_') + '_' + hash.slice(0,16) + '.mp3', bytes, githubToken);
      if (!/^https:\/\//.test(fileUrl)) throw new Error('Audio upload did not return a permanent URL');
      const current = await latestAudit(db,ref);
      if ((current?.hash || '') !== parent) return Response.json({error:'Verse changed during upload. Try IPA again.'},{status:409});
      // Store exact-audio timing before making the recording visible.
      await db.entities.AudioTiming.create({...timing, audio_url:fileUrl});
      const savedClip=await db.entities.TtsClip.create({hash,voice:VOICE,chars:0,url:fileUrl,ref:ref+AUDIT_SUFFIX,audit_ipa:JSON.stringify(overrides),timing_version:1});
      return Response.json({ref,url:fileUrl,recordingRef:ref+AUDIT_SUFFIX,voice:VOICE,createdAt:savedClip?.created_date||null,timingVersion:1,hash,overrides,metadataAvailable:true});
    }
    if (action !== 'try' && action !== 'synthesize') return Response.json({error:'Invalid audit action'},{status:400});
    if (Date.now() - lastRequest < 1000) return Response.json({error:'Wait a second between requests'},{status:429});
    lastRequest = Date.now();

    // Verse tone is mapped by verse reference; a note has no verse of its own.
    let ssml = buildSsml(speechText(text).text, VOICE, IPA_NAMES, VERSE_REF.test(ref) ? ref : '');
    // Legacy word-wide fixes go first, then exact overrides. Each trial
    // keeps every previously approved contextual pronunciation.
    for (const [target, reading] of Object.entries(overrides).sort(([a],[b])=>Number(a.includes('#'))-Number(b.includes('#')))) {
      const [spelling,ordinal]=target.split('#');
      const index=ordinal===undefined?null:Number(ordinal);
      const expected=printedCount(text,spelling);
      let result=overrideWord(ssml,spelling,String(reading),index);
      // A deterministic single-token respelling can be mapped only when
      // it is absent from the printed verse and its spoken count agrees.
      if (result.hits===0 && expected>0) {
        const spoken=root(speechText(spelling).text);
        // The verse normaliser can join capitalised compound names even
        // when the lowercase standalone spelling is retained.
        // Contextual speech normalization turns the infinitive into re-cord.
        if(spelling==='record' && printedCount(text,'re-cord')===0 && expected===1){
          const candidate=overrideWord(ssml,'re-cord',String(reading),index,spelling);
          if(candidate.hits===expected)result=candidate;
        }
        const joined=spelling.replace(/-/g,'');
        if (joined!==spelling && printedCount(text,joined)===0) {
          const candidate=overrideWord(ssml,joined,String(reading),index,spelling);
          if(candidate.hits===expected) result=candidate;
        }
        if (result.hits===0 && spoken!==spelling && /^[a-z]+(?:[-'][a-z]+)*$/.test(spoken)
            && printedCount(text,spoken)===0) {
          const candidate=overrideWord(ssml,spoken,String(reading),index,spelling);
          if(candidate.hits===expected) result=candidate;
        }
      }
      if(!expected||result.hits!==expected||(index!==null&&(!Number.isInteger(index)||index<1||index>expected)))
        return Response.json({error:'"'+spelling+'" cannot be mapped safely from the printed verse to the spoken tokens. No audio was generated.'},{status:422});
      ssml=result.out;
    }
    // Give Dragon HD an explicit clause boundary for the reported repeated ending.
    // No spoken words or saved IPA are changed.
    if(['2KI:5:18','2KI:2:16','1KI:18:36','2SA:15:2','JDG:19:9','DEU:7:1'].includes(ref)){
      // Separate clauses without changing any printed words or IPA.
      ssml=ssml.replace(/([;:])(?= )/g,'$1<break time="300ms"/>');
    }
    if(ref==='JDG:11:35')ssml=ssml.replace('trouble me: for I have opened','trouble me: <break time="350ms"/>for I have opened');
    // Recovery only: add clause boundaries in text nodes, never inside IPA or XML attributes.
    if(rpFinalRecovery===true&&actorId.startsWith('grouped-rp-batch-')){
      const targets:Record<string,string>={'REV:12:6':'thousand|two|hundred|and|threescore','ROM:2:17':'Jew','JHN:4:9':'Jew','LUK:13:9':'well|thou|shalt','ZEC:11:16':'For|lo|that','AMO:7:6':'this','AMO:2:4':'err','DAN:5:27':'TEKEL','EZK:24:14':'it','JER:23:32':'err|by','SNG:8:1':'O','JOB:14:13':'O','JOB:10:4':'seest|thou|as|seeth','JOB:5:26':'in','2SA:3:13':'Well','DEU:1:33':'in'};
      const pattern=targets[ref];
      if(pattern){
        const re=new RegExp('\\b('+pattern+')\\b','gi');
        ssml=ssml.replace(/<(phoneme|sub)\b[^>]*>[^<]*<\/\1>|<[^>]+>|[^<]+/g,part=>{
          if(/^<(phoneme|sub)\b/.test(part)){
            const inner=part.replace(/<[^>]+>/g,'');
            return new RegExp('^(?:'+pattern+')$','i').test(inner)?'<break time="300ms"/>'+part+'<break time="300ms"/>':part;
          }
          return part.startsWith('<')?part:part.replace(re,'<break time="300ms"/>$1<break time="300ms"/>');
        });
      }
    }
    if(rpDistinctRecovery===true&&actorId.startsWith('grouped-rp-batch-')){
      ssml=ssml.replace(/<(phoneme|sub)\b[^>]*>[^<]*<\/\1>|<[^>]+>|[^<]+/g,part=>part.startsWith('<')?part:part.replace(/\b(O|Ah|See|Well|in|of|that|thou|wild|ass|as)\b/gi,'<break time="180ms"/>$1<break time="180ms"/>'));
    }
    if(rpSlowRecovery===true&&actorId.startsWith('grouped-rp-batch-')){
      ssml=ssml.replace(/<(phoneme|sub)\b[^>]*>[^<]*<\/\1>|<[^>]+>|[^<]+/g,part=>part.startsWith('<')?part:part.replace(/\b(in|of|thou|See|Well)\b(?=[\s,;:]|$)/gi,'$1<break time="100ms"/>'));
    }
    if(rpRecovery===true&&actorId.startsWith('grouped-rp-batch-')){
      ssml=ssml.replace(/<(phoneme|sub)\b[^>]*>[^<]*<\/\1>|<[^>]+>|[^<]+/g,part=>part.startsWith('<')?part:part.replace(/([,;:])(?=\s)/g,'$1<break time="220ms"/>'));
    }
    const started=Date.now();
    console.info('Audit synthesis started',ref);
    const response = await fetch('https://southeastasia.tts.speech.microsoft.com/cognitiveservices/v1', {
      method:'POST',
      headers:{'Ocp-Apim-Subscription-Key':key,'Content-Type':'application/ssml+xml','X-Microsoft-OutputFormat':'audio-24khz-48kbitrate-mono-mp3','User-Agent':'kjb-reader-admin'},
      body:ssml,
      signal:AbortSignal.timeout(30000),
    });
    if (!response.ok) return Response.json({error:'Azure synthesis failed: ' + response.status},{status:502});
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = '';
    for (let i=0;i<bytes.length;i+=8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
    // Measure this take only, before listening/approval. No second synthesis.
    const digest = await sha(bytes);
    console.info('Audit synthesis completed',ref,Date.now()-started);
    if(action==='synthesize')return await pendingTiming(btoa(binary),digest,ssml);
    return await finishTiming(btoa(binary),bytes,digest,ssml);
  } catch (e) {
    console.warn('Audit request failed', (e as Error)?.name || 'Error');
    return Response.json({error:'Pronunciation request failed: ' + String((e as Error)?.message || e).slice(0,200)},{status:500});
  }
},'i').test(inner)?'<break time="300ms"/>'+part+'<break time="300ms"/>':part;}
          return part.startsWith('<')?part:part.replace(re,'<break time="300ms"/>$1<break time="300ms"/>');
        });
      }
    }
    if(rpDistinctRecovery===true&&actorId.startsWith('grouped-rp-batch-')){
      ssml=ssml.replace(/<(phoneme|sub)\b[^>]*>[^<]*<\/\1>|<[^>]+>|[^<]+/g,part=>part.startsWith('<')?part:part.replace(/\b(O|Ah|See|Well|in|of|that|thou|wild|ass|as)\b/gi,'<break time="180ms"/>$1<break time="180ms"/>'));
    }
    if(rpSlowRecovery===true&&actorId.startsWith('grouped-rp-batch-')){
      ssml=ssml.replace(/<(phoneme|sub)\b[^>]*>[^<]*<\/\1>|<[^>]+>|[^<]+/g,part=>part.startsWith('<')?part:part.replace(/\b(in|of|thou|See|Well)\b(?=[\s,;:]|$)/gi,'$1<break time="100ms"/>'));
    }
    if(rpRecovery===true&&actorId.startsWith('grouped-rp-batch-')){
      ssml=ssml.replace(/<(phoneme|sub)\b[^>]*>[^<]*<\/\1>|<[^>]+>|[^<]+/g,part=>part.startsWith('<')?part:part.replace(/([,;:])(?=\s)/g,'$1<break time="220ms"/>'));
    }
    const started=Date.now();
    console.info('Audit synthesis started',ref);
    const response = await fetch('https://southeastasia.tts.speech.microsoft.com/cognitiveservices/v1', {
      method:'POST',
      headers:{'Ocp-Apim-Subscription-Key':key,'Content-Type':'application/ssml+xml','X-Microsoft-OutputFormat':'audio-24khz-48kbitrate-mono-mp3','User-Agent':'kjb-reader-admin'},
      body:ssml,
      signal:AbortSignal.timeout(30000),
    });
    if (!response.ok) return Response.json({error:'Azure synthesis failed: ' + response.status},{status:502});
    const bytes = new Uint8Array(await response.arrayBuffer());
    let binary = '';
    for (let i=0;i<bytes.length;i+=8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192));
    // Measure this take only, before listening/approval. No second synthesis.
    const digest = await sha(bytes);
    console.info('Audit synthesis completed',ref,Date.now()-started);
    if(action==='synthesize')return await pendingTiming(btoa(binary),digest,ssml);
    return await finishTiming(btoa(binary),bytes,digest,ssml);
  } catch (e) {
    console.warn('Audit request failed', (e as Error)?.name || 'Error');
    return Response.json({error:'Pronunciation request failed: ' + String((e as Error)?.message || e).slice(0,200)},{status:500});
  }
}