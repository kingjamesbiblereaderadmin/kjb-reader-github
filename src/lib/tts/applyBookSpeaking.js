import bookSpeakingRef from '@/lib/tts/bookSpeakingRef';

// Book view paints through ONE stylesheet rule keyed on the full reference.
// This only retires anything a previous render left behind: playback classes
// and measured drop-cap layers never belong in paginated scripture.
export default function applyBookSpeaking(root) {
  const classes = ['kjb-speaking', 'kjb-fb-speaking', 'kjb-fb-verse-speaking', 'kjb-fb-first-speaking'];
  root.querySelectorAll(classes.map((name) => `.${name}`).join(','))
    .forEach((el) => el.classList.remove(...classes));
  root.querySelectorAll('.kjb-dropcap-playback-layer').forEach((el) => el.remove());
  root.querySelectorAll('[data-kjb-measured-speaking]')
    .forEach((el) => el.removeAttribute('data-kjb-measured-speaking'));
  return () => {};
}