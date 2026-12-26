import React, { useEffect, useState } from 'react';
import { BIBLE_BOOKS } from '@/lib/bibleData';
import { fetchChapter, resolveSubscript } from '@/lib/bibleApi';

// Book / chapter / verse picker for the Phonetic Reader tester. Loads the
// chosen passage from the app's own Bible text and hands it to the parent.
const cleanVerse = (text) =>
  String(text || '')
    .replace(/\[([^\]]*)\]/g, '$1')
    .replace(/¶/g, '')
    .replace(/\s+/g, ' ')
    .trim();

const headingSpeech = (raw) => {
  const word = cleanVerse(raw).replace(/\.$/, '');
  return word ? word.charAt(0).toUpperCase() + word.slice(1).toLowerCase() : '';
};

// The whole chapter is read the way the recorded narration reads it: book name,
// chapter number, the Psalm superscription, each stanza name before its verse,
// the verses numbered aloud, then the subscription.
// "1 Samuel" is read as "First Samuel", the way the recorded narration names
// a numbered book.
const spokenBook = (name) =>
  String(name || '').replace(/^([123])\s+/, (m, n) => `${['First', 'Second', 'Third'][Number(n) - 1]} `);

const chapterText = (book, chapter, list, colophon) => {
  const parts = [`${spokenBook(book.name)}.`, `Chapter ${chapter}.`];
  const sub = cleanVerse(resolveSubscript(book.apiName, chapter) || '');
  if (sub) parts.push(sub);
  list.forEach((v) => {
    const head = headingSpeech(v.heading);
    if (head) parts.push(head);
    parts.push(`Verse ${v.verse}. ${cleanVerse(v.text)}`);
  });
  const col = cleanVerse(colophon);
  if (col) parts.push(col);
  return parts.join(' ');
};

const verseText = (v) => `Verse ${v.verse}. ${cleanVerse(v.text)}`;

const SELECT = 'h-9 rounded-lg border border-border bg-background px-2 font-sans text-sm text-foreground';

export default function BiblePassagePicker({ onLoadText }) {
  const [bookAbbr, setBookAbbr] = useState('GEN');
  const [chapter, setChapter] = useState(1);
  const [verse, setVerse] = useState('all');
  const [verses, setVerses] = useState([]);
  const [colophon, setColophon] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const book = BIBLE_BOOKS.find((b) => b.abbr === bookAbbr) || BIBLE_BOOKS[0];

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    fetchChapter(book.apiName, chapter)
      .then((data) => {
        if (cancelled) return;
        const list = (data.verses || []).filter((v) => v && v.text);
        const col = data.colophon || '';
        setVerses(list);
        setColophon(col);
        setVerse('all');
        onLoadText(chapterText(book, chapter, list, col));
      })
      .catch(() => {
        if (!cancelled) setError('Could not load that passage.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookAbbr, chapter]);

  const pickVerse = (value) => {
    setVerse(value);
    if (value === 'all') {
      onLoadText(chapterText(book, chapter, verses, colophon));
      return;
    }
    const hit = verses.find((v) => String(v.verse) === String(value));
    if (hit) onLoadText(verseText(hit));
  };

  return (
    <div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block font-sans text-xs font-medium text-muted-foreground mb-1.5">Book</label>
          <select
            value={bookAbbr}
            onChange={(e) => {
              setBookAbbr(e.target.value);
              setChapter(1);
            }}
            className={SELECT}
          >
            {BIBLE_BOOKS.map((b) => (
              <option key={b.abbr} value={b.abbr}>
                {b.shortName}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-sans text-xs font-medium text-muted-foreground mb-1.5">Chapter</label>
          <select value={chapter} onChange={(e) => setChapter(Number(e.target.value))} className={SELECT}>
            {Array.from({ length: book.chapters }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-sans text-xs font-medium text-muted-foreground mb-1.5">Verse</label>
          <select value={verse} onChange={(e) => pickVerse(e.target.value)} className={SELECT}>
            <option value="all">Whole chapter</option>
            {verses.map((v) => (
              <option key={v.verse} value={String(v.verse)}>
                {v.verse}
              </option>
            ))}
          </select>
        </div>
        {loading && <span className="font-sans text-xs text-muted-foreground pb-2">Loading…</span>}
        {error && <span className="font-sans text-xs text-destructive pb-2">{error}</span>}
      </div>
    </div>
  );
}