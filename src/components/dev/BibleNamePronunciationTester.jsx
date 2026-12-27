import React, { useEffect, useMemo, useRef, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { getBibleData } from '@/lib/bibleCache';
import { BIBLE_BOOKS } from '@/lib/bibleData';
import { fetchChapterSync } from '@/lib/bibleApi';
import { buildWordList, displayRef, migrateMarks, verseMark, markVerse, passAll, reviewCounts, fixLines } from '@/lib/tts/wordAudit';
import useRecordedVersePlayer from '@/hooks/useRecordedVersePlayer';
import RecordedVersePlayer from '@/components/dev/RecordedVersePlayer';

const PAGE_SIZE = 20;
const STORE = 'kjb-word-audit';
const readMarks = () => {
  try { return JSON.parse(localStorage.getItem(STORE)) || {}; } catch { return {}; }
};
const button = 'rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40';

export default function BibleNamePronunciationTester() {
  const [words, setWords] = useState([]);
  const [marks, setMarks] = useState(readMarks);
  const [after, setAfter] = useState('abundantly');
  const [show, setShow] = useState('unmarked');
  const [page, setPage] = useState(0);
  const [refIndex, setRefIndex] = useState({});
  const [drafts, setDrafts] = useState({});
  const [status, setStatus] = useState('Loading the PCE text…');
  const player = useRecordedVersePlayer('app');
  const cache = useRef(new Map());

  useEffect(() => {
    let live = true;
    getBibleData()
      .then(data => {
        if (!live) return;
        const list = buildWordList(BIBLE_BOOKS, data, (book, chapter) => fetchChapterSync(book, chapter)?.verses);
        setWords(list);
        setMarks(prev => migrateMarks(prev, list));
        setStatus('');
      })
      .catch(e => { if (live) setStatus(e.message || 'Could not load the Bible text'); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    try { localStorage.setItem(STORE, JSON.stringify(marks)); }
    catch { setStatus('Review marks could not be saved in this browser. Keep this page open and copy the Fix list.'); }
  }, [marks]);

  const active = player.state.row;
  useEffect(() => {
    if (!active?.auditWord) return;
    const row = words.find(w => w.word === active.auditWord);
    const index = row?.refs.findIndex(v => v.ref === active.ref) ?? -1;
    if (index >= 0) setRefIndex(prev => ({ ...prev, [row.word]: index }));
  }, [active, words]);

  const counts = useMemo(() => new Map(words.filter(w => marks[w.word]).map(w => [w.word, reviewCounts(w, marks[w.word])])), [words, marks]);
  const rows = useMemo(() => {
    const start = after.trim().toLowerCase();
    return words.filter(w => (!start || w.word.localeCompare(start) > 0) &&
      (show === 'all' || (show === 'fix' ? (counts.get(w.word)?.fixes || 0) > 0 : (counts.get(w.word)?.remaining ?? w.count) > 0)));
  }, [words, after, show, counts]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pageCount - 1);
  const visible = rows.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  const navigateVerse = (row, index) => {
    if (!row.refs[index]) return;
    setRefIndex(prev => ({ ...prev, [row.word]: index }));
    if (active?.auditWord === row.word && !player.state.trial) {
      if (player.queue?.active) player.playAll(row.refs, index);
      else player.play(row.refs[index]);
    } else if (active?.auditWord === row.word) player.stop();
  };

  const mark = (row, verse, result, ipa = '') => {
    setMarks(prev => ({ ...prev, [row.word]: markVerse(prev[row.word], verse, result, ipa) }));
    setStatus(result === 'fix' ? 'Marked Fix for ' + displayRef(verse) : result === 'pass' ? 'Passed only ' + displayRef(verse) : 'Cleared ' + displayRef(verse));
  };

  const approveAll = row => {
    setMarks(prev => ({ ...prev, [row.word]: passAll(prev[row.word]) }));
    setStatus('Passed all verses for ' + row.word + '; existing contextual Fix marks are retained.');
    if (active?.auditWord === row.word) player.stop();
  };

  const tryIpa = (row, verse, ipa) => {
    if (!ipa) return;
    return player.playTrial(verse, async () => {
      const key = verse.ref + '|' + row.word + '|' + ipa;
      if (cache.current.has(key)) return cache.current.get(key);
      const response = await base44.functions.invoke('testPronunciation', { ref: verse.ref, text: verse.text, word: row.word, ipa });
      const data = response.data ?? response;
      if (!data.audio) throw new Error(data.error || 'No audio returned');
      const url = 'data:audio/mpeg;base64,' + data.audio;
      if (cache.current.size >= 20) cache.current.delete(cache.current.keys().next().value);
      cache.current.set(key, url);
      return url;
    });
  };

  const copyFixes = async () => {
    const lines = fixLines(marks);
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setStatus('Copied ' + lines.length + ' contextual Fix marks');
    } catch { setStatus('Clipboard copy failed'); }
  };

  const changeView = callback => { player.stop(); callback(); };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="font-serif text-xl font-bold text-foreground">Word Audit</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Listen to the app’s existing verse recordings. Only Try IPA calls Azure Ryan Dragon HD.
          Review every matching verse or pass all; contextual fixes remain separate.
        </p>
      </div>

      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs">Start after
          <input value={after} onChange={e => changeView(() => { setAfter(e.target.value); setPage(0); })}
            className="block rounded-lg border border-border bg-background px-2 py-1 text-sm" />
        </label>
        <label className="text-xs">Show
          <select value={show} onChange={e => changeView(() => { setShow(e.target.value); setPage(0); })}
            className="block rounded-lg border border-border bg-background px-2 py-1 text-sm">
            <option value="unmarked">Not fully reviewed</option>
            <option value="fix">Marked Fix</option>
            <option value="all">All words</option>
          </select>
        </label>
        <button onClick={copyFixes} className={button}>Copy Fix list</button>
      </div>
      {status && <p role="status" className="text-sm">{status}</p>}
      <RecordedVersePlayer player={player} />

      <div className="divide-y divide-border rounded-xl border border-border">
        {visible.map(row => {
          const index = Math.min(refIndex[row.word] || 0, row.refs.length - 1);
          const verse = row.refs[index];
          const result = verseMark(marks[row.word], verse.ref)?.result;
          const draftKey = row.word + '|' + verse.ref;
          const ipa = drafts[draftKey] ?? verseMark(marks[row.word], verse.ref)?.ipa ?? '';
          const tally = counts.get(row.word) || { passed: 0, fixes: 0, remaining: row.count };
          const isActive = active?.auditWord === row.word && active.ref === verse.ref;
          return (
            <div key={row.word} className="space-y-2 p-3">
              <p className="text-sm font-semibold text-foreground">
                {row.word} <span className="font-normal text-muted-foreground">· {row.count.toLocaleString()} verses · {tally.passed} passed · {tally.fixes} fix · {tally.remaining} remaining</span>
              </p>
              <p className="text-xs font-medium text-foreground" aria-live="polite">
                Verse {index + 1}/{row.count} · {displayRef(verse)}{result === 'pass' ? ' · Passed' : result === 'fix' ? ' · Fix' : ''}{isActive && player.state.phase === 'loading' ? ' · Loading…' : ''}
              </p>
              <p className="text-sm text-foreground">{verse.text.replace(/[[\]]/g, '')}</p>
              <div className="flex flex-wrap gap-2">
                <button onClick={() => player.play(verse)} className={button}>Play verse</button>
                <button onClick={() => player.playAll(row.refs)} className={button}>Play all ({row.count})</button>
                <button disabled={index === 0} onClick={() => navigateVerse(row, index - 1)} className={button}>Previous verse</button>
                <button disabled={index + 1 === row.count} onClick={() => navigateVerse(row, index + 1)} className={button}>Next verse</button>
                <button onClick={() => mark(row, verse, 'pass')} className={button}>Pass this verse</button>
                <button onClick={() => approveAll(row)} className={button}>Pass all verses</button>
                <button onClick={() => mark(row, verse, 'fix', ipa.trim())} className={button}>Fix this verse</button>
                {result && result !== 'unmarked' && <button onClick={() => mark(row, verse, 'unmarked')} className={button}>Clear verse mark</button>}
              </div>
              <div className="flex flex-wrap gap-2">
                <input aria-label={'IPA to try for ' + row.word + ' in ' + displayRef(verse)} placeholder="IPA to try" value={ipa}
                  onChange={e => setDrafts(p => ({ ...p, [draftKey]: e.target.value }))}
                  className="rounded-lg border border-border bg-background px-2 py-1 text-sm" />
                <button onClick={() => tryIpa(row, verse, ipa.trim())} disabled={!ipa.trim() || (player.state.phase === 'loading' && player.state.trial)} className={button}>Try IPA</button>
              </div>
            </div>
          );
        })}
        {!visible.length && words.length > 0 && <p className="p-6 text-center text-sm text-muted-foreground">No words to show.</p>}
      </div>

      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <button onClick={() => changeView(() => setPage(current - 1))} disabled={current === 0} className={button}>Previous</button>
        <span>Page {current + 1} of {pageCount} · {rows.length.toLocaleString()} words</span>
        <button onClick={() => changeView(() => setPage(current + 1))} disabled={current >= pageCount - 1} className={button}>Next</button>
      </div>
    </section>
  );
}
