import React, { useEffect, useState } from 'react';
import { BookOpen, Search, Play, Loader2 } from 'lucide-react';
import { BIBLE_BOOKS, getBookByAbbr } from '@/lib/bibleData';
import { fetchChapter, fetchChapterSync, normalizeApostrophes } from '@/lib/bibleApi';
import { getBibleData } from '@/lib/bibleCache';
import { parseReference } from '@/lib/parseReference';
import { findVerseMatches, verseAudioRef } from '@/lib/tts/recordedVerseLookup';
import useRecordedVersePlayer from '@/hooks/useRecordedVersePlayer';
import RecordedVersePlayer from '@/components/dev/RecordedVersePlayer';
import RecordedVerseList, { PAGE_SIZE } from '@/components/dev/RecordedVerseList';

const field = 'w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground';
const button = 'inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-40';
export default function RecordedVerseTester() {
  const [view, setView] = useState({ kind: 'chapter', abbr: 'GEN', chapter: 1, verse: 1 });
  const [reference, setReference] = useState('');
  const [query, setQuery] = useState('');
  const [batch, setBatch] = useState('');
  const [rows, setRows] = useState([]);
  const [selectedRef, setSelectedRef] = useState('');
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [source, setSource] = useState('app');
  const player = useRecordedVersePlayer(source);
  const book = getBookByAbbr(view.abbr) || BIBLE_BOOKS[0];

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    (async () => {
      try {
        let next;
        if (view.kind === 'search') {
          const bible = await getBibleData();
          next = findVerseMatches(BIBLE_BOOKS, bible, view.query,
            (name, chapter) => fetchChapterSync(name, chapter)?.verses);
        } else if (view.kind === 'batch') {
          next = [];
          const chapters = new Map();
          const seen = new Set();
          for (const parsed of view.references) {
            if (cancelled) return;
            const entry = getBookByAbbr(parsed.abbr);
            const key = entry.abbr + ':' + parsed.chapter;
            const ref = verseAudioRef(entry.abbr, parsed.chapter, parsed.verse);
            if (seen.has(ref)) continue;
            seen.add(ref);
            if (!chapters.has(key)) chapters.set(key, (await fetchChapter(entry.apiName, parsed.chapter)).verses);
            const verse = chapters.get(key).find(v => Number(v.verse) === parsed.verse);
            if (!verse) throw new Error(`Verse not found: ${entry.shortName} ${parsed.chapter}:${parsed.verse}`);
            next.push({ ref, book: entry.shortName, chapter: parsed.chapter, verse: parsed.verse, text: normalizeApostrophes(verse.text) });
          }
        } else {
          const entry = getBookByAbbr(view.abbr);
          if (!entry) throw new Error('Unknown Bible book.');
          const { verses } = await fetchChapter(entry.apiName, view.chapter);
          next = verses.filter(v => Number(v.verse) >= 1).map(v => ({
            ref: verseAudioRef(entry.abbr, view.chapter, Number(v.verse)), book: entry.shortName,
            chapter: view.chapter, verse: Number(v.verse), text: normalizeApostrophes(v.text),
          }));
        }
        if (cancelled) return;
        const target = view.kind === 'chapter' ? next.find(v => v.verse === view.verse) : null;
        const selected = target || next[0];
        setRows(next);
        setSelectedRef(selected?.ref || '');
        setPage(selected ? Math.floor(next.indexOf(selected) / PAGE_SIZE) : 0);
        if (view.kind === 'chapter' && view.verse && !target) setMessage('That verse is not in this chapter. Select an available verse.');
        else if (!next.length) setMessage('No matching verses.');
      } catch (error) {
        if (!cancelled) setMessage(error?.message || 'Could not load Bible verses.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [view]);

  const queuedRef = player.queue?.active ? player.state.row?.ref : null;
  useEffect(() => {
    if (!queuedRef) return;
    const index = rows.findIndex(row => row.ref === queuedRef);
    if (index >= 0) {
      setSelectedRef(queuedRef);
      setPage(Math.floor(index / PAGE_SIZE));
    }
  }, [queuedRef, rows]);

  const navigate = next => {
    player.stop();
    setRows([]); setSelectedRef(''); setPage(0); setMessage(''); setLoading(true);
    setView(next);
  };
  const openReference = event => {
    event.preventDefault();
    const parsed = parseReference(reference);
    if (!parsed) { setMessage('Enter a reference such as Psalm 3:4 or Genesis 18:3.'); return; }
    navigate({ kind: 'chapter', abbr: parsed.abbr, chapter: parsed.chapter, verse: parsed.verse || 1 });
  };
  const search = event => {
    event.preventDefault();
    if (!query.trim()) { setMessage('Enter a word or phrase to find.'); return; }
    navigate({ kind: 'search', query: query.trim(), abbr: view.abbr, chapter: view.chapter });
  };
  const loadBatch = event => {
    event.preventDefault();
    const entries = batch.split(/[\n,;]+/).map(s => s.trim()).filter(Boolean);
    if (!entries.length) { setMessage('Enter verse references, one per line.'); return; }
    const references = entries.map(parseReference);
    const invalid = references.findIndex(p => !p?.verse || p.verseEnd !== null);
    if (invalid !== -1) { setMessage('Enter a single verse reference: ' + entries[invalid]); return; }
    navigate({ kind: 'batch', references, abbr: view.abbr, chapter: view.chapter });
  };
  const choose = row => {
    if (selectedRef !== row.ref) player.stop();
    setSelectedRef(row.ref);
    setPage(Math.floor(rows.indexOf(row) / PAGE_SIZE));
  };
  const play = row => {
    setSelectedRef(row.ref);
    setPage(Math.floor(rows.indexOf(row) / PAGE_SIZE));
    player.play(row);
  };
  const selected = rows.find(row => row.ref === selectedRef);

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-serif text-xl font-bold text-foreground">Recorded Verse Tester</h2>
        <p className="mt-1 text-sm text-muted-foreground">Listen to the website's saved verse MP3s, not newly synthesised speech. Missing recordings are reported without generating audio.</p>
      </div>
      <div className="space-y-3 rounded-xl border border-border p-4">
        <label className="block text-xs font-medium">Recording source
          <select value={source} onChange={e => setSource(e.target.value)} className={field}>
            <option value="app">App database (live)</option>
            <option value="github">GitHub repo (audio-data export)</option>
          </select>
          <span className="mt-1 block text-xs font-normal text-muted-foreground">
            {source === 'github'
              ? 'Looks up each verse in audio-data/clips on the kjb-reader-github repo.'
              : 'Looks up each verse in the app\u2019s clip table, the same lookup Listen uses.'}
          </span>
        </label>
        <form onSubmit={openReference} className="space-y-1">
          <label htmlFor="recorded-ref" className="text-sm font-medium">Jump to a verse</label>
          <div className="flex gap-2"><input id="recorded-ref" value={reference} onChange={e => setReference(e.target.value)}
            placeholder="Psalm 3:4" className={field} /><button className={button} type="submit"><BookOpen className="w-4 h-4" /> Go</button></div>
        </form>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <label className="text-xs font-medium">Book<select value={book.abbr} className={field} onChange={e => navigate({ kind: 'chapter', abbr: e.target.value, chapter: 1, verse: 1 })}>
            {BIBLE_BOOKS.map(b => <option key={b.abbr} value={b.abbr}>{b.shortName}</option>)}
          </select></label>
          <label className="text-xs font-medium">Chapter<select value={view.chapter || 1} className={field} onChange={e => navigate({ kind: 'chapter', abbr: book.abbr, chapter: Number(e.target.value), verse: 1 })}>
            {Array.from({ length: book.chapters }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
          </select></label>
          <label className="text-xs font-medium">Verse<select aria-label="Select verse" disabled={loading || view.kind !== 'chapter' || !rows.length} value={view.kind === 'chapter' ? selectedRef : ''} className={field}
            onChange={e => { const row = rows.find(r => r.ref === e.target.value); if (row) choose(row); }}>
            {view.kind === 'chapter' && rows.length ? rows.map(r => <option key={r.ref} value={r.ref}>{r.verse}</option>) : <option value="">Select chapter</option>}
          </select></label>
        </div>
        {view.kind !== 'chapter' && <button type="button" className="text-sm text-primary underline" onClick={() => navigate({ kind: 'chapter', abbr: book.abbr, chapter: view.chapter || 1, verse: 1 })}>Return to selected chapter</button>}
        <form onSubmit={search} className="space-y-1">
          <label htmlFor="recorded-word" className="text-sm font-medium">Find a word in the Bible</label>
          <div className="flex gap-2"><input id="recorded-word" value={query} onChange={e => setQuery(e.target.value)}
            placeholder="e.g. Selah or favour" className={field} /><button className={button} type="submit"><Search className="w-4 h-4" /> Find</button></div>
          <p className="text-xs text-muted-foreground">Whole words or phrases; all 66 books, verse text only.</p>
        </form>
        <form onSubmit={loadBatch} className="space-y-1">
          <label htmlFor="recorded-batch" className="text-sm font-medium">Load a verse batch</label>
          <textarea id="recorded-batch" value={batch} onChange={e => setBatch(e.target.value)} rows={4}
            placeholder={'Psalm 3:4\nHabakkuk 3:3\nGenesis 18:3'} className={field} />
          <button type="submit" className={button}>Load batch</button>
          <p className="text-xs text-muted-foreground">Paste references separated by new lines, commas or semicolons.</p>
        </form>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={button} disabled={!selected || loading} onClick={() => play(selected)}>
            <Play className="w-4 h-4" /> {selected ? 'Play ' + selected.book + ' ' + selected.chapter + ':' + selected.verse : 'Play selected verse'}
          </button>
          <button type="button" className={button} disabled={!rows.length || loading} onClick={() => player.playAll(rows)}>
            <Play className="w-4 h-4" /> Play All{rows.length > 0 ? ` (${rows.length})` : ''}
          </button>
        </div>
      </div>
      <RecordedVersePlayer player={player} />
      {loading && <p role="status" className="flex items-center gap-2 text-sm"><Loader2 className="w-4 h-4 animate-spin" /> Loading verses…</p>}
      {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
      {view.kind === 'search' && !loading && rows.length > 0 && <p className="text-sm font-medium">
        {rows.reduce((sum, row) => sum + row.count, 0).toLocaleString()} occurrences of “{view.query}”
      </p>}
      <RecordedVerseList rows={rows} page={page} setPage={setPage} playing={player.state.phase === 'loading' ? player.state.row.ref : null}
        onPlay={play} selectedRef={selectedRef} choose={choose} />
    </section>
  );
}