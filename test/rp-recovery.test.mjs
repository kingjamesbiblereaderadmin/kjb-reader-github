import test from 'node:test';
import assert from 'node:assert/strict';
import { LOST, NO_STORAGE, REPEATED, isInterrupted, mayProceed, recoveryPatch } from '../base44/shared/groupedRpBatch/recovery.js';

const job = { cursor: 2102, backtrack_cursor: 2102, published: 2080, skipped: 22, status: 'blocked', reason: LOST };

test('a lost response is recovered for any verse', () => {
  assert.ok(isInterrupted(job));
  assert.ok(isInterrupted({ status: 'synthesizing' }));
  assert.ok(mayProceed(job));
});

test('recovery advances once and keeps counters consistent', () => {
  const p = recoveryPatch(job, 'review');
  assert.deepEqual([p.cursor, p.backtrack_cursor, p.published, p.skipped, p.status], [2103, 2103, 2080, 23, 'ready']);
  assert.equal(p.published + p.skipped, p.cursor);
  assert.equal(isInterrupted({ ...job, ...p }), false);
});

test('an already published result is counted as published', () => {
  const p = recoveryPatch(job, 'published');
  assert.deepEqual([p.published, p.skipped], [2081, 22]);
});

test('repeated losses pause the batch until an admin resumes', () => {
  const p = recoveryPatch({ ...job, lost_streak: 2 }, 'review');
  assert.equal(p.status, 'blocked');
  assert.equal(p.reason, REPEATED);
  assert.equal(mayProceed(p, false), false);
  assert.equal(mayProceed(p, true), true);
});

test('a storage pause is never resumed by the schedule, and other blocks never', () => {
  assert.equal(mayProceed({ status: 'blocked', reason: NO_STORAGE }), false);
  assert.equal(mayProceed({ status: 'blocked', reason: NO_STORAGE }, true), true);
  assert.equal(mayProceed({ status: 'blocked', reason: 'Backtrack printed text differs' }, true), false);
});
