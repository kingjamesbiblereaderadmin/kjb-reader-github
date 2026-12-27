import React, { useState } from 'react';
import { KeyRound, Copy, Download, RefreshCw } from 'lucide-react';

const button = 'rounded-lg border border-border px-3 py-2 text-xs disabled:opacity-40';

// Worker credentials. The token is shown once, at creation, and only its hash is
// stored. Revoking a row refuses every later request from that worker.
export default function WorkerCredentials({ credentials, token, busy, onCreate, onRevoke, onRotate, runId }) {
  const [label, setLabel] = useState('Discloud VibeVoice worker');
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try { await navigator.clipboard.writeText(token); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch {}
  };

  // One-time file with the token already in place, so it can be pasted into the
  // Discloud app's Variables panel without a copy/paste step going wrong. The
  // token exists only in this browser tab and this download — it is never stored.
  const download = () => {
    const text = [
      'KJB Reader audio worker - paste these into the app Variables panel',
      '',
      'KJB_WORKER_TOKEN=' + token,
      'KJB_RUN_ID=' + (runId || ''),
      'KJB_WORKER_URL=https://kingjamesbiblereader.base44.app/functions/audioWorker',
      'KJB_VOICE=vibevoice-realtime-0.5b-baseline-mike',
      'VIBEVOICE_MODEL=microsoft/VibeVoice-Realtime-0.5B',
      'VIBEVOICE_PRESET=en-Mike_man',
      '',
      'Revoke this token in Worker credentials if the file is ever exposed.',
    ].join('\n');
    // A data URL rather than a blob: a blob download is refused inside the
    // editor's sandboxed preview frame and on some iOS builds, which is why the
    // button appeared to do nothing. The anchor is also attached to the page
    // before the click, which Safari requires.
    const link = document.createElement('a');
    link.href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(text);
    link.download = 'kjb-worker.env.txt';
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    setTimeout(() => link.remove(), 0);
  };

  return (
    <section className="rounded-xl border border-border p-4 space-y-3">
      <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
        <KeyRound className="w-4 h-4" /> Worker credentials
      </h3>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs">Label
          <input value={label} onChange={e => setLabel(e.target.value)}
            className="block w-64 rounded-lg border border-border bg-background px-2 py-1 text-sm" />
        </label>
        <button className={button} disabled={busy} onClick={() => onCreate(label)}>Create credential</button>
      </div>
      {token && (
        <div className="space-y-1 rounded-lg border border-primary/40 bg-primary/5 p-3">
          <p className="text-xs font-medium text-foreground">Copy this token now. It is not stored and cannot be shown again.</p>
          <div className="flex items-center gap-2">
            <code className="flex-1 break-all rounded bg-background px-2 py-1 text-[11px]">{token}</code>
            <button className={button} onClick={copy}><Copy className="w-3 h-3" /> {copied ? 'Copied' : 'Copy'}</button>
            <button className={button} onClick={download}><Download className="w-3 h-3" /> Download .env</button>
          </div>
          <p className="text-[11px] text-muted-foreground">The download holds this token, the run id and the worker defaults. It is written once and never stored here.</p>
        </div>
      )}
      <ul className="divide-y divide-border text-xs">
        {(credentials || []).map(row => (
          <li key={row.id} className="flex flex-wrap items-center gap-2 py-2">
            <span className="font-medium text-foreground">{row.label}</span>
            <span className={row.active === false ? 'text-destructive' : 'text-muted-foreground'}>
              {row.active === false ? 'revoked' : 'active'}
            </span>
            <span className="text-muted-foreground">
              {row.last_used ? 'last used ' + new Date(row.last_used).toLocaleString() : 'never used'}
              {row.requests ? ' · ' + row.requests + ' requests' : ''}
            </span>
            {row.active !== false && (
              <>
                <button className={button} disabled={busy} onClick={() => onRotate(row)}>
                  <RefreshCw className="w-3 h-3" /> New token
                </button>
                <button className={button} disabled={busy} onClick={() => onRevoke(row)}>Revoke</button>
              </>
            )}
          </li>
        ))}
        {!credentials?.length && <li className="py-2 text-muted-foreground">No credentials yet.</li>}
      </ul>
      <p className="text-[11px] text-muted-foreground">
        A token is stored only as a hash, so an existing one can never be shown or downloaded again. New token
        replaces that row with a fresh one and shows it once, ready to download.
      </p>
    </section>
  );
}