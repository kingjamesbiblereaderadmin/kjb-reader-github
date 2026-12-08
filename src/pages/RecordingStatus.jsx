import React from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { repairPronunciationBatch } from '@/functions/repairPronunciationBatch';
import RecordingProgressSummary from '@/components/dev/RecordingProgressSummary';

export default function RecordingStatus() {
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
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">{query.data?.checkedAt ? `Last checked: ${new Date(query.data.checkedAt).toLocaleString()}` : 'Waiting for the first progress check'}</p>
          <button type="button" onClick={() => query.refetch()} disabled={query.isFetching} className="min-h-11 rounded-lg bg-primary text-primary-foreground px-5 font-medium disabled:opacity-50">{query.isFetching ? 'Refreshing…' : 'Refresh now'}</button>
        </div>
      </div>
    </main>
  );
}