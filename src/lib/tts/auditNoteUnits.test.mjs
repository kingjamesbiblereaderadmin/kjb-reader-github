import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BIBLE_BOOKS} from '../bibleData.js';
import {buildWordList,wordTokens} from './wordAudit.js';
const localImport=async path=>{
  const code=readFileSync(new URL(path,import.meta.url),'utf8').replace(/'@\/lib\/([^']+)'/g,(_,name)=>JSON.stringify(new URL('../'+name+'.js',import.meta.url).href));
  return import('data:text/javascript,'+encodeURIComponent(code));
};
test('PCE audit covers every chapter, full book title and every printed non-verse spoken unit',async()=>{
  const {parsePceText}=await localImport('../biblePceParser.js');
  const {auditNoteUnits}=await localImport('./auditNoteUnits.js');
  const bible=parsePceText(new TextDecoder('windows-1252').decode(readFileSync(new URL('../../../public/pce-bible.txt',import.meta.url))));
  const units=auditNoteUnits(BIBLE_BOOKS,bible);
  const counts={};
  for(const u of units){const kind=u.ref.split(':')[2].replace(/^h\d+$/,'stanza');counts[kind]=(counts[kind]||0)+1;}
  assert.deepEqual(counts,{title:2,'book-full':66,chapter:1189,sub:116,stanza:22,end:2,col:14});
  const words=buildWordList([],{},null,units);
  for(const u of units){
    const tokens=wordTokens(u.text);
    const actual=words.flatMap(w=>w.refs.filter(r=>r.ref===u.ref)).sort((a,b)=>a.start-b.start);
    assert.deepEqual(actual.map(r=>[r.auditWord,r.start,r.end]),tokens.map(t=>[t.word,t.start,t.end]),u.ref);
  }
  assert.equal(words.find(w=>w.word==='chapter').refs.filter(v=>v.ref.endsWith(':chapter')).length,1189);
});

test('audit includes resolved reader notes including edited end markers',async()=>{
  const {auditNoteUnits}=await localImport('./auditNoteUnits.js');
  const books=BIBLE_BOOKS.slice(0,1);
  const units=auditNoteUnits(books,{Genesis:{1:[{verse:1,text:'The beginning'}]}},null,{subscript:()=> 'New superscription',colophon:()=> 'New colophon',end:()=> 'New closing words'});
  for(const [suffix,text] of [['sub','New superscription'],['col','New colophon'],['end','New closing words']])assert.equal(units.find(u=>u.ref==='GEN:1:'+suffix).text,text);
});

test('Genesis retains ordinary verses when name exclusions are enabled',async()=>{
  const {parsePceText}=await localImport('../biblePceParser.js');
  const {auditNoteUnits}=await localImport('./auditNoteUnits.js');
  const {createAuditCategoryMatcher,auditExcludedUnitRefs}=await import('./auditCategoryFilters.js');
  const {collectAuditUnits}=await import('./verseIpaReview.js');
  const categories=JSON.parse(readFileSync(new URL('./auditCategories.json',import.meta.url)));
  const bible=parsePceText(new TextDecoder('windows-1252').decode(readFileSync(new URL('../../../public/pce-bible.txt',import.meta.url))));
  const rows=buildWordList(BIBLE_BOOKS,bible,null,auditNoteUnits(BIBLE_BOOKS,bible));
  const inventory=collectAuditUnits(rows,BIBLE_BOOKS);
  const verses=inventory.filter(u=>u.ref.startsWith('GEN:')&&u.verse>0);
  assert.equal(verses.length,1533);
  assert.equal(inventory.filter(u=>u.ref.startsWith('GEN:')&&u.ref.endsWith(':chapter')).length,50);
  const match=createAuditCategoryMatcher(categories);
  const occurrenceMatch=(row,category,exclude=[],list=new Set(),v)=>match(row,category,exclude,list,{},v);
  const candidates=auditExcludedUnitRefs(rows,['candidates'],occurrenceMatch);
  const both=auditExcludedUnitRefs(rows,['names','candidates'],occurrenceMatch);
  assert.ok(verses.filter(u=>!candidates.has(u.ref)).length>=1400,'Possible names must not remove ordinary Genesis prose');
  assert.ok(verses.filter(u=>!both.has(u.ref)).length>=450,'both name filters must retain genuinely name-free verses');
  assert.ok(!both.has('GEN:1:1'),'God / ordinary words should not exclude Genesis 1:1');
  assert.ok(both.has('GEN:13:5'),'the actual personal name Lot should still exclude its verse');
});
