// Column cuts honour the same discretionary hyphens as ordinary line breaks.
// Offsets refer to the untouched text, including invisible soft hyphens.
export default function bookBreakPoints(element) {
  const text = element.textContent || '';
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const ends = [];
  let offset = 0, node, hasSpoken = false;
  while ((node = walker.nextNode())) {
    const value = node.nodeValue || '';
    if (!node.parentElement?.closest('sup, .pilcrow, .kjb-fb-dropcap, .kjb-fb-dropcap-num')) {
      const firstLetter = value.search(/[A-Za-z]/);
      for (const match of value.matchAll(/\u00ad|\s+|$/g)) {
        const localEnd = match.index + match[0].length;
        const end = offset + localEnd;
        if (!end || (!hasSpoken && (firstLetter < 0 || firstLetter >= localEnd))) continue;
        if (match[0] === '\u00ad') {
          // A page cut may fall wherever a line may: any injected point with a
          // letter on both sides. markBookHyphen paints the dash.
          const left = (text.slice(0, end - 1).match(/[A-Za-z\u00ad]+$/)?.[0] || '').replace(/\u00ad/g, '');
          const right = (text.slice(end).match(/^[A-Za-z\u00ad]+/)?.[0] || '').replace(/\u00ad/g, '');
          // A page boundary must never strand a single letter or a one-letter
          // fragment of a word. Keep at least two actual letters on each side
          // of every discretionary hyphen, even when narrow-line justification
          // has additional emergency break points available.
          if (!node.parentElement?.closest('.kjb-verse-text')
              || left.length < 2 || right.length < 2) continue;
        } else if (!match[0] && end < text.length && !/\s/.test(text[end])) {
          // An italic or drop-cap text-node boundary is not a word boundary.
          continue;
        }
        if (ends[ends.length - 1] !== end) ends.push(end);
      }
      hasSpoken ||= firstLetter >= 0;
    }
    offset += value.length;
  }
  return ends;
}