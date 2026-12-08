import React from 'react';

// Stored clip dates arrive without a timezone ("2026-12-08T13:08:59.668000")
// but are always UTC. Without the suffix the browser would read them as local
// time and show a clock hours out, so pin them to UTC before formatting.
const serverDate = (value) => new Date(/(?:Z|[+-]\d{2}:?\d{2})$/.test(value) ? value : `${value}Z`);

export default function RecordingProgressSummary({ status }) {
  const total = status.targetedVerses;
  const done = total - status.remaining;
  const percentage = total ? Math.round(done / total * 1000) / 10 : 0;
  const etaMinutes = status.etaSeconds == null ? null : Math.ceil(status.etaSeconds / 60);
  const eta = status.complete ? 'Recording finished' : etaMinutes == null ? 'Waiting for enough recent progress' : etaMinutes < 60 ? `About ${etaMinutes} minutes` : `About ${Math.floor(etaMinutes / 60)} hours ${etaMinutes % 60} minutes`;
  return (
    <section className="rounded-xl border border-border bg-card p-5 sm:p-7 space-y-5" aria-label="Bible recording progress">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-semibold">Bible audio re-recording</h2>
        <span className="font-sans tabular-nums text-primary font-semibold">{percentage}%</span>
      </div>
      <div role="progressbar" aria-label="Verses recorded" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} aria-valuetext={`${done.toLocaleString()} of ${total.toLocaleString()} verses recorded`} className="h-3 overflow-hidden rounded-full bg-secondary">
        <div className="h-full rounded-full bg-primary" style={{ width: `${percentage}%` }} />
      </div>
      <p className="text-lg tabular-nums" aria-live="polite">{done.toLocaleString()} of {total.toLocaleString()} verses recorded</p>
      <dl className="grid gap-5 sm:grid-cols-2">
        <div><dt className="text-muted-foreground">Remaining</dt><dd className="text-xl font-semibold tabular-nums">{status.remaining.toLocaleString()} verses</dd></div>
        <div><dt className="text-muted-foreground">Estimated time remaining</dt><dd className="text-xl font-semibold">{eta}</dd></div>
        <div><dt className="text-muted-foreground">Recent pace</dt><dd className="tabular-nums">{status.recordingsPerMinute == null ? 'Not available yet' : `${Math.round(status.recordingsPerMinute)} clips/minute`}</dd></div>
        <div><dt className="text-muted-foreground">Last recording saved</dt><dd>{status.lastRecordingAt ? serverDate(status.lastRecordingAt).toLocaleString() : 'None yet'}</dd></div>
      </dl>
      <p className="text-sm text-muted-foreground">The estimate uses the pace of the most recent recording run, so time spent idle between runs is not counted. It can change and does not include packaging, app builds or listening review.</p>
      <p className="text-sm text-muted-foreground">Recording completion does not verify pronunciation. The Apple TV sound issue is separate from this recorded audio library.</p>
    </section>
  );
}