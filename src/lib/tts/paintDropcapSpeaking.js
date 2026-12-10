// A single SVG path fills overlapping line/capital rectangles only once.
// The layer sits behind the existing text; scripture markup is never wrapped.
export default function paintDropcapSpeaking(target, clipRef = null) {
  if (!target.querySelector('.kjb-dropcap-group, .kjb-fb-dropcap-group')) return () => {};
  const surface = target.closest('.kjb-fb-flow, .kjb-reader-content');
  if (!surface) return () => {};
  const ns = 'http://www.w3.org/2000/svg';
  const layer = document.createElementNS(ns, 'svg');
  const path = document.createElementNS(ns, 'path');
  layer.classList.add('kjb-dropcap-playback-layer');
  if (clipRef) layer.dataset.kjbPlaybackRef = clipRef;
  layer.setAttribute('aria-hidden', 'true');
  layer.dataset.columns = String(!!target.closest('.kjb-two-col'));
  layer.appendChild(path);
  target.setAttribute('data-kjb-measured-speaking', '');
  surface.prepend(layer);
  let frame = 0;
  const paint = () => {
    frame = 0;
    if (!target.isConnected) return;
    const box = surface.getBoundingClientRect();
    if (!box.width || !box.height) return;
    const caps = [...target.querySelectorAll('.kjb-dropcap-group, .kjb-fb-dropcap-group')]
      .flatMap((cap) => [...cap.getClientRects()])
      .filter((r) => r.width && r.height);
    // One band per printed line, running the full width of that line. Painting
    // each text node separately left the wash in pieces: a box around the
    // capital, then a gap where the words start beside it, and thin seams either
    // side of every italic ([bracketed]) word, whose padding pushes its text off
    // its neighbours. Collapsing everything on a line into one band gives the
    // verse a single continuous wash from the capital to the last word.
    const lines = [];
    const addToLine = (r) => {
      if (!r.width || !r.height) return;
      const line = lines.find((cand) => r.top < cand.bottom - 1 && r.bottom > cand.top + 1);
      if (!line) {
        lines.push({ top: r.top, bottom: r.bottom, left: r.left, right: r.right });
        return;
      }
      line.top = Math.min(line.top, r.top);
      line.bottom = Math.max(line.bottom, r.bottom);
      line.left = Math.min(line.left, r.left);
      line.right = Math.max(line.right, r.right);
    };
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim() || node.parentElement.closest('button, [aria-hidden="true"]')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      [...range.getClientRects()].forEach(addToLine);
    }
    // Nothing but the capital: the capital's own box is the wash.
    if (!lines.length) caps.forEach(addToLine);
    // The capital sits in the margin beside the opening lines, so those lines
    // reach back to its edge and the wash runs unbroken from it across them. The
    // reach is capped at one line so a neighbouring column is never bridged.
    for (const line of lines) {
      for (const cap of caps) {
        if (cap.top >= line.bottom || cap.bottom <= line.top) continue;
        if (cap.right > line.left + 1 || line.left - cap.right > line.bottom - line.top) continue;
        line.left = Math.min(line.left, cap.left);
      }
    }
    // Every line starts at the verse's own left edge, so the wash has one
    // straight side instead of a step where the capital's lines end and the
    // full-width ones below it begin. The limit is a few line heights, so a line
    // in a neighbouring column (a verse split across two) keeps its own edge.
    if (lines.length) {
      const verseLeft = Math.min(...lines.map((line) => line.left), ...caps.map((cap) => cap.left));
      for (const line of lines) {
        if (line.left - verseLeft <= 3 * (line.bottom - line.top)) line.left = verseLeft;
      }
    }
    // Consecutive lines of one verse meet; a hairline between two of them would
    // read as a break in the wash.
    lines.sort((a, b) => a.top - b.top);
    for (let i = 1; i < lines.length; i += 1) {
      const prev = lines[i - 1];
      const line = lines[i];
      if (line.top > prev.bottom && line.top - prev.bottom < 4
          && line.left < prev.right && prev.left < line.right) line.top = prev.bottom;
    }
    layer.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    path.setAttribute('d', lines.map((line) => {
      const width = line.right - line.left;
      const height = line.bottom - line.top;
      return `M${line.left - box.left},${line.top - box.top}h${width}v${height}h${-width}Z`;
    }).join(''));
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(paint); };
  const observer = new ResizeObserver(schedule);
  observer.observe(surface);
  const contentObserver = new MutationObserver(schedule);
  contentObserver.observe(target, { childList: true, subtree: true });
  paint();
  window.addEventListener('resize', schedule);
  window.addEventListener('kjb-fonts-changed', schedule);
  window.addEventListener('kjb-layout-zoom-changed', schedule);
  return () => {
    observer.disconnect();
    contentObserver.disconnect();
    cancelAnimationFrame(frame);
    window.removeEventListener('resize', schedule);
    window.removeEventListener('kjb-fonts-changed', schedule);
    window.removeEventListener('kjb-layout-zoom-changed', schedule);
    target.removeAttribute('data-kjb-measured-speaking');
    layer.remove();
  };
}