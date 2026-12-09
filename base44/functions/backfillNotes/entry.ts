// Voices the chapter notes again wherever a corrected reading reached them.
//
// A verse with a pinned word is voiced again under :p5, but the notes printed
// around the verses (title pages, Psalm superscriptions, epistle subscriptions,
// Hebrew stanza names, the two closing lines) were recorded once and never
// revisited. This pass files a corrected take for each of those under its own
// revision (:h40), which the audio index prefers, so the reader plays it.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { noteTargetsForBook, NOTE_REVISION } from '../../shared/noteTargets.ts';
import { BOOK_CODES } from '../../shared/bibleBookCodes.ts';
import { speechText, IPA_NAMES } from '../../shared/speechText.ts';
import { synthesizeSpeech } from '../../shared/azureSpeech.ts';
import { clipName, clipUrl, loadClipRelease, uploadClip } from '../../shared/githubClips.ts';
import { githubHeaders } from '../../shared/audioArchive.ts';
import { hasBulkToken } from '../../shared/bulkToken.ts';
import { recordingHoldCheck, heldRecordingResult } from '../../shared/recordingHold.ts';

const VOICE = 'en-GB-RyanNeural';
const CONCURRENCY = 6;
// GitHub refuses a burst of uploads, so they go up one at a time and spaced.
const UPLOAD_INTERVAL_MS = 700;
const LOCK_KEY = 'record_lock';
const LOCK_MS = 260000;
const CURSOR_KEY = 'notes_queue';

async function isOwner(req) {
  if (hasBulkToken(req)) return true;
  try {
    const me = await createClientFromRequest(req).auth.me();
    return me?.role === 'admin';
  } catch {
    return false;
  }
}

async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function takeLock(db) {
  const rows = await db.entities.TtsStat.filter({ key: LOCK_KEY }, { limit: 1 });
  const held = (rows.items || rows)[0];
  if (held && Date.now() - Date.parse(held.updated || '') < LOCK_MS) return null;
  const body = { key: LOCK_KEY, updated: new Date().toISOString() };
  const row = held ? await db.entities.TtsStat.update(held.id, body) : await db.entities.TtsStat.create(body);
  return row.id;
}

async function releaseLock(db, id) {
  await db.entities.TtsStat.update(id, { updated: new Date(0).toISOString() });
}

async function readCursor(db) {
  const rows = await db.entities.TtsStat.filter({ key: CURSOR_KEY });
  return (rows.items || rows)[0]?.book || '';
}

async function writeCursor(db, bookCode) {
  const rows = await db.entities.TtsStat.filter({ key: CURSOR_KEY });
  const existing = (rows.items || rows)[0];
  const payload = { book: bookCode, updated: new Date().toISOString() };
  if (existing) await db.entities.TtsStat.update(existing.id, payload);
  else await db.entities.TtsStat.create({ key: CURSOR_KEY, ...payload });
}

// The speech service answers 429 when a burst arrives at once; waiting a
// moment and asking again voices the note in this run.
async function voiceWithRetry(text: string) {
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      return await synthesizeSpeech(text, VOICE, IPA_NAMES);
    } catch (error) {
      const status = (error as any)?.status;
      if ((status !== 429 && status !== 503) || attempt === 4) throw error;
      await new Promise((resolve) => setTimeout(resolve, 700 * attempt));
    }
  }
  throw new Error('Speech service did not answer');
}

async function progress(db) {
  let remaining = 0;
  for (const code of BOOK_CODES) {
    const { pending } = await noteTargetsForBook(db, code);
    remaining += pending.length;
  }
  return { remaining, complete: remaining === 0 };
}

