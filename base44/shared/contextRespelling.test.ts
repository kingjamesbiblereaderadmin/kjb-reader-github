import assert from 'node:assert/strict';
import test from 'node:test';
import { approvedTextActions, CONTEXT_TEXT_VOICE as VOICE, type ContextTextRule } from './approvedContextText.ts';
import { buildSsml } from './speechSsml.ts';

const rule: ContextTextRule = {
  word: 'bow', readings: { a: { method: 'sub', text: 'bough' }, b: { method: 'direct-respelling', text: 'boh' } },
  verses: { 'GEN:1:1': ['a', 'b'] },
};
const read = (text: string, rules = [rule], ref = 'Genesis 1:1', voice = VOICE) =>
  [...approvedTextActions(text, voice, ref, rules).values()].map(a => a.text);

test('any word can take a different respelling for each occurrence in a verse', () => {
  assert.deepEqual(read('Bow, and take thy BOW.'), ['bough', 'boh']);
});

test('only whole words match', () => {
  assert.deepEqual(read('the rainbow bowed; bow-shot (bow) and bow:'), ['bough', 'boh']);
});

test('a wrong count, a missing reading and overlapping rules are rejected', () => {
  assert.throws(() => read('one bow only'), /count mismatch/);
  assert.throws(() => read('bow bow', [{ ...rule, readings: { a: rule.readings.a } }]), /no b reading/);
  assert.throws(() => read('bow bow', [rule, rule]), /Conflicting/);
});

test('other voices, headings and other verses are untouched', () => {
  assert.deepEqual(read('bow bow', [rule], 'Genesis 1:1', 'en-GB-RyanNeural'), []);
  assert.deepEqual(read('bow bow', [rule], 'Genesis 1:1:heading'), []);
  assert.deepEqual(read('bow bow', [rule], 'Genesis 1:2'), []);
});

test('one verse can mix syllabified IPA and original spelling for the same word', () => {
  const out = buildSsml('the accursed thing: of the accursed thing', VOICE, { accursed: 'wrong' }, 'Joshua 7:1');
  assert.match(out, /the <phoneme alphabet="ipa" ph="ə\.ˈkɜː\.sɪd">accursed<\/phoneme> thing: of the accursed thing/);
  assert.doesNotMatch(out, /wrong/);
});

test('Joshua 6:17 carries both approved overrides and Rahab is not global', () => {
  const out = buildSsml('shall be accursed, only Rahab shall live', VOICE, { rahab: 'ˈreɪhəb' }, 'Joshua 6:17');
  assert.match(out, /ph="ə\.ˈkɜː\.sɪd">accursed/);
  assert.match(out, /ph="ˈreɪ\.hæb">Rahab/);
  assert.match(buildSsml('Rahab', VOICE, { rahab: 'ˈreɪhəb' }, 'Joshua 6:23'), /ph="ˈreɪhəb">Rahab/);
});
