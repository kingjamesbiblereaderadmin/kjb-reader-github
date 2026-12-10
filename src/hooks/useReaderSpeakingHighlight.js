import { useLayoutEffect } from 'react';

// One lifecycle owns the Read highlight, including rebuilt chapter elements.
// Every verse — the drop-cap verse included — gets the same single block wash
// (.kjb-speaking on the verse body). The drop-cap verse used to be painted
// line by line by a measured SVG layer, which made it look like a stack of
// strips while every other verse was one solid band; the body already paints
// behind the floated capital, so that layer is gone.
export default function useReaderSpeakingHighlight({ chapterKey, isActive, introActive, currentKind, currentVerse, targetsFor }) {
  useLayoutEffect(() => {
    const root = document.querySelector('[data-kjb-reading-chapter]');
    if (!root) return undefined;
    let marked = [], frame = 0;
    const clear = () => {
      marked.forEach((el) => el.classList.remove('kjb-speaking'));
      marked = [];
    };
    root.querySelectorAll('.kjb-speaking').forEach((el) => el.classList.remove('kjb-speaking'));
    const update = () => {
      frame = 0;
      const candidates = !isActive || root.dataset.kjbReadingChapter !== chapterKey ? [] : introActive
        ? [...root.querySelectorAll('.kjb-book-title, .kjb-chapter-heading, .kjb-running-book, .kjb-running-chapter')]
        : targetsFor(currentKind, currentVerse);
      const targets = candidates.filter((el) => !el.closest('.kjb-flipbook') && el.getClientRects().length);
      if (targets.length === marked.length && targets.every((el, i) => el === marked[i] && el.classList.contains('kjb-speaking'))) return;
      clear();
      marked = targets;
      marked.forEach((el) => el.classList.add('kjb-speaking'));
    };
    update();
    const observer = new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(update); });
    observer.observe(root, { childList: true, subtree: true });
    return () => { observer.disconnect(); cancelAnimationFrame(frame); clear(); };
  }, [chapterKey, isActive, introActive, currentKind, currentVerse, targetsFor]);
}