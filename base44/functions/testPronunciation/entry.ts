import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { secrets } from 'base44:runtime';
import { buildSsml } from '../../shared/speechSsml.ts';
import { speechText, IPA_NAMES } from '../../shared/speechText.ts';

// Admin-only word audit: voices one PCE verse with Ryan Dragon HD exactly as
// the shared engine would, optionally trying a different IPA on one word.
const VOICE = 'en-GB-Ryan:DragonHDLatestNeural';
const escapeXml = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
let lastRequest = 0;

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
    const user = await createClientFromRequest(req).auth.me().catch(()=>null);
    if (user?.role !== 'admin') return Response.json({error:'Forbidden'},{status:403});
    const {ref, text, word = '', ipa = ''} = await req.json();
    if (typeof ref !== 'string' || ref.length > 60 || typeof text !== 'string' || !text.trim() || text.length > 1000
      || typeof word !== 'string' || !/^[a-z][a-z'-]{0,79}$/i.test(word)
      || typeof ipa !== 'string' || !ipa.trim() || !/^[a-zɐ-ʯˈˌːˑ. ̩̃]{1,120}$/u.test(ipa)) {
      return Response.json({error:'Invalid verse or IPA'},{status:400});
    }
    const key = secrets.get('Azure');
    if (!key) return Response.json({error:'Configure the Azure backend secret first'},{status:503});
    if (Date.now() - lastRequest < 1000) return Response.json({error:'Wait a second between requests'},{status:429});
    lastRequest = Date.now();

    let ssml = buildSsml(speechText(text).text, VOICE, IPA_NAMES, ref);
    if (word && ipa) {
      const result = overrideWord(ssml, word, ipa);
      if (!result.hits) return Response.json({error:'"' + word + '" is respelled by the engine in this verse, so IPA cannot be tried on it here'},{status:422});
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
    return Response.json({audio:btoa(binary), ssml});
  } catch (e) {
    return Response.json({error:'Pronunciation synthesis failed: ' + String((e as Error)?.message || e).slice(0,200)},{status:500});
  }
}
