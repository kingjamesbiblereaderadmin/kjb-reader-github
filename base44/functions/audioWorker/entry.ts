// The external audio worker endpoint for the VibeVoice staging run.
//
// One function, two callers:
//   • the worker itself, proving a dedicated revocable credential in the
//     Authorization header, and
//   • a signed-in admin (the Dev Tools page), for creating runs, credentials,
//     pausing and for the listening review.
//
// Everything it touches is STAGING: its own entities (Worker*), its own private
// storage, its own voice id. It never reads or writes TtsClip, AudioTiming,
// pronunciation approvals or the PCE source text, and it never calls Azure.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { AwsClient } from 'npm:aws4fetch@1.0.20';
import { baselineTargets, scopeTargets, STAGING_VOICES, AUDIO_SPEC } from '../../shared/workerTargets.ts';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, x-kjb-worker-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const MAX_CLAIM = 25;
const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
const MAX_WORDS = 250;
const MAX_RESULTS = 500;
const RETRY_DEFAULT = 3;
const RUN_STATES = ['queued', 'running', 'paused', 'stopped', 'completed'];

const json = (data, status = 200) => Response.json(data, { status, headers: CORS });
const nowIso = () => new Date().toISOString();
const clampInt = (value, min, max, fallback) => {
  const n = Number(value);
  return Number.isInteger(n) ? Math.min(Math.max(n, min), max) : fallback;
};

async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  const x = String(a || '');
  const y = String(b || '');
  if (!x.length || x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i += 1) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const body = btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return 'kjbw_' + body;
}

const touched = new Map();

// A worker credential is a long random string; only its SHA-256 is stored, so a
// database copy can never be replayed. The prefix finds the row without storing
// the token. Revoking flips `active` and every later request is refused.
async function workerFromRequest(db, req) {
  const header = req.headers.get('authorization') || '';
  const bearer = /^Bearer\s+(.+)$/i.exec(header);
  const token = String((bearer ? bearer[1] : req.headers.get('x-kjb-worker-token')) || '').trim();
  if (token.length < 24 || token.length > 200) return null;
  const hash = await sha256Hex(new TextEncoder().encode(token));
  const { items } = await db.entities.WorkerCredential.filter({ token_prefix: token.slice(0, 12) }, { limit: 5 });
  const row = (items || []).find((item) => item.active !== false && safeEqual(item.token_hash, hash));
  if (!row) return null;
  const last = touched.get(row.id) || 0;
  if (Date.now() - last > 60000) {
    touched.set(row.id, Date.now());
    db.entities.WorkerCredential.update(row.id, { last_used: nowIso(), requests: (row.requests || 0) + 1 }).catch(() => {});
  }
  return row;
}

async function adminFromRequest(req) {
  try {
    const me = await createClientFromRequest(req).auth.me();
    return me?.role === 'admin' ? me : null;
  } catch {
    return null;
  }
}

async function getRun(db, id) {
  if (!id) return null;
  return db.entities.WorkerRun.get(String(id)).catch((error) => (error.status === 404 ? null : Promise.reject(error)));
}

async function findJob(db, runId, ref) {
  if (!runId || !ref) return null;
  const { items } = await db.entities.WorkerJob.filter({ run_id: String(runId), ref: String(ref) }, { limit: 1 });
  return (items || [])[0] || null;
}

function publicJob(job) {
  return {
    id: job.id,
    ref: job.ref,
    kind: job.kind,
    book: job.book,
    chapter: job.chapter,
    verse: job.verse,
    text: job.text,
    speech: job.speech,
    voice: job.voice,
    attempts: job.attempts || 1,
  };
}

function validVoice(voice) {
  const value = String(voice || '');
  return STAGING_VOICES.includes(value) || /^vibevoice-[a-z0-9.\-]{3,60}$/i.test(value);
}

// ── worker: claim work ──────────────────────────────────────────────────────

// A container that is killed or restarted leaves its units claimed with no
// worker behind them. Nothing handed them back, so a run sat at "35 claimed,
// 0 done" and the worker exited at once on every restart because it found no
// work. A claim older than this window is treated as abandoned and requeued.
const LEASE_MS = 20 * 60 * 1000;
// Every unfinished status a killed worker can leave behind. The audio and timing
// uploads move a unit off 'claimed', so those have to be reclaimed too.
const IN_FLIGHT = ['claimed', 'audio', 'aligned'];
const staleBefore = () => new Date(Date.now() - LEASE_MS).toISOString();

