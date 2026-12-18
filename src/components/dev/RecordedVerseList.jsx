import React from 'react';
import { Play, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react';

const PAGE_SIZE = 30;
export default function RecordedVerseList({ rows, page, setPage, playing, onPlay, selectedRef, choose }) {
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const shown = rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  if (!rows.length) return null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>{rows.length.toLocaleString()} verses · Page {page + 1} of {pageCount}</span>
        <div className="flex gap-2">
          <button type="button" onClick={() => setPage(page - 1)} disabled={page === 0}
            className="rounded-lg border border-border p-2 disabled:opacity-40" aria-label="Previous results page"><ChevronLeft className="w-4 h-4" /></button>
          <button type="button" onClick={() => setPage(page + 1)} disabled={page + 1 >= pageCount}
            className="rounded-lg border border-border p-2 disabled:opacity-40" aria-label="Next results page"><ChevronRight className="w-4 h-4" /></button>
        </div>
      </div>
      <div className="divide-y divide-border rounded-xl border border-border">
        {shown.map(row => (
          <div key={row.ref} className={selectedRef === row.ref ? 'flex items-start gap-3 p-3 bg-secondary/60' : 'flex items-start gap-3 p-3'}>
            <button type="button" onClick={() => choose(row)} className="text-left min-w-0 flex-1"
              aria-pressed={selectedRef === row.ref}>
              <span className="block font-medium text-sm text-primary">{row.book} {row.chapter}:{row.verse}{row.count > 1 ? ' · ' + row.count + ' matches' : ''}</span>
              <span className="block mt-1 font-serif text-sm leading-relaxed text-foreground">{row.text.replace(/[\[\]]/g, '')}</span>
            </button>
            <button type="button" onClick={() => onPlay(row)} aria-label={'Play ' + row.book + ' ' + row.chapter + ':' + row.verse}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-sm text-primary-foreground">
              {playing === row.ref ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />} Play
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
export { PAGE_SIZE };
