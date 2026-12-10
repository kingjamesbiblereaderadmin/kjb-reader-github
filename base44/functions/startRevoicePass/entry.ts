import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { pronunciationReadiness } from '../../shared/pronunciationReadiness.ts';

// Publication or an explicit admin resume requests a corrected recording pass.
// Neither may lift the manual pause until the no-spend pronunciation checks
// pass and every known reading has a cited source reaching the engine.
export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });
    const db = base44.asServiceRole;
    const body = await req.json().catch(() => ({}));
    if (body.statusOnly === true) {
      const page = await db.entities.TtsStat.filter({ key: 'record_pause' }, { limit: 1 });
      return Response.json({ heldUntilPublish: (page.items || page)[0]?.book === '1', started: false });
    }
    // Read-only inspection exercises the same decision without lifting a hold.
    if (body.preflightOnly === true) {
      const check = await pronunciationReadiness();
      return Response.json({ ready: check.ready, blockers: check.blockers,
        inputIssueCount: check.inputs.issueCount, unresolvedPronunciations: check.sourceGaps.length,
        started: false, recordingDispatched: false });
    }
    // An explicit admin resume is allowed independently of publication.
    const resumeNow = body.resumeNow === true;
    const publishedAt = resumeNow ? Date.now() : Date.parse(body.published_at || '');
    if (!Number.isFinite(publishedAt) || publishedAt > Date.now() + 60000) {
      return Response.json({ error: 'Provide a valid publication event or explicitly set resumeNow.' }, { status: 400 });
    }

    const pausePage = await db.entities.TtsStat.filter({ key: 'record_pause' }, { limit: 1 });
    const pause = (pausePage.items || pausePage)[0];
    if (!resumeNow && pause && Date.parse(pause.updated || '') >= publishedAt) {
      return Response.json({ started: false, heldUntilPublish: pause.book === '1', reason: 'Publication is older than the current hold or has already been handled.' });
    }

    // Publication is not pronunciation approval. Do not reset a queue or lift
    // the spending hold while the shared no-spend preflight has open issues.
    const readiness = await pronunciationReadiness();
    if (!readiness.ready) return Response.json({
      started: false, heldUntilPublish: pause?.book === '1', recordingDispatched: false,
      blocked: true, blockers: readiness.blockers,
      inputIssueCount: readiness.inputs.issueCount,
      unresolvedPronunciations: readiness.sourceGaps.length,
      unresolvedSamples: readiness.sourceGaps.slice(0, 20).map(({ spelling, sourceKind, references }) => ({ spelling, sourceKind, references })),
    });

    // Back to Genesis: the newest pinned words then reach every verse that
    // prints them, and a verse already voiced under the newest key is skipped.
    await db.entities.TtsStat.updateMany({ key: { $in: ['pins_queue', 'notes_queue'] } },
      { $set: { book: '', updated: new Date(publishedAt).toISOString() } });
    // Lift the hold last, only after every affected queue has been reset.
    const released = { book: '', updated: new Date(publishedAt).toISOString() };
    if (pause) await db.entities.TtsStat.update(pause.id, released);
    else await db.entities.TtsStat.create({ key: 'record_pause', ...released });

    // Nothing is dispatched from here: the GitHub run on its half-hourly
    // schedule is what voices the verses, and it reads this hold itself.
    return Response.json({ started: true, heldUntilPublish: false, recordingDispatched: false });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}