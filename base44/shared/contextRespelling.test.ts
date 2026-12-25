import assert from 'node:assert/strict';
import test from 'node:test';
import { approvedTextActions, CONTEXT_TEXT_VOICE as VOICE, type ContextTextRule } from './approvedContextText.ts';
import { buildSsml } from './speechSsml.ts';

const rule: ContextTextRule = {
  word: 'bow', spoken: { sub: 'bough', 'direct-respelling': 'boh' },
  verses: { 'GEN:1:1': ['sub', 'direct-respelling'] },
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
  assert.throws(() => read('bow bow', [{ ...rule, spoken: { sub: 'bough' } }]), /no direct-respelling reading/);
  assert.throws(() => read('bow bow', [rule, rule]), /Conflicting/);
});

test('other voices, headings and other verses are untouched', () => {
  assert.deepEqual(read('bow bow', [rule], 'Genesis 1:1', 'en-GB-RyanNeural'), []);
  assert.deepEqual(read('bow bow', [rule], 'Genesis 1:1:heading'), []);
  assert.deepEqual(read('bow bow', [rule], 'Genesis 1:2'), []);
});

test('a contextual respelling wins over word-level IPA and leaves the input text alone', () => {
  const text = 'it became a thing accursed.';
  const out = buildSsml(text, VOICE, { accursed: 'wrong' }, 'Deuteronomy 21:23');
  assert.equal(text, 'it became a thing accursed.');
  assert.match(out, /akurst/);
  assert.doesNotMatch(out, /accursed|wrong/);
});
