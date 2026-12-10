// Records the verses the library is still missing, storing each clip on the
// GitHub release for its book instead of platform storage.
//
// Two things make a run fast. It works book by book from a saved place in the
// library, so it never has to work out the pending verses of the whole Bible
// (that search alone used to take minutes of every call, which is why a call
// only ever managed a batch or two). And a clip goes up the moment it is
// voiced, while the next verses are already being spoken, so filing and speech
// run at the same time instead of one after the other.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { pendingForBook } from '../../shared/pronunciationTargets.ts';
import { BOOK_CODES } from '../../shared/bibleBookCodes.ts';
import { speechText, IPA_NAMES } from '../../shared/speechText.ts';
import { synthesizeSpeech } from '../../shared/azureSpeech.ts';
import { ASSET_LIMIT, clipName, clipUrl, loadClipRelease, uploadClip } from '../../shared/githubClips.ts';
import { githubHeaders } from '../../shared/audioArchive.ts';
import { pinTargetsForBook, pinPassProgress, PIN_REVISION } from '../../shared/pinTargets.ts';
import { recordingHoldCheck, heldRecordingResult } from '../../shared/recordingHold.ts';
import { requiredRecordingTargets } from '../../shared/requiredRecordingTargets.ts';
import { recordingCoverage } from '../../shared/recordingCoverage.ts';

const VOICE = 'en-GB-RyanNeural';
// The speech service is the slow part (a few seconds a verse), so the pace is
// the number of lines in flight. Above about twenty at once it answers 429 and
// refuses them, which wastes the work, so the ceiling is set where it accepts
// every request.
const CONCURRENCY = 20;
// Uploads are what GitHub rate-limits: it allows about eighty file uploads a
// minute for one account and refuses anything that looks like a burst. They go
// up one at a time, spaced well under that ceiling, so a verse that has already
// been voiced is never thrown away on a refusal.
// Recording is paced by GitHub's upload ceiling, not by the speech service
// (which voices far faster than this allows).
// Spaced a little under the ceiling rather than a little over it: at 700ms the
// run sat at 85 uploads a minute, GitHub refused one nearly every wave, and the
// retry slept through the rest of the window. That is what made a run file a
// single wave and then look idle for two minutes.
const UPLOAD_INTERVAL_MS = 820;
const SAVE_EVERY = 20;
// Where the queue has got to. Kept in the database so a call picks up exactly
// where the last one stopped instead of searching for the gap every time.
const QUEUE_KEY = 'plain_queue';
// Where the name re-voice pass has got to. Its own row, so the plain queue and
// the name pass never move each other's place.
const NAMES_KEY = 'pins_queue';
// One recorder at a time. The app's own five-minute schedule and the GitHub
// Actions job both call this, and when they ran side by side they voiced the
// same verses at the same moment: every verse was paid for twice and the
// library moved no faster. A call that finds another working steps aside and
// the next one picks the work up immediately.
const LOCK_KEY = 'record_lock';
const LOCK_MS = 260000;
const VERSE_TOTAL = 31102;
// Where the file sweep has got to, and how much of the library it walks each
// run. A clip whose file is gone answers 404 for ever: the verse stays silent
// and nothing else ever notices. Every run therefore checks a slice of the
// library against the file itself and deletes what is not there, so the verse
// goes back into the queue and is voiced again. The walk keeps its place and
// starts over at the end, so the whole library is re-checked continuously.
const SWEEP_KEY = 'file_sweep';
const SWEEP_SIZE = 300;

