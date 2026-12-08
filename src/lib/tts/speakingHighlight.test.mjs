import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import bookStaticMarkup from '../bookStaticMarkup.js';

const identity = await readFile(new URL('./bookSpeakingRef.js', import.meta.url), 'utf8');
const implementation = (await readFile(new URL('./applyBookSpeaking.js', import.meta.url), 'utf8'))
  .replace("'@/lib/tts/bookSpeakingRef'", JSON.stringify(`data:text/javascript,${encodeURIComponent(identity)}`));
const { default: applyBookSpeaking } = await import(`data:text/javascript,${encodeURIComponent(implementation)}`);

test('pagination materialises clean scripture, never cached playback or selections', () => {
  const raw = '<div data-fb-current="REV:2"><p class="kjb-fb-verse kjb-fb-verse-speaking"><span class="kjb-fb-speaking kjb-fb-selected" data-fb-colour="yellow" data-kjb-measured-speaking="" data-fbv="1"><em>These</em> things</span></p></div>';
  const clean = bookStaticMarkup(raw);
  assert.equal(clean, '<div data-fb-current="REV:2"><p class="kjb-fb-verse"><span data-fbv="1"><em>These</em> things</span></p></div>');
  assert.equal(bookStaticMarkup(clean), clean);
});

test('a rendered page keeps no playback class, measured layer or paint attribute', () => {
  const removed = [];
  const classes = new Set(['kjb-fb-speaking', 'kjb-fb-verse-speaking', 'kjb-speaking']);
  const marked = { removeAttribute: (name) => removed.push(`attr:${name}`) };
  const layer = { remove: () => removed.push('layer') };
  const root = {
    querySelectorAll: (selector) => (selector.includes('kjb-speaking')
      ? [{ classList: { remove: (...names) => names.forEach((n) => classes.delete(n)) } }]
      : selector === '.kjb-dropcap-playback-layer' ? [layer] : [marked]),
  };
  applyBookSpeaking(root);
  assert.equal(classes.size, 0);
  assert.deepEqual(removed, ['layer', 'attr:data-kjb-measured-speaking']);
});

test('chapter transition resolves the stored clip reference, never a new chapter index', async () => {
  const source = await readFile(new URL('../../hooks/useBibleTts.js', import.meta.url), 'utf8');
  const expression = source.match(/const current = ([^;]+);\n\s*\/\/ A verse number/)[1];
  const current = new Function('highlightClip', 'chapterKey', `return ${expression};`);
  const oldClip = { ref: 'REV:2:1', verse: 1, kind: 'verse' };
  assert.equal(current(oldClip, 'REV:3'), null);
  assert.equal(current(oldClip, 'REV:20'), null);
  assert.equal(current(oldClip, 'REV:2'), oldClip);
  assert.equal(current(null, 'REV:3'), null);
});