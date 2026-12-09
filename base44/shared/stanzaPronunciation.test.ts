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

test('spoken letter names match the printed English name, not a Hebrew word', () => {
  const expected = {
    cheth: ['keth', 'kɛθ', 'χet'],
    teth: ['teth', 'tɛθ', 'tet'],
    samech: ['sah-meck', 'ˈsɑː.mɛk', 'ˈsa.meχ'],
    daleth: ['dah-leth', 'ˈdɑː.lɛθ', 'ˈdɑː.lɪð'],
  };
  for (const [name, [spoken, spokenIpa, sourceIpa]] of Object.entries(expected)) {
    const entry = STANZA_PRONUNCIATIONS[name];
    assert.equal(entry.spoken, spoken, name);
    assert.equal(entry.spokenIpa, spokenIpa, name);
    assert.equal(entry.ipa || entry.hebrew?.ipa, sourceIpa, name);
    assert.equal(entry.recordingRevision, 'h45', name);
    assert.ok(buildSsml(entry.spoken, voice).includes(`ph="${entry.spokenIpa}"`), name);
    // The printed names end in -th or -k; none may end in the Hebrew /t/.
    assert.ok(!/t$/.test(entry.spokenIpa), name);
  }
});

test('stanza-only readings do not leak into Bible sentences', () => {
  for (const word of ['keth', 'teth', 'sah-meck']) {
    assert.ok(!buildSsml(`${word} here.`, voice).includes('<phoneme'), word);
  }
  assert.equal(speechText('He that hath an ear.').text.startsWith('He that'), true);
});