async function claimJobs(db, body) {
  const run = await getRun(db, body.run_id);
  if (!run) return json({ error: 'run_not_found' }, 404);
  if (run.state !== 'running') return json({ state: run.state, jobs: [] });
  const limit = clampInt(body.limit, 1, MAX_CLAIM, 1);

  // A retried unit is handed back before any new one, so a failure is never
  // skipped over by the cursor moving on.
  const retry = await db.entities.WorkerJob.filter({ run_id: run.id, status: 'pending' }, { limit });
  const retried = retry.items || [];
  if (retried.length) {
    await db.entities.WorkerJob.bulkUpdate(retried.map((job) => ({ id: job.id, status: 'claimed', claimed_at: nowIso() })));
  }
  const jobs = retried.map((job) => ({ ...job, status: 'claimed' }));

  // Abandoned claims come back before new units, so a run killed mid-unit
  // resumes instead of moving the cursor past work that was never done.
  if (jobs.length < limit) {
    const stale = await db.entities.WorkerJob.filter(
      { run_id: run.id, status: { $in: IN_FLIGHT }, claimed_at: { $lt: staleBefore() } },
      { limit: limit - jobs.length },
    );
    const retryLimit = run.retry_limit || RETRY_DEFAULT;
    // Out of attempts: mark it failed so it shows in Dev Tools and Retry failed
    // can pick it up, instead of sitting unfinished for good.
    const exhausted = (stale.items || []).filter((job) => (job.attempts || 1) >= retryLimit);
    if (exhausted.length) {
      await db.entities.WorkerJob.bulkUpdate(exhausted.map((job) => ({
        id: job.id, status: 'failed', error: job.error || 'abandoned by the worker; no attempts left',
      })));
    }
    const abandoned = (stale.items || []).filter((job) => (job.attempts || 1) < retryLimit);
    if (abandoned.length) {
      const renewed = abandoned.map((job) => ({
        id: job.id, status: 'claimed', claimed_at: nowIso(), attempts: (job.attempts || 1) + 1,
      }));
      await db.entities.WorkerJob.bulkUpdate(renewed);
      for (const job of renewed) {
        const row = abandoned.find((item) => item.id === job.id);
        jobs.push({ ...row, status: 'claimed', attempts: job.attempts });
      }
    }
  }

  const want = limit - jobs.length;
  const targets = await scopeTargets(run);
  let cursor = run.cursor_index || 0;
  if (want > 0 && cursor < targets.length) {
    const slice = targets.slice(cursor, cursor + want);
    const existing = await db.entities.WorkerJob.filter(
      { run_id: run.id, ref: { $in: slice.map((target) => target.ref) } },
      { limit: slice.length },
    );
    const have = new Set((existing.items || []).map((row) => row.ref));
    const fresh = slice.filter((target) => !have.has(target.ref));
    if (fresh.length) {
      const created = await db.entities.WorkerJob.bulkCreate(fresh.map((target) => ({
        run_id: run.id,
        ref: target.ref,
        kind: target.kind,
        book: target.book,
        chapter: target.chapter,
        verse: target.verse,
        text: target.text,
        speech: target.speech,
        voice: run.voice,
        status: 'claimed',
        attempts: 1,
        claimed_at: nowIso(),
      })));
      for (const row of Array.isArray(created) ? created : []) jobs.push(row);
    }
    cursor = Math.min(cursor + slice.length, targets.length);
    await db.entities.WorkerRun.update(run.id, { cursor_index: cursor, heartbeat: nowIso() });
  }
  // With presign, each unit carries a day-long upload link, so the worker puts
  // the MP3 straight into R2 and never needs the R2 keys or an upload call.
  const out = await Promise.all(jobs.map(async (job) => ({
    ...publicJob(job), ...(body.presign ? await presignPut(run, job) : {}),
  })));
  return json({ state: run.state, audio: AUDIO_SPEC, voice: run.voice, cursor_index: cursor,
    total_units: run.total_units || targets.length, allow_full_bible: run.allow_full_bible === true,
    jobs: out });
}

async function renewLeases(db, body) {
  const run = await getRun(db, body.run_id);
  if (!run) return json({ error: 'run_not_found' }, 404);
  const refs = Array.isArray(body.refs) ? body.refs.slice(0, MAX_CLAIM) : [];
  if (!refs.length) return json({ error: 'refs_required' }, 400);
  const { items } = await db.entities.WorkerJob.filter({ run_id: run.id, ref: { $in: refs } }, { limit: refs.length });
  const rows = (items || []).filter((job) => job.status === 'claimed' || job.status === 'audio');
  if (rows.length) await db.entities.WorkerJob.bulkUpdate(rows.map((job) => ({ id: job.id, claimed_at: nowIso() })));
  return json({ renewed: rows.map((job) => job.ref), state: run.state });
}

// ── worker: audio ───────────────────────────────────────────────────────────

// Staged audio goes to a private Cloudflare R2 bucket when its four secrets are
// set, which costs no Base44 integration credits. An audio_uri of "r2:<key>"
// points there; anything else is Base44 private storage.
function r2Store() {
  const [account, bucket, accessKeyId, secretAccessKey] = ['R2_ACCOUNT_ID', 'R2_BUCKET',
    'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY'].map((name) => String(Deno.env.get(name) || '').trim());
  if (!account || !bucket || !accessKeyId || !secretAccessKey) return null;
  return {
    aws: new AwsClient({ accessKeyId, secretAccessKey, service: 's3', region: 'auto', retries: 2 }),
    url: (key) => `https://${account}.r2.cloudflarestorage.com/${bucket}/${key}`,
  };
}

// Returns the stored URI, or '' so the caller falls back to Base44 storage: a
// wrong secret must not stop a run that takes weeks.
async function putR2(key, bytes) {
  const r2 = r2Store();
  if (!r2) return '';
  try {
    const res = await r2.aws.fetch(r2.url(key), { method: 'PUT', body: bytes,
      headers: { 'Content-Type': 'audio/mpeg' } });
    if (res.ok) return 'r2:' + key;
    console.error('R2 upload failed', res.status, (await res.text()).slice(0, 300));
  } catch (error) {
    console.error('R2 upload failed', error.message);
  }
  return '';
}

const audioKey = (run, job) => `worker/${run.id}/kjb-voice-${String(job.ref).replace(/[^A-Za-z0-9]+/g, '-')}.mp3`;

async function presignPut(run, job) {
  const r2 = r2Store();
  if (!r2) return {};
  const key = audioKey(run, job);
  const url = new URL(r2.url(key));
  url.searchParams.set('X-Amz-Expires', '86400');
  const signed = await r2.aws.sign(url.toString(), { method: 'PUT', aws: { signQuery: true } });
  return { audio_key: key, put_url: signed.url };
}

// True only if R2 really holds an object of the size the worker says it sent.
async function storedInR2(key, bytes) {
  const r2 = r2Store();
  if (!r2) return false;
  const res = await r2.aws.fetch(r2.url(key), { method: 'HEAD' });
  return res.ok && Number(res.headers.get('content-length')) === bytes;
}

