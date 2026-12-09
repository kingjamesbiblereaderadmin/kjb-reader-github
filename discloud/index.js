// Recording runner for the KJB Reader voice library.
//
// It does the three things the app does when it voices a verse, minus the part
// that needs integration credits: ask the app which verses are still unvoiced
// (pendingRecordings hands over the ref and the exact spoken text), voice them
// with Azure, and hand the published URLs back to ttsBulk's `store` mode, which
// files them into the same clip library the reader already reads.
//
// Word timing is not done here: the app's own alignment pass picks these rows up
// automatically because discloud.dev is already on its approved-storage list.
//
// Env:
//   AZURE_KEY        Azure Speech key (required to voice)
//   AZURE_REGION     default southeastasia
//   VOICE            default en-GB-RyanNeural
//   PUBLIC_URL       the address this container is reached at, no trailing slash
//   APP_URL          default https://kingjamesbiblereader.base44.app
//   TTS_BULK_TOKEN   the app's bulk token, required on every call here
//   PORT             default 8080

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';

const AZURE_KEY = process.env.AZURE_KEY || process.env.AZURE_SPEECH_KEY || '';
const REGION = process.env.AZURE_REGION || 'southeastasia';
const VOICE = process.env.VOICE || 'en-GB-RyanNeural';
const PUBLIC_URL = (process.env.PUBLIC_URL || '').replace(/\/$/, '');
const APP_URL = (process.env.APP_URL || 'https://kingjamesbiblereader.base44.app').replace(/\/$/, '');
const TOKEN = process.env.TTS_BULK_TOKEN || '';
const PORT = Number(process.env.PORT || 8080);
const AUDIO_DIR = process.env.AUDIO_DIR || path.join(process.cwd(), 'audio');
const QUEUE_FILE = path.join(AUDIO_DIR, 'queue.json');
const PARALLEL = 8;
const STORE_BATCH = 40;

let running = null;
const progress = { voiced: 0, stored: 0, failed: 0, remaining: null, startedAt: null, finishedAt: null, error: null };

const xmlEscape = (value) => value
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

const fileName = (ref) => `${crypto.createHash('sha256').update(`${VOICE}|${ref}`).digest('hex').slice(0, 32)}.mp3`;

// The app hands over finished SSML (pendingRecordings `ssml`), because the
// pronunciation pins live in <phoneme> tags: a line voiced from its plain text
// loses every one of them, and the British voice then says "pahss" for "pass"
// (heard as "pause") and reads each pinned name off its letters. plainSsml is
// only for a queue file saved before those were sent.
const plainSsml = (text) => `<speak version='1.0' xmlns='http://www.w3.org/2001/10/synthesis' xml:lang='en-GB'><voice name='${xmlEscape(VOICE)}'>${xmlEscape(text)}</voice></speak>`;

async function voice(ssml) {
  for (let attempt = 0; ; attempt += 1) {
    const res = await fetch(`https://${REGION}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': AZURE_KEY,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'kjb-reader-runner',
      },
      body: ssml,
      signal: AbortSignal.timeout(30000),
    });
    if (res.ok) {
      const bytes = Buffer.from(await res.arrayBuffer());
      if (!bytes.length) throw new Error('empty audio');
      return bytes;
    }
    // A burst can be pushed back on for rate; wait it out rather than losing the
    // verse, because a lost verse has to be voiced again from scratch.
    if ((res.status === 429 || res.status >= 500) && attempt < 4) {
      await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      continue;
    }
    throw new Error(`azure ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`);
  }
}

async function store(rows) {
  const res = await fetch(`${APP_URL}/functions/ttsBulk`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-kjb-bulk-token': TOKEN },
    body: JSON.stringify({ voice: VOICE, store: rows }),
    signal: AbortSignal.timeout(60000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `store ${res.status}`);
  return data.stored || 0;
}

async function fetchQueue() {
  const res = await fetch(`${APP_URL}/functions/pendingRecordings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-kjb-bulk-token': TOKEN },
    body: JSON.stringify({}),
    signal: AbortSignal.timeout(300000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `pending ${res.status}`);
  return Array.isArray(data.items) ? data.items : [];
}

async function job(limit) {
  await fs.mkdir(AUDIO_DIR, { recursive: true });
  let queue = [];
  try {
    queue = JSON.parse(await fs.readFile(QUEUE_FILE, 'utf8'));
  } catch {}
  // A saved queue is resumed so a restart does not re-ask for 9,000 verses.
  if (!queue.length) queue = await fetchQueue();
  progress.remaining = queue.length;
  progress.startedAt = new Date().toISOString();
  progress.finishedAt = null;
  progress.error = null;

  const cap = limit > 0 ? Math.min(limit, queue.length) : queue.length;
  let done = 0;
  while (done < cap) {
    const slice = queue.slice(done, done + STORE_BATCH * PARALLEL);
    const rows = [];
    let at = 0;
    await Promise.all(Array.from({ length: PARALLEL }, async () => {
      for (;;) {
        const item = slice[at++];
        if (!item) return;
        try {
          const name = fileName(item.ref);
          const bytes = await voice(item.ssml || plainSsml(item.text));
          await fs.writeFile(path.join(AUDIO_DIR, name), bytes);
          rows.push({ ref: item.ref, url: `${PUBLIC_URL}/audio/${name}`, chars: item.text.length });
          progress.voiced += 1;
        } catch (error) {
          progress.failed += 1;
          console.error(`[voice] ${item.ref}: ${error.message}`);
        }
      }
    }));
    if (rows.length) progress.stored += await store(rows);
    done += slice.length;
    progress.remaining = Math.max(0, queue.length - done);
    // The queue file shrinks as work completes, so a restart never redoes it.
    await fs.writeFile(QUEUE_FILE, JSON.stringify(queue.slice(done)));
  }
  progress.finishedAt = new Date().toISOString();
  return { ...progress, voicedNow: done };
}

const send = (res, status, body, type = 'application/json') => {
  res.writeHead(status, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const given = req.headers['x-kjb-bulk-token'] || url.searchParams.get('token') || '';

  if (url.pathname === '/health') {
    const files = await fs.readdir(AUDIO_DIR).catch(() => []);
    return send(res, 200, { ok: true, voice: VOICE, publicUrl: PUBLIC_URL || null, clips: files.filter((f) => f.endsWith('.mp3')).length, running: Boolean(running), progress });
  }

  const audio = url.pathname.match(/^\/audio\/([a-f0-9]{32}\.mp3)$/);
  if (audio) {
    try {
      const bytes = await fs.readFile(path.join(AUDIO_DIR, audio[1]));
      return send(res, 200, bytes, 'audio/mpeg');
    } catch {
      return send(res, 404, { error: 'not_found' });
    }
  }

  if (url.pathname === '/run') {
    if (!TOKEN || given !== TOKEN) return send(res, 403, { error: 'forbidden' });
    if (running) return send(res, 409, { busy: true, progress });
    if (!AZURE_KEY) return send(res, 503, { error: 'AZURE_KEY is not set' });
    if (!PUBLIC_URL) return send(res, 503, { error: 'PUBLIC_URL is not set' });
    running = job(Number(url.searchParams.get('limit') || 0))
      .catch((error) => { progress.error = error.message; return { error: error.message }; })
      .finally(() => { running = null; });
    const result = await running;
    return send(res, result.error ? 500 : 200, result);
  }

  return send(res, 404, { error: 'not_found' });
});

server.listen(PORT, () => console.log(`recording runner on :${PORT} voice ${VOICE}`));