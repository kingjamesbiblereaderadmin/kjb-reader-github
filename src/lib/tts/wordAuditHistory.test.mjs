import test from 'node:test';
import assert from 'node:assert/strict';
import {auditProgress,savedReviewRows,unmatchedReviewRows} from './wordAuditHistory.js';
const v=(ref,verse)=>({ref,book:'Genesis',chapter:1,verse,text:'A word'});
const a=v('GEN:1:1',1),b=v('GEN:1:2',2);
const words=[{word:'a',count:2,refs:[a,b]},{word:'word',count:2,refs:[a,b]},{word:'other',count:1,refs:[a]}];
const marks={a:{allPassed:true,verses:{[b.ref]:{result:'fix',ipa:'eɪ'}}},word:{verses:{[a.ref]:{result:'pass'}}}};
test('progress counts distinct word-verse pairs, fully reviewed vs partial, fixes separately',()=>{
 assert.deepEqual(auditProgress(words,marks),{words:3,complete:1,partial:1,untouched:1,occurrences:5,passed:2,fixes:1,remaining:2});
});
test('history search shows same verse under independently reviewed words',()=>{
 const rows=savedReviewRows(words,marks,'Genesis 1:1');
 assert.deepEqual(rows.map(r=>[r.word,r.refs.length]),[['a',1],['word',1]]);
 assert.equal(savedReviewRows(words,marks,'eɪ','fix')[0].refs[0].ref,b.ref);
 assert.equal(savedReviewRows(words,marks,'','pass').flatMap(r=>r.refs).length,2);
});
test('cleared occurrence overrides pass all and does not count',()=>{
 const state={a:{allPassed:true,verses:{[a.ref]:{result:'unmarked'}}}};
 assert.equal(auditProgress(words,state).passed,1);
 assert.deepEqual(savedReviewRows(words,state)[0].refs.map(r=>r.ref),[b.ref]);
});
test('unmatched legacy decisions preserved but do not count',()=>{
 const state={a:{verses:{'GEN:1:3':{result:'pass',label:'Genesis 1:3'}}},missing:{result:'fix',ref:'Genesis 1:1'}};
 assert.equal(unmatchedReviewRows(words,state).length,2);
 assert.equal(auditProgress(words,state).passed,0);
});
