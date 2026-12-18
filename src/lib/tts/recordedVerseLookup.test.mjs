import assert from 'node:assert/strict';
import test from 'node:test';
import { verseAudioRef, lookupRecordedVerse, findVerseMatches } from './recordedVerseLookup.js';
const buildUrl = ref => '/functions/audioClip?ref=' + encodeURIComponent(ref);
const response = (status, payload) => ({ status, ok: status >= 200 && status < 300, json: async () => payload });
test('stored recording uses only audioClip GET', async () => {
  const calls = [];
  const result = await lookupRecordedVerse(verseAudioRef('PSA', 3, 4), {
    buildUrl, fetcher: async (url, options) => {
      calls.push([url, options.method, options.cache]);
      return response(200, { url: 'https://example.com/verse.mp3', ref: 'PSA:3:4:p10' });
    }
  });
  assert.equal(result.ref, 'PSA:3:4:p10');
  assert.deepEqual(calls, [['/functions/audioClip?ref=PSA%3A3%3A4', 'GET', 'no-store']]);
});
test('missing recording stays missing; no synthesis fallback', async () => {
  let count = 0;
  assert.equal(await lookupRecordedVerse('GEN:18:3', { buildUrl, fetcher: async url => {
    assert.ok(url.startsWith('/functions/audioClip?'));
    count++; return response(404, {});
  } }), null);
  assert.equal(count, 1);
  await assert.rejects(lookupRecordedVerse('GEN:0:1', { buildUrl }), /Invalid verse/);
});
test('Jude alias works; unrelated or unsafe URLs are rejected', async () => {
  let count = 0;
  const result = await lookupRecordedVerse('JDE:1:3', { buildUrl, fetcher: async () =>
    ++count === 1 ? response(404, {}) : response(200, { url: 'https://example.com/jude.mp3', ref: 'JUD:1:3:p12' }) });
  assert.equal(result.ref, 'JUD:1:3:p12');
  assert.equal(count, 2);
  await assert.rejects(lookupRecordedVerse('GEN:1:1', { buildUrl, fetcher: async () =>
    response(200, { url: 'https://example.com/wrong.mp3', ref: 'GEN:1:2' }) }), /different verse/);
  await assert.rejects(lookupRecordedVerse('GEN:1:1', { buildUrl, fetcher: async () =>
    response(200, { url: 'javascript:alert(1)', ref: 'GEN:1:1' }) }), /Invalid recording URL/);
});
test('HTTP error does not silently turn into missing audio', async () => {
  await assert.rejects(lookupRecordedVerse('GEN:1:1', { buildUrl, fetcher: async () => response(500, {}) }), /HTTP 500/);
});
test('whole-word search counts repeated words, excludes suffixes and respects overrides', () => {
  const books = [{ abbr: 'GEN', apiName: 'Genesis', shortName: 'Genesis' }, { abbr: 'PSA', apiName: 'Psalms', shortName: 'Psalms' }];
  const bible = { Genesis: { 1: [{ verse: 1, text: '[Favour], favour.' }, { verse: 2, text: 'favoured favourable' }] },
    Psalms: { 3: [{ verse: 1, text: 'Favour.' }, { verse: 2, text: 'Selah.' }] } };
  assert.deepEqual(findVerseMatches(books, bible, 'favour').map(r => [r.ref, r.count]), [['GEN:1:1', 2], ['PSA:3:1', 1]]);
  assert.deepEqual(findVerseMatches(books, bible, 'selah').map(r => r.ref), ['PSA:3:2']);
  assert.deepEqual(findVerseMatches(books, bible, 'favour', (name, chapter) => name === 'Genesis' && chapter === 1
    ? [{ verse: 1, text: 'No word here.' }] : undefined).map(r => r.ref), ['PSA:3:1']);
});
