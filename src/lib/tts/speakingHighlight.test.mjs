import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import bookStaticMarkup from '../bookStaticMarkup.js';

const identitySource = await readFile(new URL('./bookSpeakingRef.js', import.meta.url), 'utf8');
const identityUrl = `data:text/javascript,${encodeURIComponent(identitySource)}`;
const implementation = (await readFile(new URL('./applyBookSpeaking.js', import.meta.url), 'utf8'))
  .replace(/^import paintDropcapSpeaking[^\n]+/m, 'const paintDropcapSpeaking = (el, ref) => { el.painted = ref; return () => { delete el.painted; }; };')
  .replace("'@/lib/tts/bookSpeakingRef'", JSON.stringify(identityUrl));
const { default: applyBookSpeaking } = await import(`data:text/javascript,${encodeURIComponent(implementation)}`);
const node = (ref, excluded = false) => ({
  dataset: { fbClip: ref }, parentElement: null,
  closest: () => excluded ? {} : null,
  classList: { remove: () => {} },
});
const rootFor = (nodes) => ({ querySelectorAll: (selector) => {
  const ref = selector.match(/^\[data-fb-clip="([^"]+)"\]$/)?.[1];
  return ref ? nodes.filter((el) => el.dataset.fbClip === ref) : [];
} });

test('pagination materialises clean scripture, never cached playback or selections', () => {
  const raw = '<div data-fb-current="REV:2"><p class="kjb-fb-verse kjb-fb-verse-speaking"><span class="kjb-fb-speaking kjb-fb-selected" data-fb-colour="yellow" data-kjb-measured-speaking="" data-fbv="1"><em>These</em> things</span></p></div>';
  const clean = bookStaticMarkup(raw);
  assert.equal(clean, '<div data-fb-current="REV:2"><p class="kjb-fb-verse"><span data-fbv="1"><em>These</em> things</span></p></div>');
  assert.equal(bookStaticMarkup(clean), clean);
});

test('Revelation 6:5 never selects Revelation 5:13 or 5:5 on a shared spread', () => {
  const oldVerse = node('REV:5:13'), sameNumber = node('REV:5:5'), active = node('REV:6:5');
  const clear = applyBookSpeaking(rootFor([oldVerse, sameNumber, active]), '[data-fbv="5"]', 'REV:6');
  assert.equal(oldVerse.painted, undefined);
  assert.equal(sameNumber.painted, undefined);
  assert.equal(active.painted, 'REV:6:5');
  clear();
  assert.equal(active.painted, undefined);
});

test('a standalone paragraph and its nested verse have one measured owner', () => {
  const paragraph = node('REV:6:1'), span = node('REV:6:1');
  span.parentElement = { closest: () => paragraph };
  applyBookSpeaking(rootFor([paragraph, span]), '[data-fbv="1"]', 'REV:6');
  assert.equal(paragraph.painted, 'REV:6:1');
  assert.equal(span.painted, undefined);
});

test('hidden and retained previous/next copies cannot own a measured highlight', () => {
  const hidden = node('REV:6:1', true), active = node('REV:6:1');
  applyBookSpeaking(rootFor([hidden, active]), '[data-fbv="1"]', 'REV:6');
  assert.equal(hidden.painted, undefined);
  assert.equal(active.painted, 'REV:6:1');
});

test('a continued verse uses its full reference, just like its head', () => {
  const head = node('REV:6:5'), tail = node('REV:6:5');
  applyBookSpeaking(rootFor([head, tail]), '[data-fbv="5"]', 'REV:6');
  assert.equal(head.painted, 'REV:6:5');
  assert.equal(tail.painted, 'REV:6:5');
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