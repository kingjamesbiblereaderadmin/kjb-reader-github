import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('Walker cursed review covers all 72 PCE occurrences without rewriting saved audio',()=>{
  const source=read('../../components/dev/BibleNamePronunciationTester.jsx');
  const refs=new Set(JSON.parse('['+source.match(/const cursedAdjectiveRefs=new Set\(\[(.*?)\]\)/)[1].replaceAll("'",'"')+']'));
  const books=JSON.parse(read('../../../ios/Watch/KJBWatch/bible/books.json'));
  let adjective=0,verbal=0; const found=new Set();
  for(const book of books){
    const chapters=JSON.parse(read('../../../ios/Watch/KJBWatch/bible/'+book.abbr+'.json'));
    for(const [i,chapter] of chapters.entries())for(const verse of chapter){
      const count=(verse.t.match(/\bcursed\b/gi)||[]).length;
      if(!count)continue;
      const ref=book.abbr+':'+(i+1)+':'+verse.n;
      if(refs.has(ref)){adjective+=count;found.add(ref);}else verbal+=count;
    }
  }
  assert.deepEqual(found,refs);
  assert.deepEqual({adjective,verbal},{adjective:6,verbal:66});
  assert.match(source,/row\.word==='cursed'\?\(cursedAdjectiveRefs\.has\(verse\.ref\)\?'ˈkɜːsɪd':'kɜːst'\)/);
  assert.match(source,/const rpEntry=walkerCursed\?null:\(groupedRp\.words\[row\.word\]\|\|commonRp\.words\[row\.word\]\)/);
  assert.match(source,/Use Walker IPA/);
  assert.match(source,/drafts\[draftKey\]\?\?\(savedIpa\|\|approvedTarget/);
});