// Admin only: a one-hour link for listening to a recording held in R2.
async function audioUrl(_db, body) {
  const uri = String(body.uri || '');
  const r2 = r2Store();
  if (!uri.startsWith('r2:')) return json({ error: 'r2_uri_required' }, 400);
  if (!r2) return json({ error: 'r2_not_configured' }, 409);
  const url = new URL(r2.url(uri.slice(3)));
  url.searchParams.set('X-Amz-Expires', '3600');
  const signed = await r2.aws.sign(url.toString(), { method: 'GET', aws: { signQuery: true } });
  return json({ signed_url: signed.url });
}

async function uploadAudio(db, body) {
  const run = await getRun(db, body.run_id);
  if (!run) return json({ error: 'run_not_found' }, 404);
  const job = await findJob(db, run.id, body.ref);
  if (!job) return json({ error: 'job_not_found' }, 404);
  const expected = String(body.sha256 || '').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(expected)) return json({ error: 'sha256_required' }, 400);
  const audio = String(body.audio || '');
  if (!audio) return json({ error: 'audio_required' }, 400);
  if (Math.floor((audio.length * 3) / 4) > MAX_UPLOAD_BYTES) {
    return json({ error: 'file_too_large', limit_bytes: MAX_UPLOAD_BYTES }, 413);
  }
  let bytes;
  try {
    bytes = Uint8Array.from(atob(audio), (c) => c.charCodeAt(0));
  } catch {
    return json({ error: 'invalid_base64' }, 400);
  }
  const digest = await sha256Hex(bytes);
  if (digest !== expected) return json({ error: 'sha256_mismatch', expected, actual: digest }, 400);
  const duration = Number(body.duration);
  if (!(duration > 0) || duration > 3600) return json({ error: 'duration_required' }, 400);

  // Idempotent: a restart that re-sends the same bytes stores nothing new.
  if (job.sha256 === digest && job.audio_uri) {
    return json({ ok: true, idempotent: true, ref: job.ref, sha256: digest, bytes: job.bytes, duration: job.duration });
  }

  const name = 'kjb-voice-' + String(job.ref).replace(/[^A-Za-z0-9]+/g, '-') + '-' + digest.slice(0, 12) + '.mp3';
  let audioUri = await putR2(`worker/${run.id}/${name}`, bytes);
  if (!audioUri) {
    const file = new File([bytes], name, { type: 'audio/mpeg' });
    const upload = await db.integrations.Core.UploadPrivateFile({ file });
    if (!upload?.file_uri) throw new Error('Staging upload did not return a file_uri');
    audioUri = upload.file_uri;
  }
  const updated = await db.entities.WorkerJob.update(job.id, {
    audio_uri: audioUri,
    sha256: digest,
    bytes: bytes.length,
    duration,
    status: job.status === 'done' ? 'done' : 'audio',
    error: '',
  });
  return json({ ok: true, ref: updated.ref, sha256: digest, bytes: bytes.length, duration });
}

async function verifyUpload(db, body) {
  const job = await findJob(db, body.run_id, body.ref);
  if (!job) return json({ error: 'job_not_found' }, 404);
  if (!job.audio_uri) return json({ error: 'no_audio_stored' }, 409);
  return json({ ok: true, ref: job.ref, sha256: job.sha256, bytes: job.bytes, duration: job.duration,
    stored: true, status: job.status });
}

// ── worker: transcripts, timings, verification ──────────────────────────────

async function saveTranscript(db, body) {
  const job = await findJob(db, body.run_id, body.ref);
  if (!job) return json({ error: 'job_not_found' }, 404);
  const text = String(body.text || '').trim();
  if (!text) return json({ error: 'text_required' }, 400);
  const engine = String(body.engine || 'vibevoice-asr-bitnet').slice(0, 40);
  const existing = await db.entities.WorkerTranscript.filter({ run_id: job.run_id, ref: job.ref }, { limit: 1 });
  const row = {
    run_id: job.run_id,
    ref: job.ref,
    voice: job.voice,
    engine,
    text: text.slice(0, 20000),
    duration: Number(body.duration) || job.duration || 0,
    word_count: Number(body.word_count) || text.split(/\s+/).length,
  };
  const saved = existing.items?.[0]
    ? await db.entities.WorkerTranscript.update(existing.items[0].id, row)
    : await db.entities.WorkerTranscript.create(row);
  await db.entities.WorkerJob.update(job.id, { transcribed: true });
  return json({ ok: true, id: saved.id, ref: job.ref });
}

function validateWords(raw, duration) {
  if (!Array.isArray(raw) || !raw.length) return 'words_required';
  if (raw.length > MAX_WORDS) return 'too_many_words';
  let previousEnd = -1;
  for (const word of raw) {
    const start = Number(word?.start);
    const end = Number(word?.end);
    if (typeof word?.text !== 'string' || !word.text.trim()) return 'word_text_required';
    if (!Number.isFinite(start) || !Number.isFinite(end)) return 'word_times_required';
    if (start < 0 || end <= start) return 'word_times_invalid';
    if (end > duration + 0.25) return 'word_after_audio_end';
    if (start < previousEnd - 0.001) return 'word_times_not_monotonic';
    previousEnd = end;
  }
  return '';
}

function cleanWords(raw) {
  return raw.map((word) => ({
    text: String(word.text).slice(0, 100),
    start: Math.round(Number(word.start) * 1000) / 1000,
    end: Math.round(Number(word.end) * 1000) / 1000,
  }));
}

