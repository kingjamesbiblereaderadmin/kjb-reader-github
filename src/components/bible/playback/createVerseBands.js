import collectVerseBand from '@/components/bible/playback/collectVerseBand';
import '@/components/bible/playback/verse-band.css';

export default function createVerseBands(root, getTargets) {
  let frame = 0, marked = [], owners = [], layers = [];
  const clear = () => {
    marked.forEach((el) => el.removeAttribute('data-kjb-rect-speaking'));
    owners.forEach((el) => el.removeAttribute('data-kjb-rect-owner'));
    layers.forEach((el) => el.remove());
    marked = []; owners = []; layers = [];
  };
  const draw = () => {
    cancelAnimationFrame(frame); frame = 0;
    clear();
    const bands = getTargets().map((target) => ({ target, band: collectVerseBand(target) })).filter(({ band }) => band?.bounds.length);
    const hosts = new Map();
    for (const { target, band } of bands) {
      target.setAttribute('data-kjb-rect-speaking', ''); marked.push(target);
      if (band.row) { band.row.setAttribute('data-kjb-rect-owner', ''); owners.push(band.row); }
      if (!hosts.has(band.host)) {
        const layer = document.createElement('div');
        layer.className = 'kjb-verse-playback-layer'; layer.setAttribute('aria-hidden', 'true');
        band.host.appendChild(layer); hosts.set(band.host, layer); layers.push(layer);
      }
      for (const box of band.bounds) {
        const rect = document.createElement('div'); rect.className = 'kjb-verse-playback-rect';
        Object.assign(rect.style, Object.fromEntries(Object.entries(box).map(([key, value]) => [key, `${value}px`])));
        hosts.get(band.host).appendChild(rect);
      }
    }
  };
  const schedule = () => { if (!frame) frame = requestAnimationFrame(draw); };
  const observer = new MutationObserver((records) => {
    if (records.some((record) => !record.target.closest?.('.kjb-verse-playback-layer')
      && (record.type === 'attributes' || [...record.addedNodes, ...record.removedNodes].some((node) => !node.classList?.contains('kjb-verse-playback-layer'))))) schedule();
  });
  observer.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class'] });
  const typography = new MutationObserver(schedule);
  typography.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style', 'data-reader-font', 'data-a11y-font'] });
  const resize = new ResizeObserver(schedule); resize.observe(root);
  root.querySelectorAll('.kjb-reader-content, .kjb-fb-window').forEach((el) => resize.observe(el));
  root.addEventListener('scroll', schedule, true);
  window.addEventListener('resize', schedule);
  document.fonts?.addEventListener('loadingdone', schedule);
  draw();
  return { redraw: draw, destroy: () => {
    observer.disconnect(); typography.disconnect(); resize.disconnect(); cancelAnimationFrame(frame); clear();
    root.removeEventListener('scroll', schedule, true); window.removeEventListener('resize', schedule);
    document.fonts?.removeEventListener('loadingdone', schedule);
  } };
}