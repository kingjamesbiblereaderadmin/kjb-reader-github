import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL(path,import.meta.url),'utf8');
test('approved Rebel family review IPA covers all 19 PCE verse occurrences',()=>{
 const source=read('../../components/dev/BibleNamePronunciationTester.jsx');
 const books=JSON.parse(read('../../../ios/Watch/KJBWatch/bible/books.json'));
 const counts={rebel:0,rebels:0,rebellest:0};
 for(const b of books){
  const chapters=JSON.parse(read('../../../ios/Watch/KJBWatch/bible/'+b.abbr+'.json'));
  for(const chapter of chapters)for(const verse of chapter)for(const h of verse.t.matchAll(/\b(rebel|rebels|rebellest)\b/gi))counts[h[0].toLowerCase()]++;
 }
 assert.deepEqual(counts,{rebel:14,rebels:3,rebellest:2});
 assert.match(source,/const rebelReviewIpa=\{rebel:'rɪˈbɛl',rebels:'ˈrɛbəlz',rebellest:'rɪˈbɛlɪst'\}\[row.word\]/);
 assert.match(source,/const reviewIpa=rebelReviewIpa\|\|/);
 assert.match(source,/drafts\[draftKey\]\?\?\(savedIpa\|\|approvedTarget/);
 const categories=JSON.parse(read('./auditCategories.json'));
 for(const w of Object.keys(counts))for(const c of ['heteronyms','contextual'])assert.ok(categories[c].includes(w),w+' '+c);
 assert.ok(categories.archaic.includes('rebellest'));
});
