// Phones grant playback to a media element, not to every future Audio().
// Unlock once in the listener's tap and reuse this element for the whole run.
export default function createPlaybackAudio() {
  const audio = new Audio();
  audio.preload = 'auto';
  audio.setAttribute('playsinline', '');
  return {
    audio,
    unlock() {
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