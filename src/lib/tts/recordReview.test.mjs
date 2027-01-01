import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('approved Record review covers all 30 PCE occurrences including historical witness expressions',()=>{
 const source=read('../../components/dev/BibleNamePronunciationTester.jsx');
 const verbs=new Set(JSON.parse('['+source.match(/const recordVerbRefs=new Set\(\[(.*?)\]\)/)[1].replaceAll("'",'"')+']'));
 const books=JSON.parse(read('../../../ios/Watch/KJBWatch/bible/books.json'));
 let noun=0,verb=0;const found=new Set(),witness=new Set();
 for(const b of books)for(const [i,chapter] of JSON.parse(read('../../../ios/Watch/KJBWatch/bible/'+b.abbr+'.json')).entries())for(const v of chapter){
  const n=(v.t.match(/\brecord\b/gi)||[]).length;if(!n)continue;
  const ref=b.abbr+':'+(i+1)+':'+v.n;
  if(verbs.has(ref)){verb+=n;found.add(ref);}else {noun+=n;if(['DEU:30:19','DEU:31:28','ACT:20:26'].includes(ref))witness.add(ref);}
 }
 assert.deepEqual(found,verbs);assert.deepEqual({noun,verb},{noun:27,verb:3});assert.equal(witness.size,3);
 assert.match(source,/recordVerbRefs\.has\(verse\.ref\)\?'rɪˈkɔːd':'ˈrɛkɔːd'/);
 assert.match(source,/drafts\[draftKey\]\?\?\(savedIpa\|\|approvedTarget/);
 const categories=JSON.parse(read('./auditCategories.json'));assert.ok(categories.heteronyms.includes('record'));assert.ok(categories.contextual.includes('record'));
});