export default async function (req) {
  let lockId: string | null = null;
  let db: any = null;
  try {
    if (!(await isOwner(req))) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    db = createClientFromRequest(req).asServiceRole;

    if (body.statusOnly === true) return Response.json(await progress(db));
    const isHeld = recordingHoldCheck(db);
    if (await isHeld()) return Response.json(heldRecordingResult());

    lockId = await takeLock(db);
    if (!lockId) return Response.json({ busy: true, recorded: 0 });

    const { accessToken } = await db.connectors.getConnection('github');
    const headers = githubHeaders(accessToken);
    const releases = new Map<string, Promise<any>>();
    const failures: { ref: string; error: string }[] = [];
    const rows: any[] = [];
    const deadline = Date.now() + 210000;
    let recorded = 0;

    let nextUploadAt = 0;
    let uploads: Promise<void> = Promise.resolve();
    const pacedUpload = (work: () => Promise<void>) => {
      const run = uploads.then(async () => {
        const wait = nextUploadAt - Date.now();
        if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
        nextUploadAt = Date.now() + UPLOAD_INTERVAL_MS;
        await work();
      });
      uploads = run.then(() => {}, () => {});
      return run;
    };

    // One row per note, always. A note filed twice — a pass that ran before the
    // previous take was written, a retry after a timeout — used to leave two
    // rows for the same label, so the library slowly filled with duplicates of
    // the same few seconds of audio (titles, colophons, subscripts, the closing
    // line, book names and chapter numbers). An existing row is updated in
    // place instead of a second one being added.
    const save = async () => {
      if (!rows.length) return;
      const batch = rows.splice(0, rows.length);
      const existing = new Map<string, any>();
      for (let at = 0; at < batch.length; at += 200) {
        const page = await db.entities.TtsClip.filter(
          { ref: { $in: batch.slice(at, at + 200).map((row: any) => row.ref) } },
          { limit: 200 },
        );
        (page.items || page).forEach((row: any) => existing.set(row.ref, row));
      }
      const fresh: any[] = [];
      for (const row of batch) {
        const have = existing.get(row.ref);
        if (have) {
          await db.entities.TtsClip.update(have.id, {
            url: row.url, hash: row.hash, chars: row.chars, voice: row.voice,
          });
        } else {
          fresh.push(row);
          existing.set(row.ref, row);
        }
      }
      if (fresh.length) await db.entities.TtsClip.bulkCreate(fresh);
      recorded += batch.length;
    };

    const fileOne = async (item: { expected: string; text: string }) => {
      const book = item.expected.split(':')[0];
      try {
        if (!releases.has(book)) {
          const opening = loadClipRelease(headers, book);
          releases.set(book, opening);
          opening.catch(() => releases.delete(book));
        }
        const release = await releases.get(book);
        const bytes = await voiceWithRetry(speechText(item.text).text);
        const name = clipName(item.expected);
        await pacedUpload(() => uploadClip(headers, release, name, bytes));
        rows.push({
          hash: await sha256Hex(`azure|${VOICE}|ref:${item.expected}`),
          voice: VOICE,
          chars: item.text.length,
          url: clipUrl(release.tag_name, name),
          ref: item.expected,
        });
        return true;
      } catch (error) {
        failures.push({ ref: item.expected, error: String((error as Error)?.message || error) });
        return false;
      }
    };

    // Try just the three revised Hebrew-name cues without moving the main
    // recording cursor or re-recording unrelated notes, titles or verses.
    if (body.stanzaCuesOnly === true) {
      const wanted = new Set(['PSA:119:h57', 'PSA:119:h65', 'PSA:119:h113']);
      const { candidates, pending } = await noteTargetsForBook(db, 'PSA');
      const selected = pending.filter(item => wanted.has(item.ref));
      for (const item of selected) {
        if (await isHeld()) break;
        await fileOne(item);
      }
      await save();
      await releaseLock(db, lockId);
      lockId = null;
      return Response.json({ recorded, remaining: selected.length - recorded,
        complete: selected.length === recorded, failures,
        targets: candidates.filter(item => wanted.has(item.ref)).map(item => item.expected) });
    }

    let bookIndex = BOOK_CODES.indexOf((await readCursor(db)) || BOOK_CODES[0]);
    if (bookIndex < 0) bookIndex = 0;
    let lastBook = '';

    while (bookIndex < BOOK_CODES.length && Date.now() < deadline) {
      const code = BOOK_CODES[bookIndex];
      lastBook = code;
      const { pending } = await noteTargetsForBook(db, code);
      if (!pending.length) {
        bookIndex += 1;
        await writeCursor(db, BOOK_CODES[bookIndex] || '');
        continue;
      }
      let at = 0;
      let done = 0;
      while (at < pending.length && Date.now() < deadline && !(await isHeld())) {
        const wave = pending.slice(at, at + CONCURRENCY);
        at += wave.length;
        await Promise.all(wave.map(async (item) => { if (await fileOne(item)) done += 1; }));
        if (rows.length >= 10) await save();
        if (lockId) await db.entities.TtsStat.update(lockId, { updated: new Date().toISOString() }).catch(() => {});
      }
      // A book that ran out of time, or had a failure, stays where it is so the
      // next run comes back for the rest instead of walking past them.
      if (at < pending.length || done < pending.length) break;
      bookIndex += 1;
      await writeCursor(db, BOOK_CODES[bookIndex] || '');
    }
    await save();

    const complete = bookIndex >= BOOK_CODES.length;
    const result = {
      recorded,
      book: lastBook || null,
      remaining: complete ? 0 : null,
      complete,
      revision: NOTE_REVISION,
      failures: failures.slice(0, 20),
    };
    await releaseLock(db, lockId);
    lockId = null;
    return Response.json(result);
  } catch (error) {
    if (lockId && db) await releaseLock(db, lockId).catch(() => {});
    console.error('[backfillNotes]', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}