import test from 'node:test';
import assert from 'node:assert/strict';
import {alignedVerseIpa,auditSection,collectAuditUnits,matchesAuditReference,readingAuditPage,matchesAuditSection,sectionTextMatches,orderedAuditMatches,matchesAuditPhrase,auditWordSearchTerms,matchesAuditWord,auditWordSearchRefs,selectedAuditUnit,auditFilteredTotals} from './verseIpaReview.js';
import {buildWordList} from './wordAudit.js';
const books=[{abbr:'PHM',shortName:'Philemon',apiName:'Philemon',name:'The Epistle of Paul to Philemon'}];
test('verse explorer retains verse, title, chapter, stanza and end-note units independent of word filters',()=>{
  const notes=[{ref:'PHM:0:book-full',book:'Philemon',chapter:0,verse:0,text:'The Epistle of Paul to Philemon'},{ref:'PHM:1:chapter',book:'Philemon',chapter:1,verse:0,text:'Chapter 1'},{ref:'PHM:1:h1',book:'Philemon',chapter:1,verse:0,text:'Aleph'},{ref:'PHM:1:end',book:'Philemon',chapter:1,verse:0,text:'The End'}];
  const words=buildWordList(books,{Philemon:{1:[{verse:1,text:'Paul, a prisoner'}]}},null,notes);
  const units=collectAuditUnits(words,books);
  assert.deepEqual(units.map(u=>u.ref),['PHM:0:book-full','PHM:1:chapter','PHM:1:h1','PHM:1:1','PHM:1:end']);
  assert.equal(auditSection('PHM:1:h1'),'stanza');
  assert.equal(matchesAuditReference(units[3],'Philemon 1:1',books),true);
  assert.equal(matchesAuditReference(units[2],'PHM:1:h1',books),true);
  assert.equal(matchesAuditReference(units[2],'Philemon 1:1',books),false);
});
test('word IPA uses measured intervals rather than a raw phoneme stream',()=>{
  const timing={words:[{text:'Paul',start:0,end:.5},{text:'Paul',start:.6,end:1}]};
  const tokens=[{token:'p',start:.05,end:.1},{token:'ɔː',start:.1,end:.3},{token:'l',start:.4,end:.45},{token:'p',start:.65,end:.7},{token:'əʊ',start:.7,end:.85},{token:'l',start:.9,end:.95}];
  assert.deepEqual(alignedVerseIpa('Paul Paul',timing,tokens,1).map(x=>x.ipa),['pɔːl','pəʊl']);
  assert.deepEqual(alignedVerseIpa('Paul Paul',null,tokens,1).map(x=>x.ipa),[null,null]);
  assert.deepEqual(alignedVerseIpa('round about',{words:[{text:'roundabout',start:0,end:1}]},tokens,1).map(x=>x.ipa),[null,null]);
});

