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
          // Never leave a one-letter fragment, including after an earlier cut —
          // except for a THREE-letter word, which is the same exception a line
          // takes (see wordPoints in softHyphens): it has no 2/2 split, so
          // demanding two letters on each side made the whole word drop to the
          // next page and left the foot of this one short and stretched. It may
          // now break 1/2 or 2/1 at a page cut, and markBookHyphen paints the
          // dash, so the page fills exactly as a line does.
          const left = text.slice(0, end - 1).match(/[A-Za-z\u00ad]+$/)?.[0] || '';
          const right = text.slice(end).match(/^[A-Za-z\u00ad]+/)?.[0] || '';
          const lw = left.replace(/\u00ad/g, '').length;
          const rw = right.replace(/\u00ad/g, '').length;
          const threeLetter = lw >= 1 && rw >= 1 && lw + rw === 3;
          if (!node.parentElement?.closest('.kjb-verse-text')
              || (!threeLetter && (lw < 2 || rw < 2))) continue;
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