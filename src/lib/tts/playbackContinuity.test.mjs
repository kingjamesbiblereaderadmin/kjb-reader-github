import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import createVersePause from './createVersePause.js';

const playbackSource = (await readFile(new URL('./createPlaybackAudio.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '').replace('export default function', 'function');
const createPlaybackAudio = new Function('createMpegStream', `${playbackSource}; return createPlaybackAudio;`)(() => null);

const bufferSource = (await readFile(new URL('./createClipBuffer.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '').replace('export default function', 'function');
const hookSource = (await readFile(new URL('../../hooks/useBibleTts.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\n/gm, '').replaceAll('export function', 'function').replace('export default function', 'function');
const pauseSource = createVersePause.toString();
const settle = async () => { for (let i = 0; i < 80; i += 1) await Promise.resolve(); };

function buffers({ timing = () => new Promise(() => {}), trim = () => Promise.resolve({ lead: 0, tail: 0.3 }) } = {}) {
  const revoked = [];
  const createBuffer = new Function('primeClipTrim', 'wordTimingFor', 'fetch', 'URL', `${bufferSource}; return createClipBuffer;`)(
    trim, timing,
    async (url) => ({ ok: true, blob: async () => ({ ref: url, arrayBuffer: async () => new ArrayBuffer(8) }) }),
    { createObjectURL: (blob) => `blob:${blob.ref}`, revokeObjectURL: (url) => revoked.push(url) },
  );
  return { createBuffer, revoked };
}

function harness() {
  const instances = [];
  let gesture = false;
  const previousAudio = globalThis.Audio;
  globalThis.Audio = class {
    constructor() { this.src = ''; this.currentTime = 0; this.duration = 10; this.readyState = 4; this.paused = true; this.volume = 1; instances.push(this); }
    setAttribute() {}
    getAttribute(name) { return name === 'src' ? this.src : null; }
    removeAttribute(name) { if (name === 'src') this.src = ''; }
    load() { this.currentTime = 0; }
    pause() { this.paused = true; }
    play() {
      if (gesture) this.allowed = true;
      if (!this.allowed) return Promise.reject(Object.assign(new Error('Gesture required'), { name: 'NotAllowedError' }));
      this.paused = false;
      this.onplaying?.();
      return Promise.resolve();
    }
  };
  const timers = new Map();
  let timerId = 0;
  const later = (fn, ms) => { const id = ++timerId; timers.set(id, { fn, ms }); return id; };
  const cancel = (id) => timers.delete(id);
  const makePause = new Function('setTimeout', 'clearTimeout', `return (${pauseSource});`)(later, cancel);
  const { createBuffer, revoked } = buffers();
  const slots = [];
  let cursor = 0;
  const state = (initial) => {
    const at = cursor++;
    if (!(at in slots)) slots[at] = typeof initial === 'function' ? initial() : initial;
    return [slots[at], (value) => { slots[at] = typeof value === 'function' ? value(slots[at]) : value; }];
  };
  const ref = (initial) => {
    const at = cursor++;
    if (!(at in slots)) slots[at] = { current: initial };
    return slots[at];
  };
  let ends = 0;
  const environment = {
    useCallback: (fn) => fn, useEffect: () => {}, useMemo: (fn) => fn(), useRef: ref, useState: state,
    DEFAULT_TTS_VOICE: 'voice', normalizeVoice: (value) => value,
    readStored: (_, fallback) => fallback, writeStored: () => {}, TTS_STORAGE: {},
    publishProgress: () => {}, publishWordMark: () => {},
    localAudioUrlFor: async (reference) => `local:${reference}`, cachedUrl: async () => null,
    serverAudioUrlFor: async () => null, directAudioUrlFor: async () => null,
    createClipBuffer: createBuffer, createPlaybackAudio, watchClipEnd: () => () => {}, createVersePause: makePause,
    completedWordsAt: () => null, speakingWordAt: () => -1, pronunciationRevision: () => '',
    localStorage: { getItem: () => null }, document: { hidden: false }, navigator: { onLine: true },
    setTimeout: later, clearTimeout: cancel, setInterval: () => ++timerId, clearInterval: () => {},
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {}, console: { debug: () => {} },
  };
  const hook = new Function(...Object.keys(environment), `${hookSource}; return useBibleTts;`)(...Object.values(environment));
  const props = {
    chapterKey: 'GEN:1', verses: Array.from({ length: 12 }, (_, i) => ({ verse: i + 1, text: `Verse ${i + 1}.` })),
    subscript: '', colophon: '', onChapterEnd: () => { ends += 1; },
  };
  const render = () => { cursor = 0; return hook(props); };
  const fire = (ms) => {
    for (const [id, timer] of [...timers]) if (timer.ms === ms) { timers.delete(id); timer.fn(); }
  };
  return {
    render, instances, revoked, fire, get ends() { return ends; },
    tap(fn) { gesture = true; try { return fn(); } finally { gesture = false; } },
    cleanup() { render().stop(); globalThis.Audio = previousAudio; },
  };
}

test('a downloaded file is ready even when optional timing and analysis never resolve', async () => {
  const { createBuffer, revoked } = buffers({ trim: () => new Promise(() => {}) });
  const buffer = createBuffer(async (clip) => clip.ref);
  const result = await Promise.race([
    buffer.take({ ref: 'GEN:1:1' }, 'voice'),
    new Promise((_, reject) => setTimeout(() => reject(new Error('Metadata blocked playback')), 100)),
  ]);
  assert.equal(result.source, 'blob:GEN:1:1');
  assert.equal(result.audio, undefined);
  result.release();
  assert.deepEqual(revoked, ['blob:GEN:1:1']);
});

test('one tap plays twelve verses in order through one gesture-authorized element', async () => {
  const h = harness();
  try {
    h.tap(() => h.render().start(1));
    await settle();
    assert.equal(h.instances.length, 1);
    const audio = h.instances[0];
    for (let verse = 1; verse <= 12; verse += 1) {
      assert.equal(audio.src, `blob:local:GEN:1:${verse}`);
      assert.equal(h.render().status, 'playing');
      assert.equal(h.render().currentVerse, verse);
      audio.currentTime = audio.duration;
      audio.onended();
      h.fire(350);
      await settle();
      assert.equal(h.instances.length, 1);
    }
    assert.equal(h.ends, 1);
    assert.equal(h.render().status, 'idle');
  } finally { h.cleanup(); }
});

test('manual pause holds the current verse and resume uses the same element', async () => {
  const h = harness();
  try {
    h.tap(() => h.render().start(1));
    await settle();
    const audio = h.instances[0];
    audio.currentTime = 4;
    h.render().pause();
    assert.equal(audio.paused, true);
    assert.equal(h.render().status, 'paused');
    h.tap(() => h.render().resume());
    await settle();
    assert.equal(audio.currentTime, 4);
    assert.equal(audio.paused, false);
    assert.equal(h.instances.length, 1);
    h.render().stop();
    assert.equal(audio.src, '');
    assert.equal(h.render().status, 'idle');
  } finally { h.cleanup(); }
});

test('a cancelled verse fade cannot mute or advance its replacement', async () => {
  const h = harness();
  try {
    h.tap(() => h.render().start(1));
    await settle();
    const audio = h.instances[0];
    audio.currentTime = 9.8;
    audio.ontimeupdate();
    h.tap(() => h.render().start(5));
    await settle();
    for (let i = 0; i < 6; i += 1) h.fire(3);
    h.fire(350);
    await settle();
    assert.equal(audio.src, 'blob:local:GEN:1:5');
    assert.equal(audio.volume, 1);
    assert.equal(h.render().currentVerse, 5);
    assert.equal(h.render().status, 'playing');
  } finally { h.cleanup(); }
});