test('every repeated word is paged in printed order, with each occurrence mark independent',()=>{
  const notes=[{ref:'PHM:0:book-full',book:'Philemon',chapter:0,verse:0,text:'The Epistle of Paul to Paul'}];
  const words=buildWordList(books,{Philemon:{1:[{verse:1,text:'Paul and Paul'}]}},null,notes);
  const units=collectAuditUnits(words,books);
  const refs=new Set(['PHM:0:book-full']);
  const result=readingAuditPage(words,units,{refs,pageSize:4});
  assert.equal(result.total,6);
  assert.deepEqual(result.visible.map(x=>x.row.word),['the','epistle','of','paul']);
  assert.deepEqual(readingAuditPage(words,units,{refs,page:1,pageSize:4}).visible.map(x=>[x.row.word,x.row.refs[x.index].occurrence]),[['to',1],['paul',2]]);
  const marks={paul:{occurrences:{'PHM:0:book-full#1':{result:'pass'}}}};
  const unresolved=readingAuditPage(words,units,{refs,marks,show:'unmarked'});
  assert.equal(unresolved.total,5);
  assert.deepEqual(unresolved.visible.filter(x=>x.row.word==='paul').map(x=>x.row.refs[x.index].occurrence),[2]);
});
test('single-word occurrence navigation includes title and stanza before verse, colophon and end after it',()=>{
  const b={abbr:'PSA',apiName:'Psalms',shortName:'Psalms'};
  const notes=['end','col','h1','sub','chapter'].map(s=>({ref:'PSA:1:'+s,book:'Psalms',chapter:1,verse:0,text:'Lord'}));
  notes.push({ref:'PSA:0:book-full',book:'Psalms',chapter:0,verse:0,text:'Lord'});
  const words=buildWordList([b],{Psalms:{1:[{verse:1,text:'Lord, Lord'}]}},null,notes);
  assert.deepEqual(words[0].refs.map(v=>v.ref),['PSA:0:book-full','PSA:1:chapter','PSA:1:sub','PSA:1:h1','PSA:1:1','PSA:1:1','PSA:1:col','PSA:1:end']);
  assert.deepEqual(words[0].refs.map(v=>v.verseIndex),[1,2,3,4,5,5,6,7]);
});
test('section search supports printed phrases, names and spoken chapter numbers',()=>{
  const book={ref:'PHM:0:book-full',text:'The Epistle of Paul to Philemon',label:'Philemon · book name',chapter:0};
  const verse={ref:'PHM:1:1',text:'Paul wrote of the epistle',chapter:1};
  const chapter={ref:'PHM:1:chapter',text:'Chapter 1',chapter:1};
  const units=[book,chapter,verse];
  assert.equal(sectionTextMatches(chapter,'chapter one'),true);
  assert.equal(sectionTextMatches(chapter,'chapter 1'),true);
  assert.equal(sectionTextMatches(chapter,'chapter ten'),false);
  assert.equal(sectionTextMatches({...chapter,text:'Chapter 119',chapter:119},'chapter one hundred and nineteen'),true);
  assert.equal(matchesAuditSection(book.ref,'notes'),true);
  assert.equal(matchesAuditSection(verse.ref,'notes'),false);
  assert.equal(matchesAuditPhrase(book,'Epistle of Paul'),true);
  assert.equal(matchesAuditPhrase(verse,'Epistle of Paul'),false);
  assert.deepEqual(orderedAuditMatches(units,new Set([verse.ref,book.ref])).map(u=>u.ref),[book.ref,verse.ref]);
});


test('preserveth exact search cannot select presidents, even with a reference or section scope',()=>{
  const rows=[
    {word:'preserveth',refs:[{ref:'JOB:36:6'},{ref:'PSA:31:23'}]},
    {word:'presidents',refs:[{ref:'DAN:6:2'},{ref:'DAN:6:3'}]},
    {word:'preserve',refs:[{ref:'PSA:31:23'}]},
    {word:'lord',refs:[{ref:'PSA:31:23'},{ref:'DAN:6:2'}]},
  ];
  const terms=auditWordSearchTerms(' Preserveth ');
  assert.deepEqual(terms,['preserveth']);
  assert.deepEqual(rows.filter(row=>matchesAuditWord(row,terms)).map(row=>row.word),['preserveth']);
  assert.deepEqual([...auditWordSearchRefs(rows,terms,true,null)],['JOB:36:6','PSA:31:23']);
  const scope=new Set(rows.flatMap(row=>row.refs.map(v=>v.ref)));
  assert.deepEqual([...auditWordSearchRefs(rows,terms,true,scope)],['JOB:36:6','PSA:31:23']);
  assert.deepEqual([...auditWordSearchRefs(rows,terms,true,new Set(['DAN:6:2']))],[]);
  assert.deepEqual([...auditWordSearchRefs(rows,auditWordSearchTerms('preserveth, lord'))],['PSA:31:23']);
  assert.deepEqual([...auditWordSearchRefs(rows,auditWordSearchTerms('preserveth, presidents'))],[]);
  assert.deepEqual([...auditWordSearchRefs(rows.filter(row=>row.word!=='preserveth'),terms,true,scope)],[]);
  assert.deepEqual(rows.filter(row=>matchesAuditWord(row,auditWordSearchTerms('preserv'),false)).map(row=>row.word),['preserveth','preserve']);
  assert.deepEqual(auditWordSearchTerms("Christ’s, Jehovah-Nissi"),["christ's","jehovah-nissi"]);
});

