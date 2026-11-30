import { fittingFragment, usedHeight } from '@/components/bible/pagination/bookFragment';
import balanceColumn from '@/components/bible/pagination/balanceColumn';

const cache = new Map();

// A pilcrow verse may stay at the foot of a column once it has this many lines
// there. With fewer, it moves to the next column or page.
const MIN_PILCROW_LINES = 2;
// Lines of scripture that must follow a chapter or book heading in its column.
const MIN_OPENING_LINES = 2;

// Printed lines in a block that is currently in the document.
function lineCount(block) {
  const style = getComputedStyle(block);
  const text = block.getBoundingClientRect().height
    - (parseFloat(style.paddingTop) || 0) - (parseFloat(style.paddingBottom) || 0);
  return Math.round(text / parseFloat(style.lineHeight));
}

// True when this cut would break a paragraph-opening (¶) verse itself. Later
// verses of the same paragraph may still carry over. The rest of a split block
// is flagged data-fb-continued, as its verse span can keep data-fbv.
function cutsPilcrowVerse(block, split) {
  if (!block.classList.contains('kjb-fb-pilcrow') || block.dataset.fbContinued) return false;
  const verse = block.firstElementChild;
  if (!verse?.hasAttribute('data-fbv')) return false;
  return !split || split.head.textContent.trimEnd().length <= verse.textContent.trimEnd().length;
}

// Removes and returns a very short pilcrow verse (with any heading over it) that
// would end this column. Nothing moves if no other scripture would stay behind, which
// also stops the same verse being carried forward for ever.
function takeTrailingPilcrow(probe) {
  const blocks = [...probe.querySelectorAll('p, .kjb-fb-opening')];
  const last = blocks[blocks.length - 1];
  if (!last?.classList.contains('kjb-fb-pilcrow') || last.dataset.fbContinued) return [];
  const verses = last.querySelectorAll('[data-fbv], [data-fbv-tail]');
  if (verses.length !== 1 || !verses[0].hasAttribute('data-fbv')) return [];
  if (lineCount(last) >= MIN_PILCROW_LINES) return [];
  const taken = [last];
  if (blocks[blocks.length - 2]?.classList.contains('kjb-fb-heading')) taken.unshift(blocks[blocks.length - 2]);
  if (!blocks.slice(0, -taken.length).some((block) => block.textContent.trim())) return [];
  taken.forEach((block) => block.remove());
  return taken;
}

// Chapter openings, subscripts and stanza headings introduce the text below.
const INTRO = '.kjb-fb-opening, .kjb-fb-heading, [data-fb-sec="sub"]';

// Checks the filled column itself, whatever the earlier fit estimate said:
// removes and returns any introduction left at the foot with no verse under it.
// Nothing moves if the column would be left without text.
function takeTrailingIntro(probe) {
  const blocks = [...probe.querySelectorAll('p, .kjb-fb-opening')]
    .filter((block) => !block.parentElement.closest('.kjb-fb-opening'));
  let start = blocks.length;
  while (start && blocks[start - 1].matches(INTRO)) start -= 1;
  if (!blocks.slice(0, start).some((block) => block.textContent.trim())) return [];
  const taken = blocks.slice(start);
  taken.forEach((block) => block.remove());
  return taken;
}

