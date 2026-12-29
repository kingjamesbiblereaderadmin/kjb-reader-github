import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';

// Exercise the shared audit stylesheet without logging into the admin account
// or invoking any pronunciation, recording or review-history services.
const css=readFileSync(new URL('../src/components/dev/wordAudit.css',import.meta.url),'utf8');
async function fixture(page,width,height,containerWidth='100%',desktop=width>=980&&containerWidth==='100%'){
  await page.setViewportSize({width,height});
  await page.setContent(`<style>*{box-sizing:border-box}body{margin:0;font-family:system-ui} #kjb-scroll{height:100vh;overflow:auto}.shell{width:${containerWidth};margin:auto;padding:16px} h2,p{margin:0}${css}</style>
    <main id="kjb-scroll"><div data-kjb-page-outlet><div><div class="shell dev-tools-audit-page" ${desktop?'data-audit-desktop="true" style="--audit-canvas-width:'+Math.min(width,1800)+'px"':''}><div class="dev-tools-top">Dev tools header</div><div class="dev-tools-audit-content"><section class="audit-workspace"><div class="audit-split">
      <aside class="audit-sidebar" aria-label="Audit progress and filters">
        <header class="audit-heading"><h2>Word audit</h2><div class="audit-tabs"><button class="audit-tab">Review</button><button class="audit-tab">Chapter / book</button><button class="audit-tab">History &amp; progress</button></div></header>
        ${Array.from({length:10},()=>'<div class="audit-progress-card"><div class="audit-progress-grid"><div>Words reviewed<progress class="audit-ipa-progress" max="100" value="50"></progress></div><div>Recordings completed<progress class="audit-ipa-progress" max="100" value="50"></progress></div></div></div>').join('')}
        <div class="audit-filter-card"><div class="audit-filter-grid"><label class="audit-field">Review status<select class="audit-input"><option>Not fully reviewed</option></select></label><label class="audit-field">Category<select class="audit-input"><option>All words</option></select></label></div></div>
      </aside>
      <section class="audit-review-pane" aria-label="Word review area">
        ${Array.from({length:12},()=>'<section class="audit-verse-card"><h3>Jude 1:3</h3><p class="audit-verse-text">Beloved, when I gave all diligence to write unto you of the common salvation.</p><button class="audit-button audit-action-play">Play verse</button><button class="audit-button audit-action-approve">Approve &amp; next</button></section>').join('')}
      </section>
    </div></section></div></div></div></div></main>`);
}
for(const width of [1024,1440,1920]){
  test(`desktop audit keeps review to the right and filters accessible at ${width}px`,async({page})=>{
    await fixture(page,width,800);
    const left=page.getByRole('complementary',{name:'Audit progress and filters'}),right=page.getByRole('region',{name:'Word review area'});
    const a=await left.boundingBox(),b=await right.boundingBox();
    expect(a.x+a.width).toBeLessThan(b.x);
    expect(Math.abs(a.y-b.y)).toBeLessThan(2);
    expect(await left.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
    expect(await right.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
    const outer=page.locator('#kjb-scroll');
    await left.hover();await page.mouse.wheel(0,500);
    await expect.poll(()=>left.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
    expect(await right.evaluate(el=>el.scrollTop)).toBe(0);
    expect(await outer.evaluate(el=>el.scrollTop)).toBe(0);
    const leftScroll=await left.evaluate(el=>el.scrollTop);
    await right.hover();await page.mouse.wheel(0,500);
    await expect.poll(()=>right.evaluate(el=>el.scrollTop)).toBeGreaterThan(0);
    expect(await left.evaluate(el=>el.scrollTop)).toBe(leftScroll);
    expect(await outer.evaluate(el=>el.scrollTop)).toBe(0);
    await page.mouse.wheel(0,10000);
    await expect.poll(()=>right.evaluate(el=>el.scrollTop)).toBeGreaterThan(500);
    expect(await outer.evaluate(el=>el.scrollTop)).toBe(0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
}
for(const [width,container] of [[390,'100%'],[768,'100%'],[1440,'750px']]){
  test(`audit stacks at ${width}px with ${container} available`,async({page})=>{
    await fixture(page,width,844,container);
    const left=await page.getByRole('complementary',{name:'Audit progress and filters'}).boundingBox();
    const right=await page.getByRole('region',{name:'Word review area'}).boundingBox();
    expect(Math.abs(left.x-right.x)).toBeLessThan(2);
    expect(right.y).toBeGreaterThanOrEqual(left.y+left.height);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  });
}


test('desktop canvas remains fixed when available CSS viewport width changes on zoom',async({page})=>{
  await fixture(page,1440,800);
  const shell=page.locator('.dev-tools-audit-page'),left=page.locator('.audit-sidebar'),right=page.locator('.audit-review-pane');
  const initial=await shell.boundingBox(),a=await left.boundingBox(),b=await right.boundingBox();
  for(const width of [1920,1024]){
    await page.setViewportSize({width,height:800});
    expect((await shell.boundingBox()).width).toBeCloseTo(initial.width,0);
    expect((await left.boundingBox()).width).toBeCloseTo(a.width,0);
    expect((await right.boundingBox()).width).toBeCloseTo(b.width,0);
    expect((await right.boundingBox()).x).toBeGreaterThan((await left.boundingBox()).x);
  }
});


for(const width of [1024,1440,1920]){
  test(`Bible completion labels, counts and bars align at ${width}px`,async({page})=>{
    await fixture(page,width,800);
    await page.locator('.audit-sidebar').evaluate(sidebar=>{
      const metrics=[
        ['Books completed','0 / 66 · 0.00%',0,66],
        ['Chapters completed','1 / 1,189 · 0.08%',1,1189],
        ['Verses completed','435 / 31,102 · 1.40%',435,31102],
        ['All recordings completed (including notes)','464 / 32,513 · 1.43%',464,32513]
      ];
      sidebar.insertAdjacentHTML('afterbegin','<div class="audit-progress-card"><div class="audit-progress-grid audit-completion-grid">'+metrics.map(([label,count,done,total])=>'<div class="audit-completion-metric"><span class="audit-completion-label">'+label+'</span><span class="audit-completion-count">'+count+'</span><progress class="audit-ipa-progress" max="'+total+'" value="'+done+'"></progress></div>').join('')+'</div></div>');
    });
    const cells=page.locator('.audit-completion-metric');
    for(const first of [0,2]){
      for(const selector of ['.audit-completion-label','.audit-completion-count','progress']){
        const a=await cells.nth(first).locator(selector).boundingBox(),b=await cells.nth(first+1).locator(selector).boundingBox();
        expect(Math.abs(a.y-b.y)).toBeLessThan(1);
      }
      const a=await cells.nth(first).locator('progress').boundingBox(),b=await cells.nth(first+1).locator('progress').boundingBox();
      expect(Math.abs(a.width-b.width)).toBeLessThan(1);
    }
    expect(await cells.evaluateAll(nodes=>nodes.every(node=>node.scrollWidth<=node.clientWidth))).toBe(true);
  });
}
