import { createClientFromRequest } from 'npm:@base44/sdk@0.8.63';
import { SPEECH_INPUT_REVISION } from '../../shared/speechInputRevision.ts';
import { loadAudioRelease } from '../../shared/audioArchive.ts';
import { audioReleasePreflight } from '../../shared/audioReleasePreflight.ts';
import { recordingHeld, heldRecordingResult } from '../../shared/recordingHold.ts';

// The last step of the audio work: once every recording carries word timing and
// every pronunciation repair has been re-recorded, the native app builds are
// started on GitHub. Called on a schedule, so it must be safe to run again: the
// marker below means a push happens once, however many times it is asked.
const VOICE = 'en-GB-RyanNeural';
const REPO = 'kingjamesbiblereaderadmin/kjb-reader-github';
const REPAIR_TARGETS = 1140;
const REF = 'main';
// What Google Play shows under "What's new" for this release. The Play upload
// leaves the notes unchanged when they are blank, so every release dispatched
// from here carries its own wording.
const RELEASE_NOTES = 'Corrected pronunciations for Bible names and archaic words, rebuilt from cited sources: Wiktionary first, Moby Pronunciator II and curated readings for rare words.\nOffline audio packs rebuilt with the corrected takes.';
// The App Store takes the same wording, one line per bullet, and also leaves
// the existing notes untouched when it is blank.
const RELEASE_NOTES_APPLE = 'Corrected pronunciations for Bible names and archaic words, rebuilt from cited sources.\nOffline audio packs rebuilt with the corrected takes.';

export default async function (req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me().catch((e) => (e.status === 401 ? null : Promise.reject(e)));
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    if (user.role !== 'admin') return Response.json({ error: 'Forbidden' }, { status: 403 });
    const body = await req.json().catch(() => ({}));
    const db = base44.asServiceRole;

    if (await recordingHeld(db)) return Response.json(heldRecordingResult({ ready: false, builds: [] }));
    const preflight = await audioReleasePreflight(db);
    const untimed = preflight.untimed;
    const repairsLeft = preflight.remaining;
    const namesDone = preflight.recordingsComplete;
    if (!preflight.ready) return Response.json({ ...preflight, ready: false, builds: [] });
    const markerPage = await db.entities.TtsStat.filter({ key: 'push' }, { limit: 1 });
    const marker = (markerPage.items || markerPage)[0] || null;
    const { accessToken } = await db.connectors.getConnection('github');
    const headers = {
      Authorization: `Bearer ${accessToken}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      'User-Agent': 'kjb-reader',
    };
    // Never start native builds from stale reader code or old audio archives.
    const root = `https://api.github.com/repos/${REPO}`;
    const files = ['base44/shared/speechInputRevision.ts', 'src/lib/tts/rangeHighlightOverlay.js', 'src/components/bible/BookFlowPrefix.jsx'];
    const responses = await Promise.all([...files.map((file) => fetch(`${root}/contents/${file}?ref=${REF}`, { headers: { ...headers, Accept: 'application/vnd.github.raw+json' }, signal: AbortSignal.timeout(12000) })), loadAudioRelease(headers)]);
    const code = await Promise.all(responses.slice(0, 3).map((response) => response.ok ? response.text() : Promise.resolve('')));
    const sourceReady = code[0].includes(`SPEECH_INPUT_REVISION = '${SPEECH_INPUT_REVISION}'`) && code[1].includes('paintRangeHighlight') && code[2].includes('BookFlowPrefix');
    const release = responses[3];
    const assets = new Map((release?.assets || []).map((asset) => [asset.name, asset.updated_at]));
    // Includes the CURRENT expected take of every verse, including p7/p8/p9.
    const latestByBook = preflight.latestByBook;
    const staleBooks = Object.entries(latestByBook).filter(([book, date]) => {
      const updated = assets.get(`${book === 'JUD' ? 'JDE' : book}.zip`);
      return !updated || Date.parse(updated) < Date.parse(String(date));
    }).map(([book]) => book);
    const bundleReady = (release?.assets || []).filter((asset) => asset.name.endsWith('.zip')).length === 66 && staleBooks.length === 0;
    const state = { ready: sourceReady && bundleReady && namesDone, untimed, repairsLeft, namesComplete: namesDone, sourceReady, bundleReady, staleBooks, pushed: marker?.updated || null };
    if (body.statusOnly === true || !state.ready) return Response.json(state);
    if (marker && body.force !== true) return Response.json({ ...state, alreadyPushed: marker.updated, builds: [] });
    const dispatch = async (file, inputs) => {
      const r = await fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${file}/dispatches`, {
        method: 'POST',
        headers,
        body: JSON.stringify(inputs ? { ref: REF, inputs } : { ref: REF }),
        signal: AbortSignal.timeout(12000),
      });
      return { file, ok: r.ok, status: r.status, detail: r.ok ? '' : (await r.text()).slice(0, 200) };
    };
    if (await recordingHeld(db)) return Response.json(heldRecordingResult({ ready: false, builds: [] }));
    const builds = [
      // Same opt-in: the Android workflow skips every job unless confirm is 'yes',
      // and a dispatch without inputs leaves it at its 'no' default — the run then
      // reports "completed" in seconds having built nothing.
      await dispatch('build-android.yml', {
        confirm: 'yes', play_track: 'production', play_status: 'completed',
        release_notes: RELEASE_NOTES, release_notes_locale: 'en-US',
      }),
      // The workflow's manual-safety default is confirm=no. This function only
      // dispatches after every audio/pronunciation gate is complete, so it must
      // explicitly opt in or GitHub accepts the dispatch but skips every build job.
      // The input's choices are declared as the unquoted YAML words [no, yes],
      // which GitHub registers as the booleans false/true — the literal 'yes' is
      // rejected with 422, so the opt-in value is 'true'.
      await dispatch('build-apple.yml', {
        confirm: 'true', platform: 'all', upload: 'auto',
        release_notes: RELEASE_NOTES_APPLE, release_notes_locale: 'en-GB',
      }),
    ];

    // Only a fully accepted pair counts as pushed, so a partial failure is
    // retried on the next run instead of being recorded as done.
    if (builds.every((b) => b.ok)) {
      if (marker) await db.entities.TtsStat.update(marker.id, { updated: new Date().toISOString() });
      else await db.entities.TtsStat.create({ key: 'push', verses: 0, chars: 0, recentChars: 0, updated: new Date().toISOString() });
    }
    return Response.json({ ready: true, pushed: builds.every((b) => b.ok) ? new Date().toISOString() : null, builds });
  } catch (error) {
    console.error('[finishAndPush]', error.message);
    return Response.json({ error: error.message }, { status: 500 });
  }
}