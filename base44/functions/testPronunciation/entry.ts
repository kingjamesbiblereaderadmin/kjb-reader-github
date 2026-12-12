import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { secrets } from 'base44:runtime';
const escapeXml = (s: string) => s.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]!));
let lastRequest = 0;
export default async function(req: Request) {
  try {
    const user = await createClientFromRequest(req).auth.me().catch(()=>null);
    if (user?.role !== 'admin') return Response.json({error:'Forbidden'},{status:403});
    const {items,rate=0.85} = await req.json();
    if (!Array.isArray(items) || items.length<1 || items.length>10 || typeof rate !== 'number' || !Number.isFinite(rate) || rate<0.5 || rate>1.2 || items.some(i=>!i || typeof i.word!=='string' || !/^[a-z][a-z'-]{0,79}$/i.test(i.word) || typeof i.ipa!=='string' || !/^[a-zɐ-ʯˈˌːˑ. ̩̃]{0,120}$/u.test(i.ipa))) return Response.json({error:'Invalid pronunciation request (maximum 10 words)'},{status:400});
    const key=secrets.get('Azure');
    if (!key) return Response.json({error:'Configure the Azure backend secret first'},{status:503});
    if(Date.now()-lastRequest<2000) return Response.json({error:'Wait two seconds between requests'},{status:429});
    lastRequest=Date.now();
    const body=items.map(i=>i.ipa ? '<phoneme alphabet="ipa" ph="'+escapeXml(i.ipa)+'">'+escapeXml(i.word)+'</phoneme>' : escapeXml(i.word)).join('<break time="1000ms"/>');
    const ssml='<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="en-GB"><voice name="en-US-RyanMultilingualNeural"><lang xml:lang="en-GB"><prosody rate="'+Math.round((rate-1)*100)+'%">'+body+'</prosody></lang></voice></speak>';
    const response=await fetch('https://southeastasia.tts.speech.microsoft.com/cognitiveservices/v1',{method:'POST',headers:{'Ocp-Apim-Subscription-Key':key,'Content-Type':'application/ssml+xml','X-Microsoft-OutputFormat':'audio-24khz-48kbitrate-mono-mp3','User-Agent':'kjb-reader-admin'},body:ssml,signal:AbortSignal.timeout(30000)});
    if(!response.ok) return Response.json({error:'Azure synthesis failed: '+response.status},{status:502});
    const bytes=new Uint8Array(await response.arrayBuffer());
    let binary=''; for(let i=0;i<bytes.length;i+=8192) binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return Response.json({audio:btoa(binary)});
  } catch {return Response.json({error:'Pronunciation synthesis failed'},{status:500});}
}
