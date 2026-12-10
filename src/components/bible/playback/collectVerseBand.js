import verseBandRects from '@/components/bible/playback/verseBandRects';

// Text-node ranges include ALL wrapped lines. An inline ancestor's box can
// describe only the floated cap, or span two columns and the gutter between.
export default function collectVerseBand(target) {
  const host = target.closest('.kjb-fb-window, .kjb-reader-content');
  if (!host || !target.getClientRects().length) return null;
  const bookColumn = target.closest('.kjb-fb-column');
  const row = target.closest('[id^="v"], .kjb-fb-verse');
  const flow = bookColumn || row?.parentElement;
  if (!flow) return null;
  const box = flow.getBoundingClientRect(), style = getComputedStyle(flow);
  const count = bookColumn ? 1 : Math.max(1, parseInt(style.columnCount, 10) || 1);
  const gap = count > 1 ? parseFloat(style.columnGap) || 0 : 0;
  const left = box.left + (parseFloat(style.paddingLeft) || 0);
  const width = box.width - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
  const columnWidth = (width - (count - 1) * gap) / count;
  const columns = Array.from({ length: count }, (_, index) => ({
    left: left + index * (columnWidth + gap), right: left + index * (columnWidth + gap) + columnWidth,
  }));
  const rects = [];
  const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node; (node = walker.nextNode());) {
    if (!node.textContent.trim() || node.parentElement.closest('.kjb-dropcap-group, .kjb-fb-dropcap-group')) continue;
    range.selectNodeContents(node);
    rects.push(...[...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0));
  }
  target.querySelectorAll('.kjb-dropcap-group, .kjb-fb-dropcap-group').forEach((cap) => rects.push(cap.getBoundingClientRect()));
  const hostBox = host.getBoundingClientRect();
  const padding = (parseFloat(getComputedStyle(target).fontSize) || 16) * 0.45;
  const bounds = verseBandRects(rects, columns, hostBox, padding);
  return { host, row, bounds: bounds.map((rect) => ({
    left: rect.left - hostBox.left + host.scrollLeft, top: rect.top - hostBox.top + host.scrollTop,
    width: rect.width, height: rect.height,
  })) };
}