function reviewFields(results, phoneticRows, uncertainty) {
  const cleaned = (Array.isArray(results) ? results : []).slice(0, MAX_RESULTS).map((row) => ({
    word: String(row.word || '').slice(0, 100),
    occurrence: Number(row.occurrence) || 1,
    result: row.result === 'mismatch' ? 'mismatch' : 'match',
    confidence: Number(row.confidence) || 0,
    note: String(row.note || '').slice(0, 200),
  }));
  const phonetic = Array.isArray(phoneticRows) ? phoneticRows.slice(0, MAX_RESULTS) : [];
  const payload = { occurrences: cleaned, phonetic, uncertainty: String(uncertainty || '').slice(0, 500) };
  return {
    checked: cleaned.length,
    mismatches: cleaned.filter((item) => item.result === 'mismatch').length,
    results_json: JSON.stringify(payload).slice(0, 100000),
  };
}

async function saveTiming(db, body) {
  const job = await findJob(db, body.run_id, body.ref);
  if (!job) return json({ error: 'job_not_found' }, 404);
  if (!job.sha256) return json({ error: 'audio_required_first' }, 409);
  const duration = Number(body.duration) || job.duration;
  if (!(duration > 0)) return json({ error: 'duration_required' }, 400);
  const error = validateWords(body.words, duration);
  if (error) return json({ error }, 400);
  const words = cleanWords(body.words);
  const row = {
    run_id: job.run_id,
    ref: job.ref,
    voice: job.voice,
    audio_hash: job.sha256,
    duration: Math.round(duration * 1000) / 1000,
    source: String(body.source || 'forced-alignment').slice(0, 40),
    words,
  };
  const existing = await db.entities.WorkerWordTiming.filter({ run_id: job.run_id, ref: job.ref }, { limit: 1 });
  const saved = existing.items?.[0]
    ? await db.entities.WorkerWordTiming.update(existing.items[0].id, row)
    : await db.entities.WorkerWordTiming.create(row);
  await db.entities.WorkerJob.update(job.id, { aligned: true, duration: row.duration, status: 'aligned' });
  return json({ ok: true, id: saved.id, ref: job.ref, words: words.length, audio_hash: job.sha256 });
}

async function saveVerification(db, body) {
  const job = await findJob(db, body.run_id, body.ref);
  if (!job) return json({ error: 'job_not_found' }, 404);
  const occurrences = Array.isArray(body.results) ? body.results : [];
  if (occurrences.length > MAX_RESULTS) return json({ error: 'too_many_results' }, 400);
  const row = {
    run_id: job.run_id,
    ref: job.ref,
    voice: job.voice,
    ...reviewFields(occurrences, body.phonetic, body.uncertainty),
  };
  const existing = await db.entities.WorkerWordReview.filter({ run_id: job.run_id, ref: job.ref }, { limit: 1 });
  const saved = existing.items?.[0]
    ? await db.entities.WorkerWordReview.update(existing.items[0].id, row)
    : await db.entities.WorkerWordReview.create(row);
  await db.entities.WorkerJob.update(job.id, { verified: true });
  return json({ ok: true, id: saved.id, ref: job.ref, checked: row.checked, mismatches: row.mismatches });
}

// ── worker: run progress, completion, failures, checkpoints ─────────────────

const RUN_FIELDS = ['message', 'worker_version', 'audio_done', 'transcribed', 'verified', 'aligned',
  'uploaded', 'failed', 'speed', 'eta_minutes', 'cpu_percent', 'ram_mb', 'storage_mb'];

async function saveProgress(db, body) {
  const run = await getRun(db, body.run_id);
  if (!run) return json({ error: 'run_not_found' }, 404);
  const patch = { heartbeat: nowIso() };
  for (const field of RUN_FIELDS) {
    if (body[field] === undefined || body[field] === null) continue;
    patch[field] = ['message', 'worker_version'].includes(field)
      ? String(body[field]).slice(0, field === 'message' ? 300 : 40)
      : Number(body[field]);
  }
  await db.entities.WorkerRun.update(run.id, patch);
  return json({ ok: true, state: run.state, heartbeat: patch.heartbeat });
}

async function completeJob(db, body) {
  const job = await findJob(db, body.run_id, body.ref);
  if (!job) return json({ error: 'job_not_found' }, 404);
  const patch = { status: 'done', finished_at: nowIso(), error: '' };
  if (Number(body.duration) > 0) patch.duration = Number(body.duration);
  await db.entities.WorkerJob.update(job.id, patch);
  return json({ ok: true, ref: job.ref, approved: job.approved === true });
}

async function failJob(db, body) {
  const run = await getRun(db, body.run_id);
  if (!run) return json({ error: 'run_not_found' }, 404);
  const job = await findJob(db, run.id, body.ref);
  if (!job) return json({ error: 'job_not_found' }, 404);
  const attempts = (job.attempts || 1) + 1;
  const limit = run.retry_limit || RETRY_DEFAULT;
  const exhausted = attempts > limit;
  await db.entities.WorkerJob.update(job.id, {
    attempts,
    status: exhausted ? 'failed' : 'pending',
    error: String(body.error || 'unknown error').slice(0, 500),
  });
  return json({ ok: true, ref: job.ref, attempts, will_retry: !exhausted, limit });
}

async function saveCheckpoint(db, body) {
  const run = await getRun(db, body.run_id);
  if (!run) return json({ error: 'run_not_found' }, 404);
  const row = {
    run_id: run.id,
    cursor_index: clampInt(body.cursor_index, 0, 1000000, run.cursor_index || 0),
    last_ref: String(body.last_ref || '').slice(0, 32),
    stats_json: String(body.stats_json || '').slice(0, 8000),
    updated: nowIso(),
  };
  const existing = await db.entities.WorkerCheckpoint.filter({ run_id: run.id }, { limit: 1 });
  if (!row.stats_json) row.stats_json = existing.items?.[0]?.stats_json || '{}';
  const saved = existing.items?.[0]
    ? await db.entities.WorkerCheckpoint.update(existing.items[0].id, row)
    : await db.entities.WorkerCheckpoint.create(row);
  return json({ ok: true, id: saved.id, cursor_index: row.cursor_index, updated: row.updated });
}

