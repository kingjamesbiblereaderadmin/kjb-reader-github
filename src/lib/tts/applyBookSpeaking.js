import paintDropcapSpeaking from '@/lib/tts/paintDropcapSpeaking';

// Clear every copy first, especially retained previous/next-chapter pages.
// Only visible, current-chapter content may acquire a new playback mark.
export default function applyBookSpeaking(root, spokenAt, chapterKey) {
  const classes = ['kjb-fb-speaking', 'kjb-fb-verse-speaking', 'kjb-fb-first-speaking'];
  root.querySelectorAll(classes.map((name) => `.${name}`).join(','))
    .forEach((el) => el.classList.remove(...classes));
  if (!spokenAt) return () => {};
  const verse = /^\[data-fbv="\d+"\]$/.test(spokenAt);
  const selector = spokenAt === 'intro' ? '[data-fb-sec="head"], .kjb-fb-titlewrap'
    : spokenAt === 'end' ? '.kjb-fb-endmark'
      : verse ? `${spokenAt}, ${spokenAt.replace('data-fbv=', 'data-fbv-tail=')}` : spokenAt;
  const owners = new Set();
  for (const el of root.querySelectorAll(selector)) {
    if (el.closest('[data-fb-next], [data-fb-previous], [aria-hidden="true"]')) continue;
    const passage = el.closest('[data-fb-current]');
    if (passage && passage.dataset.fbCurrent !== chapterKey) continue;
    const paragraph = verse ? el.closest('.kjb-fb-verse') : null;
    const numbers = paragraph && new Set([...paragraph.querySelectorAll('[data-fbv], [data-fbv-tail]')]
      .map((span) => span.dataset.fbv ?? span.dataset.fbvTail));
    const owner = numbers?.size === 1 ? paragraph : el;
    owner.classList.add('kjb-fb-speaking');
    if (owner === paragraph) owner.classList.add('kjb-fb-verse-speaking');
    owners.add(owner);
  }
  const paints = [...owners].map(paintDropcapSpeaking);
  return () => {
    paints.forEach((dispose) => dispose());
    owners.forEach((el) => el.classList.remove(...classes));
  };
}