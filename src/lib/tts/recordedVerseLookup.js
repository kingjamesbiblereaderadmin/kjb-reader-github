// Read-only access to the website's saved verse recordings. No speech service
// or generation endpoint is called, even if a recording is unavailable.
const VERSE_REF = /^[A-Z0-9]{2,4}:[1-9]\d{0,2}:[1-9]\d{0,2}$/;
// The other spoken units a chapter has: its announcement ("GEN:1:chapter"), a
// Psalm superscription ("PSA:3:sub"), a stanza name ("PSA:119:h1"), a colophon
// ("ROM:16:col"), a closing line, a testament title page and a book name.
const NOTE_REF = /^[A-Z0-9]{2,4}:\d{1,3}:[A-Za-z0-9-]{1,24}$/;
const isRecordingRef = ref => VERSE_REF.test(ref) || (NOTE_REF.test(ref) && !/:\d+$/.test(ref));

export function verseAudioRef(book, chapter, verse) {
  const ref = [book, chapter, verse].join(':');
  if (!VERSE_REF.test(ref)) throw new Error('Invalid verse reference.');
  return ref;
}

const judeAlias = ref => ref.startsWith('JDE:') ? 'JUD:' + ref.slice(4)
  : ref.startsWith('JUD:') ? 'JDE:' + ref.slice(4) : null;
const canonical = ref => String(ref).replace(/^JUD:/, 'JDE:');

// Fetch a single current take from the same public audioClip lookup used by
// Listen. We intentionally bypass device/offline caches for website testing.
export async function lookupRecordedVerse(ref, { buildUrl, fetcher = fetch, signal } = {}) {
  if (!isRecordingRef(ref)) throw new Error('Invalid verse reference.');
  for (const candidate of [ref, judeAlias(ref)].filter(Boolean)) {
    const response = await fetcher(buildUrl(candidate), { method: 'GET', cache: 'no-store', signal });
    if (response.status === 404) continue;
    if (!response.ok) throw new Error('Recording lookup failed (HTTP ' + response.status + ').');
    const data = await response.json();
    if (!data?.url) continue;
    const url = new URL(data.url);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid recording URL.');
    const storedRef = typeof data.ref === 'string' ? data.ref : null;
    // A take is filed under the reference itself or under a revision of it
    // ("JHN:3:16:p11", a corrected note "PSA:119:h1:h43"), so both count as the
    // same unit. A stanza reference already ends in h1, which must not be read
    // as a revision of "PSA:119".
    if (storedRef) {
      const stored = canonical(storedRef);
      const base = canonical(stored.replace(/:[ph]\d+$/, ''));
      if (stored !== canonical(ref) && base !== canonical(ref)) {
        throw new Error('The returned recording belongs to a different verse.');
      }
    }
    return { url: url.href, ref: storedRef };
  }
  return null;
}

// Search printed verses only, case-insensitively, with whole-word boundaries.
// The caller supplies the currently loaded reader text (including overrides).
function searchText(text) {
  return String(text)
    .replace(/([A-Za-z\]])[\u00B6\uFFFD\u2019](?=[A-Za-z\[])/g, "$1'")
    .replace(/([A-Za-z\]])[\u00B6\uFFFD\u2019](?=[^A-Za-z\[]|$)/g, "$1'")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\[\]]/g, '')
    .replace(/æ/g, 'ae').replace(/Æ/g, 'Ae')
    .replace(/\s+/g, ' ').trim();
}

export function findVerseMatches(books, bible, query, versesForChapter) {
  const term = searchText(query);
  if (!term) return [];
  const literal = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp("(?<![\\p{L}\\p{N}'-])" + literal + "(?![\\p{L}\\p{N}'-])", 'giu');
  const rows = [];
  for (const book of books) {
    const chapters = bible[book.apiName];
    if (!chapters) continue;
    for (const chapter of Object.keys(chapters).map(Number).filter(Number.isInteger).sort((a, b) => a - b)) {
      if (chapter < 1) continue;
      const verses = versesForChapter?.(book.apiName, chapter) ?? chapters[chapter];
      for (const verse of verses || []) {
        const number = Number(verse.verse);
        if (!Number.isInteger(number) || number < 1) continue;
        const count = Array.from(searchText(verse.text).matchAll(pattern)).length;
        if (count) rows.push({ ref: verseAudioRef(book.abbr, chapter, number), book: book.shortName,
          chapter, verse: number, text: verse.text, count });
      }
    }
  }
  return rows;
}