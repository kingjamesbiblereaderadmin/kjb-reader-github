// Records the verses the library is still missing, storing each clip on the
// GitHub release for its book instead of platform storage.
//
// Same text, same voice, same library rows as the normal recording pass; only
// the destination of the mp3 differs, which is what keeps this free of
// integration credits. A run works through the queue until its deadline and
// saves as it goes, so calling it again simply continues.

import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { pendingPronunciationTargets } from '../../shared/pronunciationTargets.ts';
import { speechText } from '../../shared/speechText.ts';
import { synthesizeSpeech } from '../../shared/azureSpeech.ts';
import { clipName, clipTag, clipUrl, loadClipRelease, uploadClip } from '../../shared/githubClips.ts';
import { githubHeaders } from '../../shared/audioArchive.ts';

const VOICE = 'en-GB-RyanNeural';
// The speech service is the slow part (a few seconds a verse), so the pace is
// the number of lines in flight: forty at once is a couple of times the old
// pace and still far below what Azure accepts.
const CONCURRENCY = 40;
// Uploads are what GitHub rate-limits: it allows about eighty file uploads a
// minute for one account, and a wider burst is refused outright. They go up one
// at a time, spaced under that ceiling, so a verse that has already been voiced
// is never thrown away on a refusal.
const UPLOAD_INTERVAL_MS = 800;
const SAVE_EVERY = 30;

async function sha256Hex(text: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function isOwner(req) {
  const expected = Deno.env.get('TTS_BULK_TOKEN') || '';
  const given = req.headers.get('x-kjb-bulk-token') || '';
  if (expected && given && given === expected) return true;
  // The GitHub Actions schedule carries a token of its own, so recording keeps
  // running while the app's own scheduler is blocked and the bulk token never
  // has to be copied into the repository.
  const cronToken = Deno.env.get('KJB_CRON_TOKEN') || Deno.env.get('GITHUB_CRON_TOKEN') || '';
  if (cronToken && given && given === cronToken) return true;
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
    const client = createClientFromRequest(req);
    const db = client.asServiceRole;
    const { pending } = await pendingPronunciationTargets(db, '', true, true);
    if (body.statusOnly === true) {
      return Response.json({ remaining: pending.length, complete: pending.length === 0 });
    }
    if (!pending.length) return Response.json({ recorded: 0, remaining: 0, complete: true });

    const { accessToken } = await db.connectors.getConnection('github');
    const headers = githubHeaders(accessToken);
    const releases = new Map();
    const failures = [];
    const rows = [];
    let recorded = 0;
    let cursor = 0;
    const deadline = Date.now() + 235000;
    // A bounded run (used to check the path end to end) voices only this many.
    const cap = Number(body.limit) > 0 ? Math.min(pending.length, Number(body.limit)) : pending.length;

    const save = async () => {
      if (!rows.length) return;
      const batch = rows.splice(0, rows.length);
      // A row already in the library is already voiced; never store it twice.
      const have = await db.entities.TtsClip.filter({ ref: { $in: batch.map((r) => r.ref) } }, { limit: 500 });
      const seen = new Set((have.items || have).map((r) => r.ref));
      const fresh = batch.filter((r) => !seen.has(r.ref));
      if (!fresh.length) return;
      await db.entities.TtsClip.bulkCreate(fresh);
      recorded += fresh.length;
    };

    while (cursor < cap && Date.now() < deadline) {
      const wave = pending.slice(cursor, cursor + CONCURRENCY);
      cursor += wave.length;
      const voiced: { item: any; ref: string; book: string; name: string; bytes: Uint8Array; release: any }[] = [];
      await Promise.all(wave.map(async (item) => {
        const ref = item.expected;
        const book = ref.split(':')[0];
        try {
          // The promise itself is kept, not its result: verses of one book are
          // voiced at once, and each would otherwise try to create the same
          // release, so the rest failed on the tag the first had just made.
          if (!releases.has(book)) {
            const opening = loadClipRelease(headers, book);
            releases.set(book, opening);
            opening.catch(() => releases.delete(book));
          }
          const release = await releases.get(book);
          const bytes = await synthesizeSpeech(speechText(item.text).text, VOICE);
          voiced.push({ item, ref, book, name: clipName(ref), bytes, release });
        } catch (error) {
          failures.push({ ref, error: String((error as Error)?.message || error) });
        }
      }));
      // Filing the clips is a separate, paced step: the whole wave is voiced
      // first, then its files go up one at a time.
      for (const { item, ref, book, name, bytes, release } of voiced) {
        try {
          await uploadClip(headers, release, name, bytes);
          rows.push({
            hash: await sha256Hex(`azure|${VOICE}|ref:${ref}`),
            voice: VOICE,
            chars: item.text.length,
            url: clipUrl(clipTag(book), name),
            ref,
          });
        } catch (error) {
          failures.push({ ref, error: String((error as Error)?.message || error) });
        }
        await new Promise((resolve) => setTimeout(resolve, UPLOAD_INTERVAL_MS));
      }
      if (rows.length >= SAVE_EVERY) await save();
    }
    await save();

    return Response.json({
      recorded,
      remaining: Math.max(0, pending.length - recorded),
      complete: recorded >= pending.length,
      failures: failures.slice(0, 20),
    });
  } catch (error) {
    console.error('[voiceToGithub]', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}