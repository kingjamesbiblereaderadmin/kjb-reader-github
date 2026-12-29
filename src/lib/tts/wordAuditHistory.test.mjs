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

test('history and progress enumerate two occurrences in the same verse independently',()=>{
 const row={word:'a',count:2,refs:[{...a,occurrence:1,occurrenceCount:2},{...a,occurrence:2,occurrenceCount:2}]};
 const state={a:{occurrences:{[a.ref+'#1']:{result:'pass'},[a.ref+'#2']:{result:'fix',ipa:'eɪ'}}}};
 assert.equal(auditProgress([row],state).passed,1);
 assert.equal(auditProgress([row],state).fixes,1);
 assert.deepEqual(savedReviewRows([row],state)[0].refs.map(v=>[v.occurrence,v.decision.result]),[[1,'pass'],[2,'fix']]);
});

test('date sorting orders words and repeated occurrences by the selected latest/oldest fix or review',async()=>{
 const {sortReviewOccurrences}=await import('./wordAuditHistory.js');
 const first='2026-12-28T10:00:00.000Z',second='2026-12-29T10:00:00.000Z',third='2026-12-29T11:00:00.000Z';
 const state={
  a:{verses:{[a.ref]:{result:'fix',ipa:'direct:ay',reviewedAt:first},[b.ref]:{result:'pass',reviewedAt:third}}},
  word:{verses:{[a.ref]:{result:'fix',ipa:'wɜːd',reviewedAt:second}}},
  other:{verses:{[a.ref]:{result:'pass'}}}
 };
 const newest=savedReviewRows(words,state,'','all',{sort:'recent'});
 assert.deepEqual(newest.map(r=>r.word),['a','word','other']);
 assert.equal(newest[0].refs[0].ref,b.ref);
 assert.deepEqual(savedReviewRows(words,state,'','all',{sort:'fix-recent'}).map(r=>r.word),['word','a','other']);
 assert.deepEqual(savedReviewRows(words,state,'','all',{sort:'fix-oldest'}).map(r=>r.word),['a','word','other']);
 assert.deepEqual(sortReviewOccurrences(newest.flatMap(row=>row.refs.map(v=>({...v,word:row.word}))),'recent').map(v=>v.decision.reviewedAt),[third,second,first,undefined]);
});
test('filter by method, date range, decision date availability and provenance',()=>{
 const localTime=new Date(2026,11,29,15,30).toISOString();
 const state={a:{verses:{[a.ref]:{result:'fix',ipa:'direct:ay',reviewedAt:localTime,timeSource:'review'},[b.ref]:{result:'fix',ipa:'eɪ',reviewedAt:localTime,timeSource:'account'}}},word:{verses:{[a.ref]:{result:'pass'}}}};
 assert.equal(savedReviewRows(words,state,'','all',{method:'respell'})[0].refs[0].ref,a.ref);
 assert.equal(savedReviewRows(words,state,'','all',{method:'ipa'})[0].refs[0].ref,b.ref);
 assert.equal(savedReviewRows(words,state,'','all',{from:'2026-12-29',to:'2026-12-29'})[0].refs.length,2);
 assert.equal(savedReviewRows(words,state,'','all',{to:'2026-12-28'}).length,0);
 assert.equal(savedReviewRows(words,state,'','all',{dateStatus:'unknown'})[0].word,'word');
 assert.equal(savedReviewRows(words,state,'','all',{dateStatus:'account'})[0].refs[0].ref,b.ref);
 assert.equal(savedReviewRows(words,state,'','all',{dateStatus:'review'})[0].refs[0].ref,a.ref);
});
