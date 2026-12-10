const columnOf = (rect, columns) => columns.findIndex((column) => rect.right > column.left + 0.5 && rect.left < column.right - 0.5);
const lineBoxTop = (rect, lineHeight) => rect.top - (lineHeight - rect.height) / 2;

// The band is built one rectangle per printed line: it starts where the verse's
// own text starts on that line and runs to the column's right margin, so every
// line of the band ends on the same straight edge. The rectangles sit on the
// paragraph's line grid, so the band holds the same air above the words as below
// them instead of sitting on the glyph tops, and the left edge is padded a little
// further so no letter touches it.
function lineRects(rects, columns, clip, lineHeight, padX, padY, straightLeft) {
  const words = rects.filter((rect) => !rect.cap && !rect.number);
  const caps = rects.filter((rect) => rect.cap);
  const bases = columns.map((_, index) => {
    const tops = words.filter((rect) => columnOf(rect, columns) === index).map((rect) => lineBoxTop(rect, lineHeight));
    return tops.length ? Math.min(...tops) : null;
  });
  const lines = new Map();
  for (const rect of rects) {
    // A drop cap is taller than a line and starts above it, so it never sets a
    // line of its own; its width is taken from the verse's left edge instead.
    if (rect.cap) continue;
    const index = columnOf(rect, columns);
    if (index < 0) continue;
    const base = bases[index] ?? lineBoxTop(rect, lineHeight);
    // The verse number rides above its line; it belongs to that line, never to
    // one of its own.
    const row = Math.max(0, Math.round((rect.top - base) / lineHeight));
    const key = `${index}:${row}`;
    const line = lines.get(key) || { index, row, base, left: rect.left, right: rect.right };
    line.left = Math.min(line.left, rect.left);
    line.right = Math.max(line.right, rect.right);
    lines.set(key, line);
  }
  const open = [...lines.values()];
  // A verse printed in a row of its own begins at its number (or its drop cap),
  // so all of its lines share that left edge and the rule down the side stays
  // unbroken. A verse set inline in a paragraph begins where it begins and its
  // following lines return to the column's edge, so each keeps its own.
  const edge = columns.map((_, index) => {
    const lefts = [
      ...open.filter((line) => line.index === index).map((line) => line.left),
      ...caps.filter((rect) => columnOf(rect, columns) === index).map((rect) => rect.left),
    ];
    return lefts.length ? Math.min(...lefts) : null;
  });
  return open.flatMap((line) => {
    const column = columns[line.index];
    const start = straightLeft ? (edge[line.index] ?? line.left) : line.left;
    const left = Math.max(clip.left, column.left, start - padX);
    // A verse printed in a row of its own runs on to the column's right margin,
    // so every line of its band ends on one straight edge. A verse set inline in
    // a paragraph shares its lines with the verses either side of it, so its
    // band stops just past its own last word and never washes over the words of
    // its neighbours on that line.
    const right = straightLeft
      ? Math.min(clip.right, column.right)
      : Math.min(clip.right, column.right, line.right + padX);
    const top = Math.max(clip.top, Math.round(line.base + line.row * lineHeight - padY));
    const bottom = Math.min(clip.bottom, Math.round(line.base + (line.row + 1) * lineHeight + padY));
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
  const push = (rect, flags) => {
    if (rect.width > 0 && rect.height > 0) {
      rects.push({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom, width: rect.width, height: rect.height, ...flags });
    }
  };
  const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let node; (node = walker.nextNode());) {
    if (!node.textContent.trim() || node.parentElement.closest('.kjb-dropcap-group, .kjb-fb-dropcap-group')) continue;
    range.selectNodeContents(node);
    const number = !!node.parentElement.closest('sup');
    for (const rect of range.getClientRects()) push(rect, { number, cap: false });
  }
  target.querySelectorAll('.kjb-dropcap-group, .kjb-fb-dropcap-group').forEach((cap) => {
    push(cap.getBoundingClientRect(), { number: false, cap: true });
  });
  const hostBox = host.getBoundingClientRect();
  const own = getComputedStyle(target);
  const fontSize = parseFloat(own.fontSize) || 16;
  // A verse set inline in a paragraph shares its printed lines with the verses
  // either side of it, so its own left edge is used line by line rather than a
  // straight one taken from its number.
  const inline = !target.querySelector('.kjb-dropcap-group, .kjb-fb-dropcap-group')
    && (target.classList.contains('inline') || !!target.closest('.kjb-fb-para'));
  const bounds = lineRects(rects, columns, hostBox, parseFloat(own.lineHeight) || fontSize * 2,
    fontSize * 0.25, fontSize * 0.15, !inline);
  return { host, row, bounds: bounds.map((rect) => ({
    left: rect.left - hostBox.left + host.scrollLeft, top: rect.top - hostBox.top + host.scrollTop,
    width: rect.width, height: rect.height,
  })) };
}