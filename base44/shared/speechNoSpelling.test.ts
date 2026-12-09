// Guards the one failure the listener kept hearing: a name read out letter by
// letter ("H-A-R-A-N", "E-S-H") instead of spoken. A neural voice spells a word
// when the text tells it to - an all-capitals token, or a capital inside the
// word - or when it meets a name it does not know and has no reading for.
//
// Both are asserted over the whole Bible here, so an edit to the spoken text or
// to a pronunciation table cannot quietly bring the spelling back.

import test from 'node:test';
import assert from 'node:assert/strict';
import { loadPceBible, BOOK_ORDER, processVerse } from './biblePceData.ts';
import { speechText, IPA_NAMES, PRONOUNCE } from './speechText.ts';
import { normalizeSpeechText } from './normalizeSpeechText.ts';

const TOKEN = /[A-Za-z]+(?:[-'][A-Za-z]+)*/g;

test('no token reaches the engine in a form that gets spelled out', async () => {
  const bible: any = await loadPceBible();
  const offenders = new Set<string>();
  for (const book of BOOK_ORDER) {
    for (const [chapter, verses] of Object.entries(bible[book] || {})) {
      if (!Array.isArray(verses)) continue;
      for (const verse of verses as any[]) {
        const { text } = speechText(processVerse(verse, { book, chapter: Number(chapter) }).text);
        for (const match of text.matchAll(TOKEN)) {
          const word = match[0];
          // An acronym-shaped token ("LORD") or one with a capital inside it
          // ("Bethel" written "BethEl") is what the engine spells out.
          if (/^[A-Z]{2,}$/.test(word) || /[A-Z]/.test(word.slice(1))) offenders.add(word);
        }
      }
    }
  }
  assert.deepEqual([...offenders].slice(0, 20), [], 'these tokens would be spelled out');
});

test('every name in the text carries its own reading', async () => {
  const bible: any = await loadPceBible();
  const capitalised = new Map<string, string>();
  const lowercased = new Set<string>();
  for (const book of BOOK_ORDER) {
    for (const [chapter, verses] of Object.entries(bible[book] || {})) {
      if (!Array.isArray(verses)) continue;
      for (const verse of verses as any[]) {
        const text = normalizeSpeechText(processVerse(verse, { book, chapter: Number(chapter) }).text);
        for (const match of text.matchAll(TOKEN)) {
          const word = match[0];
          const root = word.replace(/'s$/, '').replace(/-/g, '').toLowerCase();
          if (root.length < 2) continue;
          if (/^[A-Z]/.test(word)) {
            if (!capitalised.has(root)) capitalised.set(root, word);
          } else {
            lowercased.add(root);
          }
        }
      }
    }
  }
  // A word that is also written in lower case somewhere is ordinary English,
  // not a name: "lord", "god" and "man" need no reading of their own.
  const names = [...capitalised.keys()].filter((root) => !lowercased.has(root));
  // The only capitalised words that are still not names: they open a sentence
  // or a heading in the Authorised Version and are never written in lower case
  // anywhere in it, so the lower-case test above cannot see them for what they
  // are. A voice reads them as the ordinary words they are.
  const NOT_NAMES = new Set([
    'enviest', 'associate', 'produce', 'listen', 'enflaming', 'remembering',
    'yes', 'launch', 'revilest', 'backbiters', 'distributing', 'owe',
    'providing', 'finally', 'submitting', 'blotting', 'accounting', 'choosing',
    'esteeming',
  ]);
  const missing = names
    .filter((root) => !NOT_NAMES.has(root))
    .filter((root) => !IPA_NAMES[root] && !PRONOUNCE[root]);
  assert.deepEqual(missing.slice(0, 20), [], 'these names have no reading and would be read off their letters');
});