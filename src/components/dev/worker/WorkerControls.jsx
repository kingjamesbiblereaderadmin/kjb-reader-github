import React, { useState } from 'react';
import { BIBLE_BOOKS } from '@/lib/bibleData';

const button = 'rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40';
const STAGING_VOICE = 'vibevoice-realtime-0.5b-baseline-mike';

export default function WorkerControls({ data, busy, onCreateRun, onState, onRetry, onRefresh }) {
  const run = data?.run || null;
  const [voice, setVoice] = useState(STAGING_VOICE);
  const [scope, setScope] = useState('chapter');
  const [book, setBook] = useState('GEN');
  const [chapter, setChapter] = useState(1);
  const [allowFull, setAllowFull] = useState(false);
  const state = run?.state || '';
  const bookRow = BIBLE_BOOKS.find(b => b.abbr === book);

  return (
    <section className="rounded-xl border border-border p-4 space-y-3">
      <h3 className="text-sm font-semibold text-foreground">Run control</h3>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs">Staging voice
          <input value={voice} onChange={e => setVoice(e.target.value)}
            className="block w-64 rounded-lg border border-border bg-background px-2 py-1 text-sm" />
        </label>
        <label className="text-xs">Scope
          <select value={scope} onChange={e => setScope(e.target.value)}
            className="block rounded-lg border border-border bg-background px-2 py-1 text-sm">
            <option value="chapter">One chapter</option>
            <option value="book">One book</option>
            <option value="all">Whole Bible</option>
          </select>
        </label>
        {scope !== 'all' && (
          <label className="text-xs">Book
            <select value={book} onChange={e => { setBook(e.target.value); setChapter(1); }}
              className="block rounded-lg border border-border bg-background px-2 py-1 text-sm">
              {BIBLE_BOOKS.map(b => <option key={b.abbr} value={b.abbr}>{b.shortName}</option>)}
            </select>
          </label>
        )}
        {scope === 'chapter' && (
          <label className="text-xs">Chapter
            <input type="number" min={1} max={bookRow?.chapters || 150} value={chapter}
              onChange={e => setChapter(Number(e.target.value))}
              className="block w-20 rounded-lg border border-border bg-background px-2 py-1 text-sm" />
          </label>
        )}
        <button className={button} disabled={busy}
          onClick={() => onCreateRun({ voice, scope, book, chapter, retry_limit: 3,
            allow_full_bible: scope === 'all' && allowFull })}>
          Create run
        </button>
      </div>
      {scope === 'all' && (
        <label className="flex items-start gap-2 text-xs text-muted-foreground">
          <input type="checkbox" checked={allowFull} onChange={e => setAllowFull(e.target.checked)}
            className="mt-0.5" />
          <span>Allow the whole Bible in this run (all 66 books with titles, chapter announcements, stanzas, superscriptions, colophons and closing lines). Without this the worker refuses a run that large.</span>
        </label>
      )}

      <div className="flex flex-wrap gap-2">
        <button className={button} disabled={!run || busy || state === 'running'}
          onClick={() => onState(run, 'running')}>Start</button>
        <button className={button} disabled={!run || busy || state !== 'running'}
          onClick={() => onState(run, 'paused')}>Pause</button>
        <button className={button} disabled={!run || busy || !['paused', 'queued'].includes(state)}
          onClick={() => onState(run, 'running')}>Resume</button>
        <button className={button} disabled={!run || busy || !['running', 'paused'].includes(state)}
          onClick={() => onState(run, 'stopped')}>Stop</button>
        <button className={button} disabled={!run || busy} onClick={() => onRetry(run)}>Retry failed units</button>
        <button className={button} disabled={busy} onClick={onRefresh}>Refresh</button>
      </div>
      <p className="text-xs text-muted-foreground">
        {run
          ? `Run ${run.id.slice(0, 8)} · ${run.voice} · ${run.scope}${run.book ? ' ' + run.book : ''}${run.chapter ? ' ' + run.chapter : ''} · state ${run.state}`
          : 'No run yet. Create one for private Genesis 1 testing first.'}
      </p>
    </section>
  );
}