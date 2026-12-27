import React, { useRef, useState } from 'react';
import { Loader2, Play, Check, X } from 'lucide-react';

const button = 'rounded-lg border border-border px-2.5 py-1.5 text-xs disabled:opacity-40';

// Listening review of staged takes. Audio stays private: every play mints a
// short-lived signed URL, and nothing here can promote a recording.
export default function WorkerReview({ review, busy, onApprove, signedUrl }) {
  const audio = useRef(null);
  const [loading, setLoading] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState({});

  const play = async (job) => {
    if (!job.audio_uri) return setError('No staged audio for ' + job.ref);
    setError(''); setLoading(job.id);
    try {
      const url = await signedUrl(job.audio_uri);
      if (audio.current) { audio.current.src = url; await audio.current.play(); }
    } catch (e) { setError(e.message || 'Could not open the recording'); }
    finally { setLoading(''); }
  };

  return (
    <section className="rounded-xl border border-border p-4 space-y-2">
      <h3 className="text-sm font-semibold text-foreground">Listening review</h3>
      <p className="text-xs text-muted-foreground">
        Approving records a listener's decision for staging only. Nothing is promoted to production audio.
      </p>
      <audio ref={audio} controls preload="none" className="w-full" aria-label="Staged recording" />
      {error && <p className="text-xs text-destructive">{error}</p>}
      {!review?.length && <p className="text-xs text-muted-foreground">No completed units waiting for review.</p>}
      <ul className="divide-y divide-border text-xs">
        {(review || []).map(job => (
          <li key={job.id} className="flex flex-wrap items-center gap-2 py-2">
            <span className="font-medium text-foreground">{job.ref}</span>
            <span className="text-muted-foreground">{job.kind}{job.duration ? ' · ' + job.duration.toFixed(2) + 's' : ''}</span>
            <button className={button} onClick={() => play(job)} disabled={loading === job.id}>
              {loading === job.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <Play className="w-3 h-3" />}
            </button>
            <input value={note[job.id] || ''} onChange={e => setNote(p => ({ ...p, [job.id]: e.target.value }))}
              placeholder="Note" className="w-32 rounded border border-border bg-background px-2 py-1" />
            <button className={button} disabled={busy} onClick={() => onApprove(job, true, note[job.id])}>
              <Check className="w-3 h-3" /> Approve
            </button>
            <button className={button} disabled={busy} onClick={() => onApprove(job, false, note[job.id])}>
              <X className="w-3 h-3" /> Reject
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}