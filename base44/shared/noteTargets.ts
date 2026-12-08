// The chapter's printed notes: a book's title page, the Psalm superscriptions,
// the epistle subscriptions, the Hebrew stanza names and the two closing lines
// of the testaments.
//
// A verse that prints a corrected word is voiced again under :p5, but these
// notes were recorded once and never revisited, so a name pinned afterwards
// stayed wrong inside them ("Corinthus", "Cenchrea", "Nicopolis", "Maschil").
// A corrected note is filed under the same label with a revision part
// (":h40"): the audio index prefers the higher revision for a note, so the
// reader plays the new take with no change to the player.

import { loadPceBible, BOOK_ORDER, SUBSCRIPTS, COLOPHONS } from './biblePceData.ts';
import { BOOK_CODES } from './bibleBookCodes.ts';

// Above every revision already filed for a note (the highest is h31), so a new
// take always wins in the audio index.
export const NOTE_REVISION = 'h40';

// The title page the reader sees before chapter 1, word for word as the player
// speaks it: the two whole-Bible pages, then one line naming each other book.
const GENESIS_TITLE = "The Holy Bible. Containing the Old and New Testaments. Translated out of the original tongues, and with the former translations diligently compared and revised, by His Majesty's special command. Appointed to be read in churches. Authorised King James Bible.";
const MATTHEW_TITLE = 'The New Testament of our Lord and Saviour Jesus Christ. Translated out of the original Greek, and with the former translations diligently compared and revised, by His Majesty\'s special command. Appointed to be read in churches.';

// The closing line of each testament, as printed.
const END_MARKERS: Record<string, { chapter: number; text: string }> = {
  MAL: { chapter: 4, text: 'The End of the Prophets' },
  REV: { chapter: 22, text: 'The End' },
};

function titlePage(book: string, index: number, chapters: number) {
  if (bookCode(book) === 'GEN') return GENESIS_TITLE;
  if (bookCode(book) === 'MAT') return MATTHEW_TITLE;
  const testament = index < 39 ? 'Old Testament' : 'New Testament';
  return `${testament}. ${book}. ${chapters} ${chapters === 1 ? 'chapter' : 'chapters'}.`;
}

function bookCode(book: string) {
  const index = BOOK_ORDER.indexOf(book);
  return index < 0 ? '' : BOOK_CODES[index];
}

export async function noteTargetsForBook(db: any, bookCodeValue: string) {
  const bible: any = await loadPceBible();
  const index = BOOK_CODES.indexOf(bookCodeValue);
  if (index < 0) throw new Error(`Unknown book code: ${bookCodeValue}`);
  const book = BOOK_ORDER[index];
  const chapters = Object.keys(bible[book] || {}).filter((key) => /^\d+$/.test(key)).length;
  const candidates: { ref: string; text: string }[] = [];
  // Every recorded note is voiced again, not only one printing a pinned word:
  // a reading can also change in a table the notes use without any verse (the
  // Hebrew stanza names), and a note is only a few seconds of audio, so the
  // whole set is corrected rather than guessed at word by word.
  const push = (ref: string, text: string) => {
    if (text) candidates.push({ ref, text });
  };

  push(`${bookCodeValue}:0:title`, titlePage(book, index, chapters));
  const end = END_MARKERS[bookCodeValue];
  if (end) push(`${bookCodeValue}:${end.chapter}:end`, end.text);
  Object.entries(bible[book] || {}).forEach(([chapter, verses]) => {
    if (!Array.isArray(verses)) return;
    push(`${bookCodeValue}:${chapter}:sub`, SUBSCRIPTS[`${book}:${chapter}`] || '');
    push(`${bookCodeValue}:${chapter}:col`, COLOPHONS[`${book}:${chapter}`] || '');
    verses.forEach((verse: any) => {
      if (verse.heading) push(`${bookCodeValue}:${chapter}:h${verse.verse}`, verse.heading);
    });
  });

  const revised = (ref: string) => `${ref}:${NOTE_REVISION}`;
  const have = new Set<string>();
  const wanted = [...candidates.map((row) => row.ref), ...candidates.map((row) => revised(row.ref))];
  for (let at = 0; at < wanted.length; at += 500) {
    const page = await db.entities.TtsClip.filter(
      { voice: 'en-GB-RyanNeural', ref: { $in: wanted.slice(at, at + 500) } },
      { limit: 500 },
    );
    (page.items || page).forEach((row: any) => { if (row.url) have.add(row.ref); });
  }
  // Every note the reader prints gets its corrected take, including the few
  // that had no clip at all: a cover page or subscription with no audio is a
  // silence in the middle of the reading, not something to leave as it was.
  // (A row with no url is a placeholder from an earlier pass, so it counts as
  // missing, exactly like a note with no row.)
  const pending = candidates
    .filter((row) => !have.has(revised(row.ref)))
    .map((row) => ({ ...row, expected: revised(row.ref) }));
  return { candidates, pending };
}