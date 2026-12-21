// Bulk verse audio for the Bible-wide voice library.
//
// The one-at-a-time endpoint costs two entity operations per verse (a cache
// lookup and a row write), which runs into the platform's per-minute entity
// limit long before Azure's own limits: past roughly 70 verses a minute some
// rows silently failed to save, so those verses were billed again on their next
// listen. This endpoint does the same work in batches — one lookup for the whole
// batch, one bulk row write — so a batch of twenty costs two entity operations
// instead of forty and nothing falls out of the cache.
//
// Rows are written with the same hash ttsVerse uses (azure|voice|ref:<ref>), so
// a verse voiced here is a cache hit for the reader, and vice versa.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { secrets } from 'base44:runtime';
import { speechText, IPA_NAMES } from '../../shared/speechText.ts';
import { clipName, clipUrl, loadClipRelease, uploadClip } from '../../shared/githubClips.ts';
import { githubHeaders } from '../../shared/audioArchive.ts';
import { buildSsml, isRyanVoice } from '../../shared/speechSsml.ts';
import { recordingHoldCheck, heldRecordingResult } from '../../shared/recordingHold.ts';

const ENGINE = 'azure';

// Platform storage uploads are billed as integration credits. When the
// workspace's credits run out every line is voiced and then thrown away
// (upload_failed), paying Azure for audio nobody can play. The clip releases on
// GitHub cost nothing and serve each file at a permanent public URL, so a line
// whose storage upload is refused is filed there instead.
let github: Promise<{ headers: any; releases: Map<string, Promise<any>> }> | null = null;
let githubQueue: Promise<void> = Promise.resolve();
let githubNextAt = 0;

function githubContext(client: any) {
  if (!github) {
    github = (async () => {
      const { accessToken } = await client.asServiceRole.connectors.getConnection('github');
      return { headers: githubHeaders(accessToken), releases: new Map<string, Promise<any>>() };
    })();
  }
  return github;
}

// GitHub refuses bursts, so one clip goes up at a time, spaced under its limit.
function pacedGithubUpload(work: () => Promise<void>) {
  const run = githubQueue.then(async () => {
    const wait = githubNextAt - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    githubNextAt = Date.now() + 900;
    await work();
  });
  githubQueue = run.then(() => {}, () => {});
  return run;
}

async function uploadClipToGithub(client: any, ref: string, bytes: Uint8Array) {
  const { headers, releases } = await githubContext(client);
  const book = String(ref).split(':')[0];
  if (!releases.has(book)) {
    const opening = loadClipRelease(headers, book);
    releases.set(book, opening);
    opening.catch(() => releases.delete(book));
  }
  const release = await releases.get(book);
  const name = clipName(ref);
  for (let attempt = 1; ; attempt += 1) {
    try {
      await pacedGithubUpload(() => uploadClip(headers, release, name, bytes));
      return clipUrl(release.tag_name, name);
    } catch (error) {
      const message = String((error as Error)?.message || '');
      if (!/secondary rate limit|\(403\)|\(429\)/.test(message) || attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 45000));
    }
  }
}
// The app holds no Azure key of its own: the Speech key lives in the agent app,
// which voices a line and hands back the published mp3. Setting
// AZURE_SPEECH_KEY here skips the hop.
const AZURE_PROXY_URL = 'https://solene-921ed14e.base44.app/functions/ttsAzure';
const MAX_ITEMS = 40;
const MAX_CHARS = 900;
// Many lines at a time: the whole Bible is 31,102 clips and each one waits a
// couple of seconds on the speech service, so the run is only as fast as the
// number of lines in flight. Azure's standard resource takes far more than
// this at once; a line the service pushes back on for rate is waited out and
// retried, never lost, so going wide costs nothing but a moment on a burst.
const CONCURRENCY = 24;

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// ---- What the engine hears ------------------------------------------------
//
// The King James source stores every apostrophe as a placeholder byte (U+FFFD,
// and sometimes U+00B6 or U+000F) directly after a letter - "his wife\uFFFDs
// name" - and uses the same byte for a real paragraph pilcrow. Rendering
// converts them; speech used to be handed them raw, so the voice said "wife"
// and then the letter "s" as two separate words. Everything sent to the engine
// goes through here, so the reader, the bulk run and any other caller sound the
// same and no word ever arrives broken at its apostrophe.


// The respellings, the "-eth" splits and the spoken text itself live in
// ../../shared/speechText.ts, so this endpoint and the off-platform runner voice
// a verse identically. The table, the "-eth" splits and the spoken text used to
// sit here; they moved there so both callers share one copy.

