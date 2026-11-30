import { fittingFragment, usedHeight } from '@/components/bible/pagination/bookFragment';
import balanceColumn from '@/components/bible/pagination/balanceColumn';

const cache = new Map();

// Chapter openings, subscripts and stanza headings introduce the text below.
const INTRO = '.kjb-fb-opening, .kjb-fb-heading, [data-fb-sec="sub"]';

// True when this passage opens a new book: its chapter opening carries the
// printed book name. A new book always begins on a fresh page, as in print,
// while a new chapter of the same book may open at the foot of a column.
function opensNewBook(passage) {
  return !!passage.querySelector('.kjb-fb-opening .kjb-fb-title');
}

// A stanza name (ALEPH, BETH…) is the one introduction still kept with the
// verse it labels. A chapter opening, a subscript and a pilcrow verse are all
// allowed to end the column, as they do in the printed 1611 Bible.
function takeTrailingHeading(probe) {
  const blocks = [...probe.querySelectorAll('p, .kjb-fb-opening')];
  const last = blocks[blocks.length - 1];
  if (!last?.classList.contains('kjb-fb-heading')) return null;
  if (!blocks.slice(0, -1).some((block) => block.textContent.trim())) return null;
  last.remove();
  return last;
}

// Measure normal blocks, then materialise each column. No browser multicolumn
// fragments are translated through a clipping window, so glyphs cannot leak
// into the gutter and a last line is never painted below its measured column.
export default function paginateBookColumns(source, width, height, gap, prefix, layoutVersion, perPage = 1) {
  const style = getComputedStyle(source);
  const key = [source.innerHTML, width, height, gap, perPage, prefix?.columns, prefix?.top,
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
  // Finish this column. Whatever ends it stays there — a pilcrow verse, a
  // chapter opening or a subscript is not pulled forward — and the column is
  // balanced so it still reaches the foot. Only a stranded stanza name moves.
  const nextColumn = () => {
    const heading = takeTrailingHeading(probe);
    balanceColumn(probe, height);
    columns.push(probe.innerHTML);
    probe.replaceChildren();
    wrappers = new Map();
    if (heading) {
      heading.style.marginTop = '0';
      heading.style.paddingTop = '0';
      wrapperFor(owners.get(heading)).appendChild(heading);
    }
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
  // A new book opens a fresh page: close the column in use, then any column
  // left on the open spread, so its title never sits under another book's text.
  const startNewPage = () => {
    if (probe.textContent.trim()) nextColumn();
    while (columns.length % perPage !== 0) nextColumn();
  };
  try {
    for (const passage of source.children) {
      if (opensNewBook(passage)) startNewPage();
      const blocks = [...passage.children];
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