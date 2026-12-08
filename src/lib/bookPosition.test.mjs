import assert from 'node:assert/strict';
import test from 'node:test';
import { BOOK_POSITION_KEY, bookRequestKey, loadBookPosition, matchesBookPosition, resolveBookPage, saveBookPosition } from './bookPosition.js';

const data = new Map();
globalThis.localStorage = {
  getItem: (key) => data.get(key) ?? null,
  setItem: (key, value) => data.set(key, value),
};
globalThis.window = { location: { search: '?book=PSA&chapter=45&font=hyperlegible' } };
const bookmark = (extra = {}) => ({
  abbr: 'PSA', chapter: 45, page: 4, step: 1, offset: 0, layout: 'original',
  anchor: { verse: 8, progress: 0.57 }, request: bookRequestKey(), ...extra,
});
const options = (extra = {}) => ({
  layout: 'original', count: 12, step: 1, offset: 0, minimum: 0,
  pageOf: () => { throw new Error('Unchanged layout must use the exact page'); }, ...extra,
});

test('Reopen the exact phone page, not the first page of its split verse', () => {
  assert.equal(resolveBookPage(bookmark(), options()), 4);
});
test('Chapter-loading saves cannot erase the independent book bookmark', () => {
  const saved = bookmark();
  saveBookPosition(saved);
  localStorage.setItem('kjb-position', JSON.stringify({ abbr: 'PSA', chapter: 45, verse: null }));
  assert.deepEqual(loadBookPosition('PSA', 45), saved);
  assert.equal(JSON.parse(localStorage.getItem('kjb-position')).verse, null);
});
test('Saving the book page does not overwrite a searched verse range', () => {
  const range = JSON.stringify({ abbr: 'PSA', chapter: 45, verse: 5, verseEnd: 9 });
  localStorage.setItem('kjb-position', range);
  saveBookPosition(bookmark({ page: 5 }));
  assert.equal(localStorage.getItem('kjb-position'), range);
  assert.equal(JSON.parse(localStorage.getItem(BOOK_POSITION_KEY)).page, 5);
});
test('A resized layout uses the saved verse-tail progress', () => {
  let called;
  const page = resolveBookPage(bookmark(), options({ layout: 'resized', pageOf: (...args) => { called = args; return 6; } }));
  assert.equal(page, 6);
  assert.deepEqual(called, ['[data-fbv="8"], [data-fbv-tail="8"]', 0.57]);
});
test('Changing phone to facing pages aligns the same text to the spread', () => {
  assert.equal(resolveBookPage(bookmark(), options({ layout: 'wide', step: 2, pageOf: () => 7 })), 6);
});
test('Facing pages retain an odd page offset after crossing chapters', () => {
  const saved = bookmark({ page: 5, step: 2, offset: 1 });
  assert.equal(resolveBookPage(saved, options({ step: 2, offset: 1 })), 5);
});
test('Book contents reopen on their saved page without a verse anchor', () => {
  assert.equal(resolveBookPage(bookmark({ chapter: 0, page: 3, anchor: null }), options()), 3);
});
test('A fresh reference or another chapter is not hijacked by resume', () => {
  const saved = bookmark();
  assert.equal(matchesBookPosition(saved, 'PSA', 46), false);
  assert.equal(matchesBookPosition(saved, 'GEN', 45), false);
  assert.equal(matchesBookPosition(saved, 'PSA', 45, new URLSearchParams('book=PSA&chapter=45&verse=16')), false);
});
test('Bare Read entry and a font-only URL change still resume', () => {
  const saved = bookmark();
  assert.equal(matchesBookPosition(saved, 'PSA', 45, new URLSearchParams()), true);
  assert.equal(matchesBookPosition(saved, 'PSA', 45, new URLSearchParams('book=PSA&chapter=45&font=dyslexic')), true);
});
test('The same search resumes, a new search does not', () => {
  const params = new URLSearchParams('book=PSA&chapter=45&verse=5&from=search&q=king');
  const saved = bookmark({ request: bookRequestKey(params) });
  assert.equal(matchesBookPosition(saved, 'PSA', 45, params), true);
  params.set('q', 'queen');
  assert.equal(matchesBookPosition(saved, 'PSA', 45, params), false);
});
test('Changed pagination clamps to the last real page', () => {
  assert.equal(resolveBookPage(bookmark({ page: 30 }), options({ count: 6 })), 5);
  assert.equal(resolveBookPage(bookmark({ page: 30, step: 2 }), options({ count: 5, step: 2 })), 4);
});
test('Missing fragments fall back to a valid sheet, never a blank page', () => {
  assert.equal(resolveBookPage(bookmark(), options({ layout: 'changed', count: 3, pageOf: () => null })), 2);
});
test('Malformed and old bookmarks are ignored', () => {
  localStorage.setItem(BOOK_POSITION_KEY, '{broken');
  assert.equal(loadBookPosition('PSA', 45), null);
  localStorage.setItem(BOOK_POSITION_KEY, JSON.stringify({ abbr: 'PSA', chapter: 45, verse: 8 }));
  assert.equal(loadBookPosition('PSA', 45), null);
});