import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';

// Recording is held between passes so no verse is voiced from a pronunciation
// table the live build does not carry yet. This lifts that hold, and only this
// does: it is called when the app is published, so the pass starts from the
// readings the build just went out with and never before.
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
    const publishedAt = Date.parse(body.published_at || '');
    if (!Number.isFinite(publishedAt) || publishedAt > Date.now() + 60000) {
      return Response.json({ error: 'A valid publication event is required; recording remains held.' }, { status: 400 });
    }

    const pausePage = await db.entities.TtsStat.filter({ key: 'record_pause' }, { limit: 1 });
    const pause = (pausePage.items || pausePage)[0];
    if (pause && Date.parse(pause.updated || '') >= publishedAt) {
      return Response.json({ started: false, heldUntilPublish: pause.book === '1', reason: 'Publication is older than the current hold or has already been handled.' });
    }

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
    return Response.json({ started: true });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}