async function azureViaProxy(text: string, voice: string) {
  try {
    const upstream = await fetch(AZURE_PROXY_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice, ipa: IPA_NAMES }),
    });
    const data = await upstream.json().catch(() => null);
    if (!upstream.ok || !data?.url) {
      return { ok: false as const, error: data?.error || 'azure', status: upstream.status, detail: data?.detail || '' };
    }
    return { ok: true as const, url: String(data.url) };
  } catch (err) {
    return { ok: false as const, error: 'network', detail: String((err as Error)?.message || err) };
  }
}

async function azureSpeech(text: string, voice: string, ref: string) {
  // Only a registered secret name is read: 'Azure' is the one this app has for
  // its speech key. No region secret is registered, so the resource's region is
  // fixed here rather than read from an unregistered name. Without a key the
  // clip is voiced through the speech proxy below.
  // The key lives in the app's registered secrets. Reading it with the runtime
  // secrets API is what actually finds it — the old Deno.env lookup never did,
  // so every line was being voiced through the proxy app instead of straight to
  // Azure, which is far slower and pushed back under a burst.
  const key = secrets.get('Azure');
  const region = 'southeastasia';
  if (!key) return azureViaProxy(text, voice);
  const ssml = buildSsml(text, voice, IPA_NAMES, ref);
  let upstream: Response;
  try {
    upstream = await fetch(`https://${region}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: {
        'Ocp-Apim-Subscription-Key': key,
        'Content-Type': 'application/ssml+xml',
        'X-Microsoft-OutputFormat': 'audio-24khz-48kbitrate-mono-mp3',
        'User-Agent': 'kjb-reader',
      },
      body: ssml,
    });
  } catch (err) {
    return { ok: false as const, error: 'network', detail: String(err?.message || err) };
  }
  if (!upstream.ok) {
    const detail = (await upstream.text().catch(() => '')).slice(0, 200);
    return { ok: false as const, error: upstream.status === 429 ? 'quota' : 'azure', status: upstream.status, detail };
  }
  const audio = await upstream.arrayBuffer();
  if (!audio.byteLength) return { ok: false as const, error: 'empty_audio' };
  return { ok: true as const, audio };
}

// Who may use this endpoint: every mode of it either spends the app's speech
// budget or writes the shared clip library with the service role, and a backend
// function is reachable by anyone who knows its URL. So the caller must prove it
// is the owner — a signed-in admin, or the bulk runner presenting the app's own
// token in the x-kjb-bulk-token header.
async function isOwner(req) {
  const expected = Deno.env.get('TTS_BULK_TOKEN') || '';
  const given = req.headers.get('x-kjb-bulk-token') || '';
  if (expected && given && given === expected) return true;
  try {
    const me = await createClientFromRequest(req).auth.me();
    return me?.role === 'admin';
  } catch {
    return false;
  }
}

export default async function (req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);

  let body;
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_json' }, 400);
  }

  // Nothing below this line runs for an anonymous caller: purge deletes the
  // shared cache, store writes rows into it, and the batch path voices text at
  // the app's expense.
  if (!(await isOwner(req))) return json({ error: 'forbidden' }, 403);
  const isHeld = recordingHoldCheck(createClientFromRequest(req).asServiceRole);
  if (await isHeld()) return json(heldRecordingResult({ stored: 0, results: [], failures: [] }));

  const voice = String(body.voice || '').trim();

  // Purge mode: drop cached clips for the refs the caller names, so a fix to the
  // spoken text (a broken apostrophe, a respelled name) can reach verses that
  // were already voiced instead of leaving them wrong forever. Only the rows are
  // removed; the audio is made again on the next play or the next bulk batch.
  if (Array.isArray(body.purge)) {
    const refs = body.purge.map((r: unknown) => String(r || '').trim()).filter(Boolean).slice(0, 500);
    if (!refs.length) return json({ error: 'no_refs' }, 400);
    const client0 = createClientFromRequest(req);
    const db0 = client0.asServiceRole || client0;
    let removed = 0;
    try {
      const rows = await db0.entities.TtsClip.filter({ ref: { $in: refs } }, { limit: 500 });
      const list = Array.isArray(rows) ? rows : rows?.items || [];
      const ids = list.map((r: any) => r.id).filter(Boolean);
      if (ids.length) {
        await db0.entities.TtsClip.deleteMany({ id: { $in: ids } });
        removed = ids.length;
      }
    } catch (err) {
      return json({ error: 'purge_failed', detail: String((err as Error)?.message || err) }, 502);
    }
    return json({ removed, asked: refs.length });
  }

  // Store-only mode: the caller has already voiced the lines and published the
  // mp3s, and is handing over the rows. The bulk run talks to the speech proxy
  // from one place and stores here, so neither app's per-caller limits get in
  // the way of the other.
  if (Array.isArray(body.store)) {
    const client0 = createClientFromRequest(req);
    const db0 = client0.asServiceRole || client0;
    const rows0 = [];
    for (const raw of body.store) {
      const ref = String(raw?.ref || '').trim();
      const url = String(raw?.url || '').trim();
      if (!ref || !url) continue;
      if (!/^https?:\/\//.test(url)) return json({ error: 'bad_url', ref }, 400);
      const hash = await sha256Hex(`${ENGINE}|${voice}|ref:${ref}`);
      rows0.push({ hash, voice, chars: Number(raw?.chars) || 0, url, ref });
    }
    if (!rows0.length) return json({ error: 'no_rows' }, 400);
    // A row that is already there is already voiced: storing it again would
    // double the table and the storage bill for nothing.
    let fresh = rows0;
    try {
      const have = await db0.entities.TtsClip.filter({ hash: { $in: rows0.map((r) => r.hash) } }, 'hash', 500);
      const seen = new Set((have || []).map((r: any) => r.hash));
      fresh = rows0.filter((r) => !seen.has(r.hash));
    } catch (err) {
      // A failed lookup is not a reason to drop the rows; create may then no-op
      // on the duplicates.
    }
    if (!fresh.length) return json({ stored: 0, skipped: rows0.length });
    try {
      await db0.entities.TtsClip.bulkCreate(fresh);
    } catch (err) {
      return json({ error: 'store_failed', detail: String((err as Error)?.message || err) }, 502);
    }
    return json({ stored: fresh.length, skipped: rows0.length - fresh.length });
  }

  // Owner-only batch voicing (plain Azure, no pronunciation overrides).
  const items = Array.isArray(body.items) ? body.items : [];
  if (!voice) return json({ error: 'no_voice' }, 400);
  if (!isRyanVoice(voice)) return json({ error: 'ryan_only', detail: 'New Azure narration must use Ryan.' }, 400);
  if (!items.length) return json({ error: 'no_items' }, 400);
  if (items.length > MAX_ITEMS) return json({ error: 'too_many_items', max: MAX_ITEMS }, 400);

  const clean = [];
  for (const raw of items) {
    const ref = String(raw?.ref || '').trim();
    const spoken = speechText(raw?.text);
    const text = spoken.text;
    if (!ref || !text) return json({ error: 'bad_item', ref }, 400);
    if (text.length > MAX_CHARS) return json({ error: 'too_long', ref, max: MAX_CHARS }, 400);
    // A verse with a settled pronunciation gets its own cache key so it is
    // voiced once more; the caller still hears back the reference it sent.
    const keyed = /:(?:v\d+|h\d+|p\d+|book-full|chapter(?:-c2)?)$/.test(ref);
    clean.push({ ref, key: !keyed && spoken.revision ? `${ref}:${spoken.revision}` : ref, text });
  }

  const client = createClientFromRequest(req);
  const db = client.asServiceRole || client;
  const hits = new Map();

  // One lookup for the batch. If the query form is not supported, carry on
  // without it: a missing hit only means a clip is made again, never that a
  // listen breaks.
  if (!body.fresh) {
    try {
      const rows = await db.entities.TtsClip.filter(
        { voice, ref: { $in: clean.map((i) => i.key) } },
        { limit: 500, sort: '-created_date' },
      );
      const list = Array.isArray(rows) ? rows : rows?.items || [];
      for (const row of list) if (row?.ref && row?.url && !hits.has(row.ref)) hits.set(row.ref, row.url);
    } catch (err) {
      console.error('[ttsBulk] cache lookup failed', err?.message);
      return json({ error: 'cache_lookup_failed', detail: 'Recording lookup unavailable; no audio was generated.' }, 503);
    }
  }

  const results = [];
  const todo = [];
  for (const item of clean) {
    const hit = hits.get(item.key);
    if (hit) results.push({ ref: item.ref, url: hit, cached: true, chars: item.text.length });
    else todo.push(item);
  }

  const rows = [];
  const failures = [];
  async function worker(item) {
      // The speech proxy answers "Rate limit exceeded" when a burst is too
      // wide: wait and try that line again rather than losing it, because a lost
      // line is a verse that has to be paid for a second time.
      let made = await azureSpeech(item.text, voice, item.ref);
      // A burst wide enough to be pushed back is waited out and retried, not
      // dropped: a dropped line is a verse that has to be paid for twice.
      for (let attempt = 0; attempt < 5 && !made.ok && /rate limit|quota/i.test(String((made as any).detail || (made as any).error || '')); attempt++) {
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        made = await azureSpeech(item.text, voice, item.ref);
      }
      if (!made.ok) {
        failures.push({ ref: item.ref, error: made.error, detail: (made as any).detail || '' });
        return;
      }
      const hash = await sha256Hex(`${ENGINE}|${voice}|ref:${item.key}`);
      let url = '';
      const returnedUrl = 'url' in made ? String((made as any).url || '') : '';
      // A published url can be stored as-is. An inline data: URI cannot - it is
      // far longer than the url column allows - so it is decoded and uploaded
      // like any other audio.
      let audioBytes: Uint8Array | null = null;
      if (returnedUrl && !returnedUrl.startsWith('data:')) {
        url = returnedUrl;
      } else if (returnedUrl.startsWith('data:')) {
        try {
          const b64 = returnedUrl.slice(returnedUrl.indexOf(',') + 1);
          const bin = atob(b64);
          audioBytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i += 1) audioBytes[i] = bin.charCodeAt(i);
        } catch (err) {
          console.error('[ttsBulk] inline decode failed', item.ref, (err as Error)?.message);
        }
      } else if ('audio' in made && (made as any).audio) {
        audioBytes = new Uint8Array((made as any).audio as ArrayBuffer);
      }
      if (!url && audioBytes) {
        // Storage accepts a limited number of uploads a second. A busy run is
        // right at that edge, so a refused upload is paused and tried again
        // before the line is given up on.
        for (let attempt = 0; attempt < 4 && audioBytes; attempt += 1) {
          try {
            const file = new File([audioBytes], `kjb-${hash.slice(0, 16)}.mp3`, { type: 'audio/mpeg' });
            const uploaded = await client.integrations.Core.UploadFile({ file });
            url = uploaded?.file_url || '';
            break;
          } catch (err) {
            const message = String((err as Error)?.message || err);
            console.error('[ttsBulk] upload failed', item.ref, message);
            if (!/rate limit|too many/i.test(message) || attempt === 3) break;
            await new Promise((r) => setTimeout(r, 1200 * (attempt + 1)));
          }
        }
      }
      if (!url && audioBytes) {
        // Platform storage refused it (normally: out of integration credits).
        // File the clip on GitHub instead of throwing the voicing away.
        try {
          url = await uploadClipToGithub(client, item.key, audioBytes);
        } catch (err) {
          console.error('[ttsBulk] github upload failed', item.ref, String((err as Error)?.message || err));
        }
      }
      if (!url) {
        // No upload means no cache row: report it so the caller retries rather
        // than counting a verse as voiced that would be billed again.
        failures.push({ ref: item.ref, error: 'upload_failed' });
        return;
      }
      rows.push({ hash, voice, chars: item.text.length, url, ref: item.key });
      results.push({ ref: item.ref, url, cached: false, chars: item.text.length });
  }

  // Bound waves so a new publish hold is observed before further synthesis.
  for (let at = 0; at < todo.length && !(await isHeld(true)); at += CONCURRENCY) {
    await Promise.all(todo.slice(at, at + CONCURRENCY).map(worker));
  }

  let stored = 0;
  if (rows.length) {
    try {
      await db.entities.TtsClip.bulkCreate(rows);
      stored = rows.length;
    } catch (err) {
      console.error('[ttsBulk] bulkCreate failed', (err as Error)?.message);
      // One retry: a lost batch means those verses are billed twice later.
      try {
        await db.entities.TtsClip.bulkCreate(rows);
        stored = rows.length;
      } catch (err2) {
        console.error('[ttsBulk] bulkCreate retry failed', (err2 as Error)?.message);
        for (const row of rows) failures.push({ ref: row.ref, error: 'cache_write_failed' });
        results.length = 0;
        results.push(...rows.map((r) => ({ ref: r.ref, url: r.url, cached: false, chars: r.chars })));
      }
    }
  }

  return json({
    results: failures.some((f) => f.error === 'cache_write_failed') ? [] : results,
    stored,
    cached: results.filter((r) => r.cached).length,
    failures,
  });
}
