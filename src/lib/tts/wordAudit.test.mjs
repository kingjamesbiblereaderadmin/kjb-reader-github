import assert from 'node:assert/strict';
import test from 'node:test';
import { buildWordList, migrateMarks, markVerse, markOccurrence, passVerse, passAll, verseMark, verseStatus, reviewCounts, fixLines, printedText } from './wordAudit.js';
const books = [{ abbr: 'GEN', apiName: 'Genesis', shortName: 'Genesis' }, { abbr: 'REV', apiName: 'Revelation', shortName: 'Revelation' }];
const bible = { Genesis: { 1: Array.from({length: 7}, (_, i) => ({ verse: i+1, text: 'Bow, bow.' })) },
  Revelation: {22: [{ verse: 21, text: 'Bow.' }]} };
const row = buildWordList(books, bible).find(x => x.word === 'bow');
test('all matching occurrences in canonical order; repeated words counted individually', () => {
  assert.equal(row.count, 15);
  assert.equal(row.verseCount, 8);
  assert.equal(row.refs.length, 15);
  assert.equal(row.refs[1].occurrence,2);
  assert.equal(row.refs[1].occurrenceCount,2);
  assert.equal(row.refs[14].ref, 'REV:22:21');
});
test('one occurrence can pass while another in same verse has a contextual fix', () => {
  let mark=markOccurrence(undefined,row.refs[0],'pass');
  assert.equal(verseMark(mark,row.refs[1].ref,2),undefined);
  mark=markOccurrence(mark,row.refs[1],'fix','baʊ');
  mark=markOccurrence(mark,row.refs[2],'fix','bəʊ');
  assert.deepEqual(reviewCounts(row,mark),{passed:1,fixes:2,remaining:12});
  assert.deepEqual(fixLines({bow:mark}),['bow | Genesis 1:1 · occurrence 2/2 | baʊ','bow | Genesis 1:2 · occurrence 1/2 | bəʊ']);
  mark=passVerse(mark,row.refs[0]);
  assert.equal(verseMark(mark,row.refs[1].ref,2).ipa,'baʊ');
  mark=passAll(mark);
  assert.deepEqual(reviewCounts(row,mark),{passed:13,fixes:2,remaining:0});
  mark=markOccurrence(mark,row.refs[0],'unmarked');
  assert.deepEqual(reviewCounts(row,mark),{passed:12,fixes:2,remaining:1});
});
test('a verse shows Passed only when every occurrence in it has passed',()=>{
  const ref=row.refs[0].ref;
  let mark=markOccurrence(undefined,row.refs[0],'pass');
  assert.equal(verseStatus(row,mark,ref),'1/2 done');
  assert.equal(verseStatus(row,markOccurrence(mark,row.refs[1],'pass'),ref),'Passed');
  assert.equal(verseStatus(row,markOccurrence(mark,row.refs[1],'fix','baʊ'),ref),'Fix');
  assert.equal(verseStatus(row,undefined,ref),'');
});
test('legacy verse-wide decisions survive, then granular overrides take precedence',()=>{
 for(const result of ['pass','fix']){
  const mark=migrateMarks({bow:{result,ref:'Genesis 1:6',ipa:'baʊ'}},[row]).bow;
  assert.equal(verseMark(mark,'GEN:1:6',1).result,result);
  assert.equal(verseMark(mark,'GEN:1:6',2).result,result);
  assert.equal(reviewCounts(row,mark).remaining,13);
  const second=row.refs.find(v=>v.ref==='GEN:1:6'&&v.occurrence===2);
  assert.equal(verseMark(markOccurrence(mark,second,'unmarked'),'GEN:1:6',2).result,'unmarked');
 }
});
test('A and I are included, printed token positions align after bracket markup',()=>{
 const list=buildWordList(books,{Genesis:{1:[{verse:1,text:'[A] man, a man; I am I.'}]}});
 const a=list.find(w=>w.word==='a'),i=list.find(w=>w.word==='i');
 assert.equal(a.count,2);assert.equal(i.count,2);
 assert.equal(printedText(a.refs[0].text).slice(a.refs[0].start,a.refs[0].end),'A');
 assert.equal(printedText(a.refs[1].text).slice(a.refs[1].start,a.refs[1].end),'a');
});

test('PCE ligatures and legacy replacement characters remain one token',()=>{
 const list=buildWordList(books,{Genesis:{1:[{verse:1,text:'¶ Ænon, �non, Cæsar and wife�s.'}]}});
 assert.equal(list.find(w=>w.word==='aenon').count,2);
 assert.equal(list.find(w=>w.word==='caesar').count,1);
 assert.equal(list.find(w=>w.word==="wife's").count,1);
});

test('possessives are independent audit entries with straight and curly apostrophes',()=>{
 const list=buildWordList(books,{Genesis:{1:[{verse:1,text:"Christ Christ's Christ’s"}]}});
 assert.equal(list.find(w=>w.word==='christ').count,1);
 assert.equal(list.find(w=>w.word==="christ's").count,2);
});

test('temporary review candidates include all other printed occurrences without search filtering',async()=>{
 const {unitReviewCandidates,buildWordList}=await import('./wordAudit.js');
 const books=[{abbr:'PHM',apiName:'Philemon',shortName:'Philemon'}];
 const rows=buildWordList(books,{Philemon:{1:[{verse:1,text:'Paul and Timothy, Paul'},{verse:2,text:'Timothy'}]}});
 const verse=rows.find(r=>r.word==='paul').refs[0];
 const candidates=unitReviewCandidates(rows,verse);
 assert.deepEqual(unitReviewCandidates(new Map(rows.map(w=>[w.word,w])),verse),candidates);
 assert.deepEqual(candidates.map(c=>[c.row.word,c.row.refs[c.index].occurrence]),[['paul',1],['and',1],['timothy',1],['paul',2]]);
 assert.ok(candidates.every(c=>c.row.refs[c.index].ref==='PHM:1:1'));
});
