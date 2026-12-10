import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import appendStreamClip from './appendStreamClip.js';
import createStreamClip from './createStreamClip.js';

const source = (await readFile(new URL('./createMpegStream.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '').replace('export default function', 'function');
const settle = async () => { for (let i = 0; i < 40; i += 1) await Promise.resolve(); };
function harness() {
  const sources = new Map();
  let revoked = 0;
  class SourceBuffer extends EventTarget {
    start = 0; end = 0; appends = 0; removals = 0;
    get buffered() { return { length: this.end > this.start ? 1 : 0, start: () => this.start, end: () => this.end }; }
    appendBuffer(bytes) {
      this.appends += 1;
      this.end += bytes.byteLength / 10;
      queueMicrotask(() => this.dispatchEvent(new Event('updateend')));
    }
    remove(_start, end) {
      this.removals += 1;
      this.start = end;
      queueMicrotask(() => this.dispatchEvent(new Event('updateend')));
    }
  }
  class MediaSource extends EventTarget {
    static isTypeSupported(type) { return type === 'audio/mpeg'; }
    readyState = 'closed';
    buffer = new SourceBuffer();
    addSourceBuffer() { return this.buffer; }
    open() { this.readyState = 'open'; this.dispatchEvent(new Event('sourceopen')); }
    close() { this.readyState = 'closed'; this.dispatchEvent(new Event('sourceclose')); }
  }
  class Audio extends EventTarget {
    _src = ''; currentTime = 0; volume = 1; playbackRate = 1; readyState = 4; paused = true;
    pauses = 0; changes = 0; allowedSource = null;
    set src(value) {
      this._src = value;
      this.changes += 1;
      queueMicrotask(() => sources.get(value)?.open());
    }
    get src() { return this._src; }
    // Model a mobile permission scoped to an active resource, not to Audio().
    authorize() { this.allowedSource = this.src; }
    play() {
      if (this.src !== this.allowedSource) return Promise.reject(Object.assign(new Error('New gesture required'), { name: 'NotAllowedError' }));
      this.paused = false;
      return Promise.resolve();
    }
    pause() { this.pauses += 1; this.paused = true; }
    removeAttribute() { sources.get(this.src)?.close(); this._src = ''; }
    load() { this.currentTime = 0; }
  }
  const create = new Function('appendStreamClip', 'createStreamClip', 'window', 'URL', `${source}; return createMpegStream;`)(
    appendStreamClip, createStreamClip, { MediaSource }, {
      createObjectURL: (media) => { const url = `blob:stream-${sources.size}`; sources.set(url, media); return url; },
      revokeObjectURL: () => { revoked += 1; },
    },
  );
  const audio = new Audio();
  const stream = create(audio);
  stream.open();
  audio.authorize();
  const file = (number) => ({ source: `blob:verse-${number}`, bytes: new ArrayBuffer(100) });
  return { audio, stream, file, get media() { return sources.values().next().value; }, get revoked() { return revoked; } };
}

test('twelve verse handoffs never pause or replace the active media resource', async () => {
  const h = harness();
  let prepared = h.file(1);
  for (let number = 1; number <= 12; number += 1) {
    const clip = await h.stream.adopt(prepared, () => true);
    assert.equal(clip.continuous, true);
    assert.equal(clip.currentTime, 0);
    assert.equal(clip.duration, 10);
    await clip.play();
    const next = h.file(number + 1);
    if (number < 12) { h.stream.prefetch(next); await settle(); }
    h.audio.currentTime = (number - 1) * 10 + 9.95;
    assert.ok(Math.abs(clip.currentTime - 9.95) < 0.001);
    assert.equal(h.audio.pauses, 0);
    assert.equal(h.audio.changes, 1);
    prepared = next;
  }
  assert.equal(h.media.buffer.appends, 12);
  assert.ok(h.media.buffer.removals > 0, 'old media is removed during a long reading');
  h.stream.reset();
  assert.equal(h.audio.paused, true);
  assert.equal(h.audio.src, '');
  assert.equal(h.revoked, 1);
});

test('manual pause and speed preserve the verse-local clock and same source', async () => {
  const h = harness();
  const first = await h.stream.adopt(h.file(1), () => true);
  await first.play();
  const second = h.file(2);
  h.stream.prefetch(second);
  await settle();
  const clip = await h.stream.adopt(second, () => true);
  clip.currentTime = 4;
  clip.playbackRate = 1.5;
  clip.pause();
  assert.equal(h.audio.paused, true);
  assert.equal(h.audio.currentTime, 14);
  await clip.play();
  assert.equal(clip.currentTime, 4);
  assert.equal(h.audio.playbackRate, 1.5);
  assert.equal(h.audio.changes, 1);
  h.stream.reset();
});

test('replaced verses stop receiving media events and stale work cannot select', async () => {
  const h = harness();
  const first = await h.stream.adopt(h.file(1), () => true);
  let firstUpdates = 0;
  let nextUpdates = 0;
  first.ontimeupdate = () => { firstUpdates += 1; };
  const second = await h.stream.adopt(h.file(2), () => true);
  second.ontimeupdate = () => { nextUpdates += 1; };
  h.audio.dispatchEvent(new Event('timeupdate'));
  assert.equal(firstUpdates, 0);
  assert.equal(nextUpdates, 1);
  const before = h.audio.currentTime;
  assert.equal(await h.stream.adopt(h.file(3), () => false), null);
  assert.equal(h.audio.currentTime, before);
  h.stream.reset();
});

test('a delayed natural handoff does not replay words already heard', async () => {
  const h = harness();
  const first = await h.stream.adopt(h.file(1), () => true);
  await first.play();
  const next = h.file(2);
  h.stream.prefetch(next);
  await settle();
  h.audio.currentTime = 10.8;
  const second = await h.stream.adopt(next, () => true, true);
  assert.ok(Math.abs(second.currentTime - 0.8) < 0.001);
  assert.equal(h.audio.pauses, 0);
  h.stream.reset();
});

test('ordinary stop does not disable the stream for the next listening session', async () => {
  const h = harness();
  await h.stream.adopt(h.file(1), () => true);
  h.stream.prefetch(h.file(2));
  h.stream.reset();
  await settle();
  h.stream.open();
  h.audio.authorize();
  assert.equal((await h.stream.adopt(h.file(3), () => true)).continuous, true);
  h.stream.reset();
});