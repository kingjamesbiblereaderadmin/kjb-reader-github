import renderDropcapOpening from '@/lib/renderDropcapOpening';

// Keep the float OUTSIDE the highlighted inline copy. A separate opaque mask
// cannot repair overlapping inline paint, and can differ from the reading paper.
export default function renderReadDropcap(html, renderCap, copyClass) {
  const tags = [];
  for (const part of html.split(/(<[^>]+>)/g)) {
    if (!part.startsWith('<')) {
      if (/\p{L}/u.test(part)) break;
      continue;
    }
    const tag = part.match(/^<(\/)?([a-z][\w-]*)\b/i);
    if (!tag) continue;
    if (tag[1]) {
      const index = tags.map(item => item.name).lastIndexOf(tag[2].toLowerCase());
      if (index >= 0) tags.splice(index);
    } else if (!part.endsWith('/>')) {
      tags.push({ name: tag[2].toLowerCase(), html: part });
    }
  }
  const mark = tags.find(tag => tag.name === 'mark')?.html || '';
  const matchColor = mark.match(/background-color\s*:\s*([^;"']+)/i)?.[1] || '';
  const italic = tags.some(tag => tag.name === 'em');
  const matchOccurrence = mark.match(/\bdata-occ=["'](\d+)["']/)?.[1] ?? null;
  let cap = '';
  const marker = '<!--kjb-read-cap-->';
  const [before, after = ''] = renderDropcapOpening(html, first => {
    cap = renderCap(first, { italic, matchColor, matchOccurrence });
    return marker;
  }).split(marker);
  const wrap = text => `<span class="kjb-dropcap-copy ${copyClass}">${text}</span>`;
  const leading = before.replace(/<[^>]*>/g, '').length
    ? wrap(before + [...tags].reverse().map(tag => `</${tag.name}>`).join('')) : '';
  const copy = tags.map(tag => tag.html).join('') + after;
  return `${leading}${cap}${wrap(copy)}`;
}