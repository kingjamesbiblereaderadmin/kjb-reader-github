import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { nativePronunciationTables } from './nativePronunciation.ts';

const root = new URL('../../', import.meta.url);
const snapshot = readFileSync(new URL('reports/pronunciation-audit/audio-pronunciation-snapshot-45b6ebea.json', root));
test('historical p10 speech tables match the approved snapshot exactly', () => {
  const expected = JSON.parse(snapshot.toString('utf8'));
  assert.equal(expected.revision, 'p10');
  assert.equal(Object.keys(expected.ipa).length, 9158);
  assert.deepEqual(nativePronunciationTables(), expected);
});
test('Apple bundle copies are byte-identical to the approved p10 snapshot', () => {
  for (const path of ['ios/Watch/KJBWatch/bible/pronunciation.json', 'ios/App/App/bible/pronunciation.json']) {
    assert.deepEqual(readFileSync(new URL(path, root)), snapshot, path);
  }
});