test('all-units pagination never splits the matching words of one verse into different panels',()=>{
 const words=buildWordList(books,{Philemon:{1:[{verse:1,text:'Paul and Timothy'},{verse:2,text:'Paul and Timothy'},{verse:3,text:'Paul and Timothy and Paul'}]}});
 const units=collectAuditUnits(words,books);
 const options={pageSize:4,keepUnitsTogether:true};
 const first=readingAuditPage(words,units,options),second=readingAuditPage(words,units,{...options,page:1}),third=readingAuditPage(words,units,{...options,page:2});
 assert.equal(first.pageCount,3);assert.equal(first.total,11);
 assert.deepEqual(first.visible.map(c=>c.row.refs[c.index].ref),['PHM:1:1','PHM:1:1','PHM:1:1']);
 assert.deepEqual(second.visible.map(c=>c.row.refs[c.index].ref),['PHM:1:2','PHM:1:2','PHM:1:2']);
 assert.equal(third.visible.length,5);
});

test('Jude search includes the book heading and Jude 1:1 in canonical order; list all and explicit selection are both available',()=>{
 const book={abbr:'JDE',apiName:'Jude',shortName:'Jude',name:'The General Epistle of Jude'};
 const words=buildWordList([book],{Jude:{1:[{verse:1,text:'JUDE, the servant of Jesus Christ'}]}},null,[{ref:'JDE:0:book-full',book:'Jude',chapter:0,verse:0,text:'The General Epistle of Jude'}]);
 const units=collectAuditUnits(words,[book]);
 const refs=auditWordSearchRefs(words,['jude'],true);
 const matches=orderedAuditMatches(units,refs);
 assert.deepEqual(matches.map(u=>u.ref),['JDE:0:book-full','JDE:1:1']);
 assert.equal(selectedAuditUnit(matches,''),null);
 assert.equal(selectedAuditUnit(matches,'JDE:1:1').ref,'JDE:1:1');
 assert.equal(selectedAuditUnit(matches,'all'),null);
 const result=readingAuditPage(words.filter(w=>w.word==='jude'),units,{refs,show:'all'});
 assert.equal(result.total,2);
 assert.equal(result.visible[1].row.refs[result.visible[1].index].ref,'JDE:1:1');
 const marked={jude:{occurrences:{'JDE:0:book-full#1':{result:'pass'}}}};
 const remaining=readingAuditPage(words.filter(w=>w.word==='jude'),units,{refs,marks:marked,show:'unmarked'});
 assert.equal(remaining.total,1);
 assert.equal(remaining.visible[0].row.refs[remaining.visible[0].index].ref,'JDE:1:1');
});

