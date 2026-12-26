import React, { useEffect, useState } from 'react';
import { BIBLE_BOOKS } from '@/lib/bibleData';
import { fetchChapter, resolveSubscript } from '@/lib/bibleApi';

// Book / chapter / verse picker for the Phonetic Reader tester. Loads the
// chosen passage from the app's own Bible text and hands it to the parent.
// Several verses can be ticked at once; none ticked reads the whole chapter.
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

// "1 Samuel" is read as "First Samuel", the way the recorded narration names
// a numbered book.
const spokenBook = (name) =>
  String(name || '').replace(/^([123])\s+/, (m, n) => `${['First', 'Second', 'Third'][Number(n) - 1]} `);

// Every reading opens with where it is — book's full name, then chapter — the
// way the recorded narration does, whether it is one verse, several, or all.
// The whole chapter also reads the Psalm superscription, each stanza name
// before its verse, and the closing subscription; a selection keeps only the
// pieces that belong to the verses chosen (a superscription rides with verse 1,
// a subscription with the last verse).
const passageText = (book, chapter, list, colophon, picked) => {
  const parts = [`${spokenBook(book.name)}.`, `Chapter ${chapter}.`];
  const whole = !picked.length;
  const chosen = whole ? list : list.filter((v) => picked.includes(Number(v.verse)));
  const lastNumber = list.length ? Number(list[list.length - 1].verse) : 0;

  const sub = cleanVerse(resolveSubscript(book.apiName, chapter) || '');
  if (sub && (whole || picked.includes(1))) parts.push(sub);

  chosen.forEach((v) => {
    const head = headingSpeech(v.heading);
    if (head) parts.push(head);
    parts.push(`Verse ${v.verse}. ${cleanVerse(v.text)}`);
  });

  const col = cleanVerse(colophon);
  if (col && (whole || picked.includes(lastNumber))) parts.push(col);
  return parts.join(' ');
};

const SELECT = 'h-9 rounded-lg border border-border bg-background px-2 font-sans text-sm text-foreground';

export default function BiblePassagePicker({ onLoadText }) {
  const [bookAbbr, setBookAbbr] = useState('GEN');
  const [chapter, setChapter] = useState(1);
  const [picked, setPicked] = useState([]);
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
        setPicked([]);
        onLoadText(passageText(book, chapter, list, col, []));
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

  const toggleVerse = (n) => {
    const next = picked.includes(n)
      ? picked.filter((x) => x !== n)
      : [...picked, n].sort((a, b) => a - b);
    setPicked(next);
    onLoadText(passageText(book, chapter, verses, colophon, next));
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
        {loading && <span className="font-sans text-xs text-muted-foreground pb-2">Loading…</span>}
        {error && <span className="font-sans text-xs text-destructive pb-2">{error}</span>}
      </div>

      <div className="mt-3">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <label className="font-sans text-xs font-medium text-muted-foreground">
            Verses{picked.length ? ` (${picked.length} selected)` : ' (none selected = whole chapter)'}
          </label>
          {picked.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setPicked([]);
                onLoadText(passageText(book, chapter, verses, colophon, []));
              }}
              className="px-2.5 py-1 rounded-lg bg-secondary text-foreground hover:bg-accent/20 text-xs font-medium transition-colors"
            >
              Whole chapter
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {verses.map((v) => {
            const n = Number(v.verse);
            const active = picked.includes(n);
            return (
              <button
                key={n}
                type="button"
                onClick={() => toggleVerse(n)}
                aria-pressed={active}
                className={`min-w-[2rem] h-8 px-2 rounded-lg border text-xs font-medium tabular-nums transition-colors ${
                  active
                    ? 'bg-primary text-primary-foreground border-primary'
                    : 'bg-background text-foreground border-border hover:bg-accent/20'
                }`}
              >
                {n}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}