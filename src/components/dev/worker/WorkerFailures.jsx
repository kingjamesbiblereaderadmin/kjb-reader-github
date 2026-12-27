import React from 'react';
import { AlertTriangle } from 'lucide-react';

export default function WorkerFailures({ failures, busy, onRetry }) {
  if (!failures?.length) {
    return <p className="text-xs text-muted-foreground">No failed units.</p>;
  }
  return (
    <section className="rounded-xl border border-border p-4 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <AlertTriangle className="w-4 h-4 text-destructive" /> Failed units
        </h3>
        <button onClick={onRetry} disabled={busy}
          className="rounded-lg border border-border px-3 py-1.5 text-xs disabled:opacity-40">
          Retry all
        </button>
      </div>
      <ul className="divide-y divide-border text-xs">
        {failures.map(job => (
          <li key={job.id} className="py-2">
            <p className="font-medium text-foreground">{job.ref} <span className="font-normal text-muted-foreground">· {job.kind} · attempt {job.attempts}</span></p>
            <p className="break-words text-muted-foreground">{job.error || 'No error message reported'}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}