async function sweepDeadClips(db: any) {
  const rows = await db.entities.TtsStat.filter({ key: SWEEP_KEY }, { limit: 1 });
  const row = (rows.items || rows)[0];
  const from = row?.book || '';
  const page = await db.entities.TtsClip.filter({ ref: { $gt: from } }, { sort: 'ref', limit: SWEEP_SIZE });
  const clips = page.items || page;
  if (!clips.length) {
    // The library has been walked to the end: the next run starts again.
    if (row && from) await db.entities.TtsStat.update(row.id, { book: '', updated: new Date().toISOString() });
    return { checked: 0, removed: 0 };
  }
  const look = async (url: string) => {
    try {
      const res = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(10000) });
      return res.status;
    } catch {
      return 0;
    }
  };
  const gone: string[] = [];
  for (let at = 0; at < clips.length; at += 30) {
    await Promise.all(clips.slice(at, at + 30).map(async (clip: any) => {
      if ((await look(clip.url)) !== 404) return;
      // Asked twice: a file that is really missing, not a momentary refusal.
      if ((await look(clip.url)) === 404) gone.push(clip.id);
    }));
  }
  if (gone.length) await db.entities.TtsClip.deleteMany({ id: { $in: gone } });
  const body = { book: clips[clips.length - 1].ref, updated: new Date().toISOString() };
  if (row) await db.entities.TtsStat.update(row.id, body);
  else await db.entities.TtsStat.create({ key: SWEEP_KEY, ...body });
  return { checked: clips.length, removed: gone.length };
}

// The speech service answers 429 when more requests arrive at once than it
// accepts. Waiting a moment and asking again voices the verse in this run
// instead of leaving it for the next one.
async function voiceWithRetry(text: string) {
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      return await synthesizeSpeech(text, VOICE, IPA_NAMES);
    } catch (error) {
      const status = (error as any)?.status;
      if ((status !== 429 && status !== 503) || attempt === 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, 700 * attempt + Math.random() * 500));
    }
  }
  throw new Error('Speech service did not answer');
}

const AUDIO_REPO = 'https://api.github.com/repos/kingjamesbiblereaderadmin/kjb-reader-github';

// The recording run on GitHub stops chaining itself as soon as one pass voices
// nothing (the recorder was held by another caller, or GitHub was refusing
// uploads), and the library then sat frozen for an hour until a run was started
// by hand. The recorder now queues its own successor for as long as verses are
// left, so those pauses cost a few minutes instead of the rest of the day.
async function queueNextRun(headers: Record<string, string>) {
  try {
    const runs = await fetch(`${AUDIO_REPO}/actions/workflows/record-bible-audio.yml/runs?per_page=5`, { headers }).then((response) => response.json());
    // Only a run that is already WAITING counts as the successor. The run making
    // this call is itself in progress, so counting "in_progress" as well meant
    // the chain always saw itself and never queued anything: recording only
    // carried on when the workflow's own last step managed it, and that step
    // stands down whenever any other workflow happens to be queued. A queued
    // successor is what actually keeps the library moving.
    const waiting = (runs?.workflow_runs || []).some((run: any) => ['queued', 'waiting', 'requested', 'pending'].includes(run.status));
    if (waiting) return;
    // The next run carries the rest of the work, so a dispatch that is refused
    // or dropped would end the chain until the half-hourly schedule came back.
    // It is asked for again, and the answer is read rather than assumed.
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      const response = await fetch(`${AUDIO_REPO}/actions/workflows/record-bible-audio.yml/dispatches`, {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref: 'main' }),
      });
      if (response.ok) return;
      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  } catch {}
}

async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function isOwner(req) {
  const expected = Deno.env.get('TTS_BULK_TOKEN') || '';
  const given = req.headers.get('x-kjb-bulk-token') || '';
  if (expected && given && given === expected) return true;
  // The GitHub Actions schedule carries a token of its own, so recording keeps
  // running while the app's own scheduler is blocked and the bulk token never
  // has to be copied into the repository.
  const cronToken = Deno.env.get('KJB_CRON_TOKEN') || Deno.env.get('GITHUB_CRON_TOKEN') || '';
  if (cronToken && given && given === cronToken) return true;
  try {
    const me = await createClientFromRequest(req).auth.me();
    return me?.role === 'admin';
  } catch {
    return false;
  }
}

