import assert from 'node:assert/strict';
import test from 'node:test';
import { inventedVowel, speechAuditRegressionIssues } from './speechAuditChecks.ts';
import { JOINED_ENGLISH_READINGS } from './joinedWordReadings.ts';
import { speechText, IPA_NAMES, DERIVED_IPA } from './speechText.ts';
import { buildSsml } from './speechSsml.ts';

test('audit distinguishes capital stress notation from invented vowels', () => {
  assert.deepEqual(speechAuditRegressionIssues(), []);
  assert.equal(inventedVowel('GAY', 'ˈɡeɪ'), false);
  assert.equal(inventedVowel('vites', 'vaɪtɪs'), true);
});

test('ordinary compound words never enter the name-to-phoneme converter', () => {
  for (const word of Object.keys(JOINED_ENGLISH_READINGS)) {
    assert.equal(Object.hasOwn(DERIVED_IPA, word), false, word);
  }
  for (const [word, reading] of [['fellowdisciples', 'fellow-disciples'], ['fellowheirs', 'fellow-heirs'], ['masterbuilder', 'master-builder']]) {
    assert.equal(speechText(word).text, reading);
  }
});

test('reported Ezra names are delivered as whole phonetic words', () => {
  for (const word of ['Adonikam', 'Bigvai', 'Bezai', 'Arah', 'Geba']) {
    const spoken = speechText(`The children of ${word}.`).text;
    const ssml = buildSsml(spoken, 'en-GB-RyanNeural', IPA_NAMES);
    assert.ok(ssml.includes(`>${word}</phoneme>`), word);
    assert.equal((ssml.match(/<phoneme /g) || []).length, 1, word);
  }
});