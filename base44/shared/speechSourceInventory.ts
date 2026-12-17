import { loadPceBible, BOOK_ORDER, NAME_TO_FULL, SUBSCRIPTS, COLOPHONS } from './biblePceData.ts';
import { BOOK_CODES } from './bibleBookCodes.ts';
import { TITLE_PAGE_TEXT } from './titlePageTargets.ts';

// Exact source units sent through the shared speech pipeline. No recordings,
// entity reads, Azure requests, job dispatches or printed-text changes.
export async function speechSourceInventory(bibleOverride?: Awaited<ReturnType<typeof loadPceBible>>) {
  const bible = bibleOverride ?? await loadPceBible();
  const items = [];
  let chapters = 0;
  const add = (ref, kind, text) => { if (text) items.push({ ref, kind, text }); };
  BOOK_ORDER.forEach((book, i) => {
    const code = BOOK_CODES[i];
    // The testament title page is read out before the book's name.
    add(`${code}:0:title`, 'titlePage', TITLE_PAGE_TEXT[code]);
    add(`${code}:0:book-full`, 'bookTitle', NAME_TO_FULL[book] || book);
    add(`${code}:0:book-short`, 'bookName', book);
    for (const [chapter, verses] of Object.entries(bible[book] || {})) {
      if (!Array.isArray(verses)) continue;
      chapters += 1;
      add(`${code}:${chapter}:chapter`, 'chapter', `Chapter ${chapter}`);
      add(`${code}:${chapter}:sub`, 'superscription', SUBSCRIPTS[`${book}:${chapter}`]);
      for (const verse of verses) {
        add(`${code}:${chapter}:h${verse.verse}`, 'stanza', verse.heading);
        add(`${code}:${chapter}:${verse.verse}`, 'verse', verse.text);
      }
      // The closing note each epistle prints (the colophon) is spoken audio the
      // reader plays, so it belongs in the inventory beside the superscription.
      add(`${code}:${chapter}:col`, 'colophon', COLOPHONS[`${book}:${chapter}`]);
    }
  });
  add('MAL:4:end', 'ending', 'The End of the Prophets');
  add('REV:22:end', 'ending', 'The End');
  const verses = items.filter(item => item.kind === 'verse').length;
  const books = BOOK_ORDER.filter(book => bible[book]).length;
  if (books !== 66 || chapters !== 1189 || verses !== 31102) throw new Error('Incomplete Bible speech source');
  return { books, chapters, verses, items };
}