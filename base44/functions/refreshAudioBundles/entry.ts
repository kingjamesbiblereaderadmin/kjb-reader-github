import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { pendingPronunciationTargets } from '../../shared/pronunciationTargets.ts';
import { AUDIO_VOICE, archiveBook, githubHeaders, loadAudioRelease, refreshBookArchive } from '../../shared/audioArchive.ts';
import { pinTargetsForBook, namesPassComplete, PIN_REVISION } from '../../shared/pinTargets.ts';
import { WHOLE_WORD_REVISION } from '../../shared/spokenNameCorrections.ts';
import { hasBulkToken } from '../../shared/bulkToken.ts';
import { audioReleasePreflight } from '../../shared/audioReleasePreflight.ts';
import { recordingHeld, heldRecordingResult } from '../../shared/recordingHold.ts';

// The GitHub Actions recording run carries the recorder's own token, so the
// pack rebuild is driven by the same workflow that voices the verses: the run
// records, then rebuilds the packs, and the app plays them from the release.
// Nothing here waits on the app's own scheduler.
const isOwner = hasBulkToken;

// Building and uploading apps belongs exclusively to finishAndPush, which
// checks every recording category and unresolved pronunciation reviews first.

// Refresh existing per-book archives. Never synthesises or discards verses.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    if (!(await isOwner(req))) {
      const user = await base44.auth.me().catch((error) => error.status === 401 ? null : Promise.reject(error));
      if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
      if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });
    }
    const body = await req.json().catch(() => ({}));
    const maxBooks = body.maxBooks == null ? 6 : Number(body.maxBooks);
    if (!Number.isInteger(maxBooks) || maxBooks < 1 || maxBooks > 20) return Response.json({ error: 'Choose between one and twenty books' }, { status: 400 });
    const db = base44.asServiceRole;
    if (await recordingHeld(db)) return Response.json(heldRecordingResult({ updatedBooks: [] }));
    const preflight = await audioReleasePreflight(db);
    if (!preflight.ready) return Response.json({ ...preflight, remainingBooks: 66,
      waitingForRecordings: Math.max(1, preflight.remaining), updatedBooks: [] }, { status: 409 });
    // The archives carry the same takes the app plays, and the app now plays
    // the plain re-recorded library (the `p3` keys), not the older per-revision
    // repair takes. Reading only the repair set left every archive looking
    // current while none of the new audio ever reached them.
    const targets = await pendingPronunciationTargets(db, '', true, true);
    if (targets.pending.length) return Response.json({ waitingForRecordings: targets.pending.length, updatedBooks: [] });
    // The corrected-name re-voice is still filing new takes for verses that are
    // already packed, so the packs wait for it: a pack built now would carry the
    // old takes and the build would go out without the corrected names.
    if (!(await namesPassComplete(db))) {
      return Response.json({ waitingForRecordings: 1, waitingForNames: true, updatedBooks: [] });
    }
    const { accessToken } = await db.connectors.getConnection('github');
    const headers = githubHeaders(accessToken);
    const release = await loadAudioRelease(headers);
    // The name re-voice pass files a verse's corrected take under its own key
    // (:p5), and the app plays whichever take is newest. A book whose corrected
    // takes are newer than its archive is therefore out of date even when none
    // of its plain recordings changed since the last refresh.
    const pending = Object.entries(preflight.latestByBook).filter(([book, date]) => {
      const asset = release.assets.find((item) => item.name === `${archiveBook(book)}.zip`);
      return !asset || Date.parse(asset.updated_at) < Date.parse(String(date));
    }).sort(([a], [b]) => {
      const size = (book) => release.assets.find((item) => item.name === `${archiveBook(book)}.zip`)?.size || 0;
      return size(a) - size(b);
    });
    if (body.statusOnly === true) return Response.json({ remainingBooks: pending.length, totalBooks: Object.keys(targets.latestByBook).length });

    // One refresh at a time. Two runs working the same book fight over its
    // archive asset and one of them fails, so a run that finds another in
    // progress steps aside; the schedule picks the work up again shortly.
    const lockPage = await db.entities.TtsStat.filter({ key: 'bundle_lock' }, { limit: 1 });
    const held = (lockPage.items || lockPage)[0];
    const heldFor = held ? Date.now() - Date.parse(held.updated || '') : Infinity;
    if (held && heldFor < 240000) return Response.json({ busy: true, remainingBooks: pending.length });
    const lockBody = { key: 'bundle_lock', updated: new Date().toISOString() };
    const lock = held ? await db.entities.TtsStat.update(held.id, lockBody) : await db.entities.TtsStat.create(lockBody);

    try {
      const total = Object.keys(targets.latestByBook).length;
      const progressPage = await db.entities.TtsStat.filter({ key: 'bundle_refresh' }, { limit: 1 });
      let progress = (progressPage.items || progressPage)[0];
      const save = async (done) => {
        const data = { key: 'bundle_refresh', verses: done, recentChars: total, updated: new Date().toISOString() };
        progress = progress ? await db.entities.TtsStat.update(progress.id, data) : await db.entities.TtsStat.create(data);
      };
      await save(total - pending.length);
      const updatedBooks = [];
      const deadline = Date.now() + 190000;
      for (const [book, latest] of pending.slice(0, maxBooks)) {
        if (Date.now() > deadline || await recordingHeld(db)) break;
        // One file per verse: where the corrected take exists it is packed
        // instead of the plain one, so the offline packs say what the app says.
        // A verse whose corrected take is still queued keeps its plain take for
        // now; the book is left stale and picked up again once it is recorded.
        const { candidates: pinned, pending: pinnedPending } = await pinTargetsForBook(db, book);
        const queued = new Set(pinnedPending.map((row) => row.expected));
        const corrected = new Map(
          pinned.filter((row) => !queued.has(row.expected)).map((row) => [row.ref, row.expected]),
        );
        const expected = targets.candidates
          .filter((item) => item.ref.startsWith(`${book}:`))
          .map((item) => corrected.get(item.ref) || item.expected);
        const result = await refreshBookArchive({ db, release, book, expected, latest, headers });
        if (result.waitingForTiming) return Response.json({ updatedBooks, remainingBooks: pending.length - updatedBooks.length, waitingForTiming: book });
        updatedBooks.push(result);
        await save(total - pending.length + updatedBooks.length);
        // A live pass can outlast the 240s staleness window: one big book's
        // download and upload alone can take a minute on top of the pass
        // deadline. Another refresher then takes the lock and works the same
        // books, deletes an archive this pass is still downloading, and the
        // download answers 404. Touching the stamp between books keeps the lock
        // honest while still letting a run that really died be taken over.
        await db.entities.TtsStat.update(lock.id, { updated: new Date().toISOString() }).catch(() => {});
      }
      const remainingBooks = pending.length - updatedBooks.length;
      // No build dispatch here. Only the publish-driven final release gate
      // may send a build, after source review and all clip categories pass.
      return Response.json({ updatedBooks, remainingBooks, complete: remainingBooks === 0 });
    } finally {
      await db.entities.TtsStat.delete(lock.id).catch(() => {});
    }
  } catch (error) {
    console.error('[refreshAudioBundles]', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}