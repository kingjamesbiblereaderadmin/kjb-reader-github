// The spoken units that are not verses, so the Word Audit covers them too: the
// two testament title pages, each book's full name, every "Chapter N"
// announcement, the Psalm superscriptions, the epistle subscriptions, the
// Hebrew stanza names, the Psalm colophons and the two closing lines.
//
// The references are the ones the reader asks for ("PSA:119:h1",
// "ROM:16:col", "GEN:0:title"), so a fix published from the audit lands on the
// take the reader actually plays.
import { SUBSCRIPTS, COLOPHONS } from '@/lib/bibleSubscripts';
import { TITLE_PAGE_TEXT } from '@/lib/titlePageText';

const END_MARKERS = { MAL: { chapter: 4, text: 'The End of the Prophets' }, REV: { chapter: 22, text: 'The End' } };

export function auditNoteUnits(books, bible, versesForChapter, resolvers = {}) {
  const units = [];
  const push = (ref, text, book, chapter, label) => {
    if (text) units.push({ ref, label, book: book.shortName, chapter, verse: 0, text });
  };
  for (const book of books) {
    const chapters = bible[book.apiName] || {};
    push(`${book.abbr}:0:title`, TITLE_PAGE_TEXT[book.abbr] || '', book, 0, `${book.shortName} · testament title page`);
    push(`${book.abbr}:0:book-full`, book.name, book, 0, `${book.shortName} · book name`);
    const end = END_MARKERS[book.abbr];
    if (end) push(`${book.abbr}:${end.chapter}:end`, end.text, book, end.chapter, `${book.shortName} ${end.chapter} · closing line`);
    for (const chapter of Object.keys(chapters).map(Number).filter(n => Number.isInteger(n) && n > 0).sort((a, b) => a - b)) {
      const verses = versesForChapter?.(book.apiName, chapter) ?? chapters[chapter] ?? [];
      push(`${book.abbr}:${chapter}:chapter`, `Chapter ${chapter}`, book, chapter, `${book.shortName} ${chapter} · chapter announcement`);
      push(`${book.abbr}:${chapter}:sub`, SUBSCRIPTS[`${book.apiName}:${chapter}`] || '', book, chapter, `${book.shortName} ${chapter} · superscription`);
      push(`${book.abbr}:${chapter}:col`, COLOPHONS[`${book.apiName}:${chapter}`] || '', book, chapter, `${book.shortName} ${chapter} · colophon`);
      const end = END_MARKERS[book.abbr];
      const endText = resolvers.end ? resolvers.end(book.apiName, chapter) : end?.chapter === chapter ? end.text : null;
      push([book.abbr, chapter, "end"].join(":"), endText, book, chapter, book.shortName+" "+chapter+" · closing line");
      for (const verse of verses) {
        if (!verse.heading) continue;
        push(`${book.abbr}:${chapter}:h${verse.verse}`, String(verse.heading), book, chapter,
          `${book.shortName} ${chapter} · stanza ${String(verse.heading).toUpperCase()}`);
      }
    }
  }
  return units;
}