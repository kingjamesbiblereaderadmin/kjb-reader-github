import test from 'node:test';
import assert from 'node:assert/strict';
import {replayReviewEvents} from './wordAuditEvents.js';
import {verseMark} from './wordAudit.js';
const verse={ref:'GEN:1:1',book:'Genesis',chapter:1,verse:1};
const other={...verse,ref:'GEN:1:2',verse:2};
test('restore distinct contextual pass and fix after reopening; retries deduplicate',()=>{
 const events=[{id:'1',word:'bow',action:'verse',verse,result:'pass'},{id:'2',word:'bow',action:'verse',verse:other,result:'fix',ipa:'baʊ'},{id:'3',word:'bow',action:'all'},{id:'4',word:'bow',action:'verse',verse,result:'unmarked'}];
 const {marks}=replayReviewEvents([...events,events[0]]);
 assert.equal(verseMark(marks.bow,verse.ref).result,'unmarked');
 assert.equal(verseMark(marks.bow,other.ref).ipa,'baʊ');
 assert.equal(verseMark(marks.bow,'GEN:1:3').result,'pass');
});
test('older browser migration cannot overwrite an account clear',()=>{
 const {marks}=replayReviewEvents([{id:'x',word:'bow',action:'verse',verse,result:'unmarked'},{id:'y',word:'bow',action:'import',mark:{allPassed:false,verses:{[verse.ref]:{result:'pass'}}}}]);
 assert.equal(verseMark(marks.bow,verse.ref).result,'unmarked');
});

test('independent repeated occurrences restore after replay and pass verse retains fixes',()=>{
 const events=[{id:'x',word:'bow',action:'occurrence',verse:{...verse,occurrence:1,occurrenceCount:2},result:'fix',ipa:'baʊ'},{id:'y',word:'bow',action:'occurrence',verse:{...verse,occurrence:2,occurrenceCount:2},result:'pass'},{id:'z',word:'bow',action:'versePass',verse}];
 const {marks}=replayReviewEvents(events);
 assert.equal(verseMark(marks.bow,verse.ref,1).ipa,'baʊ');
 assert.equal(verseMark(marks.bow,verse.ref,2).result,'pass');
});

test('whole-verse approval includes words outside search, repeats, and retains other references and approved fixes',async()=>{
 const {buildWordList,planUnitApproval}=await import('./wordAudit.js');
 const books=[{abbr:'GEN',apiName:'Genesis',shortName:'Genesis'}];
 const words=buildWordList(books,{Genesis:{1:[{verse:1,text:'A bow and bow'},{verse:2,text:'A bow'}]}});
 const unit=words.find(w=>w.word==='bow').refs[0];
 const initial=[{id:'old',word:'bow',action:'occurrence',verse:{...verse,occurrence:1,occurrenceCount:2},result:'fix',ipa:'baʊ'}];
 const {marks}=replayReviewEvents(initial);
 const plan=planUnitApproval(words,unit,marks);
 assert.equal(plan.total,4);
 assert.equal(plan.remaining,3);
 assert.deepEqual(plan.events.map(e=>e.word),['a','bow','and']);
 const saved=replayReviewEvents([...initial,...plan.events.map((e,i)=>({id:'new'+i,word:e.word,action:e.action,...e.payload}))]).marks;
 assert.equal(verseMark(saved.a,verse.ref).result,'pass');
 assert.equal(verseMark(saved.and,verse.ref).result,'pass');
 assert.equal(verseMark(saved.bow,verse.ref,1).ipa,'baʊ');
 assert.equal(verseMark(saved.bow,verse.ref,2).result,'pass');
 assert.equal(verseMark(saved.a,other.ref),undefined);
 assert.equal(verseMark(saved.bow,other.ref),undefined);
 assert.equal(planUnitApproval(words,unit,saved).remaining,0);
 assert.equal(planUnitApproval(words,{...unit,text:'A bow and bow extra'},marks),null);
});

test('new review times and historical account timestamps survive replay without relabelling imports',async()=>{
 const {withAccountReviewTime}=await import('./auditReviewTime.js');
 const first='2026-12-28T10:00:00.000Z',second='2026-12-29T11:00:00.000Z';
 const imported=withAccountReviewTime({id:'import',word:'a',action:'import',mark:{allPassed:true,verses:{}}},second);
 const fixed=withAccountReviewTime({id:'old',word:'bow',action:'occurrence',verse:{...verse,occurrence:1},result:'fix',ipa:'baʊ'},first);
 const passed=withAccountReviewTime({id:'new',word:'bow',action:'occurrence',verse:{...verse,occurrence:2},result:'pass',reviewedAt:second},first);
 const {marks}=replayReviewEvents([imported,fixed,passed]);
 assert.equal(verseMark(marks.a,verse.ref).reviewedAt,undefined);
 assert.equal(verseMark(marks.bow,verse.ref,1).reviewedAt,first);
 assert.equal(verseMark(marks.bow,verse.ref,1).timeSource,'account');
 assert.equal(verseMark(marks.bow,verse.ref,2).reviewedAt,second);
 assert.equal(verseMark(marks.bow,verse.ref,2).timeSource,'review');
});
test('bulk verse/word approval retains each existing fix and earlier pass time, dating only newly passed items',()=>{
 const first='2026-12-28T10:00:00.000Z',second='2026-12-29T11:00:00.000Z',third='2026-12-29T12:00:00.000Z';
 const events=[{id:'1',word:'bow',action:'occurrence',verse:{...verse,occurrence:1},result:'fix',ipa:'baʊ',reviewedAt:first},{id:'2',word:'bow',action:'occurrence',verse:{...verse,occurrence:2},result:'pass',reviewedAt:second},{id:'3',word:'bow',action:'versePass',verse,reviewedAt:third},{id:'4',word:'bow',action:'all',reviewedAt:third}];
 const {marks}=replayReviewEvents(events);
 assert.equal(verseMark(marks.bow,verse.ref,1).ipa,'baʊ');
 assert.equal(verseMark(marks.bow,verse.ref,1).reviewedAt,first);
 assert.equal(verseMark(marks.bow,verse.ref,2).reviewedAt,second);
 assert.equal(verseMark(marks.bow,verse.ref,3).reviewedAt,third);
 assert.equal(verseMark(marks.bow,other.ref).reviewedAt,third);
});
test('reapproval of an imported all-pass does not invent dates for older approved items',()=>{
 const date='2026-12-29T12:00:00.000Z';
 const {marks}=replayReviewEvents([{id:'1',word:'a',action:'import',mark:{allPassed:true,verses:{}}},{id:'2',word:'a',action:'versePass',verse,reviewedAt:date},{id:'3',word:'a',action:'all',reviewedAt:date}]);
 assert.equal(verseMark(marks.a,verse.ref).reviewedAt,undefined);
 assert.equal(verseMark(marks.a,other.ref).reviewedAt,undefined);
});
