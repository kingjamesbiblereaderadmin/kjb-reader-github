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
    const rects = [...target.querySelectorAll('.kjb-dropcap-group, .kjb-fb-dropcap-group')]
      .flatMap((cap) => [...cap.getClientRects()]);
    const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent.trim() || node.parentElement.closest('button, [aria-hidden="true"]')) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      rects.push(...range.getClientRects());
    }
    layer.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    path.setAttribute('d', rects.filter((r) => r.width && r.height).map((r) =>
      `M${r.left - box.left},${r.top - box.top}h${r.width}v${r.height}h${-r.width}Z`).join(''));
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