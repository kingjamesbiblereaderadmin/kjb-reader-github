// timeupdate may arrive only four times a second. Schedule the handoff on the
// media clock instead, preserving the small natural pause retained by clipTrim.
export default function watchClipEnd(audio, tail, finish, report = () => {}) {
  let timer = 0;
  let frame = 0;
  let disposed = false;
  const tick = () => {
    if (disposed || audio.paused) return;
    report();
    if (!disposed) frame = requestAnimationFrame(tick);
  };
  const cancel = () => { clearTimeout(timer); cancelAnimationFrame(frame); };
  const arm = (event) => {
    cancel();
    if (disposed || audio.paused || !Number.isFinite(audio.duration)) return;
    frame = requestAnimationFrame(tick);
    const left = audio.duration - tail - audio.currentTime;
    const tolerance = event?.type === 'waiting' ? 0.05 : 0.015;
    if (left <= tolerance) { finish(); return; }
    timer = setTimeout(arm, Math.max(15, left * 1000 / audio.playbackRate));
  };
  // Media events keep handoffs moving when a hidden page's timers or animation
  // frames are throttled. An open stream waits at its buffer edge, not `ended`.
  const events = ['playing', 'seeked', 'ratechange', 'durationchange', 'timeupdate', 'waiting'];
  events.forEach((event) => audio.addEventListener(event, arm));
  audio.addEventListener('pause', cancel);
  arm();
  return () => {
    disposed = true;
    cancel();
    events.forEach((event) => audio.removeEventListener(event, arm));
    audio.removeEventListener('pause', cancel);
  };
}