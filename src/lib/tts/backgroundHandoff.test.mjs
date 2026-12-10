import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import createStreamClip from './createStreamClip.js';

const source = (await readFile(new URL('./watchClipEnd.js', import.meta.url), 'utf8'))
  .replace('export default function', 'function');
function harness() {
  let finishes = 0;
  const timers = new Map();
  let nextId = 0;
  const watch = new Function('setTimeout', 'clearTimeout', 'requestAnimationFrame', 'cancelAnimationFrame', `${source}; return watchClipEnd;`)(
    (fn) => { const id = ++nextId; timers.set(id, fn); return id; },
    (id) => timers.delete(id), () => 0, () => {},
  );
  const media = new EventTarget();
  Object.assign(media, { currentTime: 0, paused: false, playbackRate: 1 });
  const clip = createStreamClip(media, { start: 0, end: 10 }, 'blob:verse');
  let dispose;
  dispose = watch(clip, 0, () => { finishes += 1; dispose?.(); });
  return { media, clip, dispose, timers, get finishes() { return finishes; } };
}

test('media clock hands off while all background timers and animation frames are suspended', () => {
  const h = harness();
  h.media.currentTime = 10;
  h.media.dispatchEvent(new Event('timeupdate'));
  assert.equal(h.finishes, 1);
  assert.equal(h.timers.size, 0);
  h.clip.dispose();
});

test('waiting at a stream edge hands off without an ended event', () => {
  const h = harness();
  h.media.currentTime = 9.975;
  h.media.dispatchEvent(new Event('waiting'));
  assert.equal(h.finishes, 1);
  h.media.dispatchEvent(new Event('waiting'));
  assert.equal(h.finishes, 1);
  h.clip.dispose();
});

test('mid-verse buffering and a deliberate pause do not finish the verse', () => {
  const h = harness();
  h.media.currentTime = 4;
  h.media.dispatchEvent(new Event('waiting'));
  assert.equal(h.finishes, 0);
  h.media.paused = true;
  h.media.dispatchEvent(new Event('pause'));
  h.media.currentTime = 10;
  h.media.dispatchEvent(new Event('timeupdate'));
  assert.equal(h.finishes, 0);
  assert.equal(h.timers.size, 0);
  h.dispose();
  h.clip.dispose();
});