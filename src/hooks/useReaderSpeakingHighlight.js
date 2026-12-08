import { useLayoutEffect } from 'react';
import paintDropcapSpeaking from '@/lib/tts/paintDropcapSpeaking';

// One lifecycle owns the Read highlight, including rebuilt chapter elements.
export default function useReaderSpeakingHighlight({ chapterKey, isActive, introActive, currentKind, currentVerse, targetsFor }) {
  useLayoutEffect(() => {
    const root = document.querySelector('[data-kjb-reading-chapter]');
    if (!root) return undefined;
    let marked = [], paints = [], frame = 0;
    const clear = () => {
      paints.forEach((dispose) => dispose());
      marked.forEach((el) => el.classList.remove('kjb-speaking'));
      paints = []; marked = [];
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
      paints = marked.map((el) => paintDropcapSpeaking(el));
    };
    update();
    const observer = new MutationObserver(() => { if (!frame) frame = requestAnimationFrame(update); });
    observer.observe(root, { childList: true, subtree: true });
    return () => { observer.disconnect(); cancelAnimationFrame(frame); clear(); };
  }, [chapterKey, isActive, introActive, currentKind, currentVerse, targetsFor]);
}