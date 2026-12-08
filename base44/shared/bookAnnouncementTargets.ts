import { BOOK_ORDER, NAME_TO_FULL, loadPceBible } from './biblePceData.ts';
import { BOOK_CODES } from './bibleBookCodes.ts';

// One full printed title per book, plus the 150 chapter numbers shared by books.
// The player speaks the two clips in sequence, so a full title is never shortened.
export async function bookAnnouncementTargets(db) {
  const bible = await loadPceBible();
  const candidates = BOOK_ORDER.map((name, index) => ({
    ref: `${BOOK_CODES[index]}:0:book-full`, text: NAME_TO_FULL[name] || name,
  }));
  // The label is a plain "chapter" — the same label the player asks for and
  // the audio index and native bundles carry. A numbered label ("chapter3")
  // matched nothing, so it was recorded but never played.
  for (let chapter = 1; chapter <= 150; chapter += 1) candidates.push({
    ref: `PSA:${chapter}:chapter`,
    text: `Chapter ${chapter}`,
  });
  const aliases = [];
  BOOK_ORDER.forEach((name, index) => Object.keys(bible[name] || {}).filter((key) => /^\d+$/.test(key)).forEach((chapter) => {
    aliases.push({ ref: `${BOOK_CODES[index]}:${chapter}:chapter`, source: `PSA:${chapter}:chapter` });
  }));
  const refs = [...new Set([...candidates, ...aliases].map((item) => item.ref))];
  const recordings = new Map();
  for (let at = 0; at < refs.length; at += 500) {
    const page = await db.entities.TtsClip.filter({ voice: 'en-GB-RyanNeural', ref: { $in: refs.slice(at, at + 500) } }, { limit: 500, sort: '-created_date' });
    (page.items || page).forEach((item) => { if (item.url && !recordings.has(item.ref)) recordings.set(item.ref, item); });
  }
  return { candidates, pending: candidates.filter((item) => !recordings.has(item.ref)),
    aliases: aliases.filter((item) => !recordings.has(item.ref)), recordings };
}