// A small copy of the chapter that was last on screen.
//
// Opening the reader on a cold page load (app launch, refresh, a shared link)
// used to show a spinner while the whole Bible was read out of the device's
// copy — a second or more on a phone. The chapter itself is only a few
// kilobytes, so it is kept here and painted on the very first frame; the real
// load replaces it a moment later with the same text.

const KEY = 'kjb-reader-last-chapter';

export function saveLastChapter(abbr, chapter, verses, colophon) {
  if (!abbr || !chapter || !Array.isArray(verses) || !verses.length) return;
  try {
    localStorage.setItem(KEY, JSON.stringify({
      abbr,
      chapter: parseInt(chapter, 10),
      verses,
      colophon: colophon || null,
    }));
  } catch {}
}

export function readLastChapter(abbr, chapter) {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!saved || saved.abbr !== abbr) return null;
    if (parseInt(saved.chapter, 10) !== parseInt(chapter, 10)) return null;
    if (!Array.isArray(saved.verses) || !saved.verses.length) return null;
    return { verses: saved.verses, colophon: saved.colophon || null };
  } catch {
    return null;
  }
}