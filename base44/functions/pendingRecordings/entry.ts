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
import { speechText, IPA_NAMES } from '../../shared/speechText.ts';
import { buildSsml } from '../../shared/speechSsml.ts';
import { recordingHeld, heldRecordingResult } from '../../shared/recordingHold.ts';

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
    const db = createClientFromRequest(req).asServiceRole;
    // External recorders must see the same hold before receiving billable work.
    if (await recordingHeld(db)) return Response.json(heldRecordingResult({ voice: VOICE, revision: PLAIN_REVISION, total: 0, items: [] }));
    const { pending, scannedBooks, scannedChapters, scannedVerses } =
      await pendingPronunciationTargets(db, '', true, true);
    const items = pending.map(({ expected, text }) => {
      const spoken = speechText(text).text;
      return {
        ref: expected,
        text: spoken,
        // The markup the voice is actually given, pins and all. A recorder that
        // only receives the plain text says "pahss" for "pass" (which is heard
        // as "pause") and reads every pinned name off its letters, because the
        // IPA lives in phoneme tags, never in the text.
        ssml: buildSsml(spoken, VOICE, IPA_NAMES, expected),
      };
    });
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