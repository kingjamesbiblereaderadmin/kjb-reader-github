import verseWords from '@/lib/tts/verseWords';

// Two printed pieces of a hyphenated word still occupy ONE recorded word index.
export function joinFragmentWords(groups) {
  const total = groups.reduce((sum, group) => sum + group.length, 0) || 1;
  const words = [];
  let offset = 0;
  groups.forEach((group, groupIndex) => {
    const previous = groups[groupIndex - 1];
    const joins = previous?.hyphenEnd && group.verse != null && group.verse === previous.verse;
    group.words.forEach((word, index) => {
      const next = { ...word, ranges: [...word.ranges], index: words.length,
        start: (offset + word.start * group.length) / total,
        end: (offset + word.end * group.length) / total };
      if (joins && !index && words.length) {
        const first = words[words.length - 1];
        first.ranges.push(...next.ranges);
        first.end = next.end;
      } else words.push(next);
    });
    offset += group.length;
  });
  return words;
}

export default function bookFragmentWords(elements) {
  return joinFragmentWords(elements.map((element) => ({
    words: verseWords(element),
    length: ((element.querySelector('.kjb-verse-text') || element).textContent || '').replace(/[\u00ad\u200b\u00b6]/g, '').length,
    verse: element.getAttribute('data-fbv') ?? element.getAttribute('data-fbv-tail'),
    hyphenEnd: !!element.querySelector('.kjb-fb-break-mark'),
  })));
}