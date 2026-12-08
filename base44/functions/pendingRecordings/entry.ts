// The verses Base44 has not recorded yet, with the exact text the voice reads.
//
// The recording pipeline normally voices a verse and uploads the mp3 through the
// platform, which costs an integration credit per verse. When that budget is
// spent, the same work can be done on the owner's own container: this endpoint
// hands it the queue (ref + spoken text) and ttsBulk's `store` mode files the
// clips it comes back with into the same library, so nothing here depends on
// where the audio is hosted.
//
// Owner-only: it exposes the whole unvoiced queue.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { pendingPronunciationTargets, PLAIN_REVISION } from '../../shared/pronunciationTargets.ts';
import { speechText } from '../../shared/speechText.ts';

const VOICE = 'en-GB-RyanNeural';

async function isOwner(req) {
  const expected = Deno.env.get('TTS_BULK_TOKEN') || '';
  const given = req.headers.get('x-kjb-bulk-token') || '';
  if (expected && given && given === expected) return true;
  try {
    const me = await createClientFromRequest(req).auth.me();
    return me?.role === 'admin';
  } catch {
    return false;
  }
}

export default async function (req) {
  try {
    if (!(await isOwner(req))) return Response.json({ error: 'Forbidden' }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    const { pending, scannedBooks, scannedChapters, scannedVerses } =
      await pendingPronunciationTargets(createClientFromRequest(req).asServiceRole, '', true, true);
    const items = pending.map(({ expected, text }) => ({
      ref: expected,
      text: speechText(text).text,
    }));
    return Response.json({
      voice: VOICE,
      revision: PLAIN_REVISION,
      total: items.length,
      scannedBooks,
      scannedChapters,
      scannedVerses,
      items: body.countsOnly === true ? [] : items,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}