test('review-filtered reference dropdown drops passed and fixed units, including repeated words',async()=>{
 const {createAuditReviewMatcher,auditReviewRefs}=await import('./verseIpaReview.js');
 const words=buildWordList(books,{Philemon:{1:[{verse:1,text:'Paul'},{verse:2,text:'Paul Paul'},{verse:3,text:'Paul'},{verse:4,text:'Paul'}]}});
 const rows=words.filter(w=>w.word==='paul'),row=rows[0];
 const scope=auditWordSearchRefs(rows,['paul']);
 const marks={paul:{occurrences:{'PHM:1:1#1':{result:'pass'},'PHM:1:2#1':{result:'pass'},'PHM:1:3#1':{result:'fix'},'PHM:1:4#1':{result:'pass'}}}};
 const eligible=createAuditReviewMatcher(marks,new Map(),'unmarked',false);
 assert.deepEqual([...auditReviewRefs(rows,scope,eligible)],['PHM:1:2']);
 assert.deepEqual(row.refs.filter(v=>eligible(row,v)).map(v=>[v.ref,v.occurrence]),[['PHM:1:2',2]]);
 marks.paul.occurrences['PHM:1:2#2']={result:'pass'};
 assert.equal(auditReviewRefs(rows,scope,eligible).size,0);
 assert.equal(auditReviewRefs(rows,scope,createAuditReviewMatcher(marks,new Map(),'all',false)).size,4);
});
test('multi-word search requires each searched word to qualify under the review filter',async()=>{
 const {createAuditReviewMatcher,auditReviewRefs,auditSearchTermCounts}=await import('./verseIpaReview.js');
 const words=buildWordList(books,{Philemon:{1:[{verse:1,text:'Paul Timothy'},{verse:2,text:'Paul Timothy'},{verse:3,text:'Paul'},{verse:4,text:'Paul Timothy Paul'}]}});
 const terms=['paul','timothy'],rows=words.filter(w=>terms.includes(w.word));
 const scope=auditWordSearchRefs(rows,terms);
 const marks={paul:{occurrences:{'PHM:1:1#1':{result:'pass'},'PHM:1:4#1':{result:'pass'}}},timothy:{occurrences:{'PHM:1:2#1':{result:'pass'}}}};
 const matches=createAuditReviewMatcher(marks,new Map(),'unmarked',true);
 const filtered=auditReviewRefs(rows,scope,matches,terms);
 // One verse has Paul reviewed, another Timothy reviewed. Neither may
 // appear as a one-word result; the last verse has both pending.
 assert.deepEqual([...filtered],['PHM:1:4']);
 const result=readingAuditPage(rows,collectAuditUnits(words,books),{refs:filtered,marks,show:'unmarked'});
 assert.deepEqual(result.visible.map(c=>c.row.word),['timothy','paul']);
 assert.deepEqual(auditSearchTermCounts(rows,terms,true,filtered,matches),[{term:'paul',count:1},{term:'timothy',count:1}]);
 const allReviewed={paul:{allPassed:true}};
 const none=auditReviewRefs(rows,scope,createAuditReviewMatcher(allReviewed,new Map(),'unmarked',true),terms);
 assert.equal(none.size,0);
 assert.deepEqual(auditSearchTermCounts(rows,terms,true,none,matches),[{term:'paul',count:0},{term:'timothy',count:0}]);
 assert.equal(auditReviewRefs(rows,scope,createAuditReviewMatcher(marks,new Map(),'all',true),terms).size,3);
});
test('three or more terms must all occur together and qualify under the selected filter',async()=>{
 const {createAuditReviewMatcher,auditReviewRefs}=await import('./verseIpaReview.js');
 const words=buildWordList(books,{Philemon:{1:[{verse:1,text:'Joshua God and Lord'},{verse:2,text:'God Joshua'},{verse:3,text:'Lord God Joshua'},{verse:4,text:'Lord God'}]}});
 const terms=auditWordSearchTerms('Joshua, God, Lord'),rows=words.filter(w=>terms.includes(w.word));
 const scope=auditWordSearchRefs(rows,terms);
 assert.deepEqual([...scope].sort(),['PHM:1:1','PHM:1:3']);
 const marks={joshua:{occurrences:{'PHM:1:1#1':{result:'fix'}}}};
 const refs=auditReviewRefs(rows,scope,createAuditReviewMatcher(marks,new Map(),'unmarked',true),terms);
 assert.deepEqual([...refs],['PHM:1:3']);
 const units=collectAuditUnits(words,books);
 assert.deepEqual(readingAuditPage(rows,units,{refs,marks,show:'unmarked'}).visible.map(c=>c.row.word),['lord','god','joshua']);
});

