// One rectangle per physical column, never one strip per line or one box for
// both columns. The cap is just another part of the verse, not its height.
export default function verseBandRects(rects, columns, clip, padding) {
  return columns.flatMap((column) => {
    const parts = rects.filter((rect) => rect.right > column.left + 0.5
      && rect.left < column.right - 0.5 && rect.bottom > clip.top && rect.top < clip.bottom);
    if (!parts.length) return [];
    const left = Math.max(column.left, clip.left);
    const right = Math.min(column.right, clip.right);
    const top = Math.max(clip.top, Math.min(...parts.map((rect) => rect.top)) - padding);
    const bottom = Math.min(clip.bottom, Math.max(...parts.map((rect) => rect.bottom)) + padding);
    return right > left && bottom > top ? [{ left, top, width: right - left, height: bottom - top }] : [];
  });
}