// One row per unit: update the ones that exist, create the rest, so a repeated
// commit changes nothing.
async function upsertByRef(entity, runId, rows) {
  if (!rows.length) return;
  const { items } = await entity.filter({ run_id: runId, ref: { $in: rows.map((row) => row.ref) } },
    { limit: 200 });
  const ids = new Map((items || []).map((row) => [row.ref, row.id]));
  const updates = rows.filter((row) => ids.has(row.ref)).map((row) => ({ ...row, id: ids.get(row.ref) }));
  const creates = rows.filter((row) => !ids.has(row.ref));
  if (updates.length) await entity.bulkUpdate(updates);
  if (creates.length) await entity.bulkCreate(creates);
}

// Housekeeping that rides on each batch report, so it costs no extra runs.
// 1. Recordings still in Base44 storage are copied to R2. A job is repointed
//    only after R2 holds bytes with the recorded SHA-256; the original stays.
// 2. Then superseded R2 files are deleted: the older hash-named ones that no
//    job points at. Current names and referenced files are never touched.
const MOVE_PER_BATCH = 30;
const HASH_NAME = /-[a-f0-9]{12}\.mp3$/;

async function tidyStorage(db, run) {
  const r2 = r2Store();
  if (!r2) return null;
  const checkpoint = (await db.entities.WorkerCheckpoint.filter({ run_id: run.id }, { limit: 1 })).items?.[0];
  if (String(checkpoint?.stats_json || '').includes('"tidied":true')) return null;

  const { items } = await db.entities.WorkerJob.filter({ run_id: run.id, status: 'done' },
    { limit: 500, sort: 'created_date' });
  const outside = (items || []).filter((job) => job.audio_uri && !job.audio_uri.startsWith('r2:'));
  let moved = 0;
  for (const job of outside.slice(0, MOVE_PER_BATCH)) {
    try {
      const { signed_url: link } = await db.integrations.Core.CreateFileSignedUrl(
        { file_uri: job.audio_uri, expires_in: 300 });
      const source = await fetch(link);
      if (!source.ok) throw new Error('download ' + source.status);
      const bytes = new Uint8Array(await source.arrayBuffer());
      if (await sha256Hex(bytes) !== job.sha256) throw new Error('sha256 differs');
      const uri = await putR2(audioKey(run, job), bytes);
      if (!uri || !(await storedInR2(audioKey(run, job), bytes.length))) throw new Error('not stored in R2');
      await db.entities.WorkerJob.update(job.id, { audio_uri: uri });
      moved += 1;
    } catch (error) {
      console.error('move failed', job.ref, error.message);
    }
  }
  if (outside.length > moved) return { moved, left: outside.length - moved };

  const keys = [];
  let token = '';
  do {
    const url = new URL(r2.url(''));
    url.searchParams.set('list-type', '2');
    url.searchParams.set('prefix', `worker/${run.id}/`);
    if (token) url.searchParams.set('continuation-token', token);
    const res = await r2.aws.fetch(url.toString());
    if (!res.ok) throw new Error('R2 list failed ' + res.status);
    const xml = await res.text();
    keys.push(...[...xml.matchAll(/<Key>([^<]+)<\/Key>/g)].map((m) => m[1]));
    token = /<NextContinuationToken>([^<]+)</.exec(xml)?.[1] || '';
  } while (token);

  const old = keys.filter((key) => HASH_NAME.test(key));
  const used = new Set();
  for (let i = 0; i < old.length; i += 100) {
    const found = await db.entities.WorkerJob.filter(
      { run_id: run.id, audio_uri: { $in: old.slice(i, i + 100).map((key) => 'r2:' + key) } }, { limit: 100 });
    for (const job of found.items || []) used.add(job.audio_uri.slice(3));
  }
  let removed = 0;
  for (const key of old.filter((k) => !used.has(k))) {
    const res = await r2.aws.fetch(r2.url(key), { method: 'DELETE' });
    if (res.ok) removed += 1;
  }
  // Finished once nothing unfinished can still leave an old file behind.
  const open = await db.entities.WorkerJob.filter(
    { run_id: run.id, status: { $in: ['pending', 'failed', ...IN_FLIGHT] } }, { limit: 200 });
  const tidied = !(open.items || []).some((job) => HASH_NAME.test(job.audio_uri || ''));
  return { moved, left: 0, removed, tidied };
}

