import verseBandRects from '@/components/bible/playback/verseBandRects';

// A verse set inline inside a paragraph shares its printed lines with the
// verses either side of it, so one full-width rectangle per column washed the
// neighbours too. Each line gets its own rectangle instead, running only from
// the verse's first word on that line to its last, and as tall as the line box
// so the verse's own lines still meet in one continuous band.
function lineRects(rects, columns, clip, lineHeight, padX) {
  const placed = rects
    .map((rect) => ({ rect, index: columns.findIndex((column) => rect.right > column.left + 0.5 && rect.left < column.right - 0.5) }))
    .filter(({ index }) => index >= 0);
  // Each column has its own line grid, measured from the words and not from a
  // raised verse number, so a number cannot shift a line's band.
  const bases = columns.map((_, index) => {
    const tops = placed.filter((item) => item.index === index && !item.rect.sup).map((item) => item.rect.top);
    return tops.length ? Math.min(...tops) : null;
  });
  const lines = new Map();
  for (const { rect, index } of placed) {
    const base = bases[index] ?? rect.top;
    const row = Math.round((rect.top - base) / lineHeight);
    const key = `${index}:${row}`;
    const line = lines.get(key) || { index, row, base, left: rect.left, right: rect.right };
    line.left = Math.min(line.left, rect.left);
    line.right = Math.max(line.right, rect.right);
    lines.set(key, line);
  }
  return [...lines.values()].flatMap((line) => {
    const column = columns[line.index];
    const left = Math.max(clip.left, column.left, line.left - padX);
    const right = Math.min(clip.right, column.right, line.right + padX);
    // Rounded and one pixel tall so consecutive lines meet with no hairline.
    const top = Math.max(clip.top, Math.round(line.base + line.row * lineHeight));
    const bottom = Math.min(clip.bottom, Math.round(line.base + (line.row + 1) * lineHeight) + 1);
    return right > left && bottom > top ? [{ left, top, width: right - left, height: bottom - top }] : [];
  });
}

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
    const sup = !!node.parentElement.closest('sup');
    for (const rect of range.getClientRects()) {
      if (rect.width > 0 && rect.height > 0) {
        rects.push({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height, sup });
      }
    }
  }
  target.querySelectorAll('.kjb-dropcap-group, .kjb-fb-dropcap-group').forEach((cap) => {
    const rect = cap.getBoundingClientRect();
    rects.push({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height, sup: false });
  });
  const hostBox = host.getBoundingClientRect();
  const own = getComputedStyle(target);
  const fontSize = parseFloat(own.fontSize) || 16;
  // Paragraph mode only: a verse whose lines are shared with its neighbours.
  // The drop-cap verse keeps one rectangle, because its floated capital sits
  // outside the run and the band must cover it with the words.
  const inline = !target.querySelector('.kjb-dropcap-group, .kjb-fb-dropcap-group')
    && (target.classList.contains('inline') || !!target.closest('.kjb-fb-para'));
  const bounds = inline
    ? lineRects(rects, columns, hostBox, parseFloat(own.lineHeight) || fontSize * 2, fontSize * 0.25)
    : verseBandRects(rects, columns, hostBox, fontSize * 0.45);
  return { host, row, bounds: bounds.map((rect) => ({
    left: rect.left - hostBox.left + host.scrollLeft, top: rect.top - hostBox.top + host.scrollTop,
    width: rect.width, height: rect.height,
  })) };
}