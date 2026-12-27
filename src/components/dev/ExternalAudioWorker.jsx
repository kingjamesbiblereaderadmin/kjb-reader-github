import React, { useCallback, useEffect, useState } from 'react';
import { base44 } from '@/api/base44Client';
import { Download, Radio } from 'lucide-react';
import WorkerControls from '@/components/dev/worker/WorkerControls';
import WorkerProgress from '@/components/dev/worker/WorkerProgress';
import WorkerFailures from '@/components/dev/worker/WorkerFailures';
import WorkerReview from '@/components/dev/worker/WorkerReview';
import WorkerListeningTests from '@/components/dev/worker/WorkerListeningTests';
import WorkerCredentials from '@/components/dev/worker/WorkerCredentials';

// External audio worker (VibeVoice staging). Every call goes through the
// audioWorker function: worker credentials never reach the browser.
export default function ExternalAudioWorker() {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [token, setToken] = useState('');

  const call = useCallback(async (action, payload = {}) => {
    const res = await base44.functions.invoke('audioWorker', { action, ...payload });
    const body = res?.data ?? res;
    if (body?.error) throw new Error(body.error);
    return body;
  }, []);

  const refresh = useCallback(async () => {
    try { setData(await call('dashboard')); setError(''); }
    catch (e) { setError(e.message || 'Could not load the worker dashboard'); }
  }, [call]);

  useEffect(() => { refresh(); }, [refresh]);

  useEffect(() => {
    if (data?.run?.state !== 'running') return undefined;
    const id = setInterval(refresh, 15000);
    return () => clearInterval(id);
  }, [data?.run?.state, refresh]);

  const act = async (work) => {
    setBusy(true);
    try { await work(); await refresh(); }
    catch (e) { setError(e.message || 'The request failed'); }
    finally { setBusy(false); }
  };

  const signedUrl = async (fileUri) => {
    const res = fileUri.startsWith('r2:')
      ? await base44.functions.invoke('audioWorker', { action: 'audioUrl', uri: fileUri })
      : await base44.integrations.Core.CreateFileSignedUrl({ file_uri: fileUri });
    const url = res?.signed_url || res?.data?.signed_url;
    if (!url) throw new Error('Could not create a signed link for the recording');
    return url;
  };

  return (
    <section className="space-y-4">
      <div>
        <h2 className="flex items-center gap-2 font-serif text-xl font-bold text-foreground">
          <Radio className="w-5 h-5 text-primary" /> External audio worker
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          VibeVoice staging run: local generation, independent ASR, occurrence-level word checks and measured
          timestamps, stored privately. Production audio, Azure timings, pronunciation approvals and the PCE text
          are never touched.
        </p>
        {data?.inventory && (
          <p className="mt-1 text-xs text-muted-foreground">
            {data.inventory.verses.toLocaleString()} verses · {data.inventory.books} books · {data.inventory.chapterAnnouncements} shared
            chapter announcements · {data.inventory.units.toLocaleString()} audio units in total
          </p>
        )}
      </div>

      {error && <p role="status" className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}

      <WorkerCredentials credentials={data?.credentials} token={token} busy={busy} runId={data?.run?.id}
        onCreate={(label) => act(async () => {
          const created = await call('credentialCreate', { label });
          setToken(created.token);
        })}
        onRevoke={(row) => act(() => call('credentialRevoke', { id: row.id }))}
        onRotate={(row) => act(async () => {
          const created = await call('credentialCreate', { label: row.label });
          await call('credentialRevoke', { id: row.id });
          setToken(created.token);
        })} />

      <div className="rounded-xl border border-border p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-sm font-medium text-foreground">Deployment package</p>
            <p className="text-xs text-muted-foreground">
              Discloud config, controllers, alignment, verification, API client, tests and instructions. No credentials inside.
            </p>
          </div>
          <a href="/handoff/KJB_Reader_Discloud_Worker.zip" download
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs">
            <Download className="w-3.5 h-3.5" /> KJB_Reader_Discloud_Worker.zip
          </a>
        </div>
      </div>

      <WorkerControls data={data} busy={busy}
        onCreateRun={(payload) => act(() => call('runCreate', payload))}
        onState={(run, state) => act(() => call('runState', { run_id: run.id, state }))}
        onRetry={(run) => act(() => call('retryFailed', { run_id: run.id }))}
        onRefresh={refresh} />

      <WorkerProgress data={data} />

      <WorkerFailures failures={data?.failures} busy={busy}
        onRetry={() => act(() => call('retryFailed', { run_id: data?.run?.id }))} />

      <WorkerListeningTests busy={busy} signedUrl={signedUrl}
        onSequence={(payload) => call('sequence', { run_id: data?.run?.id, ...payload })} />

      <WorkerReview review={data?.review} busy={busy} signedUrl={signedUrl}
        onApprove={(job, approved, note) => act(() => call('approve', { job_id: job.id, approved, note }))} />

    </section>
  );
}