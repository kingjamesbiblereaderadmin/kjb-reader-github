import test from 'node:test';
import assert from 'node:assert/strict';
import {bulkReadingPlan} from './auditBulkReading.js';
import {applyReviewEvent} from './wordAuditEvents.js';
const refs=[{ref:'GEN:3:11',occurrence:1},{ref:'GEN:3:13',occurrence:1},{ref:'JHN:20:29',occurrence:1},{ref:'JHN:20:29',occurrence:2}];
const row={word:'hast',refs},reading={word:'hast',mode:'ipa',value:'/hæst/'};
const marks={hast:{allPassed:true,occurrences:{'GEN:3:13#1':{result:'fix',ipa:'hɑːst'},'JHN:20:29#1':{result:'fix',ipa:'hæst'}}},thou:{allPassed:true}};
test('bulk includes approved and different fixes, groups repeated occurrences by recording, skips exact published fixes',()=>{
  const p=bulkReadingPlan(row,marks,reading);
  assert.equal(p.total,4);assert.equal(p.recordings,3);assert.equal(p.done,1);
  assert.equal(p.previouslyReviewed,3);assert.equal(p.conflictingFixes,1);
  assert.deepEqual(p.remaining.map(g=>g.targets.map(v=>v.occurrence)),[[1],[1],[2]]);
  assert.equal(p.events.length,3);
  const next=p.events.reduce((s,e)=>applyReviewEvent(s,{word:e.word,action:e.action,...e.payload}),marks);
  assert.equal(next.thou,marks.thou);
  assert.equal(next.hast.occurrences['GEN:3:13#1'].ipa,'hɑːst');
  assert.equal(bulkReadingPlan(row,next,reading).events.length,0);
  assert.equal(bulkReadingPlan(row,next,reading).done,1);
});
test('progress increases only after saved matching fixes and rejects invalid inputs',()=>{
  const p=bulkReadingPlan(row,marks,reading);
  let next=marks;
  for(const g of p.remaining)for(const v of g.targets)next=applyReviewEvent(next,{word:'hast',action:'occurrence',verse:v,result:'fix',ipa:'hæst'});
  assert.equal(bulkReadingPlan(row,next,reading).done,4);
  assert.deepEqual(bulkReadingPlan(row,next,reading).remaining,[]);
  assert.equal(bulkReadingPlan(row,marks,{...reading,value:'<bad>'}),null);
  assert.equal(bulkReadingPlan(row,marks,{...reading,word:'haste'}),null);
  assert.equal(bulkReadingPlan(row,{}, {word:'hast',mode:'direct',value:'hast'}).total,4);
});
