import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { repairPronunciationBatch } from '@/functions/repairPronunciationBatch';
import { voiceToGithub } from '@/functions/voiceToGithub';
import RecordingProgressSummary from '@/components/dev/RecordingProgressSummary';
import RecordingSourcesNote from '@/components/dev/RecordingSourcesNote';

export default function RecordingStatus() {
  const [recording, setRecording] = useState(null);
  // Each call works the queue until its own deadline, so the loop simply keeps
  // asking while there is anything left.
  const runGithub = async () => {
    setRecording({ running: true, recorded: 0 });
    let recorded = 0;
    try {
      for (let pass = 0; pass < 40; pass += 1) {
        const response = await voiceToGithub({});
        const data = response.data || {};
        if (data.error) {
          setRecording({ running: false, recorded, error: data.error });
          return;
        }
        recorded += data.recorded || 0;
        setRecording({ running: true, recorded });
        if (data.complete) break;
      }
      setRecording({ running: false, recorded });
    } catch (error) {
      setRecording({ running: false, recorded, error: error.message });
    } finally {
      query.refetch();
    }
  };
  const query = useQuery({
    queryKey: ['owner-recording-status'],
    queryFn: async () => {
      const response = await repairPronunciationBatch({ statusOnly: true, plain: true, all: true });
      return response.data;
    },
    staleTime: 10000,
    refetchInterval: current => current.state.data?.complete ? false : 30000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: false,
    retry: false,
  });
  return (
    <main className="min-h-screen bg-background text-foreground px-4 py-8 sm:px-6 font-sans">
      <div className="max-w-3xl mx-auto space-y-6">
        <Link to="/" className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">Back to home</Link>
        <header className="space-y-2">
          <p className="text-sm text-muted-foreground">Owner view</p>
          <h1 className="text-3xl font-semibold">Recording Status</h1>
          <p className="text-muted-foreground">Live updates every 30 seconds while this page is open. Checking status never starts or restarts recording.</p>
        </header>
        {query.isPending && <p role="status" className="py-8">Loading recording progress…</p>}
        {query.isError && <p role="alert" className="rounded-lg border border-destructive p-4">Unable to load current progress. Make sure you are signed in as an admin, then try again. Any earlier figures below may be out of date.</p>}
        {query.data && <RecordingProgressSummary status={query.data} />}
        <RecordingSourcesNote />
        <div className="space-y-3 rounded-lg border border-border p-4">
          <p className="text-sm text-muted-foreground">Voices the missing verses and files each clip on its book's GitHub release, so no integration credits are used. The page updates as it works.</p>
          <button type="button" onClick={runGithub} disabled={recording?.running} className="min-h-11 rounded-lg bg-primary text-primary-foreground px-5 font-medium disabled:opacity-50">{recording?.running ? `Recording… ${recording.recorded} filed` : 'Voice missing verses to GitHub'}</button>
          {recording && !recording.running && recording.recorded > 0 && <p role="status" className="text-sm">{recording.recorded} clips filed this session.</p>}
          {recording?.error && <p role="alert" className="text-sm text-destructive">{recording.error}</p>}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{query.data?.checkedAt ? `Last checked: ${new Date(query.data.checkedAt).toLocaleString()}` : 'Waiting for the first progress check'}</p>
          <button type="button" onClick={() => query.refetch()} disabled={query.isFetching} className="min-h-11 rounded-lg bg-primary text-primary-foreground px-5 font-medium disabled:opacity-50">{query.isFetching ? 'Refreshing…' : 'Refresh now'}</button>
        </div>
      </div>
    </main>
  );
}