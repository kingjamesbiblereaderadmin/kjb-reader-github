// The word being spoken, shaded by measured rectangles laid over the page so the
// reader's own markup is never wrapped or replaced.
import bookFragmentWords from '@/lib/tts/bookFragmentWords';
import { clearRangeHighlight, paintRangeHighlight } from '@/lib/tts/rangeHighlightOverlay';

export function clearWordHighlight() {
  clearRangeHighlight();
}

export function paintWordHighlight(groups, index) {
  clearWordHighlight();
  if (index == null || index < 0) return;
  const ranges = [];
  for (const group of groups) {
    const words = bookFragmentWords(group.filter((element) => element?.isConnected));
    for (const range of words[index]?.ranges || []) {
      if (range.startContainer.isConnected && range.endContainer.isConnected) ranges.push(range);
    }
  }
  paintRangeHighlight(ranges);
}

// A clip with no measured timings (a recording made before it was aligned, or
// one whose alignment failed) still steps word by word: the printed words are
// spread across the clip's own progress, which is what the reader did before
// any recording was aligned. It is an estimate, so it is only used when no
// measured clock exists — never in place of one.
export function paintWordHighlightByProgress(groups, fraction) {
  if (!(fraction > 0)) { clearWordHighlight(); return; }
  let total = 0;
  for (const group of groups) total += bookFragmentWords(group.filter((element) => element?.isConnected)).length;
  if (!total) { clearWordHighlight(); return; }
  paintWordHighlight(groups, Math.min(total - 1, Math.floor(fraction * total)));
}