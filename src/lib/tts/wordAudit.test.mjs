import assert from 'node:assert/strict';
import test from 'node:test';
import { buildWordList, migrateMarks, markVerse, markOccurrence, passVerse, passAll, verseMark, verseStatus, reviewCounts, fixLines, printedText, unitReviewProgress, planUnitApproval } from './wordAudit.js';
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

test('header approval progress uses saved decisions for the current verse, not global totals or filtered words',()=>{
 const rows=buildWordList(books,{Genesis:{1:[{verse:1,text:'Bow and bow'},{verse:2,text:'Bow and bow'}]}});
 const bow=rows.find(w=>w.word==='bow'),and=rows.find(w=>w.word==='and'),unit=bow.refs[0];
 // Passing a word in the verse resolves its repeats, but not other words.
 let marks={bow:passVerse(undefined,unit)};
 let p=unitReviewProgress(unit,marks);
 assert.deepEqual({total:p.total,passed:p.passed,fixes:p.fixes,remaining:p.remaining},{total:3,passed:2,fixes:0,remaining:1});
 assert.deepEqual(p.byWord.get('bow'),{total:2,passed:2,fixes:0,remaining:0});
 assert.equal(p.decisions.get('bow#2'),'pass');
 assert.equal(unitReviewProgress(bow.refs[2],marks).remaining,3);
 // Approve the whole verse while preserving a saved correction.
 marks.bow=markOccurrence(marks.bow,bow.refs[1],'fix','baʊ');
 for(const event of planUnitApproval(rows,unit,marks).events)marks[event.word]=passVerse(marks[event.word],event.payload.verse);
 p=unitReviewProgress(unit,marks);
 assert.equal(p.remaining,0);assert.equal(p.passed,2);assert.equal(p.fixes,1);
 assert.equal(p.decisions.get('bow#2'),'fix');
 // Revisiting a cleared occurrence must not falsely show complete approval.
 marks.and=markOccurrence(marks.and,and.refs[0],'unmarked');
 assert.equal(unitReviewProgress(unit,marks).remaining,1);
 assert.equal(unitReviewProgress(unit,{bow:passAll(),and:passAll()}).remaining,0);
});

test('audit pilcrows preserve timing positions, possessives and ligatures; note prefixes are display only',async()=>{
 const {auditDisplayText,auditNotePilcrow,wordTokens}=await import('./wordAudit.js');
 const raw="¶ [A] man. ¶But David¶s wife met �non.";
 const displayed=auditDisplayText(raw);
 assert.equal(displayed,"¶ A man. ¶But David's wife met Ænon.");
 assert.equal(displayed.replace(/¶/g,' '),printedText(raw));
 for(const token of wordTokens(raw)) assert.equal(displayed.slice(token.start,token.end),printedText(raw).slice(token.start,token.end));
 assert.equal(auditNotePilcrow({ref:'ROM:16:col',text:'Written to the Romans.'}),true);
 assert.equal(auditNotePilcrow({ref:'PSA:3:sub',text:'A Psalm of David.'}),true);
 assert.equal(auditNotePilcrow({ref:'ROM:16:col',text:'¶ Written to the Romans.'}),false);
 assert.equal(auditNotePilcrow({ref:'GEN:1:1',text:'In the beginning.'}),false);
});

test('bulk listening approval excludes unheard, flagged and out-of-scope recordings and preserves fixes',async()=>{
 const {planListenedApproval}=await import('./wordAudit.js');
 const refs=[row.refs[0],row.refs[2],row.refs[4]];
 const marks={bow:markOccurrence(undefined,refs[0],'fix','baʊ')};
 const plan=planListenedApproval([row],refs,new Set([refs[0].ref,refs[1].ref,row.refs[14].ref]),new Set([refs[1].ref]),marks);
 assert.equal(plan.recordings,1);assert.equal(plan.remaining,1);
 assert.equal(plan.events.length,1);
 assert.equal(plan.events[0].payload.verse.ref,refs[0].ref);
 const result=passVerse(marks.bow,refs[0]);
 assert.equal(verseMark(result,refs[0].ref,1).result,'fix');
 assert.equal(verseMark(result,refs[0].ref,2).result,'pass');
 assert.equal(verseMark(result,refs[1].ref,1),undefined);
});