// How much of the library is still unvoiced. A single count, not a scan of
// every verse, so asking costs nothing.
async function progress(db) {
  try {
    const done = await db.entities.TtsClip.count({ voice: VOICE, ref: { $regex: ':p3$' } });
    return { remaining: Math.max(0, VERSE_TOTAL - done), complete: done >= VERSE_TOTAL };
  } catch {
    return { remaining: null, complete: false };
  }
}

// The corrected takes still owed, as the last full pass counted them. The plain
// count alone reaches zero once every verse has its first take, so an answer
// built from it said "nothing left to voice" while thousands of corrections
// were outstanding - and the run that should have waited for GitHub's budget
// stopped instead, leaving the chain quiet until the next schedule.
async function storedNamesLeft(db) {
  try {
    const rows = await db.entities.TtsStat.filter({ key: 'names_remaining' }, { limit: 1 });
    return Number((rows.items || rows)[0]?.verses) || 0;
  } catch {
    return 0;
  }
}

async function takeLock(db) {
  const rows = await db.entities.TtsStat.filter({ key: LOCK_KEY }, { limit: 1 });
  const held = (rows.items || rows)[0];
  if (held && Date.now() - Date.parse(held.updated || '') < LOCK_MS) return null;
  const body = { key: LOCK_KEY, updated: new Date().toISOString() };
  const row = held ? await db.entities.TtsStat.update(held.id, body) : await db.entities.TtsStat.create(body);
  return row.id;
}

// Handing the lock back the moment a call finishes is what lets the two
// schedules take turns instead of waiting out the lock's expiry.
async function releaseLock(db, id) {
  await db.entities.TtsStat.update(id, { updated: new Date(0).toISOString() });
}

async function readCursor(db, key = QUEUE_KEY) {
  const rows = await db.entities.TtsStat.filter({ key });
  return (rows.items || rows)[0]?.book || '';
}

async function writeCursor(db, bookCode, key = QUEUE_KEY) {
  const rows = await db.entities.TtsStat.filter({ key });
  const existing = (rows.items || rows)[0];
  const payload = { book: bookCode, updated: new Date().toISOString() };
  if (existing) await db.entities.TtsStat.update(existing.id, payload);
  else await db.entities.TtsStat.create({ key, ...payload });
}

// GitHub's hourly request budget. When it is spent nothing can be uploaded for
// the rest of the hour, so the reset time is written down once and every later
// call stands aside until then instead of asking GitHub again and being refused
// the same way: the app's schedule and the workflow both call this every few
// minutes.
const QUOTA_KEY = 'gh_quota';

async function quotaState(headers: Record<string, string>) {
  const response = await fetch('https://api.github.com/rate_limit', { headers });
  const quota = await response.json().catch(() => null);
  const core = quota?.resources?.core;
  return {
    remaining: typeof core?.remaining === 'number' ? core.remaining : null,
    resetsAt: core?.reset ? new Date(core.reset * 1000).toISOString() : null,
  };
}

async function noteQuota(db: any, resetsAt: string | null) {
  if (!resetsAt) return;
  try {
    const rows = await db.entities.TtsStat.filter({ key: QUOTA_KEY }, { limit: 1 });
    const row = (rows.items || rows)[0];
    if (row) await db.entities.TtsStat.update(row.id, { updated: resetsAt });
    else await db.entities.TtsStat.create({ key: QUOTA_KEY, updated: resetsAt });
  } catch {}
}

// The reset time, when the hour's budget is still spent.
async function quotaHold(db: any) {
  try {
    const rows = await db.entities.TtsStat.filter({ key: QUOTA_KEY }, { limit: 1 });
    const at = (rows.items || rows)[0]?.updated;
    return at && Date.parse(at) > Date.now() ? at : null;
  } catch {
    return null;
  }
}

