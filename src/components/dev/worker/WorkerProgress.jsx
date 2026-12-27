import React from 'react';

const STAGES = [
  ['audio_done', 'Audio generated'],
  ['transcribed', 'ASR transcribed'],
  ['verified', 'Word occurrences verified'],
  ['aligned', 'Timestamps aligned'],
  ['uploaded', 'Uploaded and verified'],
];

const KIND_LABELS = [
  ['verse', 'Verses'],
  ['bookTitle', 'Book titles'],
  ['chapter', 'Chapter announcements'],
  ['superscription', 'Psalm superscriptions'],
  ['stanza', 'Stanza headings'],
  ['colophon', 'Colophons'],
  ['titlePage', 'Testament title pages'],
  ['ending', 'Closing notices'],
];

function Bar({ label, done, total }) {
  const pct = total ? Math.min(100, Math.round((done / total) * 100)) : 0;
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-foreground">{label}</span>
        <span className="text-muted-foreground">{done || 0} / {total || 0} · {pct}%</span>
      </div>
      <div className="h-1.5 rounded-full bg-secondary">
        <div className="h-1.5 rounded-full bg-primary" style={{ width: pct + '%' }} />
      </div>
    </div>
  );
}

export default function WorkerProgress({ data }) {
  const run = data?.run;
  if (!run) return null;
  const total = run.total_units || 0;
  const heartbeat = run.heartbeat ? new Date(run.heartbeat) : null;
  const age = heartbeat ? Math.round((Date.now() - heartbeat.getTime()) / 1000) : null;
  return (
    <section className="rounded-xl border border-border p-4 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">Progress</h3>
        <p className="text-xs text-muted-foreground">
          {age === null ? 'Worker has not checked in yet' : `Last heartbeat ${age < 90 ? age + 's' : Math.round(age / 60) + ' min'} ago`}
          {run.worker_version ? ' · ' + run.worker_version : ''}
        </p>
      </div>
      <Bar label="Overall" done={data.done_total} total={total} />
      {STAGES.map(([field, label]) => <Bar key={field} label={label} done={run[field]} total={total} />)}
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
        <span>Speed: <strong>{run.speed ? run.speed.toFixed(1) + ' units/min' : '—'}</strong></span>
        <span>ETA: <strong>{run.eta_minutes ? run.eta_minutes + ' min' : '—'}</strong></span>
        <span>CPU: <strong>{run.cpu_percent != null ? run.cpu_percent + '%' : '—'}</strong></span>
        <span>RAM: <strong>{run.ram_mb != null ? run.ram_mb + ' MB' : '—'}</strong></span>
        <span>Storage: <strong>{run.storage_mb != null ? run.storage_mb + ' MB' : '—'}</strong></span>
        <span>Failed: <strong>{run.failed || 0}</strong></span>
        <span>Cursor: <strong>{run.cursor_index || 0}</strong></span>
        <span>Units: <strong>{total}</strong></span>
      </div>
      {run.message && <p className="text-xs text-muted-foreground">{run.message}</p>}
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {KIND_LABELS.filter(([kind]) => data.by_kind?.[kind]).map(([kind, label]) => (
          <span key={kind}>{label}: {data.by_kind[kind]}</span>
        ))}
      </div>
    </section>
  );
}