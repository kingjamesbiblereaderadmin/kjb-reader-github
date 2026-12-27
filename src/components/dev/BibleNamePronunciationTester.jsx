import React, { useEffect, useMemo, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { getBibleData } from '@/lib/bibleCache';

// Admin word audit: every PCE word A to Z, heard inside a verse with Ryan Dragon
// HD. Pass/Fix marks stay in this browser; copy the Fix list to get rules changed.
const PAGE_SIZE = 20;
const MAX_REFS = 5;
const STORE = 'kjb-word-audit';

const readMarks = () => {
  try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
};

function buildWordList(data) {
  const words = new Map();
  for (const [book, chapters] of Object.entries(data)) {
    if (book === '__colophons') continue;
    for (const [chapter, verses] of Object.entries(chapters)) {
      for (const { verse, text } of verses) {
        const plain = text.replace(/[[\]¶]/g, '').replace(/[\u2019\uFFFD\u000F]/g, "'");
        const tokens = plain.match(/[A-Za-z]+(?:[-'][A-Za-z]+)*/g) || [];
        for (const word of new Set(tokens.map((t) => t.toLowerCase().replace(/'s$/, '')))) {
          const entry = words.get(word) || { word, count: 0, refs: [] };
          entry.count += 1;
          if (entry.refs.length < MAX_REFS) entry.refs.push({ ref: `${book} ${chapter}:${verse}`, text });
          words.set(word, entry);
        }
      }
    }
  }
  return [...words.values()].sort((a, b) => a.word.localeCompare(b.word));
}

export default function BibleNamePronunciationTester() {
  const [words, setWords] = useState([]);
  const [marks, setMarks] = useState(readMarks);
  const [after, setAfter] = useState('abundantly');
  const [show, setShow] = useState('unmarked');
  const [page, setPage] = useState(0);
  const [refIndex, setRefIndex] = useState({});
  const [drafts, setDrafts] = useState({});
  const [playing, setPlaying] = useState('');
  const [status, setStatus] = useState('Loading the PCE text…');
  const audioRef = useRef(null);
  const cache = useRef(new Map());

  useEffect(() => {
    let live = true;
    getBibleData()
      .then((data) => { if (live) { setWords(buildWordList(data)); setStatus(''); } })
      .catch((e) => { if (live) setStatus(e.message || 'Could not load the Bible text'); });
    return () => { live = false; audioRef.current?.pause(); };
  }, []);

  const rows = useMemo(() => {
    const start = after.trim().toLowerCase();
    return words.filter((w) => (!start || w.word.localeCompare(start) > 0)
      && (show === 'all' || (show === 'fix' ? marks[w.word]?.result === 'fix' : !marks[w.word])));
  }, [words, after, show, marks]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pageCount - 1);
  const visible = rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  const mark = (word, value) => {
    setMarks((prev) => {
      const next = { ...prev };
      if (value) next[word] = value; else delete next[word];
      try { localStorage.setItem(STORE, JSON.stringify(next)); } catch {}
      return next;
    });
  };

  const play = async (row, ipa = '') => {
    if (playing) return;
    const { ref, text } = row.refs[refIndex[row.word] || 0];
    setPlaying(row.word);
    setStatus('');
    audioRef.current?.pause();
    try {
      const key = `${ref}|${row.word}|${ipa}`;
      let audio = cache.current.get(key);
      if (!audio) {
        const response = await base44.functions.invoke('testPronunciation', { ref, text, word: ipa ? row.word : '', ipa });
        const data = response.data ?? response;
        if (!data.audio) throw new Error(data.error || 'No audio returned');
        audio = data.audio;
        cache.current.set(key, audio);
      }
      const player = new Audio('data:audio/mpeg;base64,' + audio);
      audioRef.current = player;
      await player.play();
    } catch (e) {
      setStatus(e.response?.data?.error || e.message || 'Playback failed');
    } finally {
      setPlaying('');
    }
  };

  const copyFixes = async () => {
    const lines = Object.entries(marks)
      .filter(([, m]) => m.result === 'fix')
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([word, m]) => `${word} | ${m.ref} | ${m.ipa || 'no IPA yet'}`);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setStatus(`Copied ${lines.length} words marked Fix`);
    } catch { setStatus('Clipboard copy failed'); }
  };

  const button = 'rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40';

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-serif text-xl font-bold text-foreground">Word Audit</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Azure Ryan Dragon HD, each word inside its verse. Every new play is billed by Azure.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs">Start after
          <input value={after} onChange={(e) => { setAfter(e.target.value); setPage(0); }}
            className="block rounded-lg border border-border bg-background px-2 py-1 text-sm" />
        </label>
        <label className="text-xs">Show
          <select value={show} onChange={(e) => { setShow(e.target.value); setPage(0); }}
            className="block rounded-lg border border-border bg-background px-2 py-1 text-sm">
            <option value="unmarked">Not yet marked</option>
            <option value="fix">Marked Fix</option>
            <option value="all">All words</option>
          </select>
        </label>
        <button onClick={copyFixes} className={button}>Copy Fix list</button>
      </div>

      {status && <p role="status" className="text-sm">{status}</p>}

      <div className="divide-y divide-border rounded-xl border border-border">
        {visible.map((row) => {
          const index = refIndex[row.word] || 0;
          const { ref, text } = row.refs[index];
          const result = marks[row.word]?.result;
          const ipa = drafts[row.word] ?? marks[row.word]?.ipa ?? '';
          return (
            <div key={row.word} className="space-y-2 p-3">
              <p className="text-sm font-semibold text-foreground">
                {row.word} <span className="font-normal text-muted-foreground">· {row.count} verses{result ? ` · ${result === 'fix' ? 'Fix' : 'Pass'}` : ''}</span>
              </p>
              <p className="text-xs text-muted-foreground">{ref}: {text.replace(/[[\]]/g, '')}</p>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => play(row)} disabled={!!playing} className={button}>{playing === row.word ? 'Loading…' : 'Play'}</button>
                {row.refs.length > 1 && (
                  <button onClick={() => setRefIndex((p) => ({ ...p, [row.word]: (index + 1) % row.refs.length }))} className={button}>Another verse</button>
                )}
                <button onClick={() => mark(row.word, { result: 'pass', ref })} className={button}>Pass</button>
                <button onClick={() => mark(row.word, { result: 'fix', ref, ipa: ipa.trim() })} className={button}>Fix</button>
                {result && <button onClick={() => mark(row.word, null)} className={button}>Clear</button>}
              </div>
              <div className="flex flex-wrap gap-2">
                <input aria-label={`IPA to try for ${row.word}`} placeholder="IPA to try" value={ipa}
                  onChange={(e) => setDrafts((p) => ({ ...p, [row.word]: e.target.value }))}
                  className="rounded-lg border border-border bg-background px-2 py-1 text-sm" />
                <button onClick={() => play(row, ipa.trim())} disabled={!!playing || !ipa.trim()} className={button}>Play IPA</button>
              </div>
            </div>
          );
        })}
        {!visible.length && words.length > 0 && <p className="p-6 text-center text-sm text-muted-foreground">No words to show.</p>}
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <button onClick={() => setPage(current - 1)} disabled={current === 0} className={button}>Previous</button>
        <span>Page {current + 1} of {pageCount} · {rows.length.toLocaleString()} words</span>
        <button onClick={() => setPage(current + 1)} disabled={current >= pageCount - 1} className={button}>Next</button>
      </div>
    </section>
  );
}
