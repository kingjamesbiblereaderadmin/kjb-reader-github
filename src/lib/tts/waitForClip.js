// A downloaded MP3 is not necessarily decoded and ready in its media element.
//
// The wait used to end after 20 seconds unless the element reached
// canplaythrough — the state that says it has buffered ENOUGH TO PLAY THE WHOLE
// CLIP. A clip that is still downloading (a large verse, a slow connection, a
// release-hosted file) reached "enough to start" but not "enough to finish", so
// the wait gave up and the player treated the verse as unplayable: that is what
// stopped the reading after a few verses. Starting needs only the first frames,
// so a clip that can start is handed over at once; only an element that makes no
// progress at all is treated as failed.
export default function waitForClip(entry) {
  const audio = entry.audio;
  if (audio.readyState >= 2) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let timeout;
    const finish = (error) => {
      clearTimeout(timeout);
      audio.removeEventListener('canplay', ready);
      audio.removeEventListener('canplaythrough', ready);
      audio.removeEventListener('loadeddata', ready);
      audio.removeEventListener('error', failed);
      entry.cancelReady = null;
      if (error) reject(error); else resolve();
    };
    const ready = () => finish();
    const failed = () => finish(new Error('Audio could not be loaded.'));
    entry.cancelReady = () => finish();
    audio.addEventListener('canplay', ready, { once: true });
    audio.addEventListener('canplaythrough', ready, { once: true });
    // readyState 2 (HAVE_CURRENT_DATA): the clip can start, the rest streams in.
    audio.addEventListener('loadeddata', ready, { once: true });
    audio.addEventListener('error', failed, { once: true });
    // Ceiling for an element that never becomes playable at all (a dead link, a
    // refused request). The player retries the verse when this fires.
    timeout = setTimeout(failed, 45000);
    if (entry.cancelled || audio.readyState >= 2) ready();
  });
}