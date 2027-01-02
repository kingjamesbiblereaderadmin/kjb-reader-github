import { timingReference } from './timingScope.ts';

// Only stored, approved Bible recordings reach this helper. Inline recordings
// are decoded in memory, never sent back to the database as oversized queries.
export async function measureRecordedWords(row, key, recordedBytes?: ArrayBuffer, {maxAttempts=3, phrases=[] as string[]} = {}) {
  const inline = /^data:audio\/mpeg;base64,[A-Za-z0-9+/=]+$/.test(row.url);
  if (row.url.length > 2100000) throw new Error('Recording exceeds alignment bounds');
  // github.com is a clip's public release address; it redirects to
  // objects.githubusercontent.com, which is where the bytes actually come from.
  if (!inline && !/^https:\/\/([a-z0-9-]+\.)*(base44\.app|base44\.com|wixstatic\.com|discloud\.dev|github\.com|githubusercontent\.com)\//i.test(row.url)) throw new Error('Recording is not on approved storage');
  const bytes = recordedBytes ?? await (async () => {
  const response = await fetch(row.url, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw new Error(`Recording download: ${response.status}`);
  return response.arrayBuffer();
  })();
  if (!bytes.byteLength || bytes.byteLength > 1500000) throw new Error('Recording exceeds alignment bounds');
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  const audioHash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
  const form = new FormData();
  form.append('audio', new Blob([bytes], { type: 'audio/mpeg' }), 'verse.mp3');
  form.append('definition', JSON.stringify({ locales: ['en-GB'], wordLevelTimestampsEnabled: true, profanityFilterMode: 'None', ...(phrases.length?{phraseList:{phrases,biasingWeight:1.2}}:{}) }));
  let result: Response;
  // Throttling is an alignment-service error, not a synthesis error.
  // Retry the same MP3, honoring Retry-After when the delay fits this request.
  for (let attempt=0;;attempt++) {
    result = await fetch('https://southeastasia.api.cognitive.microsoft.com/speechtotext/transcriptions:transcribe?api-version='+(phrases.length?'2025-10-15':'2024-11-15'), {
      method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': key }, body: form, signal: AbortSignal.timeout(30000),
    });
    if (result.ok) break;
    if (result.status===429 && attempt+1<maxAttempts) {
      const header=result.headers.get('Retry-After');
      const delay=header&&Number.isFinite(Number(header))?Number(header)*1000:header&&Number.isFinite(Date.parse(header))?Date.parse(header)-Date.now():1500*2**attempt;
      if(delay<=12000){await result.body?.cancel().catch(()=>{});await new Promise(resolve=>setTimeout(resolve,Math.max(500,delay)));continue;}
    }
    const error = new Error('Word timestamp service: '+result.status);
    error.status = result.status;
    throw error;
  }
  const data = await result.json();
  const words = (data.phrases || []).flatMap((p) => p.words || []).map((w) => ({ text: String(w.text).slice(0, 100), start: w.offsetMilliseconds / 1000, end: (w.offsetMilliseconds + w.durationMilliseconds) / 1000 })).sort((a, b) => a.start - b.start);
  if (!words.length || words.length > 250 || words.some((w) => !Number.isFinite(w.start) || !Number.isFinite(w.end) || w.start < 0 || w.end < w.start)) throw new Error('No usable recorded word timestamps');
  const ref = timingReference(row.ref);
  return { ref, chapter_key: ref.split(':').slice(0, 2).join(':'), voice: row.voice, audio_hash: audioHash, audio_url: inline ? '' : row.url, duration: data.durationMilliseconds / 1000, words };
}