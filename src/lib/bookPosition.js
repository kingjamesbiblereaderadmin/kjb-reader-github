// Book pagination owns this bookmark. Chapter loading and passage highlights
// must never overwrite it through the scrolling reader's kjb-position key.
export const BOOK_POSITION_KEY = 'kjb-book-position';
const CONTEXT = ['verse', 'verseEnd', 'from', 'q', 'highlight'];
export const bookRequestKey = (params = new URLSearchParams(window.location.search)) =>
  JSON.stringify(CONTEXT.map((key) => params.get(key) || ''));

export function matchesBookPosition(position, abbr, chapter, params = new URLSearchParams(window.location.search)) {
  if (!position || position.abbr !== abbr || Number(position.chapter) !== Number(chapter)) return false;
  const bare = !['book', 'chapter', 'titlePage', ...CONTEXT].some((key) => params.has(key));
  return bare || position.request === bookRequestKey(params);
}

export const isSameBookChapter = (position, abbr, chapter) =>
  !!position && position.abbr === abbr && Number(position.chapter) === Number(chapter);

// True while the reader is only re-applying the highlight the bookmark was
// saved with. A different verse or section is a new jump and must be followed.
export function isResumedJump(position, abbr, chapter, jumpVerse, jumpSection) {
  if (!isSameBookChapter(position, abbr, chapter)) return false;
  let context = [];
  try { context = JSON.parse(position.request || '[]'); } catch {}
  return (!jumpVerse || String(parseInt(jumpVerse, 10)) === context[0])
    && (!jumpSection || jumpSection === context[4]);
}

export function loadBookPosition(abbr, chapter) {
  try {
    const position = JSON.parse(localStorage.getItem(BOOK_POSITION_KEY) || 'null');
    if (!Number.isInteger(position?.page) || position.page < -1
        || ![1, 2].includes(position.step) || typeof position.layout !== 'string') return null;
    return matchesBookPosition(position, abbr, chapter) ? position : null;
  } catch { return null; }
}

export function saveBookPosition(position) {
  const value = JSON.stringify(position);
  if (localStorage.getItem(BOOK_POSITION_KEY) !== value) localStorage.setItem(BOOK_POSITION_KEY, value);
}

// With unchanged typesetting, reopen the exact sheet, including a verse tail
// or a contents page. After a resize/font change, reopen the saved fragment.
export function resolveBookPage(position, { layout, count, step, offset, minimum, pageOf }) {
  if (!position) return null;
  const exact = position.layout === layout && position.step === step;
  const anchor = position.anchor;
  const target = exact ? position.page : anchor?.verse
    ? pageOf(`[data-fbv="${anchor.verse}"], [data-fbv-tail="${anchor.verse}"]`, anchor.progress || 0) ?? position.page
    : position.page;
  const last = Math.max(0, offset + Math.floor((count - 1 - offset) / step) * step);
  return Math.max(minimum, Math.min(offset + Math.floor((target - offset) / step) * step, last));
}