// SourceBuffer permits one mutation at a time. Resolve only after updateend,
// when the browser has measured the appended MP3's real timeline boundaries.
export default function appendStreamClip(buffer, bytes, mediaSource, isCurrent, removeBefore = 0) {
  return new Promise((resolve, reject) => {
    const clean = () => {
      buffer.removeEventListener('updateend', done);
      buffer.removeEventListener('error', failed);
      buffer.removeEventListener('abort', failed);
      mediaSource.removeEventListener('sourceclose', failed);
    };
    const done = () => {
      clean();
      if (!isCurrent()) { resolve(null); return; }
      resolve(buffer.buffered.length ? buffer.buffered.end(buffer.buffered.length - 1) : null);
    };
    const failed = () => { clean(); reject(new Error('The continuous audio stream closed.')); };
    buffer.addEventListener('updateend', done, { once: true });
    buffer.addEventListener('error', failed, { once: true });
    buffer.addEventListener('abort', failed, { once: true });
    mediaSource.addEventListener('sourceclose', failed, { once: true });
    try {
      if (removeBefore > 0) buffer.remove(0, removeBefore);
      else buffer.appendBuffer(bytes);
    } catch (error) { clean(); reject(error); }
  });
}