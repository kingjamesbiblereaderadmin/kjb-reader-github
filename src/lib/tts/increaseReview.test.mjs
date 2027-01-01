import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('approved Increase readings cover every PCE occurrence and preserve saved reviews',()=>{
 const source=read('../../components/dev/BibleNamePronunciationTester.jsx');
 const verbs=new Set(JSON.parse('['+source.match(/const increaseVerbRefs=new Set\(\[(.*?)\]\)/)[1].replaceAll("'",'"')+']'));
 const books=JSON.parse(read('../../../ios/Watch/KJBWatch/bible/books.json'));
 let noun=0,verb=0;const found=new Set();
 for(const b of books)for(const [i,chapter] of JSON.parse(read('../../../ios/Watch/KJBWatch/bible/'+b.abbr+'.json')).entries())for(const v of chapter){
  const n=(v.t.match(/\bincrease\b/gi)||[]).length;if(!n)continue;
  const ref=b.abbr+':'+(i+1)+':'+v.n;
  if(verbs.has(ref)){verb+=n;found.add(ref);}else noun+=n;
 }
 assert.deepEqual(found,verbs);assert.deepEqual({noun,verb},{noun:53,verb:35});
 assert.match(source,/increaseVerbRefs\.has\(verse\.ref\)\?'ɪnˈkriːs':'ˈɪŋkriːs'/);
 assert.match(source,/drafts\[draftKey\]\?\?\(savedIpa\|\|approvedTarget/);
 assert.ok(JSON.parse(read('./auditCategories.json')).heteronyms.includes('increase'));
});