// A whole batch reported in one call, which is what keeps a run's function
// invocations (and so its credits) low.
async function commitBatch(db, body) {
  const run = await getRun(db, body.run_id);
  if (!run) return json({ error: 'run_not_found' }, 404);
  const results = (Array.isArray(body.results) ? body.results : []).slice(0, MAX_CLAIM);
  if (!results.length) return json({ error: 'results_required' }, 400);
  const { items } = await db.entities.WorkerJob.filter(
    { run_id: run.id, ref: { $in: results.map((r) => String(r.ref)) } }, { limit: results.length });
  const jobs = new Map((items || []).map((job) => [job.ref, job]));
  const limit = run.retry_limit || RETRY_DEFAULT;
  const patches = [], transcripts = [], timings = [], reviews = [], rejected = [];
  const added = { audio_done: 0, uploaded: 0, transcribed: 0, aligned: 0, verified: 0 };
  let lastRef = '';

  for (const result of results) {
    const job = jobs.get(String(result.ref));
    if (!job) continue;
    let problem = result.error ? String(result.error) : '';
    const sha256 = String(result.sha256 || '').toLowerCase();
    const bytes = Number(result.bytes);
    const duration = Number(result.duration);
    let audioUri = '';
    if (!problem) {
      if (!/^[a-f0-9]{64}$/.test(sha256) || !(duration > 0)) problem = 'bad_audio_details';
      else if (result.stored) {
        // Sent through the upload action, which already recorded it.
        if (job.sha256 === sha256 && job.audio_uri) audioUri = job.audio_uri;
      } else if (await storedInR2(audioKey(run, job), bytes)) {
        audioUri = 'r2:' + audioKey(run, job);
      }
      if (!problem && !audioUri) problem = 'audio_not_stored';
    }
    if (!problem) problem = validateWords(result.words, duration);
    if (problem) {
      // Already handled by an earlier send of this batch.
      if (!IN_FLIGHT.includes(job.status)) continue;
      const attempts = (job.attempts || 1) + 1;
      patches.push({ id: job.id, attempts, status: attempts > limit ? 'failed' : 'pending',
        error: problem.slice(0, 500) });
      rejected.push(job.ref);
      continue;
    }
    const base = { run_id: run.id, ref: job.ref, voice: job.voice };
    const text = String(result.transcript?.text || '').trim();
    if (text) {
      transcripts.push({ ...base, engine: String(result.transcript.engine || 'vibeasr.cpp').slice(0, 40),
        text: text.slice(0, 20000), duration, word_count: text.split(/\s+/).length });
    }
    timings.push({ ...base, audio_hash: sha256, duration: Math.round(duration * 1000) / 1000,
      source: 'forced-alignment', words: cleanWords(result.words) });
    reviews.push({ ...base, ...reviewFields(result.results, result.phonetic, result.uncertainty) });
    patches.push({ id: job.id, audio_uri: audioUri, sha256, bytes, duration, transcribed: Boolean(text),
      aligned: true, verified: true, status: 'done', finished_at: nowIso(), error: '' });
    if (job.status !== 'done') {
      added.audio_done += 1; added.uploaded += 1; added.aligned += 1; added.verified += 1;
      if (text) added.transcribed += 1;
    }
    lastRef = job.ref;
  }

  await upsertByRef(db.entities.WorkerTranscript, run.id, transcripts);
  await upsertByRef(db.entities.WorkerWordTiming, run.id, timings);
  await upsertByRef(db.entities.WorkerWordReview, run.id, reviews);
  // Jobs last: a unit is only done once its rows are in.
  if (patches.length) await db.entities.WorkerJob.bulkUpdate(patches);

  const patch = { heartbeat: nowIso() };
  for (const [field, count] of Object.entries(added)) patch[field] = (run[field] || 0) + count;
  if ((run.cursor_index || 0) >= (run.total_units || 0) && run.total_units) {
    const open = await db.entities.WorkerJob.filter(
      { run_id: run.id, status: { $in: ['pending', ...IN_FLIGHT] } }, { limit: 1 });
    if (!(open.items || []).length) { patch.state = 'completed'; patch.finished = nowIso(); }
  }
  await db.entities.WorkerRun.update(run.id, patch);
  // Never let housekeeping fail a report that is already saved.
  const tidy = await tidyStorage(db, run).catch((error) => {
    console.error('tidy failed', error.message);
    return null;
  });
  if (lastRef) {
    await saveCheckpoint(db, { run_id: run.id, cursor_index: run.cursor_index, last_ref: lastRef,
      ...(tidy ? { stats_json: JSON.stringify(tidy) } : {}) });
  }
  return json({ ok: true, done: reviews.length, rejected, tidy });
}

async function resumeRun(db, body) {
  const run = await getRun(db, body.run_id);
  if (!run) return json({ error: 'run_not_found' }, 404);
  const cursor = typeof body.cursor === 'string' && body.cursor ? body.cursor : undefined;
  const { items, next_cursor } = await db.entities.WorkerJob.filter(
    { run_id: run.id, status: 'done' },
    { limit: 200, sort: 'created_date', ...(cursor ? { cursor } : {}) },
  );
  const checkpoint = (await db.entities.WorkerCheckpoint.filter({ run_id: run.id }, { limit: 1 })).items?.[0] || null;
  return json({
    state: run.state,
    cursor_index: run.cursor_index || 0,
    total_units: run.total_units || 0,
    voice: run.voice,
    audio: AUDIO_SPEC,
    checkpoint: checkpoint ? { cursor_index: checkpoint.cursor_index, last_ref: checkpoint.last_ref,
      stats_json: checkpoint.stats_json, updated: checkpoint.updated } : null,
    done: (items || []).map((job) => ({ ref: job.ref, sha256: job.sha256, duration: job.duration })),
    next_cursor: next_cursor || null,
  });
}

// ── admin: credentials, runs, review ────────────────────────────────────────

async function createCredential(db, body) {
  const token = randomToken();
  const hash = await sha256Hex(new TextEncoder().encode(token));
  const label = String(body.label || 'Discloud VibeVoice worker').slice(0, 80);
  const row = await db.entities.WorkerCredential.create({
    label,
    token_prefix: token.slice(0, 12),
    token_hash: hash,
    active: true,
    requests: 0,
  });
  return json({ ok: true, id: row.id, label, token,
    warning: 'Copy the token now. Only its hash is stored and it cannot be shown again.' });
}

async function revokeCredential(db, body) {
  const id = String(body.id || '');
  if (!id) return json({ error: 'id_required' }, 400);
  const row = await db.entities.WorkerCredential.update(id, { active: false });
  return json({ ok: true, id: row.id, active: false });
}