export default async function (req) {
  let lockId: string | null = null;
  let db: any = null;
  try {
    if (!(await isOwner(req))) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    const client = createClientFromRequest(req);
    db = client.asServiceRole;

    if (body.statusOnly === true) {
      const plain = await progress(db);
      const names = await pinPassProgress(db);
      return Response.json({ ...plain, remaining: (plain.remaining ?? 1) + names.remaining,
        complete: plain.complete && names.complete, names });
    }

    // A pause switch, so recording can be stopped from the app the moment a run
    // is no longer wanted: while the row's `book` holds '1' every call returns
    // at once instead of voicing verses with a pronunciation table that is about
    // to be replaced. Nothing is deleted, so clearing the flag resumes exactly
    // where the queue stopped.
    const isHeld = recordingHoldCheck(db);
    if (await isHeld()) return Response.json(heldRecordingResult());

    // The hour's GitHub budget is spent: wait for it to refill instead of
    // spending this call on refusals.
    const hold = await quotaHold(db);
    if (hold) {
      const left = await progress(db);
      return Response.json({ rateLimited: true, resetsAt: hold, recorded: 0, remaining: Math.max(left.remaining ?? 1, await storedNamesLeft(db)), complete: false });
    }

    lockId = await takeLock(db);
    if (!lockId) {
      const left = await progress(db);
      return Response.json({ busy: true, recorded: 0, remaining: Math.max(left.remaining ?? 1, await storedNamesLeft(db)), complete: false });
    }

    // The file check runs before anything else, and before the hourly budget is
    // read: it downloads from the release rather than calling the API, so it
    // costs no quota and can clear a dead clip even on a run that then stands
    // aside. Nothing here voices anything, so it never spends speech credits.
    let fileSweep = { checked: 0, removed: 0 };
    try {
      fileSweep = await sweepDeadClips(db);
    } catch (error) {
      console.error('[voiceToGithub] sweep', (error as Error)?.message);
    }

    const { accessToken } = await db.connectors.getConnection('github');
    const headers = githubHeaders(accessToken);

    // GitHub allows a fixed number of requests an hour, and the uploads use
    // nearly all of it. A run that starts with none left would only spend its
    // window on refusals, so it steps aside and the next run picks the work up
    // once the quota has refilled. Nothing is voiced before an upload, so no
    // speech is ever paid for and then thrown away.
    try {
      const state = await quotaState(headers);
      if (state.remaining !== null && state.remaining < 200) {
        await noteQuota(db, state.resetsAt);
        await releaseLock(db, lockId);
        lockId = null;
        const left = await progress(db);
        return Response.json({
          rateLimited: true,
          resetsAt: state.resetsAt,
          recorded: 0,
          remaining: Math.max(left.remaining ?? 1, await storedNamesLeft(db)),
          complete: false,
          fileSweep,
        });
      }
    } catch {}
    // Verses of one book are voiced at once, and each would otherwise try to
    // create the same release, so the promise is shared rather than its result.
    const releases = new Map<string, Promise<any>>();
    const failures: { ref: string; error: string }[] = [];
    // Set once GitHub says the hour's requests are spent. Nothing can be
    // uploaded after that, so the run stops instead of turning every remaining
    // verse into a refusal (each one sleeping forty seconds on retries) and
    // reporting a wave of failures that will simply be done again next hour.
    let quotaGone = false;
    const rows: any[] = [];
    let recorded = 0;
    // A request is cut at five minutes, so the window has to end well before
    // that. Ten minutes was asked for here before, and every call was killed
    // mid-wave: the lock was never handed back, the next caller read it as busy
    // for another four minutes, and the run after that found it busy too. That
    // is what kept the recorder looking permanently occupied. Finishing inside
    // the cut lets each call release the lock and the next one start at once.
    // Four minutes rather than three and a half: the closing work (saving the
    // last rows, counting what is left) still finishes well inside the cut, and
    // the extra half minute is a seventh more verses in every call.
    const deadline = Date.now() + 250000;
    // A bounded run (used to check the path end to end) voices only this many.
    const cap = Number(body.limit) > 0 ? Number(body.limit) : Infinity;

    const save = async () => {
      if (!rows.length) return;
      const batch = rows.splice(0, rows.length);
      // A row already in the library is already voiced; never store it twice.
      const have = await db.entities.TtsClip.filter({ ref: { $in: batch.map((r) => r.ref) } }, { limit: 500 });
      const seen = new Set((have.items || have).map((r) => r.ref));
      // Never file the same verse twice. The library is keyed by its ref, so a
      // repeat would be a second row for a take that already exists and the
      // reader would play that verse twice; seen grows as the batch is filtered
      // so a ref repeated inside one batch is caught too.
      const fresh = batch.filter((r) => {
        if (seen.has(r.ref)) return false;
        seen.add(r.ref);
        return true;
      });
      if (!fresh.length) return;
      await db.entities.TtsClip.bulkCreate(fresh);
      recorded += fresh.length;
    };

    // Uploads are spaced on the way out, but a few are in flight at once. Each
    // POST to GitHub takes about four seconds, and running them strictly one
    // after another made a wave of twenty take nearly two minutes — the run
    // filed about eleven verses a minute while the ceiling is nearer seventy.
    // Four in flight fills that ceiling and the spacing still keeps the starts
    // apart, so GitHub does not see the burst it refuses.
    const UPLOAD_IN_FLIGHT = 4;
    let uploadsInFlight = 0;
    const uploadWaiters: (() => void)[] = [];
    const takeSlot = () => new Promise<void>((resolve) => {
      const grant = () => { uploadsInFlight += 1; resolve(); };
      if (uploadsInFlight < UPLOAD_IN_FLIGHT) grant();
      else uploadWaiters.push(grant);
    });
    const freeSlot = () => {
      uploadsInFlight -= 1;
      const next = uploadWaiters.shift();
      if (next) next();
    };
    let nextUploadAt = 0;
    const pacedUpload = async (work: () => Promise<void>) => {
      await takeSlot();
      try {
        const wait = nextUploadAt - Date.now();
        if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
        nextUploadAt = Date.now() + UPLOAD_INTERVAL_MS;
        // The upload's result is handed back: the caller decides whether the
        // take really landed before the verse is filed. Dropping it here made
        // every successful upload read as "not confirmed".
        return await work();
      } finally {
        freeSlot();
      }
    };

    // GitHub refuses bursts outright. A verse that has already been voiced is
    // worth waiting for: the window passes in a minute or two and sending it
    // again costs nothing, while voicing it a second time costs Azure credits.
    const uploadWithRetry = async (release: any, name: string, bytes: Uint8Array) => {
      for (let attempt = 1; ; attempt += 1) {
        try {
          return await pacedUpload(() => uploadClip(headers, release, name, bytes));
        } catch (error) {
          const message = String((error as Error)?.message || '');
          // The hour's quota is gone, not a burst: waiting will not help.
          if (/rate limit exceeded/i.test(message)) {
            quotaGone = true;
            throw error;
          }
          const refused = /secondary rate limit|\(403\)|\(429\)/.test(message);
          if (!refused || attempt >= 3) throw error;
          // A short pause is enough for a burst refusal to clear; the long
          // sleeps used to cost a whole wave's worth of the window.
          await new Promise((resolve) => setTimeout(resolve, attempt * 20000));
        }
      }
    };

    // Voices one verse and files it on its book's release. Shared by the plain
    // queue and the name re-voice pass, so a take is filed the same way
    // whichever pass made it.
    // The file names already on a release, read once per release and then kept
    // in memory. A verse whose clip is already there is neither voiced nor
    // uploaded again: a run that crashed after uploading finds its earlier work
    // and simply files the row. Before this, every such verse was voiced a
    // second time (Azure credits) and cost about ten GitHub requests — a
    // refusal, a walk of the release's assets, a delete and a re-post — which is
    // what emptied the hourly request quota in a few minutes and left the
    // recorder with nothing to spend on new verses.
    const releaseNames = new Map<number, Set<string>>();
    const namesOn = async (release: any) => {
      const cached = releaseNames.get(release.id);
      if (cached) return cached;
      const names = new Set<string>();
      for (let page = 1; page <= 12; page += 1) {
        const response = await fetch(
          `${AUDIO_REPO}/releases/${release.id}/assets?per_page=100&page=${page}`,
          { headers, signal: AbortSignal.timeout(30000) },
        );
        if (!response.ok) break;
        const assets = await response.json();
        (assets || []).forEach((asset: any) => names.add(asset.name));
        if (!assets || assets.length < 100) break;
      }
      releaseNames.set(release.id, names);
      return names;
    };

    const fileOne = async (item: { expected: string; text: string }) => {
      const ref = item.expected;
      const book = ref.split(':')[0];
      try {
        if (!releases.has(book)) {
          const opening = loadClipRelease(headers, book);
          releases.set(book, opening);
          opening.catch(() => releases.delete(book));
        }
        let release = await releases.get(book);
        const name = clipName(ref);
        let names = await namesOn(release);
        // A release that has reached GitHub's thousand-asset ceiling refuses
        // every further upload. The run that filled it kept posting to the same
        // full release for the rest of its window, and every refusal was a take
        // that had already been voiced, so the work was paid for and thrown
        // away. The book's next part is opened here instead.
        if (names.size >= ASSET_LIMIT) {
          const next = await loadClipRelease(headers, book);
          releases.set(book, Promise.resolve(next));
          release = next;
          names = await namesOn(release);
        }
        // A name on the release's list is not proof the file can be fetched:
        // when a replace was cut off after its delete, the name stayed in the
        // listing while no asset carried it, so the verse was filed against a
        // link that answers 404 for ever (three verses were lost this way).
        // The file itself is asked for, and a name with nothing behind it is
        // voiced and uploaded again.
        if (names.has(name)) {
          const probe = await fetch(clipUrl(release.tag_name, name), { method: 'HEAD', signal: AbortSignal.timeout(20000) });
          if (!probe.ok) names.delete(name);
        }
        if (!names.has(name)) {
          const bytes = await voiceWithRetry(speechText(item.text).text);
          // A take that was not confirmed on the release must not be filed: the
          // row would point at a file that is not there and the verse would
          // 404 for ever instead of being voiced again next run.
          let uploaded;
          try {
            uploaded = await uploadWithRetry(release, name, bytes);
          } catch (error) {
            // Four uploads are in flight at once, so a wave can pass the ceiling
            // between the check above and its own POST. The take is already
            // voiced, so it moves to the book's next part instead of being lost.
            const message = String((error as Error)?.message || '');
            if (names.size < ASSET_LIMIT || !/\(422\)/.test(message)) throw error;
            const next = await loadClipRelease(headers, book);
            releases.set(book, Promise.resolve(next));
            release = next;
            names = await namesOn(release);
            uploaded = names.has(name) ? true : await uploadWithRetry(release, name, bytes);
          }
          if (!uploaded) throw new Error('Clip upload not confirmed');
          names.add(name);
        }
        rows.push({
          hash: await sha256Hex(`azure|${VOICE}|ref:${ref}`),
          voice: VOICE,
          chars: item.text.length,
          url: clipUrl(release.tag_name, name),
          ref,
        });
        return true;
      } catch (error) {
        failures.push({ ref, error: String((error as Error)?.message || error) });
        return false;
      }
    };

    // The stamp is refreshed between waves, so a run that is working never reads
    // as dead and no second caller starts voicing the same verses. Handing the
    // recorder over mid-run used to
    // cost more than it gave: every arriving call cut the run short after its
    // first wave and the next one paid the setup again for one more wave, so the
    // corrections advanced a wave at a time instead of a run at a time. A caller
    // that finds the recorder busy simply steps aside, and the next run picks the
    // work up from the same place.
    const touchLock = async () => {
      if (lockId) await db.entities.TtsStat.update(lockId, { updated: new Date().toISOString() }).catch(() => {});
    };

    // A verse in the plain queue has no audio at all, while a name re-voice only
    // refines a verse the reader can already hear. The plain queue therefore goes
    // first and keeps the window until it is finished; the name pass takes
    // whatever time is left. (The name pass used to go first, and a single wave
    // of it can take minutes, so the plain queue was regularly left with no time
    // at all - which is why verses stayed silent while runs kept working.)
    const namesOnly = body.namesOnly === true;
    let bookIndex = BOOK_CODES.indexOf((await readCursor(db)) || BOOK_CODES[0]);
    if (bookIndex < 0) bookIndex = 0;
    // The plain library is complete, so walking the books to look for a gap only
    // spends the window the corrections need. One count decides it, and the walk
    // comes straight back if a plain verse ever goes missing again.
    const plainDone = (await progress(db)).complete;

    while (!namesOnly && !plainDone && bookIndex < BOOK_CODES.length && Date.now() < deadline && recorded < cap && !quotaGone) {
      const bookCode = BOOK_CODES[bookIndex];
      const { pending } = await pendingForBook(db, bookCode, true);
      if (!pending.length) {
        bookIndex += 1;
        await writeCursor(db, BOOK_CODES[bookIndex] || '');
        continue;
      }
      let at = 0;
      let filed = 0;
      while (at < pending.length && Date.now() < deadline && recorded < cap && !quotaGone && !(await isHeld())) {
        const wave = pending.slice(at, at + CONCURRENCY);
        at += wave.length;
        await Promise.all(wave.map(async (item) => { if (await fileOne(item)) filed += 1; }));
        if (rows.length >= SAVE_EVERY) await save();
        await touchLock();
      }
      if (at < pending.length) break;
      // Only a book whose verses all went up is left behind; a book with any
      // failure stays where it is so the next run comes back for those verses
      // instead of walking past them.
      if (filed < pending.length) break;
      bookIndex += 1;
      await writeCursor(db, BOOK_CODES[bookIndex] || '');
    }
    await save();

    // The verses that print a dictionary name come next: a listener notices a
    // name, and each is filed under its own key so the audio index serves it in
    // place of the plain take.
    let nameBook = BOOK_CODES.indexOf((await readCursor(db, NAMES_KEY)) || BOOK_CODES[0]);
    if (nameBook < 0) nameBook = 0;
    let namesFiled = 0;
    while (nameBook < BOOK_CODES.length && Date.now() < deadline && namesFiled < cap && !quotaGone) {
      const bookCode = BOOK_CODES[nameBook];
      const { pending } = await pinTargetsForBook(db, bookCode);
      if (!pending.length) {
        nameBook += 1;
        await writeCursor(db, BOOK_CODES[nameBook] || '', NAMES_KEY);
        continue;
      }
      let at = 0;
      let done = 0;
      while (at < pending.length && Date.now() < deadline && namesFiled < cap && !quotaGone && !(await isHeld())) {
        const wave = pending.slice(at, at + CONCURRENCY);
        at += wave.length;
        await Promise.all(wave.map(async (item) => { if (await fileOne(item)) { namesFiled += 1; done += 1; } }));
        if (rows.length >= SAVE_EVERY) await save();
        await touchLock();
      }
      // Out of time, or a verse failed: the book stays where it is so the next
      // run comes back for the rest instead of walking past them.
      if (at < pending.length || done < pending.length) break;
      nameBook += 1;
      await writeCursor(db, BOOK_CODES[nameBook] || '', NAMES_KEY);
    }
    await save();

    // Notes and announcements use the same recorder and lock as verses. The
    // GitHub runner must not report completion while these replacements wait.
    const auxiliary = (await requiredRecordingTargets()).targets.filter(item => item.kind !== 'verse');
    const auxiliaryState = await recordingCoverage(db, auxiliary);
    let auxiliaryFiled = 0;
    if (!namesOnly && (plainDone || bookIndex >= BOOK_CODES.length) && nameBook >= BOOK_CODES.length) {
      for (let at = 0; at < auxiliaryState.pending.length && Date.now() < deadline && !quotaGone && auxiliaryFiled < cap && !(await isHeld()); at += CONCURRENCY) {
        await Promise.all(auxiliaryState.pending.slice(at, at + CONCURRENCY).map(async item => {
          if (await fileOne(item)) auxiliaryFiled += 1;
        }));
        await save();
        await touchLock();
      }
    }
    const auxiliaryLeft = auxiliaryState.pending.length - auxiliaryFiled;
    const heldNow = await isHeld(true);

    // The hour's budget ran out mid-run: the reset time is written down now, so
    // the runs that follow stand aside instead of retrying into refusals.
    if (quotaGone) {
      try {
        await noteQuota(db, (await quotaState(headers)).resetsAt);
      } catch {}
    }

    // The corrected takes still owed. Reported as part of "verses left to
    // voice", because the library is not finished while they are outstanding:
    // a run that reported zero here was read as "nothing left", so the schedule
    // stopped after one pass and the re-voice crawled.
    // The verses of this pass are already filed by now, so nothing here may
    // fail the call: a 500 would drop the progress report and stop the run that
    // follows, and the corrections would sit still until the next schedule. If
    // the walk cannot finish, the pass reports work left and the next run
    // carries on.
    let namesDone = false;
    let namesLeft = 1;
    try {
      const nameProgress = await pinPassProgress(db);
      namesDone = nameProgress.complete;
      namesLeft = nameProgress.remaining;
    } catch (error) {
      console.error('[voiceToGithub] names progress', (error as Error)?.message);
    }
    // Written down so the word-timing step can see it with one read and stand
    // aside while the corrections are still being voiced: measuring takes this
    // pass is about to replace spends the run window the corrections need.
    try {
      const leftRows = await db.entities.TtsStat.filter({ key: 'names_remaining' }, { limit: 1 });
      const leftRow = (leftRows.items || leftRows)[0];
      const leftBody = { verses: namesLeft, updated: new Date().toISOString() };
      if (leftRow) await db.entities.TtsStat.update(leftRow.id, leftBody);
      else await db.entities.TtsStat.create({ key: 'names_remaining', ...leftBody });
    } catch {}

    if (namesOnly) {
      const complete = namesDone;
      await releaseLock(db, lockId);
      lockId = null;
      // A run that filed nothing is not chained: something outside this pass is
      // refusing the work, and queuing another run straight away would only spin
      // through the same refusals. The half-hourly schedule picks it up again.
      if (!complete && namesFiled > 0 && !(await isHeld(true))) await queueNextRun(headers);
      return Response.json({
        names: { recorded: namesFiled, book: BOOK_CODES[Math.min(nameBook, BOOK_CODES.length - 1)] || null, complete, revision: PIN_REVISION },
        remaining: namesLeft,
        complete,
        fileSweep,
        failures: failures.slice(0, 20),
      });
    }

    const left = await progress(db);
    const libraryComplete = (plainDone || bookIndex >= BOOK_CODES.length) && left.complete;
    const complete = libraryComplete && namesDone && auxiliaryLeft === 0 && !heldNow;
    const result = {
      recorded,
      paused: heldNow,
      heldUntilPublish: heldNow,
      notesAndAnnouncements: { recorded: auxiliaryFiled, remaining: auxiliaryLeft, complete: auxiliaryLeft === 0 },
      names: {
        recorded: namesFiled,
        book: BOOK_CODES[Math.min(nameBook, BOOK_CODES.length - 1)] || null,
        complete: namesDone,
        revision: PIN_REVISION,
      },
      book: BOOK_CODES[Math.min(bookIndex, BOOK_CODES.length - 1)] || null,
      remaining: complete ? 0 : Math.max(heldNow ? 1 : 0, (libraryComplete ? 0 : (left.remaining ?? 1)) + namesLeft + auxiliaryLeft),
      complete,
      fileSweep,
      failures: failures.slice(0, 20),
    };
    await releaseLock(db, lockId);
    lockId = null;
    // Same rule as the names pass: chain only a run that actually filed
    // something, so a refusing service cannot be retried in a tight loop.
    if (!complete && recorded + namesFiled + auxiliaryFiled > 0 && !(await isHeld(true))) await queueNextRun(headers);
    return Response.json(result);
  } catch (error) {
    if (lockId && db) await releaseLock(db, lockId).catch(() => {});
    console.error('[voiceToGithub]', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}