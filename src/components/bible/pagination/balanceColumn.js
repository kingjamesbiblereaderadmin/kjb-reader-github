import { usedHeight } from '@/components/bible/pagination/bookFragment';

// The most extra air one gap may take, in em. A paragraph break can stretch
// further than the space between two ordinary verses.
const VERSE_LIMIT = 0.6;
const PILCROW_LIMIT = 1.2;

// Verses that may take extra air above them. The first text in a column stays
// flush with the top, and a verse is never pushed away from the chapter
// opening or stanza heading that introduces it.
function stretchable(probe) {
  const blocks = [...probe.querySelectorAll('p, .kjb-fb-opening')].filter((block) => block.textContent.trim());
  return blocks.filter((block, index) => {
    if (!index || !block.classList.contains('kjb-fb-verse')) return false;
    const above = blocks[index - 1];
    return !above.classList.contains('kjb-fb-heading') && !above.classList.contains('kjb-fb-opening');
  });
}

// A verse moved to the next column or page leaves space at the foot. Share it
// between the gaps above, so the column still ends at the bottom. All or
// nothing: if the space is too big to hide within the limits, the column keeps
// its normal spacing rather than looking stretched and still ending short.
export default function balanceColumn(probe, height) {
  const spare = height - usedHeight(probe) - 0.5;
  if (spare <= 0) return;
  const gaps = stretchable(probe).map((block) => {
    const style = getComputedStyle(block);
    const em = parseFloat(style.fontSize) || 16;
    return {
      block,
      margin: parseFloat(style.marginTop) || 0,
      limit: em * (block.classList.contains('kjb-fb-gap') ? PILCROW_LIMIT : VERSE_LIMIT),
    };
  });
  const room = gaps.reduce((sum, gap) => sum + gap.limit, 0);
  if (!room || spare > room) return;
  const share = spare / room;
  const before = gaps.map(({ block }) => block.style.marginTop);
  gaps.forEach(({ block, margin, limit }) => {
    block.style.marginTop = `${Math.floor((margin + limit * share) * 100) / 100}px`;
  });
  // Never trade a gap for a clipped last line.
  if (usedHeight(probe) > height) gaps.forEach(({ block }, index) => { block.style.marginTop = before[index]; });
}