// Measure normal blocks, then materialise each column. No browser multicolumn
// fragments are translated through a clipping window, so glyphs cannot leak
// into the gutter and a last line is never painted below its measured column.
export default function paginateBookColumns(source, width, height, gap, prefix, layoutVersion) {
  const style = getComputedStyle(source);
  const key = [source.innerHTML, width, height, gap, prefix?.columns, prefix?.top,
    style.font, style.letterSpacing, document.documentElement.dataset.a11yFont, layoutVersion].join('|');
  if (cache.has(key)) return cache.get(key);
  const probe = source.cloneNode(false);
  probe.removeAttribute('aria-hidden');
  Object.assign(probe.style, { position: 'absolute', top: '0', left: '0', height: 'auto', width: `${width}px`, display: 'flow-root' });
  source.parentElement.appendChild(probe);
  const columns = Array.from({ length: prefix?.columns || 0 }, () => '');
  let wrappers = new Map();
  // The passage each placed block came from, so a carried one keeps its wrapper.
  const owners = new WeakMap();
  // Finish this column. A one-line pilcrow verse is not left as the last verse
  // in it: when more text follows, that verse (and a heading above it) goes
  // across to the new column, unless it is all the column holds.
  const nextColumn = () => {
    const pilcrow = takeTrailingPilcrow(probe);
    const carried = [...takeTrailingIntro(probe), ...pilcrow];
    // More text follows, so this column should reach the foot. The final
    // column is pushed separately below and keeps its normal spacing.
    balanceColumn(probe, height);
    columns.push(probe.innerHTML);
    probe.replaceChildren();
    wrappers = new Map();
    carried.forEach((block, index) => {
      if (!index) { block.style.marginTop = '0'; block.style.paddingTop = '0'; }
      wrapperFor(owners.get(block)).appendChild(block);
    });
  };
  if (prefix?.top) {
    const spacer = document.createElement('div');
    spacer.style.height = `${prefix.top}px`;
    probe.appendChild(spacer);
  }
  const wrapperFor = (passage) => {
    const key = passage.dataset.fbCurrent || passage.dataset.fbNext;
    if (!wrappers.has(key)) {
      const wrapper = passage.cloneNode(false);
      wrapper.style.display = 'contents';
      probe.appendChild(wrapper);
      wrappers.set(key, wrapper);
    }
    return wrappers.get(key);
  };
  try {
    for (const passage of source.children) {
      const blocks = [...passage.children];
      // A chapter or book may open part-way down a column if its heading, any
      // printed note and two lines of scripture fit. Otherwise it moves on.
      // Only a column that already holds scripture counts as occupied: the
      // spacer reserving the previous chapter's tail (prefix.top) is a child
      // but no text, and counting it pushed the chapter a whole page on,
      // leaving that page with nothing but the previous chapter's last verse.
      if (probe.textContent.trim() && blocks.length) {
        const sample = probe.cloneNode(false);
        source.parentElement.appendChild(sample);
        let verse = null;
        for (const block of blocks) {
          const part = block.cloneNode(true);
          sample.appendChild(part);
          if (part.querySelector('[data-fbv]')) { verse = part; break; }
        }
        const spareLines = verse ? Math.max(0, lineCount(verse) - MIN_OPENING_LINES) : 0;
        const spare = spareLines ? spareLines * parseFloat(getComputedStyle(verse).lineHeight) : 0;
        const openingHeight = Math.min(height, usedHeight(sample) - spare);
        sample.remove();
        if (usedHeight(probe) + openingHeight > height) nextColumn();
      }
      for (const original of blocks) {
        let block = original.cloneNode(true);
        while (block) {
          // A heading that opens a column sits flush with the column's first line.
          if (!usedHeight(probe)) { block.style.marginTop = '0'; block.style.paddingTop = '0'; }
          const occupied = usedHeight(probe) > 0;
          let wrapper = wrapperFor(passage);
          owners.set(block, passage);
          wrapper.appendChild(block);
          if (usedHeight(probe) <= height) break;
          block.remove();
          // A heading or subscript moves whole rather than splitting from the
          // verse it introduces. One taller than an empty column still splits.
          if (occupied && block.matches(INTRO)) {
            nextColumn();
            continue;
          }
          const split = fittingFragment(probe, block, height);
          // A pilcrow verse splits like any other once enough of it fits. If
          // only very little would, it moves to the next column or page.
          let tooLittle = occupied && cutsPilcrowVerse(block, split);
          if (tooLittle && split) {
            wrapper.appendChild(split.head);
            tooLittle = lineCount(split.head) < MIN_PILCROW_LINES;
            split.head.remove();
          }
          if (tooLittle) {
            const last = wrapper.lastElementChild;
            const heading = last?.classList.contains('kjb-fb-heading') ? last : null;
            heading?.remove();
            nextColumn();
            if (heading) {
              if (!usedHeight(probe)) { heading.style.marginTop = '0'; heading.style.paddingTop = '0'; }
              owners.set(heading, passage);
              wrapperFor(passage).appendChild(heading);
            }
            continue;
          }
          if (split && split.tail) {
            // A split creates a real last line, which may hold only a few words.
            // Stretching it to the column edge creates oversized spaces.
            owners.set(split.head, passage);
            wrapper.appendChild(split.head);
            nextColumn();
            block = split.tail;
            block.dataset.fbContinued = 'true';
          } else if (usedHeight(probe) > 0) nextColumn();
          else {
            // At extreme accessibility zoom a single line can exceed the page.
            // Keep it available by scrolling, never discard or crop its words.
            wrapper = wrapperFor(passage); wrapper.appendChild(block);
            block.dataset.fbOversize = 'true';
            nextColumn(); block = null;
          }
        }
      }
    }
    if (probe.textContent.trim() || !columns.length) columns.push(probe.innerHTML);
  } finally { probe.remove(); }
  const html = columns.map((content, index) => `<div class="kjb-fb-column" style="left:${index * (width + gap)}px;width:${width}px;height:${height}px">${content}</div>`).join('');
  if (cache.size >= 8) cache.delete(cache.keys().next().value);
  cache.set(key, html);
  return html;
}