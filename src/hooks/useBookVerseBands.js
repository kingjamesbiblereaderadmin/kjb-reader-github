import { useLayoutEffect } from 'react';
import bookSpeakingRef from '@/lib/tts/bookSpeakingRef';
import createVerseBands from '@/components/bible/playback/createVerseBands';

export default function useBookVerseBands(rootRef, spokenAt, chapterKey) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    const ref = bookSpeakingRef(spokenAt, chapterKey);
    if (!root || !/:\d+$/.test(ref)) return undefined;
    const bands = createVerseBands(root, () => [...root.querySelectorAll(
      `[data-fbv][data-fb-clip="${ref}"], [data-fbv-tail][data-fb-clip="${ref}"]`,
    )].filter((el) => el.closest('.kjb-fb-window') && !el.closest('[data-fb-next], [data-fb-previous], [aria-hidden="true"]')));
    return bands.destroy;
  }, [rootRef, spokenAt, chapterKey]);
}