test('longest sort uses the entire printed text, retains canonical tie order and does not mutate units',async()=>{
 const {longestAuditUnits}=await import('./verseIpaReview.js');
 const units=[{ref:'A',text:'one two'},{ref:'B',text:'one two three four'},{ref:'C',text:'one two'},{ref:'D',text:'longword'}];
 assert.deepEqual(longestAuditUnits(units).map(u=>u.ref),['B','A','C','D']);
 assert.deepEqual(units.map(u=>u.ref),['A','B','C','D']);
});

test('filtered result totals count words, repeated occurrences and distinct recordings independently',()=>{
 const rows=[{word:'paul',refs:[{ref:'title',occurrence:1},{ref:'A',occurrence:1},{ref:'A',occurrence:2},{ref:'B',occurrence:1},{ref:'C',occurrence:1}]},
 {word:'god',refs:[{ref:'A',occurrence:1},{ref:'B',occurrence:1}]},{word:'done',refs:[{ref:'B',occurrence:1}]}];
 const eligible=(row,v)=>row.word!=='done'&&!(row.word==='paul'&&v.ref==='A'&&v.occurrence===2);
 assert.deepEqual(auditFilteredTotals(rows,new Set(['A','B']),eligible),{words:2,occurrences:4,recordings:2});
 assert.deepEqual(auditFilteredTotals(rows.slice(0,1),null,()=>true),{words:1,occurrences:5,recordings:4});
 assert.deepEqual(auditFilteredTotals(rows,new Set(),eligible),{words:0,occurrences:0,recordings:0});
 assert.deepEqual(auditFilteredTotals(rows,new Set(['A','B']),()=>false),{words:0,occurrences:0,recordings:0});
});

test('opening a particular recording preserves the word-level Fully passed search scope',async()=>{
 const {createAuditReviewMatcher,auditReviewRefs}=await import('./verseIpaReview.js');
 const {auditReadingScope}=await import('./auditWordBrowse.js');
 const inventory=buildWordList(books,{Philemon:{1:[{verse:1,text:'Paul Paul'},{verse:2,text:'Paul'}]}});
 const units=collectAuditUnits(inventory,books),row=inventory.find(w=>w.word==='paul');
 const marks={paul:{occurrences:{'PHM:1:1#1':{result:'pass'},'PHM:1:1#2':{result:'pass'}}}};
 const searchScope=auditReadingScope({termCount:1,hasReference:false,sort:'auto'});
 const matches=createAuditReviewMatcher(marks,new Map(),'passed',searchScope.readingOrder);
 const refs=auditReviewRefs([row],new Set(units.map(u=>u.ref)),matches,['paul']);
 assert.deepEqual(auditFilteredTotals([row],refs,matches),{words:0,occurrences:0,recordings:0});
 assert.equal(readingAuditPage([row],units,{refs:new Set(['PHM:1:1']),marks,show:'passed',reviewReadingOrder:searchScope.readingOrder}).total,0);
 // Explicit reading-order searches still permit individual passed occurrences.
 assert.equal(readingAuditPage([row],units,{refs:new Set(['PHM:1:1']),marks,show:'passed'}).total,2);
});


test('empty search diagnoses actual blocking filters rather than listing every active filter',async()=>{
  const {diagnoseAuditFilters}=await import('./verseIpaReview.js');
  const keep=(scope,allowed)=>new Set([...scope].filter(x=>allowed.includes(x)));
  const d=diagnoseAuditFilters(new Set(['A','B','C']),[
    {label:'Reference',apply:scope=>keep(scope,['A','B'])},
    {label:'Exclude names',apply:scope=>keep(scope,['B','C'])},
    {label:'Not reviewed',apply:scope=>keep(scope,['A'])},
    {label:'Exclude rare',apply:scope=>new Set()},
  ]);
  assert.equal(d.initial,3);
  assert.equal(d.remaining,0);
  assert.deepEqual(d.reductions,[
    {label:'Reference',before:3,after:2},
    {label:'Exclude names',before:2,after:1},
    {label:'Not reviewed',before:1,after:0},
    {label:'Exclude rare',before:3,after:0,independent:true},
  ]);
});
