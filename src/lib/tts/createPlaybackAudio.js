import createMpegStream from '@/lib/tts/createMpegStream';

// Keep a real media session open across verse boundaries, not merely the same
// element. Browsers without MPEG streaming retain the ordinary MP3 player.
export default function createPlaybackAudio() {
  const audio = new Audio();
  audio.preload = 'auto';
  audio.setAttribute('playsinline', '');
  const stream = createMpegStream(audio);
  const reset = () => {
    stream?.reset();
    audio.onended = audio.onerror = audio.ontimeupdate = audio.onplaying = audio.onloadedmetadata = null;
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  };
  return {
    audio,
    reset,
    prefetch(prepared) { stream?.prefetch(prepared); },
    async adopt(prepared, valid, continuing = false) {
      const continuous = await stream?.adopt(prepared, valid, continuing);
      if (!valid()) return null;
      if (continuous) return continuous;
      stream?.reset();
      audio.onended = audio.onerror = audio.ontimeupdate = audio.onplaying = audio.onloadedmetadata = null;
      audio.pause();
      audio.volume = 1;
      audio.src = prepared.source;
      return audio;
    },
    unlock() {
      if (stream?.open()) { audio.play().catch(() => {}); return; }
      if (audio.getAttribute('src')) return;
      // Ten milliseconds of silent PCM, played synchronously before any lookup.
      const bytes = new Uint8Array(124);
      const view = new DataView(bytes.buffer);
      const text = (offset, value) => [...value].forEach((c, i) => { bytes[offset + i] = c.charCodeAt(0); });
      text(0, 'RIFF'); view.setUint32(4, 116, true); text(8, 'WAVEfmt ');
      view.setUint32(16, 16, true); view.setUint16(20, 1, true);
      view.setUint16(22, 1, true); view.setUint32(24, 8000, true);
      view.setUint32(28, 8000, true); view.setUint16(32, 1, true);
      view.setUint16(34, 8, true); text(36, 'data'); view.setUint32(40, 80, true);
      bytes.fill(128, 44);
      audio.src = `data:audio/wav;base64,${btoa(String.fromCharCode(...bytes))}`;
      audio.play().catch(() => {});
    },
  };
}