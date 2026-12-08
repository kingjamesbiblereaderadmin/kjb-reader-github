// A full printed title is voiced once per book, not once for each chapter.
// Chapter-number clips are shared recordings but have a local key in each book.
export default function bookAnnouncement(bookKey, fullName, chapter, includeBook = true) {
  return [
    ...(includeBook ? [{ ref: `${bookKey}:0:book-full`, text: fullName }] : []),
    // The label the library stores (and the native bundles ship) is a plain
    // "chapter". Asking for a numbered one ("chapter3") matched no recording,
    // so the announcement was silently skipped and reading began at verse 1.
    { ref: `${bookKey}:${chapter}:chapter`, text: `Chapter ${chapter}` },
  ];
}