import { useLayoutEffect, useState } from 'react';

// Whether the chapter's text actually reaches the second column.
//
// A chapter of short verses can fit inside the first column and leave the
// right-hand one as empty paper beside it. Measured by laying the same content
// out in one column: if it is no taller than it is in two, the second column was
// never used, and the reader prints one full-width column instead of a blank
// half. A chapter long enough to split keeps both columns, so the printed-Bible
// look is unchanged wherever there is text for it.
export default function useColumnFill(containerRef, enabled, signature) {
  const [fills, setFills] = useState(true);

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!enabled || !container) return;
    if (!container.getBoundingClientRect().width) return;
    const twoColumns = container.getBoundingClientRect().height;
    const previous = container.style.columnCount;
    container.style.columnCount = '1';
    const oneColumn = container.getBoundingClientRect().height;
    container.style.columnCount = previous;
    // Two columns only when they actually saved height, i.e. the text overflowed
    // the first one. A pixel of tolerance absorbs sub-pixel rounding.
    setFills(oneColumn > twoColumns + 2);
  }, [containerRef, enabled, signature]);

  return fills;
}