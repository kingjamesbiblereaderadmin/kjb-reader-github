import { primeClipTrim } from '@/lib/tts/clipTrim';
import { wordTimingFor } from '@/lib/tts/timingCache';

// Buffer files, not media elements. A new Audio() for every prefetched verse
// exhausts phone media resources and loses the listener's autoplay permission.
export default function createClipBuffer(resolveUrl) {
  const entries = new Map();
  // Clips the player is waiting on. Eviction must never touch one of these.
  const pinned = new Set();
  const keyFor = (clip, voice) => `${voice}|${clip.ref || clip.text}`;
  const prepare = (clip, voice) => {
    const key = keyFor(clip, voice);
    if (entries.has(key)) return entries.get(key).promise;
    const entry = { source: '', objectUrl: '', cancelled: false, trim: null, wordClock: null };
    entry.release = () => {
      entry.cancelled = true;
      entry.controller?.abort();
      if (entry.objectUrl) URL.revokeObjectURL(entry.objectUrl);
      entry.objectUrl = '';
    };
    entry.promise = (async () => {
      entry.url = await resolveUrl(clip, voice);
      if (entry.cancelled) return null;
      let bytes;
      let source = entry.url;
      // Downloaded books already supply an in-memory file. Other sources must
      // be fetched now, not when the previous clip's ended event fires.
      if (!source.startsWith('blob:')) {
        entry.controller = new AbortController();
        const timeout = setTimeout(() => entry.controller.abort(), 20000);
        try {
          const response = await fetch(source, { signal: entry.controller.signal });
          if (!response.ok) throw new Error('Audio download failed.');
          const blob = await response.blob();
          if (entry.cancelled) return null;
          bytes = await blob.arrayBuffer();
          source = entry.objectUrl = URL.createObjectURL(blob);
        } catch (error) {
          if (entry.cancelled) return null;
          // Preserve playback for hosts that allow media but not fetch/CORS.
          // These still receive the ordinary audio-element preload.
        } finally {
          clearTimeout(timeout);
        }
      } else {
        bytes = await fetch(source).then((response) => response.arrayBuffer());
      }
      if (entry.cancelled) return null;
      entry.source = source;
      // Keep the downloaded bytes for the continuous stream. Appending the next
      // MP3 while this one plays avoids ending the phone's playback session.
      entry.bytes = bytes;
      // Timing and silence analysis improve following and trimming, but neither
      // is required to hear a downloaded file. A slow timing lookup must never
      // hold local/offline audio behind a network request.
      primeClipTrim(entry.url, bytes?.slice(0)).then((trim) => {
        if (!entry.cancelled) entry.trim = trim;
      });
      wordTimingFor(clip, voice, entry.url, bytes).then((clock) => {
        if (!entry.cancelled) entry.wordClock = clock;
      }).catch(() => {});
      return entry;
    })().catch((error) => {
      if (entries.get(key) === entry) entries.delete(key);
      entry.release();
      throw error;
    });
    entries.set(key, entry);
    // A later prefetch used to be able to release the clip being handed over,
    // which left the player waiting on a clip that no longer existed. The cap
    // has to be wider than the look-ahead, or the verses fetched for the reader
    // would be thrown away before their turn came.
    // Must stay wider than the player's look-ahead (8 verses), or the clip it
    // just fetched for the next verse is evicted before its turn comes and
    // fetched all over again at the moment it is needed.
    while (entries.size > 12) {
      const oldest = [...entries.keys()].find((k) => !pinned.has(k));
      if (oldest == null) break;
      entries.get(oldest).release();
      entries.delete(oldest);
    }
    return entry.promise;
  };
  return {
    prepare,
    async take(clip, voice) {
      const key = keyFor(clip, voice);
      pinned.add(key);
      try {
        const promise = prepare(clip, voice);
        const prepared = await promise;
        if (entries.get(key)?.promise === promise) entries.delete(key);
        return prepared;
      } finally {
        pinned.delete(key);
      }
    },
    clear() {
      pinned.clear();
      entries.forEach((entry) => entry.release());
      entries.clear();
    },
  };
}