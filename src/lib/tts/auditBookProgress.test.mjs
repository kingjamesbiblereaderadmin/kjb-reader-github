import test from 'node:test';
import assert from 'node:assert/strict';
import {BIBLE_BOOKS} from '../bibleData.js';
import {buildWordList} from './wordAudit.js';
import {collectAuditUnits} from './verseIpaReview.js';
import {replayReviewEvents} from './wordAuditEvents.js';
import {auditBookProgress,filterBookReviewUnits,selectBookReviewUnit} from './auditBookProgress.js';

const books=[{abbr:'GEN',apiName:'Genesis',shortName:'Genesis',chapters:1},{abbr:'JUD',apiName:'Jude',shortName:'Jude',chapters:1}];
const note=(abbr,chapter,part,text)=>({ref:abbr+':'+chapter+':'+part,book:books.find(b=>b.abbr===abbr).shortName,chapter,verse:0,text});
const notes=[note('GEN',0,'title','Old Testament'),note('GEN',0,'book-full','Genesis'),note('GEN',1,'chapter','Chapter 1'),note('JUD',0,'book-full','Jude'),note('JUD',1,'chapter','Chapter 1'),note('JUD',1,'col','The end')];
const words=buildWordList(books,{Genesis:{1:[{verse:1,text:'A love love.'},{verse:2,text:'A name.'}]},Jude:{1:[{verse:1,text:'Beloved.'}]}},null,notes);
const units=collectAuditUnits(words,books);
const index=new Map(words.map(row=>[row.word,row]));
const ref='GEN:1:1';
const love=index.get('love');
const occurrence=(row,v,result,id)=>({id,word:row.word,action:'occurrence',verse:v,result,ipa:result==='fix'?'lʌv':''});
const first=occurrence(love,love.refs[0],'pass','1');
const second=occurrence(love,love.refs[1],'fix','2');
const replay=(...events)=>replayReviewEvents(events).marks;
const ids=list=>list.map(u=>u.ref);
const filter=(rows,marks,status,extra={})=>filterBookReviewUnits(units,rows,marks,{status,byUnit:auditBookProgress(books,units,words,marks).byUnit,...extra});

test('denominators are unfiltered and retain every repeated and one-letter occurrence',()=>{
  const p=auditBookProgress(books,units,words,{});
  assert.deepEqual(p.overall.books,{done:0,total:2});
  assert.deepEqual(p.overall.chapters,{done:0,total:2});
  assert.deepEqual(p.overall.verses,{done:0,total:3});
  assert.deepEqual(p.overall.recordings,{done:0,total:9});
  assert.deepEqual(p.byUnit.get(ref),{total:3,passed:0,fixes:0,remaining:3});
  const empty=auditBookProgress(BIBLE_BOOKS,[],[],{});
  assert.deepEqual(empty.overall.books,{done:0,total:66});
  assert.deepEqual(empty.overall.chapters,{done:0,total:1189});
});
test('saved passes and fixes survive replay, and a completed matching word does not make its verse completed',()=>{
  const marks=replay(first,second,first);
  const p=auditBookProgress(books,units,words,marks);
  assert.deepEqual(p.byUnit.get(ref),{total:3,passed:1,fixes:1,remaining:1});
  assert.deepEqual(ids(filter([love],marks,'unmarked')),[]);
  assert.deepEqual(ids(filter([love],marks,'completed')),[]);
  assert.deepEqual(ids(filter([love],marks,'fix')),[ref]);
  assert.deepEqual(ids(filter([index.get('a')],marks,'partial')),[ref]);
  assert.ok(ids(filter(words,marks,'unmarked')).includes(ref));
  const a=occurrence(index.get('a'),index.get('a').refs[0],'pass','3');
  const completed=replay(first,second,a);
  assert.deepEqual(ids(filter(words,completed,'completed')),[ref]);
  assert.ok(!ids(filter(words,completed,'unmarked')).includes(ref));
  assert.equal(auditBookProgress(books,units,words,completed).overall.verses.done,1);
});
test('excluded recordings never enter playback even when matching and pending',()=>{
  assert.deepEqual(ids(filter([love],{},'unmarked',{excludedRefs:new Set([ref])})),[]);
  assert.equal(auditBookProgress(books,units,words,{}).overall.verses.total,3);
});
test('entire book completion requires title, announcement, verse and closing notes',()=>{
  const all=Object.fromEntries(words.map(row=>[row.word,{allPassed:true}]));
  const p=auditBookProgress(books,units,words,all);
  assert.deepEqual(p.overall.books,{done:2,total:2});
  assert.deepEqual(p.overall.chapters,{done:2,total:2});
  assert.deepEqual(p.overall.verses,{done:3,total:3});
  assert.equal(p.overall.remaining,0);
  const noTitle=auditBookProgress(books,units.filter(u=>u.ref!=='GEN:0:title'),words,all);
  assert.equal(noTitle.byBook.get('GEN').books.done,0);
  const noChapter=auditBookProgress(books,units.filter(u=>u.ref!=='GEN:1:chapter'),words,all);
  assert.equal(noChapter.byBook.get('GEN').chapters.done,0);
  const pending={...all,end:{}};
  const closing=auditBookProgress(books,units,words,pending);
  assert.equal(closing.byBook.get('JUD').books.done,0);
  assert.equal(closing.byBook.get('GEN').books.done,1);
});
test('approved current recording disappears and navigation continues forward, never wraps',()=>{
  const marks=replay(first,second,occurrence(index.get('a'),index.get('a').refs[0],'pass','3'));
  const eligible=filter(words,marks,'unmarked');
  assert.equal(selectBookReviewUnit(units,eligible,ref).ref,'GEN:1:2');
  assert.equal(selectBookReviewUnit(units,eligible,'finished'),undefined);
  assert.equal(selectBookReviewUnit(units,eligible.slice(0,1),'JUD:1:col'),undefined);
  assert.equal(selectBookReviewUnit(units,eligible,'').ref,eligible[0].ref);
});
