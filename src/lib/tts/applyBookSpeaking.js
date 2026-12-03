import paintDropcapSpeaking from '@/lib/tts/paintDropcapSpeaking';
import bookSpeakingRef from '@/lib/tts/bookSpeakingRef';

// CSS owns the playback colour by full reference. This only measures drop caps
// and retires legacy mutable marks; it never adds playback classes to scripture.
export default function applyBookSpeaking(root, spokenAt, chapterKey) {
  const classes = ['kjb-speaking', 'kjb-fb-speaking', 'kjb-fb-verse-speaking', 'kjb-fb-first-speaking'];
  root.querySelectorAll(classes.map((name) => `.${name}`).join(','))
    .forEach((el) => el.classList.remove(...classes));
  root.querySelectorAll('.kjb-dropcap-playback-layer').forEach((el) => el.remove());
  root.querySelectorAll('[data-kjb-measured-speaking]').forEach((el) => el.removeAttribute('data-kjb-measured-speaking'));
  const ref = bookSpeakingRef(spokenAt, chapterKey);
  if (!ref) return () => {};
  const owners = [...root.querySelectorAll(`[data-fb-clip="${ref}"]`)].filter((el) => {
    if (el.closest('[data-fb-next], [data-fb-previous], [aria-hidden="true"]')) return false;
    return el.parentElement?.closest('[data-fb-clip]')?.dataset.fbClip !== ref;
  });
  const paints = owners.map((owner) => paintDropcapSpeaking(owner, ref));
  return () => paints.forEach((dispose) => dispose());
}