async function createRun(db, body) {
  const voice = String(body.voice || STAGING_VOICES[0]);
  if (!validVoice(voice)) return json({ error: 'staging_voice_required', allowed: STAGING_VOICES }, 400);
  const scope = ['all', 'book', 'chapter'].includes(body.scope) ? body.scope : 'all';
  const book = scope === 'all' ? '' : String(body.book || '').toUpperCase().slice(0, 8);
  const chapter = scope === 'chapter' ? Number(body.chapter) || 0 : 0;
  if (scope !== 'all' && !book) return json({ error: 'book_required' }, 400);
  const targets = await scopeTargets({ scope, book, chapter });
  if (!targets.length) return json({ error: 'no_units_for_scope' }, 400);
  const run = await db.entities.WorkerRun.create({
    voice,
    engine: 'vibevoice',
    scope,
    book,
    chapter,
    state: 'queued',
    cursor_index: 0,
    total_units: targets.length,
    retry_limit: clampInt(body.retry_limit, 1, 10, RETRY_DEFAULT),
    // The operator's decision to voice every book lives on the run itself, so
    // the worker does not need a panel variable to be told the same thing.
    allow_full_bible: body.allow_full_bible === true,
    message: 'Run created. Press Start to let the worker claim units.',
  });
  return json({ ok: true, run, total_units: targets.length });
}

async function setRunState(db, body) {
  const run = await getRun(db, body.run_id);
  if (!run) return json({ error: 'run_not_found' }, 404);
  const state = String(body.state || '');
  if (!RUN_STATES.includes(state) || state === 'queued') return json({ error: 'invalid_state' }, 400);
  const patch = { state };
  if (state === 'running') patch.started = run.started || nowIso();
  if (state === 'completed' || state === 'stopped') patch.finished = nowIso();
  const updated = await db.entities.WorkerRun.update(run.id, patch);
  return json({ ok: true, run: updated });
}

async function retryFailed(db, body) {
  const run = await getRun(db, body.run_id);
  if (!run) return json({ error: 'run_not_found' }, 404);
  const result = await db.entities.WorkerJob.updateMany(
    { run_id: run.id, status: 'failed' },
    { $set: { status: 'pending', attempts: 1 } },
  );
  return json({ ok: true, updated: result?.updated ?? null });
}

async function dashboard(db, body) {
  let run = await getRun(db, body.run_id);
  if (!run) {
    const { items } = await db.entities.WorkerRun.list({ sort: '-created_date', limit: 1 });
    run = (items || [])[0] || null;
  }
  const inventory = await baselineTargets();
  if (!run) {
    return json({ run: null, inventory: { books: inventory.books, chapters: inventory.chapters,
      verses: inventory.verses, units: inventory.items.length,
      chapterAnnouncements: inventory.chapterAnnouncements }, audio: AUDIO_SPEC });
  }
  const [byStatus, byKind, failures, review, credentials, checkpoint] = await Promise.all([
    db.entities.WorkerJob.aggregate({ query: { run_id: run.id }, groupBy: 'status' }),
    db.entities.WorkerJob.aggregate({ query: { run_id: run.id, status: 'done' }, groupBy: 'kind' }),
    db.entities.WorkerJob.filter({ run_id: run.id, status: 'failed' }, { limit: 25, sort: '-updated_date' }),
    db.entities.WorkerJob.filter({ run_id: run.id, status: 'done', approved: false }, { limit: 10, sort: 'created_date' }),
    db.entities.WorkerCredential.list({ sort: '-created_date', limit: 10 }),
    db.entities.WorkerCheckpoint.filter({ run_id: run.id }, { limit: 1 }),
  ]);
  const counts = Object.fromEntries((byStatus.rows || []).map((row) => [row.status, row.count]));
  const byKindCounts = Object.fromEntries((byKind.rows || []).map((row) => [row.kind, row.count]));
  return json({
    run,
    inventory: { books: inventory.books, chapters: inventory.chapters, verses: inventory.verses,
      units: inventory.items.length, chapterAnnouncements: inventory.chapterAnnouncements },
    audio: AUDIO_SPEC,
    counts,
    by_kind: byKindCounts,
    done_total: Object.values(byKindCounts).reduce((sum, n) => sum + Number(n || 0), 0),
    failures: (failures.items || []).map((job) => ({ id: job.id, ref: job.ref, kind: job.kind,
      attempts: job.attempts, error: job.error })),
    review: (review.items || []).map((job) => ({ id: job.id, ref: job.ref, kind: job.kind,
      duration: job.duration, audio_uri: job.audio_uri })),
    credentials: (credentials.items || []).map((row) => ({ id: row.id, label: row.label, active: row.active,
      last_used: row.last_used, requests: row.requests })),
    checkpoint: (checkpoint.items || [])[0] || null,
  });
}

async function reviewJobs(db, body) {
  const run = await getRun(db, body.run_id);
  if (!run) return json({ error: 'run_not_found' }, 404);
  const status = ['done', 'aligned', 'audio'].includes(body.status) ? body.status : 'done';
  const { items } = await db.entities.WorkerJob.filter(
    { run_id: run.id, status },
    { limit: clampInt(body.limit, 1, 50, 20), sort: 'created_date' },
  );
  return json({ jobs: (items || []).map((job) => ({ id: job.id, ref: job.ref, kind: job.kind, book: job.book,
    chapter: job.chapter, verse: job.verse, duration: job.duration, audio_uri: job.audio_uri,
    sha256: job.sha256, approved: job.approved === true, verified: job.verified === true,
    aligned: job.aligned === true, transcribed: job.transcribed === true })) });
}

async function approveJob(db, body) {
  const id = String(body.job_id || '');
  if (!id) return json({ error: 'job_id_required' }, 400);
  const approved = body.approved !== false;
  const row = await db.entities.WorkerJob.update(id, {
    approved,
    approved_at: approved ? nowIso() : '',
    approved_note: String(body.note || '').slice(0, 300),
  });
  return json({ ok: true, id: row.id, ref: row.ref, approved });
}

