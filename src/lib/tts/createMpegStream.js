import appendStreamClip from '@/lib/tts/appendStreamClip';
import createStreamClip from '@/lib/tts/createStreamClip';

// An open MPEG stream does not end between files. In particular, Android can
// keep its media session alive while the next verse buffers, even when hidden.
export default function createMpegStream(audio) {
  const MediaSource = typeof window !== 'undefined' && window.MediaSource;
  if (!MediaSource?.isTypeSupported?.('audio/mpeg')) return null;
  let session = null;
  let view = null;
  let disabled = false;
  const open = () => {
    if (disabled) return null;
    if (session) return session;
    const media = new MediaSource();
    const state = { media, url: URL.createObjectURL(media), slots: new WeakMap(), tail: Promise.resolve(), end: 0 };
    session = state;
    state.ready = new Promise((resolve, reject) => {
      const closed = () => { media.removeEventListener('sourceopen', ready); reject(new Error('Audio stream closed before opening.')); };
      const ready = () => {
        state.cancelReady = null;
        media.removeEventListener('sourceclose', closed);
        if (session !== state) { resolve(null); return; }
        try {
          state.buffer = media.addSourceBuffer('audio/mpeg');
          state.buffer.mode = 'sequence';
          resolve(state.buffer);
        } catch (error) { reject(error); }
      };
      state.cancelReady = () => {
        media.removeEventListener('sourceopen', ready);
        media.removeEventListener('sourceclose', closed);
        resolve(null);
      };
      media.addEventListener('sourceopen', ready, { once: true });
      media.addEventListener('sourceclose', closed, { once: true });
    });
    state.ready.catch(() => {});
    audio.src = state.url;
    return state;
  };
  const append = (prepared) => {
    const state = open();
    if (!state || !prepared?.bytes) return Promise.resolve(null);
    if (state.slots.has(prepared)) return state.slots.get(prepared);
    const work = state.tail.then(async () => {
      const buffer = await state.ready;
      if (!buffer || session !== state || prepared.cancelled) return null;
      // Bound native media memory too, not just the JavaScript file cache.
      const cutoff = audio.currentTime - 30;
      if (cutoff > 0 && buffer.buffered.length && buffer.buffered.start(0) < cutoff) {
        await appendStreamClip(buffer, null, state.media, () => session === state, cutoff);
        if (session !== state) return null;
      }
      const start = state.end;
      const end = await appendStreamClip(buffer, prepared.bytes, state.media, () => session === state);
      if (end == null) return null;
      if (!(end > start)) throw new Error('The recording added no playable audio.');
      state.end = end;
      // Weak keys also let downloaded files go after the clip cache drops them.
      return { start, end, state };
    });
    state.tail = work.catch(() => {});
    state.slots.set(prepared, work);
    return work;
  };
  const reset = () => {
    view?.dispose();
    view = null;
    if (!session) return;
    const state = session;
    session = null;
    state.cancelReady?.();
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    URL.revokeObjectURL(state.url);
  };
  return {
    open,
    reset,
    prefetch(prepared) {
      if (disabled) return;
      const work = append(prepared);
      const state = session;
      work.catch(() => { if (session === state) disabled = true; });
    },
    async adopt(prepared, valid, continuing = false) {
      if (disabled || !prepared.bytes) { disabled = true; reset(); return null; }
      let slot;
      try { slot = await append(prepared); } catch {
        if (!valid()) return null;
        disabled = true;
        reset();
        return null;
      }
      if (!valid() || !slot || session !== slot.state) return null;
      view?.dispose();
      view = createStreamClip(audio, slot, prepared.source);
      audio.volume = 1;
      const alreadyInside = continuing && audio.currentTime >= slot.start && audio.currentTime < slot.end;
      if (!alreadyInside && Math.abs(audio.currentTime - slot.start) > 0.01) audio.currentTime = slot.start;
      return view;
    },
  };
}