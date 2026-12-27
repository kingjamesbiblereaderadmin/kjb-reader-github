// Wakes the VibeVoice staging worker if its container fell asleep.
//
// The worker holds itself up between batches, so it normally never sleeps. This
// is the backstop for the case the platform stopped the container anyway: if a
// run is going and the container is not online, it is started again and the
// worker resumes from the run's cursor. Called on a schedule by a workflow, so
// it does nothing at all when no run is going.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { secrets } from 'base44:runtime';

const API = 'https://api.discloud.app/v2';
const APP_ID = '1798364840743';

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });

    const db = base44.asServiceRole;
    const token = secrets.get('Discloud');
    if (!token) return Response.json({ error: 'The Discloud token is not set' }, { status: 500 });
    const headers = { 'api-token': token, Accept: 'application/json' };

    const { items } = await db.entities.WorkerRun.filter({ state: 'running' }, { sort: '-created_date', limit: 1 });
    const run = (items || [])[0] || null;

    const statusResponse = await fetch(`${API}/app/${APP_ID}/status`, {
      headers, signal: AbortSignal.timeout(15000),
    });
    const status = await statusResponse.json().catch(() => ({}));
    const container = String(status?.apps?.container || 'unknown');

    if (!run) return Response.json({ container, run_id: null, woken: false, note: 'no run is going' });
    if (container.toLowerCase() === 'online') {
      return Response.json({ container, run_id: run.id, woken: false, note: 'already awake' });
    }

    const wake = await fetch(`${API}/app/${APP_ID}/restart`, {
      method: 'PUT', headers, signal: AbortSignal.timeout(60000),
    });
    const result = await wake.json().catch(() => ({}));
    return Response.json({
      container, run_id: run.id, woken: wake.ok,
      note: wake.ok ? 'the container was started again' : 'the start request was refused',
      status: result?.status || null,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}