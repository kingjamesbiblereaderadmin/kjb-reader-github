// Recovery decisions for the grouped RP batch. A lost synthesis may already have
// been charged, so the verse is queued for review and never synthesised again here.
export const LOST = 'Previous synthesis response was lost; no automatic paid retry.';
export const NO_STORAGE = 'Paused: GitHub audio storage is unavailable (check the GitHub connector). No synthesis was requested.';
export const REPEATED = 'Paused after 3 interrupted recordings in a row. Check storage and Azure, then resume.';
export const MAX_LOST_STREAK = 3;

const timedOut = (job) => !job.pending && /^Synthesis did not return a signed recording: /i.test(job.reason || '') && /timeout|timed out|aborted/i.test(job.reason || '');

export const isInterrupted = (job) => job.status === 'synthesizing' || (job.status === 'blocked' && (job.reason === LOST || timedOut(job)));

// A storage or repeated-failure pause stays until an admin asks to resume.
export const mayProceed = (job, resume) => job.status !== 'blocked'
  || isInterrupted(job) || (resume === true && [NO_STORAGE, REPEATED].includes(job.reason));

export function recoveryPatch(job, resultStatus) {
  const streak = (job.lost_streak || 0) + 1;
  const pause = streak >= MAX_LOST_STREAK;
  const back = job.backtrack_cursor || 0;
  return {
    cursor: job.cursor + 1,
    backtrack_cursor: back === job.cursor ? job.cursor + 1 : back,
    published: job.published + Number(resultStatus === 'published'),
    skipped: job.skipped + Number(resultStatus !== 'published'),
    lost_streak: streak,
    status: pause ? 'blocked' : 'ready',
    reason: pause ? REPEATED : '',
    ref: '', pending: '', attempts: 0,
  };
}
