// Speaks a pasted IPA string with the Azure voice, using SSML phoneme tags so
// the phonemes are pronounced directly instead of being guessed from English
// spelling. Admin only (Dev Tools). Returns a small base64 mp3 to play.
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { secrets } from 'base44:runtime';

const REGION = 'southeastasia';
const MAX_CHARS = 600;
const VOICES: Record<string, string> = { uk: 'en-GB-RyanNeural', us: 'en-US-GuyNeural' };

const xmlEscape = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

function buildSsml(ipa: string, voice: string) {
  const clean = ipa.replace(/^[/[]+/, '').replace(/[/\]]+$/, '').trim();
  const body = clean
    .split(/\s+/)
    .filter(Boolean)
    .map((token) => {
      const m = token.match(/^([^\p{L}\p{M}ˈˌː]*)(.+?)([.,;:!?]*)$/u);
      const lead = m ? m[1] : '';
      const core = m ? m[2] : token;
      const tail = m ? m[3] : '';
      return xmlEscape(lead)
        + `<phoneme alphabet="ipa" ph="${xmlEscape(core)}">${xmlEscape(core)}</phoneme>`
        + xmlEscape(tail);
    })
    .join(' ');
  return `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-GB'><voice name='${xmlEscape(voice)}'>${body}</voice></speak>`;
}

export default async function (req: Request) {
  try {
    const user = await createClientFromRequest(req).auth.me().catch(() => null);
    if (user?.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const { ipa, accent } = await req.json();
    if (typeof ipa !== 'string' || !ipa.trim()) return Response.json({ error: 'Paste some IPA first' }, { status: 400 });
    if (ipa.length > MAX_CHARS) return Response.json({ error: 'Too long. Paste a shorter passage.' }, { status: 400 });

    const key = secrets.get('Azure');
    if (!key) return Response.json({ error: 'Speech key is not configured' }, { status: 503 });

    const voice = VOICES[accent === 'us' ? 'us' : 'uk'];
    const ssml = buildSsml(ipa, voice);
    const response = await fetch(`https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'kjb-reader',
      },
      body: ssml,
      signal: AbortSignal.timeout(30000),
    });
    if (!response.ok) return Response.json({ error: `Speech service ${response.status}` }, { status: 502 });
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (!bytes.byteLength) return Response.json({ error: 'Speech service returned no audio' }, { status: 502 });

    let binary = '';
    for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i]);
    return Response.json({ audio: btoa(binary), mime: 'audio/mpeg' });
  } catch (err) {
    return Response.json({ error: err?.message || 'Could not speak that IPA' }, { status: 500 });
  }
}