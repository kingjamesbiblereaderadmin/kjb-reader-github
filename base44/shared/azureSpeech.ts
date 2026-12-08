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

export async function synthesizeSpeech(text: string, voice: string) {
  const key = secrets.get('Azure');
  if (!key) throw new Error('Speech key is not configured');
  const ssml = `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-GB'><voice name='${xmlEscape(voice)}'>${xmlEscape(text)}</voice></speak>`;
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