// The exact playback order the reader uses, for a listening test against the
// real staged files. Nothing is synthesised here: a unit whose audio is not
// staged yet is returned with audio_uri null so the test can show it as missing.
async function sequenceFor(db, body) {
  const run = await getRun(db, body.run_id);
  if (!run) return json({ error: 'run_not_found' }, 404);
  const book = String(body.book || '').toUpperCase().slice(0, 8);
  const chapter = Number(body.chapter) || 1;
  const mode = ['fresh', 'same-book', 'cross-book', 'testament'].includes(body.mode) ? body.mode : 'fresh';
  const targets = await scopeTargets({ scope: 'chapter', book, chapter });
  if (!targets.length) return json({ error: 'chapter_not_found' }, 404);
  const ordered = [];
  // Every situation announces the chapter number; only a fresh start, a jump
  // into another book, or a start after Stop also names the book in full.
  if (mode === 'fresh' || mode === 'cross-book') ordered.push(targets.find((t) => t.kind === 'bookTitle'));
  ordered.push(targets.find((t) => t.kind === 'chapter'));
  for (const target of targets) {
    if (['titlePage', 'bookTitle', 'bookName', 'chapter'].includes(target.kind)) continue;
    ordered.push(target);
  }
  const clips = ordered.filter(Boolean);
  const refs = clips.map((clip) => clip.ref);
  const { items } = refs.length
    ? await db.entities.WorkerJob.filter({ run_id: run.id, ref: { $in: refs } }, { limit: refs.length })
    : { items: [] };
  const byRef = new Map((items || []).map((job) => [job.ref, job]));
  const { items: timings } = refs.length
    ? await db.entities.WorkerWordTiming.filter({ run_id: run.id, ref: { $in: refs } }, { limit: refs.length })
    : { items: [] };
  const timingByRef = new Map((timings || []).map((row) => [row.ref, row]));
  // A timing only counts for the exact audio file it was measured from.
  const wordsFor = (ref) => {
    const row = timingByRef.get(ref);
    return row && row.audio_hash === byRef.get(ref)?.sha256 ? row.words : [];
  };
  const label = (clip) => clip.kind === 'verse' ? book + ' ' + chapter + ':' + clip.verse
    : clip.kind === 'chapter' ? 'Chapter ' + chapter
    : clip.kind === 'stanza' ? 'Stanza ' + clip.ref.split(':')[2]
    : clip.kind === 'superscription' ? 'Superscription'
    : clip.kind === 'colophon' ? 'Colophon'
    : clip.kind === 'bookTitle' ? 'Book title'
    : clip.kind === 'ending' ? 'Closing notice' : clip.kind;
  return json({
    mode, book, chapter,
    clips: clips.map((clip) => {
      const job = byRef.get(clip.ref) || null;
      return { ref: clip.ref, kind: clip.kind, label: label(clip), speech: clip.speech,
        audio_uri: job?.audio_uri || null, sha256: job?.sha256 || null, duration: job?.duration || null,
        words: wordsFor(clip.ref) };
    }),
  });
}

// ── handler ─────────────────────────────────────────────────────────────────

const WORKER_ACTIONS = {
  // Which run to work on. The worker asks this instead of trusting its own
  // KJB_RUN_ID, so a run queued from Dev Tools is picked up by the next start
  // without waiting for the container's environment to catch up.
  activeRun: async (db) => {
    const { items } = await db.entities.WorkerRun.filter({ state: 'running' }, { sort: '-created_date', limit: 1 });
    const run = (items || [])[0] || null;
    return json({ run_id: run?.id || null, state: run?.state || null, voice: run?.voice || null,
      total_units: run?.total_units || 0, cursor_index: run?.cursor_index || 0 });
  },
  register: async () => json({ ok: true, audio: AUDIO_SPEC, staging_only: true,
    voices: STAGING_VOICES, limits: { claim: MAX_CLAIM, upload_bytes: MAX_UPLOAD_BYTES, words: MAX_WORDS,
      results: MAX_RESULTS, rate_per_minute: 120 } }),
  inventory: async () => {
    const inventory = await baselineTargets();
    const kinds = {};
    for (const item of inventory.items) kinds[item.kind] = (kinds[item.kind] || 0) + 1;
    return json({ books: inventory.books, chapters: inventory.chapters, verses: inventory.verses,
      units: inventory.items.length, chapter_announcements: inventory.chapterAnnouncements, kinds });
  },
  next: claimJobs,
  commit: commitBatch,
  renew: renewLeases,
  upload: uploadAudio,
  verifyUpload,
  transcript: saveTranscript,
  timing: saveTiming,
  verify: saveVerification,
  progress: saveProgress,
  completed: completeJob,
  fail: failJob,
  checkpoint: saveCheckpoint,
  resume: resumeRun,
  sequence: sequenceFor,
  state: async (db, body) => {
    const run = await getRun(db, body.run_id);
    if (!run) return json({ error: 'run_not_found' }, 404);
    return json({ state: run.state, cursor_index: run.cursor_index, total_units: run.total_units,
      allow_full_bible: run.allow_full_bible === true });
  },
};

const ADMIN_ACTIONS = {
  credentialCreate: createCredential,
  credentialRevoke: revokeCredential,
  runCreate: createRun,
  runState: setRunState,
  retryFailed,
  dashboard,
  review: reviewJobs,
  approve: approveJob,
  audioUrl,
  sequence: sequenceFor,
};

export default async function (req) {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || '');
    const db = createClientFromRequest(req).asServiceRole;

    // An admin session is tried first, so the Dev Tools page never needs a
    // worker token; a worker request falls through to the credential check.
    const admin = await adminFromRequest(req);
    if (admin && ADMIN_ACTIONS[action]) return await ADMIN_ACTIONS[action](db, body);
    if (!WORKER_ACTIONS[action]) {
      if (ADMIN_ACTIONS[action]) return json({ error: 'admin_required' }, 403);
      return json({ error: 'unknown_action' }, 400);
    }

    const credential = await workerFromRequest(db, req);
    if (!credential) return json({ error: 'invalid_worker_credential' }, 401);
    return await WORKER_ACTIONS[action](db, body);
  } catch (error) {
    return json({ error: error.message || 'worker request failed' }, 500);
  }
}