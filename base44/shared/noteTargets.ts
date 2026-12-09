// The chapter's printed notes: the Psalm superscriptions, the epistle
// subscriptions, the Hebrew stanza names and the two closing lines of the
// testaments.
//
// A verse that prints a corrected word is voiced again under :p5, but these
// notes were recorded once and never revisited, so a name pinned afterwards
// stayed wrong inside them ("Corinthus", "Cenchrea", "Nicopolis", "Maschil").
// A corrected note is filed under the same label with a revision part
// (":h40"): the audio index prefers the higher revision for a note, so the
// reader plays the new take with no change to the player.
//
// A book's cover page is not one of them: it is a page to look at, and
// listening announces the book by name (the "book-full" recording) rather than
// reading the cover out, so there is nothing there to correct.

import { loadPceBible, BOOK_ORDER, SUBSCRIPTS, COLOPHONS } from './biblePceData.ts';
import { BOOK_CODES } from './bibleBookCodes.ts';
import { normalizeSpeechText } from './normalizeSpeechText.ts';
import { needsWholeWordRepair } from './spokenNameCorrections.ts';
import { needsSpeechInputRepair } from './speechInputRevision.ts';

// Above every revision already filed for a note (the highest is h31), so a new
// take always wins in the audio index.
export const NOTE_REVISION = 'h40';

// The closing line of each testament, as printed.
const END_MARKERS: Record<string, { chapter: number; text: string }> = {
  MAL: { chapter: 4, text: 'The End of the Prophets' },
  REV: { chapter: 22, text: 'The End' },
};

export async function noteTargetsForBook(db: any, bookCodeValue: string) {
  const bible: any = await loadPceBible();
  const index = BOOK_CODES.indexOf(bookCodeValue);
  if (index < 0) throw new Error(`Unknown book code: ${bookCodeValue}`);
  const book = BOOK_ORDER[index];
  const candidates: { ref: string; text: string }[] = [];
  // Every recorded note is voiced again, not only one printing a pinned word:
  // a reading can also change in a table the notes use without any verse (the
  // Hebrew stanza names), and a note is only a few seconds of audio, so the
  // whole set is corrected rather than guessed at word by word.
  const push = (ref: string, text: string) => {
    if (text) candidates.push({ ref, text });
  };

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

  const revised = (row) => `${row.ref}:${/:h\d+$/.test(row.ref) || needsSpeechInputRepair(normalizeSpeechText(row.text)) ? 'h42' : needsWholeWordRepair(normalizeSpeechText(row.text)) ? 'h41' : NOTE_REVISION}`;
  const have = new Set<string>();
  const wanted = [...candidates.map((row) => row.ref), ...candidates.map(revised)];
  for (let at = 0; at < wanted.length; at += 500) {
    const page = await db.entities.TtsClip.filter(
      { voice: 'en-GB-RyanNeural', ref: { $in: wanted.slice(at, at + 500) } },
      { limit: 500 },
    );
    (page.items || page).forEach((row: any) => { if (row.url) have.add(row.ref); });
  }
  // Every note the reader prints gets its corrected take, including the few
  // that had no clip at all: a subscription with no audio is a silence in the
  // middle of the reading, not something to leave as it was. (A row with no url
  // is a placeholder from an earlier pass, so it counts as missing, exactly
  // like a note with no row.)
  const pending = candidates
    .filter((row) => !have.has(revised(row)))
    .map((row) => ({ ...row, expected: revised(row) }));
  return { candidates, pending };
}