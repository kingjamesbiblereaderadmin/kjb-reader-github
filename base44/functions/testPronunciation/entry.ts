import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { secrets } from 'base44:runtime';
import { buildSsml } from '../../shared/speechSsml.ts';
import { speechText, IPA_NAMES } from '../../shared/speechText.ts';

// Admin-only word audit: voices one PCE verse with Ryan Dragon HD exactly as
// the shared engine would, optionally trying a different IPA on one word.
const VOICE = 'en-GB-Ryan:DragonHDLatestNeural';
const escapeXml = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
let lastRequest = 0;
const AUDIT_SUFFIX = ':p999999';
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

function overrideWord(ssml: string, word: string, ipa: string) {
  const match = new RegExp("(?<![A-Za-z&])" + word + "(?![A-Za-z])", 'gi');
  const wrap = (w: string) => '<phoneme alphabet="ipa" ph="' + escapeXml(ipa) + '">' + w + '</phoneme>';
  let hits = 0;
  const out = ssml.replace(/<(phoneme|sub)\b[^>]*>([^<]*)<\/\1>|<[^>]+>|[^<]+/g, (part, tag, inner) => {
    if (tag) {
      if (inner.toLowerCase() !== word.toLowerCase()) return part;
      hits++; return wrap(inner);
    }
    if (part.startsWith('<')) return part;
    return part.replace(match, w => { hits++; return wrap(w); });
  });
  return { out, hits };
}

export default async function(req: Request) {
  try {
    const client = createClientFromRequest(req);
    const user = await client.auth.me().catch(()=>null);
    if (user?.role !== 'admin') return Response.json({error:'Forbidden'},{status:403});
    const {ref, text, word = '', ipa = '', action = 'try', audio, token, parent = ''} = await req.json().catch(()=>({}));
    if (typeof ref !== 'string' || !/^[A-Z0-9]{3}:\d{1,3}:[1-9]\d{0,2}$/.test(ref) || typeof text !== 'string' || !text.trim() || text.length > 1000
      || typeof word !== 'string' || !/^[a-z][a-z'-]{0,79}$/i.test(word)
      || typeof ipa !== 'string' || !ipa.trim() || !/^[a-zɐ-ʯˈˌːˑ. ̩̃]{1,120}$/u.test(ipa)) {
      return Response.json({error:'Invalid verse or IPA'},{status:400});
    }
    const key = secrets.get('Azure');
    if (!key) return Response.json({error:'Configure the Azure backend secret first'},{status:503});
    const db = client.asServiceRole;
    const previous = await latestAudit(db, ref);
    const previousHash = previous?.hash || '';
    const overrides = { ...(previous?.audit_ipa ? JSON.parse(previous.audit_ipa) : {}), [word.toLowerCase()]: ipa };
    if (action === 'apply') {
      if (typeof audio !== 'string' || !audio.length || audio.length > 2000000 || typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token))
        return Response.json({error:'Try IPA and listen to the generated verse first.'},{status:400});
      let bytes;
      try { bytes = Uint8Array.from(atob(audio), c=>c.charCodeAt(0)); } catch { return Response.json({error:'Invalid trial recording'},{status:400}); }
      const digest = await sha(bytes);
      const expected = await proof(key,[user.id,ref,text,word,ipa,parent,digest]);
      if (token !== expected) return Response.json({error:'Trial does not match this verse and IPA. Try IPA again.'},{status:400});
      const hash = await sha(encoder.encode(ref+'|'+digest+'|'+JSON.stringify(overrides)));
      if (previousHash === hash) return Response.json({ref,url:previous.url,hash});
      if (parent !== previousHash) return Response.json({error:'Another correction was published for this verse. Try IPA again to include it.'},{status:409});
      // Publish the very bytes the admin tested. No call to Azure here, and
      // previous library takes remain intact as restore points.
      const file = new File([bytes], 'kjb-audit-'+hash.slice(0,16)+'.mp3', {type:'audio/mpeg'});
      const upload = await db.integrations.Core.UploadPublicFile({file});
      if (!/^https:\/\//.test(upload?.file_url || '')) throw new Error('Audio upload did not return a permanent URL');
      const current = await latestAudit(db,ref);
      if ((current?.hash || '') !== parent) return Response.json({error:'Verse changed during upload. Try IPA again.'},{status:409});
      await db.entities.TtsClip.create({hash,voice:VOICE,chars:0,url:upload.file_url,ref:ref+AUDIT_SUFFIX,audit_ipa:JSON.stringify(overrides),timing_version:0});
      return Response.json({ref,url:upload.file_url,hash});
    }
    if (action !== 'try') return Response.json({error:'Invalid audit action'},{status:400});
    if (Date.now() - lastRequest < 1000) return Response.json({error:'Wait a second between requests'},{status:429});
    lastRequest = Date.now();

    let ssml = buildSsml(speechText(text).text, VOICE, IPA_NAMES, ref);
    for (const [target, reading] of Object.entries(overrides)) {
      const result = overrideWord(ssml, target, String(reading));
      if (!result.hits) return Response.json({error:'"' + target + '" is respelled by the engine in this verse; the IPA cannot safely be applied here'},{status:422});
      ssml = result.out;
    }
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
    const trialToken = await proof(key,[user.id,ref,text,word,ipa,previousHash,await sha(bytes)]);
    return Response.json({audio:btoa(binary), ssml, token:trialToken, parent:previousHash});
  } catch (e) {
    return Response.json({error:'Pronunciation synthesis failed: ' + String((e as Error)?.message || e).slice(0,200)},{status:500});
  }
}
