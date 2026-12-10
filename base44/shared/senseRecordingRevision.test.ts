import assert from 'node:assert/strict';
import test from 'node:test';
import { needsSenseRecording, SENSE_RECORDING_REVISION } from './senseRecordingRevision.ts';
import { pinnedIn, pinCandidatesForBook } from './pinTargets.ts';
import { recordingCoverage } from './recordingCoverage.ts';

test('published sense corrections enter the active pN recording queue', () => {
  for (const text of [
    'And they all with one consent began to make excuse.',
    'the separate place', 'be ye separate',
    'and object, if they had ought against me',
    'be content with such things as ye have',
    'the LORD will perfect that which concerneth me',
  ]) {
    assert.equal(needsSenseRecording(text), true, text);
    assert.equal(pinnedIn(text), true, text);
  }
  assert.equal(needsSenseRecording('In the beginning God created the heaven and the earth.'), false);
  assert.ok(Number(SENSE_RECORDING_REVISION.slice(1)) > 15);
});

test('an older take cannot satisfy a sense correction', async () => {
  const expected = `LUK:14:18:${SENSE_RECORDING_REVISION}`;
  const target = { ref: 'LUK:14:18', expected, text: 'make excuse' };
  const db = { entities: { TtsClip: { filter: async query => ({
    items: ['LUK:14:18:p5', expected].filter(ref => query.ref.$in.includes(ref) && ref !== expected)
      .map(ref => ({ ref, url: 'https://example.invalid/older.mp3' })),
    has_more: false,
  }) } } };
  assert.equal((await recordingCoverage(db, [target])).pending[0].expected, expected);
});

if (process.env.KJB_CHECK_BIBLE === '1') test('actual affected verses receive the highest active key', async () => {
  for (const [book, ref] of [['LUK', 'LUK:14:18'], ['EZK', 'EZK:41:12'], ['ACT', 'ACT:24:19']]) {
    const rows = await pinCandidatesForBook(book);
    assert.equal(rows.find(row => row.ref === ref)?.expected, `${ref}:${SENSE_RECORDING_REVISION}`);
  }
});