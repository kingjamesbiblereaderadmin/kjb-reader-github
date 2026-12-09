const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
  const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
  page.on('console', m => { if (m.type() === 'error') console.log('ERR', m.text().slice(0, 160)); });
  await page.addInitScript(() => {
    localStorage.setItem('kjb-has-visited-app', 'true');
    localStorage.setItem('kjb-theme-mode', 'light');
  });
  await page.goto('http://localhost:5173/read?book=PRO&chapter=22', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(4500);
  const listenBtn = page.locator('[aria-label*="Listen" i]').first();
  console.log('listen buttons:', await page.locator('[aria-label*="Listen" i]').count());
  await listenBtn.click().catch(e => console.log('click fail', e.message));
  await page.waitForTimeout(7000);
  const snap = async (tag) => {
    const s = await page.evaluate(() => {
      const audios = [...document.querySelectorAll('audio')].map(a => ({ paused: a.paused, t: +a.currentTime.toFixed(2), src: (a.src || '').slice(-26) }));
      return {
        audios,
        speaking: document.querySelectorAll('.kjb-speaking').length,
        dark: document.documentElement.classList.contains('dark'),
        buttons: [...document.querySelectorAll('button[aria-label]')].map(b => b.getAttribute('aria-label')).filter(l => /play|pause|listen|stop|hide/i.test(l)),
        speakStore: (window.__kjbSpeak || null),
        overlay: document.querySelectorAll('.kjb-word-overlay-mark').length,
      };
    });
    console.log(tag, JSON.stringify(s));
  };
  await snap('BEFORE');
  await page.locator('[aria-label="Toggle theme"]').first().click();
  await page.waitForTimeout(3000);
  await snap('AFTER ');
  await page.waitForTimeout(4000);
  await snap('LATER ');
  await browser.close();
})();
