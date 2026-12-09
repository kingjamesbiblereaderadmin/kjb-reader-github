import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';

// Recording is held between passes so no verse is voiced from a pronunciation
// table the live build does not carry yet. This lifts that hold, and only this
// does: it is called when the app is published, so the pass starts from the
// readings the build just went out with and never before.
const REPO = 'kingjamesbiblereaderadmin/kjb-reader-github';
const REF = 'main';

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });
    const db = base44.asServiceRole;

    const pausePage = await db.entities.TtsStat.filter({ key: 'record_pause' }, { limit: 1 });
    const pause = (pausePage.items || pausePage)[0];
    if (pause) await db.entities.TtsStat.update(pause.id, { book: '', updated: new Date().toISOString() });

    // Back to Genesis: the newest pinned words then reach every verse that
    // prints them, and a verse already voiced under the newest key is skipped.
    const cursorPage = await db.entities.TtsStat.filter({ key: 'pins_queue' }, { limit: 1 });
    const cursor = (cursorPage.items || cursorPage)[0];
    if (cursor) await db.entities.TtsStat.update(cursor.id, { book: '', updated: new Date().toISOString() });

    // Start a run now rather than waiting for the half-hourly schedule. A
    // refused dispatch is not fatal: the schedule picks the work up anyway.
    let dispatched = false;
    try {
      const { accessToken } = await db.connectors.getConnection('github');
      const response = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/record-bible-audio.yml/dispatches`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'Content-Type': 'application/json',
          'User-Agent': 'kjb-reader',
        },
        body: JSON.stringify({ ref: REF }),
        signal: AbortSignal.timeout(12000),
      });
      dispatched = response.ok;
    } catch {}

    return Response.json({ started: true, dispatched });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}