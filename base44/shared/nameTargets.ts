// The verses whose text prints a name the dictionaries now say.
//
// The library was voiced from the printed text, so a name pinned after a verse
// was recorded only reaches that verse when the verse is voiced again. Filing
// the new take under its own key (:p4) is what makes the audio index prefer it
// without the reader changing: a plain take ranks above every other revision,
// and a higher number wins, so p4 is served in place of p3 the moment it exists.
//
// Only names are targeted, and only the names in mobyIpaNames.ts (the Old
// Testament names the app had never corrected). A verse that prints no such
// name keeps the take it already has.

import { loadPceBible, BOOK_ORDER, processVerse } from './biblePceData.ts';
import { BOOK_CODES } from './bibleBookCodes.ts';
import { MOBY_IPA_NAMES } from './mobyIpaNames.ts';

export const NAME_REVISION = 'p4';

// Every form of every name that carries a pin: the name itself, its plural,
// and the "-es" plural of a name that already ends in s. A plural is the same
// name with an English ending (speechText.ts derives its IPA), so a verse
// reading "the Jebusites" is re-voiced along with one reading "the Jebusite".
const FORMS = (() => {
  const forms: string[] = [];
  for (const word of Object.keys(MOBY_IPA_NAMES)) {
    const base = word.charAt(0).toUpperCase() + word.slice(1);
    forms.push(base, `${base}s`);
    if (/s$/.test(word)) forms.push(`${base}es`);
  }
  return forms;
})();

const NAME_RE = new RegExp(`\\b(?:${FORMS.join('|')})\\b`);

export async function nameTargetsForBook(db: any, bookCode: string) {
  const bible: any = await loadPceBible();
  const index = BOOK_CODES.indexOf(bookCode);
  if (index < 0) throw new Error(`Unknown book code: ${bookCode}`);
  const book = BOOK_ORDER[index];
  const candidates: { ref: string; text: string; expected: string }[] = [];
  Object.entries(bible[book] || {}).forEach(([chapter, verses]) => {
    if (!Array.isArray(verses)) return;
    verses.forEach((verse: any) => {
      const text = processVerse(verse, { book, chapter: Number(chapter) }).text;
      if (!NAME_RE.test(text)) return;
      const ref = `${bookCode}:${chapter}:${verse.verse}`;
      candidates.push({ ref, text, expected: `${ref}:${NAME_REVISION}` });
    });
  });
  const seen = new Set<string>();
  for (let at = 0; at < candidates.length; at += 500) {
    const page = await db.entities.TtsClip.filter(
      { voice: 'en-GB-RyanNeural', ref: { $in: candidates.slice(at, at + 500).map((row) => row.expected) } },
      { limit: 500 },
    );
    (page.items || page).forEach((row: any) => {
      if (row.url) seen.add(row.ref);
    });
  }
  return { candidates, pending: candidates.filter((row) => !seen.has(row.expected)) };
}