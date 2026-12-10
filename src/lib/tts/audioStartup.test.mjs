import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const offline = await readFile(new URL('./offlineAudio.js', import.meta.url), 'utf8');
const lookupSource = offline.match(/export async function serverAudioUrlFor\(ref\) \{[\s\S]*?\n\}/)[0].replace('export ', '');
function lookup(stored, loadIndex, refresh = () => {}) {
  return new Function('readMeta', 'loadIndex', 'refreshInBackground', 'INDEX_KEY', 'INDEX_REVISION', `${lookupSource}; return serverAudioUrlFor;`)(async () => stored, loadIndex, refresh, 'index', 'current');
}
const promptly = (work) => Promise.race([
  work,
  new Promise((_, reject) => setTimeout(() => reject(new Error('The full library blocked playback')), 100)),
]);

test('first playback falls through to the single-clip lookup while the index is still loading', async () => {
  let downloads = 0;
  const resolve = lookup(null, () => { downloads += 1; return new Promise(() => {}); });
  assert.equal(await promptly(resolve('GEN:1:1')), null);
  assert.equal(downloads, 1);
});

test('an existing index answers immediately while an updated index is still loading', async () => {
  const resolve = lookup({ label: 'older', books: { GEN: { '1:1': 'https://audio.example/one.mp3' } } }, () => new Promise(() => {}));
  assert.equal(await promptly(resolve('GEN:1:1')), 'https://audio.example/one.mp3');
});

test('a current index uses the background version check and preserves note lookups', async () => {
  let refreshed = false;
  const resolve = lookup({ label: 'current', books: { GEN: { '0:book-full': 'https://audio.example/title.mp3' } } }, () => assert.fail('Must not rebuild a current index'), () => { refreshed = true; });
  assert.equal(await resolve('GEN:0:book-full'), 'https://audio.example/title.mp3');
  assert.equal(refreshed, true);
});

const storedRefSource = offline.match(/function storedRef\(ref\) \{[\s\S]*?\n\}/)[0];
const directSource = offline.match(/export async function directAudioUrlFor\(ref\) \{[\s\S]*?\n\}/)[0].replace('export ', '');
function direct(answers) {
  const asked = [];
  const resolve = new Function('clipUrl', 'directUrls', `${storedRefSource}\n${directSource}; return directAudioUrlFor;`)(
    (ref) => { asked.push(ref); return `clip:${ref}`; },
    new Map(),
  );
  globalThis.fetch = async (url) => {
    const ref = String(url).replace('clip:', '');
    const url2 = answers[ref];
    return url2 ? { ok: true, json: async () => ({ url: url2 }) } : { ok: false, json: async () => ({}) };
  };
  return { resolve, asked };
}

test('Jude plays from the code its clips are stored under', async () => {
  const { resolve, asked } = direct({ 'JUD:1:1': 'https://audio.example/jude.mp3' });
  assert.equal(await resolve('JDE:1:1'), 'https://audio.example/jude.mp3');
  assert.deepEqual(asked, ['JDE:1:1', 'JUD:1:1']);
});

test('a book that records under its own code costs only one request', async () => {
  const { resolve, asked } = direct({ 'GEN:1:1': 'https://audio.example/gen.mp3' });
  assert.equal(await resolve('GEN:1:1'), 'https://audio.example/gen.mp3');
  assert.deepEqual(asked, ['GEN:1:1']);
});

const nativeSource = (await readFile(new URL('./localAudio.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '').replaceAll('export ', '');
function nativeLookup(fetch) {
  return new Function('Capacitor', 'fetch', 'window', `${nativeSource}; return localAudioUrlFor;`)(
    { isNativePlatform: () => true, getPlatform: () => 'android' }, fetch, { location: { origin: 'https://reader.example' } },
  );
}

test('a missing bundled title returning HTML does not block the bundled Genesis verses', async () => {
  const resolve = nativeLookup(async (url) => ({ ok: true, headers: new Headers({ 'Content-Type': url.includes('book-full') ? 'text/html' : 'audio/mpeg' }) }));
  assert.equal(await resolve('GEN:0:book-full'), null);
  assert.equal(await resolve('GEN:1:1'), 'https://reader.example/audio/GEN/001_001.mp3');
});

test('a pack that finishes downloading later can be found without reopening the app', async () => {
  let ready = false;
  const resolve = nativeLookup(async () => ({ ok: true, headers: new Headers({ 'Content-Type': ready ? 'audio/mpeg' : 'text/html' }) }));
  assert.equal(await resolve('GEN:1:1'), null);
  ready = true;
  assert.equal(await resolve('GEN:1:1'), 'https://reader.example/audio/GEN/001_001.mp3');
});