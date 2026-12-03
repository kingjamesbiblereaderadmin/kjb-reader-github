import { fittingFragment, usedHeight } from '@/components/bible/pagination/bookFragment';
import balanceColumn from '@/components/bible/pagination/balanceColumn';

const cache = new Map();

// Chapter openings, subscripts and stanza headings introduce the text below.
const INTRO = '.kjb-fb-opening, .kjb-fb-heading, [data-fb-sec="sub"]';

// The printed title of a new book, at the head of the chapter it opens.
const isBookTitle = (block) => block.classList.contains('kjb-fb-opening')
  && !!block.querySelector('.kjb-fb-title');

// Reading, tap and selection marks are not content: they must not re-paginate a
// page, least of all one that is mid-turn and measured in 3D.
const STATE_CLASSES = /^(kjb-speaking|kjb-fb-(speaking|tapped|selected|jumped|flush|first-speaking|verse-speaking))$/;

const stableMarkup = (html) => html
  .replace(/\sdata-fb-colour="[^"]*"/g, '')
  .replace(/\sclass="([^"]*)"/g, (_, names) => {
    const kept = names.split(/\s+/).filter((name) => name && !STATE_CLASSES.test(name));
    return kept.length ? ` class="${kept.join(' ')}"` : '';
  });

// Measure normal blocks, then materialise each column. No browser multicolumn
// fragments are translated through a clipping window, so glyphs cannot leak
// into the gutter and a last line is never painted below its measured column.
export default function paginateBookColumns(source, width, height, gap, prefix, layoutVersion, perPage = 1) {
  const style = getComputedStyle(source);
  const key = [stableMarkup(source.innerHTML), width, height, gap, perPage, prefix?.columns, prefix?.top,
    style.font, style.letterSpacing, document.documentElement.dataset.a11yFont, layoutVersion].join('|');
  if (cache.has(key)) return cache.get(key);
  const probe = source.cloneNode(false);
  probe.removeAttribute('aria-hidden');
  Object.assign(probe.style, { position: 'absolute', top: '0', left: '0', height: 'auto', width: `${width}px`, display: 'flow-root' });
  source.parentElement.appendChild(probe);
  const columns = Array.from({ length: prefix?.columns || 0 }, () => '');
  let wrappers = new Map();
  // Finish this column. Whatever ends it stays there — a pilcrow verse, a
  // chapter opening, a subscript or a stanza name is not pulled forward, as in
  // the printed 1611 Bible — and the column is balanced to reach the foot.
  // The exception: an opening, subscript or stanza name with none of its text
  // under it. The estimate made when it was placed can be wrong (a drop cap or
  // margins need more room), so check what actually ended up at the foot.
  const passages = new WeakMap();
  const takeStranded = () => {
    const placed = [...probe.children].flatMap((wrapper) => [...wrapper.children]
      .map((block) => ({ block, passage: passages.get(wrapper) })));
    let start = placed.length;
    while (start && placed[start - 1].block.matches(INTRO)) start -= 1;
    // A column holding nothing else keeps them: moving them gains no room.
    return start ? placed.slice(start) : [];
  };
  const nextColumn = () => {
    const stranded = takeStranded();
    stranded.forEach(({ block }) => block.remove());
    balanceColumn(probe, height);
    columns.push(probe.innerHTML);
    probe.replaceChildren();
    wrappers = new Map();
    stranded.forEach(({ block, passage }, index) => {
      if (!index) { block.style.marginTop = '0'; block.style.paddingTop = '0'; }
      wrapperFor(passage).appendChild(block);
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
      passages.set(wrapper, passage);
    }
    return wrappers.get(key);
  };
  try {
    for (const passage of source.children) {
      // A new book carries on in the space left by the one before it, with its
      // printed title above its first verse, exactly as a new chapter of the
      // same book does. Forcing a fresh page for every book left the rest of
      // the page blank whenever a book ended part-way down it — a whole empty
      // column beside the last verses of Psalms, Obadiah and the like.
      const blocks = [...passage.children];
      for (const original of blocks) {
        let block = original.cloneNode(true);
        while (block) {
          // A heading that opens a column sits flush with the column's first
          // line — a following chapter's opening (book name, chapter line and
          // its ¶ superscription) included, so both columns start on the same
          // line instead of the heading dropping below the verse beside it.
          if (!usedHeight(probe)) {
            block.style.marginTop = '0';
            block.style.paddingTop = '0';
          }
          const occupied = usedHeight(probe) > 0;
          let wrapper = wrapperFor(passage);
          wrapper.appendChild(block);
          if (usedHeight(probe) <= height) {
            // A chapter opening — its printed title, its chapter line and its
            // ¶ superscription — must never be left at the foot of a column
            // with its first verse opening the next one, which is how a jump
            // or a search landed on a page whose heading sat on the page
            // before. It moves whole unless a couple of lines of the text it
            // introduces fit under it.
            if (occupied && block.matches(INTRO)) {
              const em = parseFloat(getComputedStyle(probe).fontSize) || 16;
              // The ¶ superscription printed under a chapter line is part of
              // the same opening, so it counts towards the space the heading
              // needs before it may sit at the foot of a column.
              let need = em * 2.5;
              for (let next = original.nextElementSibling; next && next.matches(INTRO); next = next.nextElementSibling) {
                const probeBlock = next.cloneNode(true);
                wrapper.appendChild(probeBlock);
                need += probeBlock.getBoundingClientRect().height;
                probeBlock.remove();
              }
              if (height - usedHeight(probe) < need) {
                block.remove();
                nextColumn();
                continue;
              }
            }
            // A new book's title must not be left alone at the foot of a
            // column with its first verse opening the next one. Keep it with
            // the verse it introduces — at least two lines of it — so the
            // title and the text below it stay together, as in print.
            if (occupied && isBookTitle(block)) {
              const em = parseFloat(getComputedStyle(probe).fontSize) || 16;
              // A book may open in the space left on the page as soon as its
              // printed title, its chapter line and one line of its first
              // verse fit. Requiring a flat three lines used to push a whole
              // book onto the next page while the one before it ended with
              // room to spare.
              if (height - usedHeight(probe) < em * 1.6) {
                block.remove();
                nextColumn();
                continue;
              }
            }
            break;
          }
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