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
