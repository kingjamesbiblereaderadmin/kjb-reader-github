import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {BIBLE_BOOKS} from '../bibleData.js';
import {buildWordList} from './wordAudit.js';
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
  assert.equal(words.find(w=>w.word==='chapter').refs.filter(v=>v.ref.endsWith(':chapter')).length,1189);
});
