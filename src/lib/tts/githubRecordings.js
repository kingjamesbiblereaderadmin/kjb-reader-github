// Read-only lookup of a verse's saved recording from the GitHub copy of the
// audio library (audio-data/clips/<BOOK>.json on the kjb-reader-github repo,
// exported from the app's clip table). The Recorded Verse Tester uses it to
// check a recording against the repository as well as the live app.
const GITHUB_AUDIO_BASE = 'https://raw.githubusercontent.com/kingjamesbiblereaderadmin/kjb-reader-github/main/audio-data';
const VERSE_REF = /^([A-Z0-9]{2,4}):([1-9]\d{0,2}):([1-9]\d{0,2})$/;

// One fetched book per session: a book file is the whole book's clips.
const cache = new Map();

async function loadBookClips(book, fetcher, signal) {
  if (cache.has(book)) return cache.get(book);
  const response = await fetcher(`${GITHUB_AUDIO_BASE}/clips/${book}.json`, { cache: 'no-store', signal });
  if (response.status === 404) { cache.set(book, null); return null; }
  if (!response.ok) throw new Error('GitHub recording lookup failed (HTTP ' + response.status + ').');
  const data = await response.json();
  cache.set(book, data);
  return data;
}

// A re-voice is filed under the same reference with a revision suffix
// ("PSA:119:24:p18"), so the highest revision is the newest take — the same
// rule the app's audio index uses.
function revisionOf(key, ref) {
  const suffix = key.slice(ref.length + 1);
  const number = Number(String(suffix).replace(/^\D+/, ''));
  return Number.isFinite(number) ? number : 0;
}

export async function lookupGithubRecording(ref, { fetcher = fetch, signal } = {}) {
  if (!VERSE_REF.test(ref)) throw new Error('Invalid verse reference.');
  const book = ref.split(':')[0];
  // Jude's clips are filed under both JDE and JUD, exactly like the app.
  const alternate = book === 'JDE' ? 'JUD' : book === 'JUD' ? 'JDE' : null;
  for (const code of [book, alternate].filter(Boolean)) {
    const clips = await loadBookClips(code, fetcher, signal);
    if (!clips) continue;
    let best = null;
    for (const [key, entry] of Object.entries(clips)) {
      if (key !== ref && !key.startsWith(ref + ':')) continue;
      if (!entry?.url) continue;
      const revision = key === ref ? -1 : revisionOf(key, ref);
      if (!best || revision > best.revision) best = { revision, key, url: entry.url };
    }
    if (best) {
      const url = new URL(best.url);
      if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid recording URL.');
      return { url: url.href, ref: best.key };
    }
  }
  return null;
}

export function clearGithubRecordingCache() {
  cache.clear();
}