import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
await p.goto('https://kingjamesbiblereader.base44.app/?titlePage=old', { waitUntil: 'networkidle' });
await p.waitForTimeout(3500);
const info = await p.evaluate(() => {
  const out = { docScroll: document.documentElement.scrollWidth, docClient: document.documentElement.clientWidth, offenders: [] };
  for (const el of document.querySelectorAll('*')) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.right > document.documentElement.clientWidth + 1) {
      out.offenders.push({ tag: el.tagName, cls: (el.className || '').toString().slice(0, 70), right: Math.round(r.right), width: Math.round(r.width) });
    }
  }
  out.offenders = out.offenders.slice(0, 12);
  return out;
});
console.log(JSON.stringify(info, null, 1));
await b.close();
