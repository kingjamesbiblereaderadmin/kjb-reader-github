import bookBreakPoints from '@/components/bible/pagination/bookBreakPoints';
import markBookHyphen from '@/components/bible/pagination/markBookHyphen';

// Preserve verse marks, italics and notes at word or discretionary-hyphen cuts.
function boundary(element, offset) {
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  let node, remaining = offset;
  while ((node = walker.nextNode())) {
    if (remaining <= node.length) return [node, remaining];
    remaining -= node.length;
  }
  return [element, element.childNodes.length];
}

// The verse span a cut at `offset` falls inside — the verse that carries on
// into the next column or page. A tail is matched too: a verse long enough to
// run over a column AND a page arrives here as a tail already, and looking only
// for a head meant that second cut left no marker at all, so the last stretch
// of a long verse was never washed while it was read.
function verseSpanAt(element, offset) {
  const [node] = boundary(element, offset);
  const start = node.nodeType === 1 ? node : node.parentElement;
  const span = start && start.closest ? start.closest('[data-fbv], [data-fbv-tail]') : null;
  return span && span !== element && element.contains(span) ? span : null;
}

// The marker the player washes a verse by: the verse's own span (head) or the
// span its continuation carries (tail).
const isMarked = (node) => !!(node && node.nodeType === 1 && node.hasAttribute
  && (node.hasAttribute('data-fbv') || node.hasAttribute('data-fbv-tail')));

export function fragment(element, start, end) {
  const range = document.createRange();
  range.setStart(...boundary(element, start));
  range.setEnd(...boundary(element, end));
  const copy = element.cloneNode(false);
  const contents = range.cloneContents();
  // The verse span a cut falls inside — the verse that carries on into the next
  // column or page.
  const span = verseSpanAt(element, start);
  if (!start) {
    // The head. When the cut falls inside the verse the block begins with,
    // that verse's own span is the range's common ancestor, and cloneContents
    // leaves the common ancestor out — so the first part of the verse lost the
    // mark the player washes and only the half after the break lit up. Put the
    // span back around those words: one verse, washed whole.
    if (span && !contents.querySelector('[data-fbv], [data-fbv-tail]')) {
      const wrapper = span.cloneNode(false);
      wrapper.appendChild(contents);
      copy.appendChild(wrapper);
    } else {
      copy.appendChild(contents);
    }
  } else {
    // A cut that lands at the very end of a verse's text leaves an empty copy
    // of that verse's span at the head of the tail; the words after the cut
    // belong to the next verse, so it is dropped rather than washing them —
    // and nothing of that verse is left to mark.
    const verseOf = (el) => (el ? el.getAttribute('data-fbv') ?? el.getAttribute('data-fbv-tail') : null);
    let verseEnded = false;
    while (isMarked(contents.firstChild) && !contents.firstChild.textContent.trim()) {
      if (verseOf(contents.firstChild) === verseOf(span)) verseEnded = true;
      contents.removeChild(contents.firstChild);
    }
    // Wrapping the tail back in a copy of that span, marked as the tail, is
    // what lets the half on the next column or page be washed as well, so one
    // verse lights up whole instead of half of it.
    if (span && !verseEnded && !isMarked(contents.firstChild)) {
      const wrapper = span.cloneNode(false);
      const verse = wrapper.getAttribute('data-fbv') ?? wrapper.getAttribute('data-fbv-tail');
      wrapper.removeAttribute('data-fbv');
      wrapper.removeAttribute('data-fbv-tail');
      wrapper.setAttribute('data-fbv-tail', verse);
      wrapper.appendChild(contents);
      copy.appendChild(wrapper);
    } else {
      copy.appendChild(contents);
    }
  }
  if (start) { copy.style.textIndent = '0'; copy.style.marginTop = '0'; }
  if (end < element.textContent.length && element.textContent[end - 1] === '\u00ad') markBookHyphen(copy);
  return copy;
}

export function usedHeight(probe) {
  const top = probe.getBoundingClientRect().top;
  let bottom = top;
  for (const child of probe.querySelectorAll('p, h2, .kjb-fb-opening, .kjb-fb-dropcap')) {
    const r = child.getBoundingClientRect();
    bottom = Math.max(bottom, r.bottom + (parseFloat(getComputedStyle(child).marginBottom) || 0));
  }
  return Math.max(probe.scrollHeight, bottom - top);
}

// Does this fragment close on a stub — a couple of letters or one short word
// alone on its last line? Measured in the probe, where the fragment has to be
// attached for its line boxes to exist.
function endsOnStub(probe, part) {
  probe.appendChild(part);
  const range = document.createRange();
  range.selectNodeContents(part);
  const rects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
  const em = parseFloat(getComputedStyle(part).fontSize) || 16;
  part.remove();
  if (rects.length < 2) return false;
  // "A few letters": a last line no wider than about six characters. Measured
  // in the type itself, so the rule holds in every column of every width.
  return rects[rects.length - 1].width < em * 3;
}

// Measure the visible dash as part of every hyphenated candidate. The same
// fragment is then printed, so a break cannot add an unmeasured extra line.
export function fittingFragment(probe, element, height) {
  const text = element.textContent || '';
  const ends = bookBreakPoints(element);
  let low = 0, high = ends.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const part = fragment(element, 0, ends[mid - 1]);
    probe.appendChild(part);
    const fits = usedHeight(probe) <= height;
    part.remove();
    if (fits) low = mid; else high = mid - 1;
  }
  if (!low || !ends.length) return null;
  // A verse that carries on over the break must not leave a stub at the foot of
  // the column: "…and" alone under a full line reads as a mistake rather than a
  // continuation. Step the cut back over those words so a full line closes the
  // column and the words travel on with the rest of the verse.
  for (let index = low; index > 0; index -= 1) {
    const cut = ends[index - 1];
    const head = fragment(element, 0, cut);
    const tail = cut < text.length ? fragment(element, cut, text.length) : null;
    const first = tail && tail.firstChild;
    const continues = !!first && first.nodeType === 1 && first.hasAttribute('data-fbv-tail');
    if (!continues || index === 1 || !endsOnStub(probe, head)) return { head, tail };
  }
  return null;
}