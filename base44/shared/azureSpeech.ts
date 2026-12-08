// Azure speech, one line at a time, for the GitHub clip recorder.
//
// ttsBulk keeps its own copy of this call because it falls back to the speech
// proxy when the app has no key; this one is the direct path only.

import { secrets } from 'base44:runtime';

const REGION = 'southeastasia';

const xmlEscape = (value: string) => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;');

const escapeRe = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Words with a dictionary transcription are wrapped in a phoneme tag, so the
// voice says the cited IPA instead of guessing at the letters. Every other word
// travels as plain text. The map is the Wiktionary table from speechText.ts.
function ssmlBody(text: string, ipa: Record<string, string>) {
  const words = Object.keys(ipa || {}).sort((a, b) => b.length - a.length);
  if (!words.length) return xmlEscape(text);
  const re = new RegExp(`\\b(${words.map(escapeRe).join('|')})\\b`, 'gi');
  let out = '';
  let last = 0;
  let match;
  while ((match = re.exec(text)) !== null) {
    const said = ipa[match[0].toLowerCase()];
    out += xmlEscape(text.slice(last, match.index));
    out += `<phoneme alphabet="ipa" ph="${xmlEscape(said)}">${xmlEscape(match[0])}</phoneme>`;
    last = match.index + match[0].length;
  }
  return out + xmlEscape(text.slice(last));
}

export function buildSsml(text: string, voice: string, ipa: Record<string, string> = {}) {
  return `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-GB'><voice name='${xmlEscape(voice)}'>${ssmlBody(text, ipa)}</voice></speak>`;
}

export async function synthesizeSpeech(text: string, voice: string, ipa: Record<string, string> = {}) {
  const key = secrets.get('Azure');
  if (!key) throw new Error('Speech key is not configured');
  const ssml = buildSsml(text, voice, ipa);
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
  if (!response.ok) {
    const error = new Error(`Speech service ${response.status}`);
    (error as any).status = response.status;
    throw error;
  }
  const audio = await response.arrayBuffer();
  if (!audio.byteLength) throw new Error('Speech service returned no audio');
  return new Uint8Array(audio);
}