import {test,expect} from '@playwright/test';
import {readFileSync} from 'node:fs';

// Exercise the shared audit stylesheet without logging into the admin account
// or invoking any pronunciation, recording or review-history services.
const css=readFileSync(new URL('../src/components/dev/wordAudit.css',import.meta.url),'utf8');
async function fixture(page,width,height,containerWidth='100%'){
  await page.setViewportSize({width,height});
  await page.setContent(`<style>*{box-sizing:border-box}body{margin:0;font-family:system-ui} .shell{width:${containerWidth};margin:auto;padding:16px} h2,p{margin:0}${css}</style>
    <div class="shell"><section class="audit-workspace"><div class="audit-split">
      <aside class="audit-sidebar" aria-label="Audit progress and filters">
        <header class="audit-heading"><h2>Word audit</h2><div class="audit-tabs"><button class="audit-tab">Review</button><button class="audit-tab">Chapter / book</button><button class="audit-tab">History &amp; progress</button></div></header>
        ${Array.from({length:10},()=>'<div class="audit-progress-card"><div class="audit-progress-grid"><div>Words reviewed<progress class="audit-ipa-progress" max="100" value="50"></progress></div><div>Recordings completed<progress class="audit-ipa-progress" max="100" value="50"></progress></div></div></div>').join('')}
        <div class="audit-filter-card"><div class="audit-filter-grid"><label class="audit-field">Review status<select class="audit-input"><option>Not fully reviewed</option></select></label><label class="audit-field">Category<select class="audit-input"><option>All words</option></select></label></div></div>
      </aside>
      <section class="audit-review-pane" aria-label="Word review area">
        ${Array.from({length:12},()=>'<section class="audit-verse-card"><h3>Jude 1:3</h3><p class="audit-verse-text">Beloved, when I gave all diligence to write unto you of the common salvation.</p><button class="audit-button audit-action-play">Play verse</button><button class="audit-button audit-action-approve">Approve &amp; next</button></section>').join('')}
      </section>
    </div></section></div>`);
}
for(const width of [1024,1440,1920]){
  test(`desktop audit keeps review to the right and filters accessible at ${width}px`,async({page})=>{
    await fixture(page,width,800);
    const left=page.getByRole('complementary',{name:'Audit progress and filters'}),right=page.getByRole('region',{name:'Word review area'});
    const a=await left.boundingBox(),b=await right.boundingBox();
    expect(a.x+a.width).toBeLessThan(b.x);
    expect(Math.abs(a.y-b.y)).toBeLessThan(2);
    expect(await left.evaluate(el=>el.scrollHeight>el.clientHeight)).toBe(true);
    await page.evaluate(()=>window.scrollTo(0,500));
    expect((await left.boundingBox()).y).toBeGreaterThanOrEqual(0);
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
