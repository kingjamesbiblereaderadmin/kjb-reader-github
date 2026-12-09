import assert from 'node:assert/strict';
import test from 'node:test';
import { STANZA_PRONUNCIATIONS } from './stanzaPronunciations.ts';
import { speechText, IPA_NAMES } from './speechText.ts';
import { buildSsml } from './speechSsml.ts';

const voice = 'en-GB-RyanNeural';

test('every stanza is one continuous phonetic word, not spelled letters', () => {
  for (const [name, entry] of Object.entries(STANZA_PRONUNCIATIONS)) {
    for (const printed of [name.toUpperCase(), `${name.toUpperCase()}.`]) {
      const spoken = speechText(printed).text;
      const ssml = buildSsml(spoken, voice, IPA_NAMES);
      assert.equal(spoken, entry.spoken, printed);
      assert.equal((ssml.match(/<phoneme /g) || []).length, 1, name);
      assert.ok(ssml.includes(`>${spoken}</phoneme>`), name);
      assert.ok(!ssml.includes('<say-as'), name);
      assert.ok(!/[A-Z]/.test(spoken), name);
    }
  }
});

test('Hebrew letter-name sources remain distinct from English engine adaptations', () => {
  const expected = { cheth: ['χet', 95499955], teth: ['tet', 95499962], samech: ['ˈsa.meχ', 95499552] };
  for (const [name, [sourceIpa, revision]] of Object.entries(expected)) {
    const entry = STANZA_PRONUNCIATIONS[name];
    assert.equal(entry.ipa, sourceIpa, name);
    assert.equal(entry.revision, revision, name);
    assert.equal(entry.language, 'Hebrew', name);
    assert.equal(entry.variety, 'Modern Israeli', name);
    assert.equal(entry.recordingRevision, 'h45', name);
    assert.ok(buildSsml(entry.spoken, voice).includes(`ph="${entry.engineIpa}"`), name);
  }
});

test('stanza-only engine cues do not leak into Bible sentences', () => {
  for (const word of ['khet', 'tet', 'samekh']) {
    assert.ok(!buildSsml(`${word} here.`, voice).includes('<phoneme'), word);
  }
  assert.equal(speechText('He that hath an ear.').text.startsWith('He that'), true);
});