import test from 'node:test';
import assert from 'node:assert/strict';
import {alignedVerseIpa,auditSection,collectAuditUnits,matchesAuditReference} from './verseIpaReview.js';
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
