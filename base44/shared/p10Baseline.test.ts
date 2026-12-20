import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { APPROVED_IPA_RULES, isApprovedWord } from './approvedContextSsml.ts';
import { nativePronunciationTables } from './nativePronunciation.ts';

import { speechText } from './speechText.ts';

const root = new URL('../../', import.meta.url);
const snapshot = readFileSync(new URL('reports/pronunciation-audit/audio-pronunciation-snapshot-45b6ebea.json', root));
test('active tables preserve historical p10 entries except explicit approvals', () => {
  const expected = JSON.parse(snapshot.toString('utf8'));
  assert.equal(expected.revision, 'p10');
  assert.equal(Object.keys(expected.ipa).length, 9158);
  const active = nativePronunciationTables();
  assert.equal(active.revision, 'listener-2026-12-19-r3');
  for (const key of ['ipa', 'plain', 'eth', 'est', 'respelled'] as const) {
    for (const [word, reading] of Object.entries(expected[key])) {
      if (!isApprovedWord(word)) assert.equal(active[key][word], reading, key + ':' + word);
    }
    for (const word of Object.keys(active[key])) {
      if (key !== 'ipa') assert.ok(!isApprovedWord(word), key + ':' + word);
    }
  }
  for (const rule of APPROVED_IPA_RULES) {
    if (!rule.before && !rule.after && !APPROVED_IPA_RULES.some(other => other.word === rule.word && (other.before || other.after))) assert.equal(active.ipa[rule.word], rule.ipa);
  }
  assert.equal(active.ipa.ye, 'jiː');
});
test('native bundle copies are byte-identical to a fresh export of the canonical source', () => {
  const generated = Buffer.from(JSON.stringify(nativePronunciationTables()) + '\n');
  for (const path of ['ios/Watch/KJBWatch/bible/pronunciation.json', 'ios/App/App/bible/pronunciation.json']) {
    assert.deepEqual(readFileSync(new URL(path, root)), generated, path);
  }
});

test('A01 original verb endings override automatic splits in shared and native speech', () => {
  const active = nativePronunciationTables();
  for (const word of ['judgeth', 'humbleth', 'sayest', 'stirreth']) {
    assert.equal(speechText(word).text, word);
    assert.ok(active.approvedWords.includes(word), word);
    assert.ok(!active.approvedRules.some(rule => rule.word === word), word);
    for (const key of ['ipa', 'plain', 'eth', 'est', 'respelled'] as const) {
      assert.equal(active[key][word], undefined, key + ':' + word);
    }
  }
});

test('commandments stays original without changing the singular reading', () => {
  const active = nativePronunciationTables();
  assert.ok(active.approvedWords.includes('commandments'));
  assert.equal(active.ipa.commandments, undefined);
  assert.equal(active.ipa.commandment, 'kəˈmændmənt');
  assert.ok(!active.approvedRules.some(rule => rule.word === 'commandments'));
});
