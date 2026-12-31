import test from 'node:test';
import assert from 'node:assert/strict';
import {buildWordList,verseMark,savedVerseMark,isReviewLater} from './wordAudit.js';
import {planPceNameReview} from './auditNameReview.js';
import {replayReviewEvents} from './wordAuditEvents.js';
import {readFileSync} from 'node:fs';
const categories=JSON.parse(readFileSync(new URL('./auditCategories.json',import.meta.url)));
test('contextual names include only actual name occurrences and retain prior corrections',()=>{
 const examples=[
 ['ACT:12:12','John whose surname was Mark; mark the words.'],
 ['2SA:13:28','Mark ye now.'],
 ['GEN:13:5','Lot cast a lot.'],
 ['1CH:2:46','Ephah and an ephah.'],
 ['JOS:19:38','Iron and iron.'],
 ['JOB:28:2','Iron is taken out of the earth.'],
 ['2KI:14:7','Selah was taken.'],
 ['PSA:3:2','Selah.'],
 ['PSA:119:h121','AIN'],
 ['NUM:34:11','Ain'],
 ];
 const rows=buildWordList([],{},null,examples.map(([ref,text])=>({ref,text,book:'Test',chapter:1,verse:1})));
 const {entries,occurrences}=planPceNameReview(rows,categories);
 assert.deepEqual(entries.mark,['ACT:12:12#1']);
 assert.deepEqual(entries.lot,['GEN:13:5#1']);
 assert.deepEqual(entries.ephah,['1CH:2:46#1']);
 assert.deepEqual(entries.iron,['JOS:19:38#1']);
 assert.deepEqual(entries.selah,['2KI:14:7#1']);
 assert.deepEqual(entries.ain,['NUM:34:11#1']);
 assert.equal(occurrences,7);
 const earlier={id:'one',word:'mark',action:'occurrence',verse:{ref:'ACT:12:12',occurrence:1,label:'Acts 12:12'},result:'fix',ipa:'mɑːk',reviewedAt:'2026-12-30T00:00:00Z'};
 const batch={id:'two',word:'__pce_names__',action:'nameLaterBatch',entries,reviewedAt:'2026-12-31T00:00:00Z'};
 const later={id:'three',word:'mark',action:'versePass',verse:{ref:'ACT:12:12'},reviewedAt:'2026-12-31T01:00:00Z'};
 const {marks}=replayReviewEvents([batch,earlier,later,batch]);
 assert.equal(savedVerseMark(marks.mark,'ACT:12:12',1).ipa,'mɑːk');
 assert.equal(verseMark(marks.mark,'ACT:12:12',1).result,'unmarked');
 assert.equal(isReviewLater(marks.mark,'ACT:12:12',2),false);
 assert.equal(verseMark(marks.mark,'ACT:12:12',2).result,'pass');
 assert.equal(isReviewLater(marks.mark,'2SA:13:28',1),false);
 const resolved=replayReviewEvents([earlier,batch,later,{id:'four',word:'mark',action:'later',later:false,verse:{ref:'ACT:12:12',occurrence:1},reviewedAt:'2026-12-31T02:00:00Z'}]).marks;
 assert.equal(isReviewLater(resolved.mark,'ACT:12:12',1),false);
 assert.equal(verseMark(resolved.mark,'ACT:12:12',1).ipa,'mɑːk');
});
test('server UTC timestamps make the backtrack follow old approvals even on non-UTC devices',async()=>{
 const {withAccountReviewTime}=await import('./auditReviewTime.js');
 const event=withAccountReviewTime({id:'batch',action:'nameLaterBatch',word:'__pce_names__',entries:{mark:['ACT:12:12#1']}},'2026-12-31T21:21:44.546000');
 assert.equal(event.accountSavedAt,'2026-12-31T21:21:44.546Z');
 const old={id:'old',action:'occurrence',word:'mark',result:'pass',verse:{ref:'ACT:12:12',occurrence:1},reviewedAt:'2026-12-31T21:15:40Z'};
 assert.equal(isReviewLater(replayReviewEvents([event,old]).marks.mark,'ACT:12:12',1),true);
});

test('heteronym backtrack reopens exact occurrences without erasing earlier IPA or passing neighbours',async()=>{
 const {withAccountReviewTime}=await import('./auditReviewTime.js');
 const old={id:'old-h',word:'cursed',action:'occurrence',verse:{ref:'GEN:3:14',occurrence:1},result:'fix',ipa:'kɜːst',reviewedAt:'2026-12-30T00:00:00Z'};
 const h=withAccountReviewTime({id:'new-h',word:'__pce_heteronyms__',action:'heteronymLaterBatch',entries:{cursed:['GEN:3:14#1','GEN:4:11#1'],blessed:['GEN:1:22#1']},tokens:2},'2026-12-31T22:00:00');
 const {marks}=replayReviewEvents([h,old,{id:'pass-h',word:'cursed',action:'versePass',verse:{ref:'GEN:3:14'},reviewedAt:'2026-12-31T22:01:00Z'}]);
 assert.equal(isReviewLater(marks.cursed,'GEN:3:14',1),true);
 assert.equal(savedVerseMark(marks.cursed,'GEN:3:14',1).ipa,'kɜːst');
 assert.equal(verseMark(marks.cursed,'GEN:3:14',1).result,'unmarked');
 assert.equal(isReviewLater(marks.blessed,'GEN:1:22',1),true);
 assert.equal(isReviewLater(marks.cursed,'GEN:3:14',2),false);
});

test('narrowing automatic later flags restores earlier decisions and leaves names and later manual flags alone',()=>{
 const prior={id:'prior-clear',word:'house',action:'occurrence',verse:{ref:'GEN:1:1',occurrence:1},result:'fix',ipa:'haʊs',reviewedAt:'2026-12-30T00:00:00Z'};
 const batch={id:'batch-clear',word:'__pce_heteronyms__',action:'heteronymLaterBatch',entries:{house:['GEN:1:1#1','GEN:1:2#1'],liveth:['GEN:1:1#1']},reviewedAt:'2026-12-31T00:00:00Z'};
 const clear={id:'clear',word:'__pce_later_clear__',action:'clearLaterBatch',entries:{house:['GEN:1:1#1','GEN:1:2#1']},reviewedAt:'2026-12-31T01:00:00Z'};
 const reflag={id:'reflag',word:'house',action:'later',later:true,verse:{ref:'GEN:1:2',occurrence:1},reviewedAt:'2026-12-31T02:00:00Z'};
 const {marks}=replayReviewEvents([reflag,prior,batch,clear]);
 assert.equal(isReviewLater(marks.house,'GEN:1:1',1),false);
 assert.equal(verseMark(marks.house,'GEN:1:1',1).ipa,'haʊs');
 assert.equal(isReviewLater(marks.house,'GEN:1:2',1),true);
 assert.equal(isReviewLater(marks.liveth,'GEN:1:1',1),true);
});
