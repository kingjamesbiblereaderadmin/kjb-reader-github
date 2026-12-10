import { useLayoutEffect } from 'react';
import createVerseBands from '@/components/bible/playback/createVerseBands';

// The class still identifies the spoken item. Verse colour is drawn separately
// from inline/floated text so its edges and rule cannot stop at the drop cap.
export default function useReaderSpeakingHighlight({ chapterKey, isActive, introActive, currentKind, currentVerse, targetsFor }) {
  useLayoutEffect(() => {
    const root = document.querySelector('[data-kjb-reading-chapter]');
    if (!root) return undefined;
    let marked = [], frame = 0;
    const bands = createVerseBands(root, () => !introActive && currentKind === 'verse' ? marked : []);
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
      bands.redraw();
    };
    update();
    const observer = new MutationObserver((records) => {
      if (records.some((record) => !record.target.closest?.('.kjb-verse-playback-layer')
        && [...record.addedNodes, ...record.removedNodes].some((node) => !node.classList?.contains('kjb-verse-playback-layer')))
        && !frame) frame = requestAnimationFrame(update);
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => { observer.disconnect(); cancelAnimationFrame(frame); bands.destroy(); clear(); };
  }, [chapterKey, isActive, introActive, currentKind, currentVerse, targetsFor]);
}