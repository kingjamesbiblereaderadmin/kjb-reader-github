import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { PRONUNCIATION_REVISIONS, PLAIN_REVISION, pendingPronunciationTargets } from '../../shared/pronunciationTargets.ts';
import { recordingHoldCheck, heldRecordingResult } from '../../shared/recordingHold.ts';

// Only the specific repairs found by the whole-Bible text audit are regenerated.
export default async function(req) {
  let db: any = null;
  let lockId: string | null = null;
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => e.status === 401 ? null : Promise.reject(e));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    if (body.revision && !PRONUNCIATION_REVISIONS.includes(body.revision)) return Response.json({ error: 'Invalid pronunciation revision' }, { status: 400 });
    db = base44.asServiceRole;
    const isHeld = recordingHoldCheck(db);
    if (body.statusOnly !== true && await isHeld()) return Response.json(heldRecordingResult());
    // One re-record at a time. A run now keeps calling itself back-to-back
    // until the queue is empty, while the schedule still fires every five
    // minutes — without this lock the two would voice the same verses and pay
    // for them twice. The stamp is refreshed by every call, so it only reads
    // as stale once nothing has actually been running for four minutes.
    if (body.statusOnly !== true) {
      // The GitHub schedule's recorder takes this same lock: with two of them
      // running, every verse was voiced and paid for twice and the library
      // moved no faster. The window matches the one that recorder holds it for.
      const page = await db.entities.TtsStat.filter({ key: 'record_lock' }, { limit: 1 });
      const lock = (page.items || page)[0] || null;
      const age = lock?.updated ? Date.now() - Date.parse(lock.updated) : Infinity;
      if (age < 260000) return Response.json({ busy: true, lockedSince: lock.updated });
      const stamp = new Date().toISOString();
      if (lock) { lockId = lock.id; await db.entities.TtsStat.update(lock.id, { updated: stamp }); }
      else { const created = await db.entities.TtsStat.create({ key: 'record_lock', updated: stamp }); lockId = created?.id || null; }
    }
    // The stamp is refreshed after every batch, so it is never older than the
    // batch currently being voiced. A run therefore holds the lock while it
    // works and releases it the moment it stops, which is what lets the next
    // scheduled run start instead of waiting a whole cycle.
    const touchLock = async () => {
      const id = lockId;
      if (!id) return;
      await db.entities.TtsStat.update(id, { updated: new Date().toISOString() }).catch(() => {});
    };
    // Record for most of the five minutes between scheduled runs, so the next
    // run starts promptly instead of finding a lock still held.
    const deadline = Date.now() + 240000;
    const { candidates, pending, latestByBook, scannedBooks, scannedChapters, scannedVerses } = await pendingPronunciationTargets(base44.asServiceRole, body.revision || '', body.plain === true, body.all === true);
    const status = { repaired: 0, remaining: pending.length, scannedBooks, scannedChapters, scannedVerses,
      targetedVerses: candidates.length, latestByBook, voice: 'en-GB-RyanNeural',
      pronunciationStandard: 'Standard British English (Received Pronunciation)', pronunciationVerified: false,
      verificationNote: 'Text scanning and recording completion do not verify spoken pronunciation. Independent listening review is still required.',
      complete: pending.length === 0 };
    if (body.statusOnly === true) {
      // Read-only progress for the owner's status page. Recording and repair
      // paths do not pay for this extra query. Actual completion still uses
      // distinct expected references from the inventory, never a raw row count.
      const checkedAt = new Date();
      // Pace is measured over the stretch of time that was actually recording,
      // not over the whole fifteen-minute window. Recording happens in runs, so
      // a quarter of an hour usually contains a minute or two of voicing and
      // thirteen minutes of standing idle; dividing by all fifteen made a
      // forty-minute job read as a day and a half. Walk back from the newest
      // clip while the clips keep coming (a pause of over two minutes ends the
      // run) and divide by that run's own duration.
      const recentPage = await db.entities.TtsClip.filter({
        voice: status.voice,
        ref: { $regex: body.plain === true ? `^[A-Z0-9]{3}:\\d+:\\d+:${PLAIN_REVISION}$` : '^[A-Z0-9]{3}:\\d+:\\d+:[hv]\\d+$' },
        created_date: { $gte: new Date(checkedAt.getTime() - 900000).toISOString() },
      }, { sort: '-created_date', limit: 500 });
      const recentRows = recentPage.items || recentPage;
      const stamp = (value) => Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}Z`);
      const newest = recentRows.length ? stamp(recentRows[0].created_date) : null;
      let oldest = newest;
      let recent = 0;
      for (const row of recentRows) {
        const at = stamp(row.created_date);
        if (oldest - at > 120000) break;
        oldest = at;
        recent += 1;
      }
      // At least a minute, so two clips landing together cannot read as a rate
      // of thousands a minute.
      const runMinutes = recent ? Math.max(1, (newest - oldest) / 60000) : null;
      const perMinute = recent ? recent / runMinutes : null;
      const lastRecordingAt = Object.values(latestByBook).sort().at(-1) || null;
      return Response.json({ ...status, checkedAt: checkedAt.toISOString(), lastRecordingAt,
        recordingsPerMinute: perMinute,
        etaSeconds: !pending.length ? 0 : perMinute ? Math.ceil(pending.length * 60 / perMinute) : null });
    }
    if (!pending.length) return Response.json(status);
    // Each pass voices a full batch (the bulk endpoint's own maximum), so a run
    // gets through the repair list in a few minutes instead of a few hours.
    // Subsequent runs discover only missing revision keys, rather than charging
    // for completed work again.
    const BATCH = 40;
    // Six batches are voiced at once, and each voices eight lines in parallel,
    // so a round covers up to 240 verses in about the time one batch used to
    // take. That is what turns a two-day job into a couple of hours.
    const PARALLEL = body.backfill === true ? 12 : 1;
    let cursor = 0;
    let failure = null;
    let anyProgress = false;
    let retried = false;
    while (cursor < pending.length && Date.now() < deadline - 30000 && !(await isHeld())) {
      const start = cursor;
      const batches = [];
      for (let i = 0; i < PARALLEL && cursor < pending.length; i += 1) {
        // Record exactly the take whose absence put it in the queue. Recomputing
        // a legacy closing/stanza key in the bulk endpoint can save the wrong
        // take and leave the requested one missing on every subsequent run.
        batches.push(pending.slice(cursor, cursor + BATCH)
          .map(({ text, expected }) => ({ ref: expected, text })));
        cursor += BATCH;
      }
      const settled = await Promise.allSettled(batches.map((items) =>
        base44.functions.invoke('ttsBulk', { voice: 'en-GB-RyanNeural', items })));
      let progressed = false;
      for (const outcome of settled) {
        if (outcome.status !== 'fulfilled') continue;
        const data = outcome.value?.data || outcome.value || {};
        status.repaired += data.stored || 0;
        status.remaining -= data.results?.length || 0;
        if (data.results?.length) progressed = true;
        if (!failure && (data.error || data.failures?.length)) failure = data;
      }
      await touchLock();
      if (progressed) { anyProgress = true; continue; }
      // A burst of storage uploads can fail transiently when several voices
      // finish together. Pause briefly and try the same verses once more before
      // giving up on this run; the rest stay queued for the next one.
      if (!retried) {
        retried = true;
        cursor = start;
        await new Promise((resolve) => setTimeout(resolve, 6000));
        continue;
      }
      break;
    }
    // A line that failed is left for the next run rather than turning the whole
    // run red: the verses that did record are saved either way.
    if (!anyProgress) {
      return Response.json({ ...status, error: failure?.error || 'No recording progress was saved', failures: failure?.failures || [] }, { status: 502 });
    }
    if (failure) return Response.json({ ...status, error: 'Some lines need review', failures: failure.failures || [], complete: false });
    return Response.json({ ...status, complete: status.remaining === 0 });
  } catch (error) {
    console.error('[repairPronunciationBatch]', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  } finally {
    // Hand the shared recorder lock straight back, so the next scheduled run
    // (or the GitHub schedule) starts at once instead of waiting out the
    // staleness window.
    if (lockId && db) await db.entities.TtsStat.update(lockId, { updated: new Date(0).toISOString() }).catch(() => {});
  }
}