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
//
// The two testament title pages are the exception: they are the printed title
// page of the Authorised Version, which the reader sees before Genesis and
// before Matthew, and they are read out word for word ("GEN:0:title",
// "MAT:0:title") ahead of the book's name. The words are the ones on the page
// in src/components/bible/TitlePage.jsx and src/lib/titlePageText.js.

import { loadPceBible, BOOK_ORDER, NAME_TO_FULL, SUBSCRIPTS, COLOPHONS } from './biblePceData.ts';
import { BOOK_CODES } from './bibleBookCodes.ts';
import { normalizeSpeechText } from './normalizeSpeechText.ts';
import { needsWholeWordRepair } from './spokenNameCorrections.ts';
import { needsSpeechInputRepair } from './speechInputRevision.ts';
import { recordingCoverage } from './recordingCoverage.ts';
import { STANZA_PRONUNCIATIONS } from './stanzaPronunciations.ts';
import { TITLE_PAGE_TEXT } from './titlePageTargets.ts';

// Above every revision already filed for a note (the highest is h31), so a new
// take always wins in the audio index.
export const NOTE_REVISION = 'h43';

// The closing line of each testament, as printed.
const END_MARKERS: Record<string, { chapter: number; text: string }> = {
  MAL: { chapter: 4, text: 'The End of the Prophets' },
  REV: { chapter: 22, text: 'The End' },
};

export async function noteCandidatesForBook(bookCodeValue: string) {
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

  // The testament title page, read out before the book's name.
  push(`${bookCodeValue}:0:title`, TITLE_PAGE_TEXT[bookCodeValue] || '');
  // Full book announcements share the replacement pass so a newly sourced
  // name in a title cannot keep playing its old, unversioned recording.
  push(`${bookCodeValue}:0:book-full`, NAME_TO_FULL[book] || book);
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

  const revised = (row) => {
    const key = row.text.trim().replace(/[.,]$/, '').toLowerCase();
    const stanza = /^PSA:119:h\d+$/.test(row.ref) ? STANZA_PRONUNCIATIONS[key] : null;
    return `${row.ref}:${stanza?.recordingRevision || NOTE_REVISION}`;
  };
  return candidates.map(row => ({ ...row, expected: revised(row) }));
}

export async function noteTargetsForBook(db: any, bookCodeValue: string) {
  const candidates = await noteCandidatesForBook(bookCodeValue);
  const coverage = await recordingCoverage(db, candidates);
  return { candidates, pending: coverage.pending };
}