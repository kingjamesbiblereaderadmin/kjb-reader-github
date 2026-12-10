// Expose a verse-local clock over a continuous media stream. Changing the verse
// never replaces the real element's source or relinquishes its media session.
export default function createStreamClip(audio, slot, source) {
  const events = new EventTarget();
  const handlers = {};
  const relays = new Map();
  const emit = (type) => {
    handlers[type]?.();
    events.dispatchEvent(new Event(type));
  };
  const view = {
    continuous: true,
    src: source,
    get currentTime() { return Math.max(0, Math.min(slot.end - slot.start, audio.currentTime - slot.start)); },
    set currentTime(value) { audio.currentTime = slot.start + Math.max(0, Math.min(slot.end - slot.start, value)); },
    get duration() { return slot.end - slot.start; },
    get paused() { return audio.paused; },
    get readyState() { return audio.readyState; },
    get error() { return audio.error; },
    get volume() { return audio.volume; },
    set volume(value) { audio.volume = value; },
    get playbackRate() { return audio.playbackRate; },
    set playbackRate(value) { audio.playbackRate = value; },
    pause() { audio.pause(); },
    async play() { await audio.play(); emit('playing'); },
    addEventListener: (...args) => events.addEventListener(...args),
    removeEventListener: (...args) => events.removeEventListener(...args),
    dispose() { relays.forEach((relay, type) => audio.removeEventListener(type, relay)); },
  };
  if (typeof audio.setSinkId === 'function') view.setSinkId = (id) => audio.setSinkId(id);
  ['playing', 'pause', 'timeupdate', 'waiting', 'ended', 'error', 'loadedmetadata', 'seeked', 'ratechange', 'durationchange'].forEach((type) => {
    const relay = () => emit(type);
    relays.set(type, relay);
    audio.addEventListener(type, relay);
    Object.defineProperty(view, `on${type}`, { get: () => handlers[type], set: (fn) => { handlers[type] = fn; } });
  });
  return view;
}