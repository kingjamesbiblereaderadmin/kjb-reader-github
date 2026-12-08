import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { PRONUNCIATION_REVISIONS, pendingPronunciationTargets } from '../../shared/pronunciationTargets.ts';

// Only the specific repairs found by the whole-Bible text audit are regenerated.
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => e.status === 401 ? null : Promise.reject(e));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    if (body.revision && !PRONUNCIATION_REVISIONS.includes(body.revision)) return Response.json({ error: 'Invalid pronunciation revision' }, { status: 400 });
    const db = base44.asServiceRole;
    // One re-record at a time. A run now keeps calling itself back-to-back
    // until the queue is empty, while the schedule still fires every five
    // minutes — without this lock the two would voice the same verses and pay
    // for them twice. The stamp is refreshed by every call, so it only reads
    // as stale once nothing has actually been running for four minutes.
    if (body.statusOnly !== true) {
      const page = await db.entities.TtsStat.filter({ key: 'repair_lock' }, { limit: 1 });
      const lock = (page.items || page)[0] || null;
      const age = lock?.updated ? Date.now() - Date.parse(lock.updated) : Infinity;
      if (age < 330000) return Response.json({ busy: true, lockedSince: lock.updated });
      const stamp = new Date().toISOString();
      if (lock) await db.entities.TtsStat.update(lock.id, { updated: stamp });
      else await db.entities.TtsStat.create({ key: 'repair_lock', updated: stamp });
    }
    // Use almost the whole five minutes the schedule allows between runs, so
    // the gap where nothing is recording is as short as the platform permits.
    const deadline = Date.now() + 270000;
    const { candidates, pending, latestByBook, scannedBooks, scannedChapters, scannedVerses } = await pendingPronunciationTargets(base44.asServiceRole, body.revision || '', body.plain === true);
    const status = { repaired: 0, remaining: pending.length, scannedBooks, scannedChapters, scannedVerses,
      targetedVerses: candidates.length, latestByBook, voice: 'en-GB-RyanNeural',
      pronunciationStandard: 'Standard British English (Received Pronunciation)', pronunciationVerified: false,
      verificationNote: 'Text scanning and recording completion do not verify spoken pronunciation. Independent listening review is still required.',
      complete: pending.length === 0 };
    if (body.statusOnly === true || !pending.length) return Response.json(status);
    // Each pass voices a full batch (the bulk endpoint's own maximum), so a run
    // gets through the repair list in a few minutes instead of a few hours.
    // Subsequent runs discover only missing revision keys, rather than charging
    // for completed work again.
    const BATCH = 40;
    const passes = body.backfill === true ? 40 : 1;
    for (let pass = 0; pass < passes && Date.now() < deadline - 30000; pass += 1) {
      // Record exactly the take whose absence put it in the queue. Recomputing
      // a legacy closing/stanza key in the bulk endpoint can save the wrong take
      // and leave the requested one missing on every subsequent run.
      const items = pending.slice(pass * BATCH, (pass + 1) * BATCH)
        .map(({ text, expected }) => ({ ref: expected, text }));
      if (!items.length) break;
      const result = await base44.functions.invoke('ttsBulk', { voice: 'en-GB-RyanNeural', items });
      const data = result.data || result;
      status.repaired += data.stored || 0;
      status.remaining -= data.results?.length || 0;
      if (data.error || data.failures?.length) {
        return Response.json({ ...status, error: data.error || 'Some repairs need review', failures: data.failures || [] }, { status: 502 });
      }
      if (!data.results?.length) return Response.json({ ...status, error: 'No recording progress was saved' }, { status: 502 });
    }
    return Response.json({ ...status, complete: status.remaining === 0 });
  } catch (error) {
    console.error('[repairPronunciationBatch]', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}